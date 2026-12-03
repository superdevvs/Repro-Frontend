import { apiClient } from './api';

export type EnhancementJob = {
  id: number;
  shoot_file_id?: number;
  status: 'pending' | 'processing' | 'ready' | 'applying' | 'applied' | 'failed';
  phase?: 'queued' | 'merging' | 'enhancing';
  error: string | null;
  can_retry?: boolean;
  version_id: string | null;
};

export type EnhancementState = {
  billing?: { plan: 'free' } | null;
  kind: 'photo' | 'video';
  enabled: boolean;
  pro: boolean;
  remaining: number | null;
  limit: number | null;
  max_duration_seconds?: number;
  can_apply: boolean;
  destination: 'private' | 'version';
  job: EnhancementJob | null;
};

type StateResponse = { data: EnhancementState };

export const mediaEnhancement = {
  async status(path: string, signal: AbortSignal) {
    const response = await apiClient.get<StateResponse>(path, { signal, timeout: 15000 });
    return response.data.data;
  },
  async start(path: string, stackFileIds?: number[]) {
    const payload = stackFileIds?.length ? { stack_file_ids: stackFileIds } : undefined;
    return (await apiClient.post<StateResponse>(path, payload)).data.data;
  },
  async apply(path: string, jobId: number) {
    return (await apiClient.post<StateResponse>(path + '/apply', { job_id: jobId })).data.data;
  },
  async file(path: string, jobId: number, kind: 'preview' | 'download', signal?: AbortSignal) {
    return (await apiClient.get<Blob>(path + '/' + kind, { signal, params: { job_id: jobId }, responseType: 'blob' })).data;
  },
};
