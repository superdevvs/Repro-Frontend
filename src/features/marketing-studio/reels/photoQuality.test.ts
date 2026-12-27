import { afterEach, describe, expect, it, vi } from 'vitest';
import type { V4Media } from '@/components/studio/v4/types';
import { apiClient } from '@/services/api';
import { inspectPhotos, similarPhotos } from './photoQuality';

vi.mock('@/services/api', () => ({ apiClient: { defaults: { baseURL: '/api' }, get: vi.fn() } }));

function photo(id: string, overrides: Partial<V4Media> = {}): V4Media {
  return { id, name: id, kind: 'image', fileId: 1, url: '', thumbnailUrl: '', ...overrides };
}

function checker(low: number, high: number, warm = 0) {
  const pixels = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < pixels.length / 4; i++) {
    const value = (Math.floor(i / 8) + Math.floor(i / 512)) % 2 ? high : low;
    pixels.set([value + warm, value, value - warm, 255], 4 * i);
  }
  return pixels;
}

const blob = new Blob(['image'], { type: 'image/jpeg' });
const get = vi.mocked(apiClient.get);
function setup(...frames: Uint8ClampedArray[]) {
  const close = vi.fn();
  const drawImage = vi.fn();
  const ctx = { drawImage, clearRect: vi.fn(), getImageData: () => ({ data: frames.shift() }) };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ close })),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, blob: async () => blob })),
  );
  get.mockResolvedValue({ data: blob });
  return { close, drawImage };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  apiClient.defaults.baseURL = '/api';
  get.mockReset();
});

describe('inspectPhotos', () => {
  it('ranks detailed, well-exposed photos and recognizes copies despite small exposure changes', async () => {
    const { close } = setup(
      checker(55, 185),
      checker(115, 125),
      checker(255, 255),
      checker(65, 195),
      checker(185, 55),
      checker(55, 185, 20),
    );
    const scores = await inspectPhotos(
      ['sharp', 'soft', 'bright', 'copy', 'different', 'warm'].map((id) => photo(id)),
      new AbortController().signal,
    );
    const sharp = scores.get('sharp')!;
    expect(sharp.score).toBeGreaterThan(scores.get('soft')!.score);
    expect(scores.get('soft')!.score).toBeGreaterThan(scores.get('bright')!.score);
    expect(sharp.score).toBeLessThanOrEqual(1);
    expect(sharp.brightness).toBeCloseTo(120 / 255);
    expect(scores.get('warm')!.warmth).toBeGreaterThan(0);
    expect(similarPhotos(sharp, scores.get('copy'))).toBe(true);
    expect(similarPhotos(sharp, scores.get('different'))).toBe(false);
    expect(similarPhotos(sharp, undefined)).toBe(false);
    expect(close).toHaveBeenCalledTimes(6);
  });

  it('uses only the local blob, local storage thumbnail or authenticated Studio previews', async () => {
    setup(...Array(4).fill(checker(50, 190)));
    const local = 'blob:' + location.origin + '/123';
    const results = await inspectPhotos(
      [
        photo('file', { fileId: 9, thumbnailUrl: 'https://elsewhere.example/file.jpg' }),
        photo('upload', { fileId: undefined, mediaRef: 'upload-id' }),
        photo('local', { thumbnailUrl: local }),
        photo('storage', { thumbnailUrl: '/storage/shoots/3/preview.jpg' }),
        photo('other', { fileId: undefined, thumbnailUrl: 'https://elsewhere.example/storage/shoots/x' }),
        photo('unknown', { fileId: undefined, thumbnailUrl: '/api/account' }),
        photo('original', { fileId: undefined, url: '/storage/shoots/full-size.jpg' }),
        photo('video', { kind: 'video' }),
        photo('local', { thumbnailUrl: local }),
      ],
      new AbortController().signal,
    );
    expect(get).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenCalledWith(
      '/studio/workspaces/sources/files/9/preview',
      expect.objectContaining({ params: { size: 'thumbnail' }, responseType: 'blob' }),
    );
    expect(get).toHaveBeenCalledWith(
      '/studio/workspaces/sources/uploads/preview',
      expect.objectContaining({ params: { mediaRef: 'upload-id' } }),
    );
    expect(vi.mocked(fetch).mock.calls.map(([url]) => String(url))).toEqual([
      local,
      location.origin + '/storage/shoots/3/preview.jpg',
    ]);
    expect([...results.keys()].sort()).toEqual(['file', 'local', 'storage', 'upload']);
  });

  it('does not send protected requests to cross-origin API hosts', async () => {
    setup();
    apiClient.defaults.baseURL = 'https://elsewhere.example/api';
    await inspectPhotos([photo('file')], new AbortController().signal);
    expect(get).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('skips missing images and keeps the remaining scores', async () => {
    setup(checker(55, 185));
    get.mockRejectedValueOnce(new Error('missing'));
    const scores = await inspectPhotos([photo('missing'), photo('ok')], new AbortController().signal);
    expect([...scores.keys()]).toEqual(['ok']);
  });

  it('does not fetch when decoding is unsupported or the request is already cancelled', async () => {
    setup();
    const controller = new AbortController();
    controller.abort();
    await inspectPhotos([photo('cancelled')], controller.signal);
    vi.stubGlobal('createImageBitmap', undefined);
    await inspectPhotos([photo('missing')], new AbortController().signal);
    expect(get).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('bounds concurrent requests and cancels work on timeout', async () => {
    vi.useFakeTimers();
    setup();
    get.mockImplementation(() => new Promise(() => {}));
    const task = inspectPhotos(
      Array.from({ length: 12 }, (_, i) => photo(String(i))),
      new AbortController().signal,
    );
    expect(get).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(5100);
    expect((await task).size).toBe(0);
    expect(get.mock.calls.every(([, config]) => config.signal.aborted)).toBe(true);
    expect(get).toHaveBeenCalledTimes(4);
  });

  it('closes late bitmaps after cancellation without updating the plan', async () => {
    const { close, drawImage } = setup();
    const controller = new AbortController();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        controller.abort();
        return { close };
      }),
    );
    const scores = await inspectPhotos([photo('a')], controller.signal);
    expect(scores.size).toBe(0);
    expect(close).toHaveBeenCalledTimes(1);
    expect(drawImage).not.toHaveBeenCalled();
  });
});
