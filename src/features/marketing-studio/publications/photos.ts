import { useEffect, useRef, useState } from 'react';
import { studio } from '../social/studioApi';
import type { Publication } from './publication';
import type { Dimension } from './layout';

export type Preview = Dimension & { url: string };
export type Sources = Record<string, Preview | null>;

export async function openOriginal(id: string, signal: AbortSignal) {
  const blob = await studio.asset(id, signal);
  signal.throwIfAborted();
  if (!/^image\/(png|jpeg|webp)$/.test(blob.type.split(';')[0]))
    throw Error('Select a JPG, PNG or WebP photo.');
  const decoded = await createImageBitmap(blob);
  if (signal.aborted) {
    decoded.close();
    signal.throwIfAborted();
  }
  return decoded;
}

async function preview(id: string, signal: AbortSignal): Promise<Preview> {
  const bitmap = await openOriginal(id, signal);
  try {
    const { width, height } = bitmap,
      scale = Math.min(1, 1152 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext('2d');
    if (!context) throw Error('Photo preview unavailable.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) throw Error('Unable to read photo.');
    signal.throwIfAborted();
    return { width, height, url: URL.createObjectURL(blob) };
  } finally {
    bitmap.close();
  }
}

// Load only placed photos and the visible window of the library. Originals may be 60 MP.
export function usePreviews(d: Publication, visible: string[], check: () => AbortSignal) {
  const owned = useRef<Sources>({});
  const [sources, setSources] = useState<Sources>({});
  const [retry, reload] = useState(0);
  const ids = JSON.stringify([
    ...new Set([...d.sections.flatMap((s) => s.photos.map((p) => p.assetId)), ...visible]),
  ]);
  useEffect(
    () => () => {
      Object.values(owned.current).forEach((v) => v && URL.revokeObjectURL(v.url));
      owned.current = {};
    },
    [],
  );
  useEffect(() => {
    const task = new AbortController();
    const needed: string[] = JSON.parse(ids);
    const result = owned.current;
    for (const id of Object.keys(result)) {
      if (!needed.includes(id)) {
        if (result[id]) URL.revokeObjectURL(result[id].url);
        delete result[id];
      }
    }
    setSources({ ...result });
    async function load() {
      while (needed.length && !task.signal.aborted) {
        const id = needed.shift()!;
        if (Object.hasOwn(result, id)) continue;
        let value: Preview | null = null;
        try {
          check();
          value = await preview(id, task.signal);
          check();
        } catch {
          if (value) URL.revokeObjectURL(value.url);
          value = null;
        }
        if (task.signal.aborted) {
          if (value) URL.revokeObjectURL(value.url);
          return;
        }
        result[id] = value;
        setSources({ ...result });
      }
    }
    void load();
    void load();
    return () => task.abort();
  }, [ids, retry, check]);
  return {
    sources,
    retry: () => {
      Object.keys(owned.current).forEach((id) => {
        if (owned.current[id] === null) delete owned.current[id];
      });
      reload((n) => n + 1);
    },
  };
}
