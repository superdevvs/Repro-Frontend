import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/services/api';
import { studioVideoService } from './studioVideoService';

vi.mock('@/services/api', () => ({ apiClient: { get: vi.fn() } }));

describe('private Reel playback', () => {
  const hash = 'a'.repeat(64);
  const signal = new AbortController().signal;
  const load = () => studioVideoService.reelPreview(1003, hash, signal);
  const get = vi.mocked(apiClient.get);
  const movie = {
    data: new Uint8Array([0, 0, 0, 20, 102, 116, 121, 112]).buffer,
    headers: { 'content-type': 'video/mp4', 'content-length': '8' },
    status: 200,
  };

  beforeEach(() => { get.mockReset(); });

  it('downloads a complete buffer using the authenticated client and returns a playable blob', async () => {
    get.mockResolvedValueOnce(movie);
    const video = await load();
    expect(get).toHaveBeenCalledWith('/studio/videos/reel-previews/1003/' + hash, {
      responseType: 'arraybuffer', signal,
    });
    expect(video).toBeInstanceOf(Blob);
    expect(video.size).toBe(8);
    expect(video.type).toBe('video/mp4');
  });

  it.each([
    { 'content-type': 'video/mp4' },
    { 'content-type': 'VIDEO/MP4; charset=binary', 'content-length': '6', 'content-encoding': 'gzip' },
  ])('allows a complete film without a decoded length', async (headers) => {
    get.mockResolvedValueOnce({ ...movie, headers });
    await expect(load()).resolves.toMatchObject({ size: 8, type: 'video/mp4' });
  });

  it.each([
    { ...movie, status: 206 },
    { ...movie, data: movie.data.slice(0, 4) },
    { ...movie, data: new ArrayBuffer(0), headers: { 'content-type': 'video/mp4' } },
    { ...movie, headers: { 'content-type': 'text/html' } },
  ])('rejects incomplete and non-video responses', async (response) => {
    get.mockResolvedValueOnce(response);
    await expect(load()).rejects.toThrow('Demo film unavailable');
  });

  it('does not retry an aborted or unauthorized request', async () => {
    const denied = new Error('Unauthorized');
    get.mockRejectedValueOnce(denied);
    await expect(load()).rejects.toBe(denied);
    expect(get).toHaveBeenCalledTimes(1);
  });
});
