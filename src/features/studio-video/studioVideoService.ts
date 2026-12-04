import { apiClient } from '@/services/api';
import type { PhotoScene, VideoCatalog, VideoPrice, VideoTimeline } from './types';

const workspacePath = (id: string) => `/studio/workspaces/${encodeURIComponent(id)}`;

export const studioVideoService = {
  async catalog(): Promise<VideoCatalog> {
    const { data } = await apiClient.get('/studio/videos/catalog');
    return data.data as VideoCatalog;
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
};
