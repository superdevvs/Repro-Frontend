import type { V4Media } from '@/components/studio/v4/types';
import { apiClient } from '@/services/api';

export type PhotoQuality = {
  score: number;
  signature: number[];
  brightness?: number;
  warmth?: number;
};

const size = 64;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

// Compare small, equally sized thumbnails so resolution alone cannot win.
// The 8×8 luminance map describes composition and never leaves this session.
function measure(pixels: Uint8ClampedArray): PhotoQuality {
  const gray = new Float32Array(size * size);
  const signature = Array<number>(64).fill(0);
  let sum = 0,
    squares = 0,
    warmth = 0,
    clipped = 0;
  for (let i = 0; i < gray.length; i++) {
    const r = pixels[4 * i],
      g = pixels[4 * i + 1],
      b = pixels[4 * i + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    gray[i] = luma;
    sum += luma;
    squares += luma * luma;
    warmth += r - b;
    if (luma < 10 || luma > 245) clipped++;
    signature[Math.floor(i / (8 * size)) * 8 + Math.floor((i % size) / 8)] += luma / (64 * 255);
  }

  let edges = 0,
    sharpness = 0;
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      // Local gradient measures texture, the Laplacian distinguishes crisp
      // edges from soft transitions. Cap both to limit high-contrast outliers.
      edges += Math.min(100, Math.abs(gray[i] - gray[i - 1]) + Math.abs(gray[i] - gray[i - size]));
      const neighbors = gray[i - 1] + gray[i + 1] + gray[i - size] + gray[i + size];
      sharpness += Math.min(120, Math.abs(4 * gray[i] - neighbors));
    }
  }

  const count = (size - 2) ** 2;
  const mean = sum / gray.length;
  const contrast = Math.sqrt(Math.max(0, squares / gray.length - mean ** 2));
  const detail = 0.35 * clamp(sharpness / count / 42) + 0.25 * clamp(edges / count / 38);
  const exposure = 0.2 * clamp(contrast / 60) + 0.2 * clamp(1 - Math.abs(135 - mean) / 135);
  return {
    score: clamp((detail + exposure) * (1 - (0.8 * clipped) / gray.length)),
    signature,
    brightness: mean / 255,
    warmth: warmth / gray.length / 255,
  };
}

export function similarPhotos(a?: PhotoQuality, b?: PhotoQuality): boolean {
  if (!a || !b || !a.signature.length || a.signature.length !== b.signature.length) return false;
  const shift = (a.brightness ?? 0) - (b.brightness ?? 0);
  if (Math.abs(shift) > 0.16) return false;
  const difference = a.signature.reduce(
    (total, value, i) => total + (value - b.signature[i] - shift) ** 2,
    0,
  );
  return difference / a.signature.length < 0.035 ** 2;
}

async function thumbnail(photo: V4Media, signal: AbortSignal) {
  const src = photo.thumbnailUrl || (photo.url?.startsWith('blob:') ? photo.url : '');
  if (src) {
    const url = new URL(src, location.origin);
    if (
      url.origin === location.origin &&
      (url.protocol === 'blob:' || /^\/storage\/(shoots|share-links)\//.test(url.pathname))
    ) {
      const response = await fetch(url, { signal, mode: 'same-origin', redirect: 'error' });
      if (response.ok) return response.blob();
    }
  }
  // Build protected endpoints from known IDs instead of sending credentials
  // to arbitrary URLs supplied by files or remote storage.
  if (new URL(apiClient.defaults.baseURL || '/api', location.origin).origin !== location.origin) return;
  const sources = '/studio/workspaces/sources/';
  const config = { responseType: 'blob' as const, signal, timeout: 2500 };
  if (Number.isSafeInteger(photo.fileId) && photo.fileId > 0) {
    return (
      await apiClient.get<Blob>(sources + 'files/' + photo.fileId + '/preview', {
        ...config,
        params: { size: 'thumbnail' },
      })
    ).data;
  }
  if (photo.mediaRef) {
    return (
      await apiClient.get<Blob>(sources + 'uploads/preview', {
        ...config,
        params: { mediaRef: photo.mediaRef },
      })
    ).data;
  }
}

export async function inspectPhotos(
  photos: V4Media[],
  signal: AbortSignal,
): Promise<Map<string, PhotoQuality>> {
  const results = new Map<string, PhotoQuality>();
  if (!photos.length || signal.aborted || typeof createImageBitmap !== 'function') return results;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return results;
  const queue = [...new Map(photos.filter((p) => p.kind === 'image').map((p) => [p.id, p])).values()];
  const controller = new AbortController();
  const stop = () => controller.abort();
  const stopped = new Promise<void>((resolve) =>
    controller.signal.addEventListener('abort', () => resolve()),
  );
  signal.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(stop, 5000);
  let cursor = 0;
  async function worker() {
    while (!controller.signal.aborted && cursor < queue.length) {
      const photo = queue[cursor++];
      try {
        const blob = await thumbnail(photo, controller.signal);
        if (controller.signal.aborted || !blob?.type.startsWith('image/')) continue;
        const bitmap = await createImageBitmap(blob, {
          resizeWidth: size,
          resizeHeight: size,
          resizeQuality: 'medium',
        });
        try {
          if (controller.signal.aborted) return;
          ctx.clearRect(0, 0, size, size);
          ctx.drawImage(bitmap, 0, 0, size, size);
          results.set(photo.id, measure(ctx.getImageData(0, 0, size, size).data));
        } finally {
          bitmap.close();
        }
      } catch {
        // A missing preview must not prevent planning with the other photos.
      }
    }
  }
  try {
    await Promise.race([Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker)), stopped]);
    if (signal.aborted) results.clear();
    return results;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
    canvas.width = canvas.height = 0;
  }
}
