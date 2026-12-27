import { apiClient } from '@/services/api';
import type { V4Workspace } from '@/components/studio/v4/types';
import type { PhotoScene, VideoCatalog, VideoPrice, VideoTimeline } from './types';

const workspacePath = (id: string) => `/studio/workspaces/${encodeURIComponent(id)}`;

export interface VideoAudioAsset {
  id: string;
  name: string;
  durationSeconds: number;
}

export const studioVideoService = {
  async setVideoNotification(
    workspaceId: string,
    preference: {
      enabled: boolean;
      operationId: string;
      version: number;
      template: number;
      listing?: string;
      project?: string;
      film?: string;
    },
  ): Promise<V4Workspace> {
    const { data } = await apiClient.put<{ data: V4Workspace }>(
      workspacePath(workspaceId) + '/video-notification',
      preference,
    );
    return data.data;
  },

  async catalog(): Promise<VideoCatalog> {
    const { data } = await apiClient.get('/studio/videos/catalog');
    return data.data as VideoCatalog;
  },

  async reelFloorplans(shootId: number, signal: AbortSignal): Promise<{fileId: number; name: string}[]> {
    const { data } = await apiClient.get('/studio/videos/reel-floorplans/' + shootId, { signal });
    return data.data;
  },

  async reelDiagram(shootId: number, fileId: number, signal: AbortSignal): Promise<Blob> {
    const { data } = await apiClient.get<Blob>(`/studio/videos/reel-floorplans/${shootId}/${fileId}`, {
      responseType: 'blob', signal,
    });
    if (!data.size || data.type !== 'image/png') throw Error('Could not load a simplified floor plan.');
    return data;
  },

  async reelPreview(templateId: number, hash: string, signal: AbortSignal): Promise<Blob> {
    // Large XHR blob downloads can fail in embedded Chromium before decoding.
    // Keep the authenticated request, then create the player blob from the complete buffer.
    const { data, headers, status } = await apiClient.get<ArrayBuffer>(
      `/studio/videos/reel-previews/${templateId}/${hash}`,
      { responseType: 'arraybuffer', signal },
    );
    const type = String(headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    const length = headers['content-length'];
    const encoded = headers['content-encoding'];
    if (
      status !== 200 || type !== 'video/mp4' || !data?.byteLength ||
      ((!encoded || encoded === 'identity') && length != null && Number(length) !== data.byteLength)
    ) throw Error('Demo film unavailable.');
    return new Blob([data], { type });
  },

  /** Server-side preflight; returns the normalised timeline or throws a 422 with field errors. */
  async validateTimeline(timeline: Omit<VideoTimeline, 'version'>, mediaIds: string[]): Promise<VideoTimeline> {
    const { data } = await apiClient.post('/studio/videos/timeline/validate', { timeline, mediaIds });
    return data.data as VideoTimeline;
  },

  /** What Create video costs for the saved timeline (clients pay through Listing Studio). */
  async price(workspaceId: string): Promise<VideoPrice> {
    const { data } = await apiClient.get(`${workspacePath(workspaceId)}/video-price`);
    return data.data as VideoPrice;
  },

  /** Stripe checkout for a video waiting for card payment; returns the page to open. */
  async checkout(workspaceId: string): Promise<string | null> {
    const { data } = await apiClient.post(`${workspacePath(workspaceId)}/video-checkout`, null, { headers: { 'Idempotency-Key': crypto.randomUUID() } });
    return (data.data?.url as string | null) ?? null;
  },

  /** What each photo shows (classified once per photo on the server). */
  async scenes(workspaceId: string): Promise<Record<string, PhotoScene>> {
    const { data } = await apiClient.post(`${workspacePath(workspaceId)}/video-scenes`);
    return (data.data?.scenes ?? {}) as Record<string, PhotoScene>;
  },

  async audioLibrary(workspaceId: string): Promise<{ assets: VideoAudioAsset[]; version: number }> {
    const { data } = await apiClient.get(`${workspacePath(workspaceId)}/audio`);
    return { assets: data.data, version: data.workspaceVersion };
  },

  async uploadAudio(workspaceId: string, file: File, version: number): Promise<VideoAudioAsset> {
    const body = new FormData();
    body.set('audio', file);
    body.set('version', String(version));
    const { data } = await apiClient.post(`${workspacePath(workspaceId)}/audio`, body, { headers: { 'Content-Type': 'multipart/form-data' } });
    return data.data as VideoAudioAsset;
  },

  async audioPreview(workspaceId: string, source: { uploadId?: string | null; trackId?: string | null }, signal: AbortSignal): Promise<Blob> {
    const path = source.uploadId ? `${workspacePath(workspaceId)}/audio/${encodeURIComponent(source.uploadId)}`
      : `/studio/videos/music/${encodeURIComponent(source.trackId ?? '')}/preview`;
    const { data } = await apiClient.get<Blob>(path, { responseType: 'blob', signal });
    return data;
  },
};
