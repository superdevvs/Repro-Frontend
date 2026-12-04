import { apiClient } from '@/services/api';
import type { VideoCatalog, VideoTimeline } from './types';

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
};
