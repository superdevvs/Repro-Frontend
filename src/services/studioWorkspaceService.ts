import { apiClient } from './api';
import { studioService, type SourceMedia, type StudioShootRef, type WorkflowId, type UploadProgressHandler } from './studioService';
import type { PhotoEditRecipe, PhotoEditTarget, V4Config, V4Feedback, V4Media, V4Segment, V4Workspace } from '@/components/studio/v4/types';

const base = '/studio/workspaces';
const path = (id: string) => `${base}/${encodeURIComponent(id)}`;
type WorkspaceCardFields = Pick<V4Workspace, 'id' | 'shootId' | 'parentWorkspaceId' | 'name' | 'presetId' | 'status' | 'progress' | 'updatedAt'>;
export type StudioWorkspaceSummary = WorkspaceCardFields & { mediaCount: number; thumbnailUrl?: string | null };
export const sourceMedia = (m: SourceMedia): V4Media => ({ id: `file:${m.id}`, fileId: m.id, shootId: m.shootId, name: m.filename, kind: m.mediaType === 'video' ? 'video' : m.mediaType === 'raw' ? 'raw' : 'image', url: m.previewUrl || m.thumbnailUrl || '', thumbnailUrl: m.thumbnailUrl || m.previewUrl || '' });
export const studioWorkspaceService = {
  async list(search?: string): Promise<StudioWorkspaceSummary[]> {
    const response = await apiClient.get<{ data: Array<StudioWorkspaceSummary | V4Workspace> }>(base, { params: { view: 'summary', search: search || undefined } });
    return response.data.data.map(workspace => 'mediaCount' in workspace ? workspace : {
      id: workspace.id, shootId: workspace.shootId, parentWorkspaceId: workspace.parentWorkspaceId,
      name: workspace.name, presetId: workspace.presetId, status: workspace.status,
      progress: workspace.progress, updatedAt: workspace.updatedAt, mediaCount: workspace.media.length,
      thumbnailUrl: workspace.outputs.find(output => output.kind === 'image')?.url || workspace.media[0]?.thumbnailUrl,
    });
  },
  async get(id: string): Promise<V4Workspace> { return (await apiClient.get(path(id))).data.data; },
  async create(input: { name: string; presetId: string; media: V4Media[]; config: V4Config }, requestId: string): Promise<V4Workspace> {
    return (await apiClient.post(base, { ...input, requestId })).data.data;
  },
  async update(id: string, input: { config?: V4Config; media?: V4Media[]; name?: string; version?: number }): Promise<V4Workspace> {
    return (await apiClient.patch(path(id), input)).data.data;
  },
  async run(id: string, action: 'prepare' | 'generate' | 'cancel', body?: Record<string, unknown>): Promise<V4Workspace> {
    return (await apiClient.post(`${path(id)}/${action}`, body)).data.data;
  },
  async revise(id: string, input: V4Feedback): Promise<V4Workspace> {
    return (await apiClient.post(`${path(id)}/revisions`, input)).data.data;
  },
  async upscale(id: string, mediaId: string, outputId: string): Promise<V4Workspace> {
    return (await apiClient.post(`${path(id)}/upscale`, { mediaId, outputId })).data.data;
  },
  async applyEdits(id: string, edits: PhotoEditRecipe, targets: PhotoEditTarget[]): Promise<V4Workspace> {
    return (await apiClient.post(`${path(id)}/edits`, { edits, targets })).data.data;
  },
  async previewEdits(id: string, edits: PhotoEditRecipe, target: PhotoEditTarget, signal: AbortSignal): Promise<Blob> {
    return (await apiClient.post(`${path(id)}/edit-preview`, { edits, ...target }, { responseType: 'blob', signal })).data;
  },
  async uploadPhotoLogo(id: string, file: File): Promise<{ id: string; url: string }> {
    const body = new FormData(); body.append('logo', file);
    return (await apiClient.post(`${path(id)}/photo-logo`, body, { headers: { 'Content-Type': 'multipart/form-data' } })).data.data;
  },
  async detect(id: string, mediaId: string): Promise<V4Segment[]> {
    return (await apiClient.post(`${path(id)}/segments`, { mediaId })).data.data;
  },
  async analyzeFurniture(id: string, mediaId: string): Promise<{ percentageMasked: number; previewUrl: string }> {
    return (await apiClient.post(`${path(id)}/furniture-analysis`, { mediaId })).data.data;
  },
};

/** Source endpoints apply client delivery visibility as well as shoot access. */
export const workspaceSources = {
  async resolveShoot(shootId: string): Promise<{ ok: boolean; record?: Record<string, unknown>; errorMessage?: string }> {
    const response = await apiClient.post(`${base}/sources/resolve`, { destination: 'command-center', recordType: 'shoot', recordId: shootId });
    return { ok: true, record: response.data.data?.record };
  },
  async searchShoots(query: string): Promise<StudioShootRef[]> {
    return (await apiClient.get(`${base}/sources/shoots`, { params: { q: query } })).data.data;
  },
  async getShootMedia(shootId: number, workflow: WorkflowId): Promise<SourceMedia[]> {
    return (await apiClient.get(`${base}/sources/shoots/${shootId}/media`, { params: { workflow } })).data.data;
  },
  async mergeHdr(fileIds: number[], signal: AbortSignal): Promise<V4Media> {
    type MergeStatus = { status: 'pending' | 'processing' | 'ready' | 'failed'; media: V4Media; error?: string };
    let result: MergeStatus = (await apiClient.post(`${base}/sources/hdr`, { fileIds }, { signal })).data.data;
    const deadline = Date.now() + 15 * 60_000;
    while (result.status === 'processing' && Date.now() < deadline) {
      await new Promise<void>((resolve, reject) => {
        const cancel = () => { window.clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
        const timer = window.setTimeout(() => { signal.removeEventListener('abort', cancel); resolve(); }, 2000);
        signal.addEventListener('abort', cancel, { once: true });
        if (signal.aborted) cancel();
      });
      result = (await apiClient.get(`${base}/sources/hdr`, { params: { fileIds }, signal })).data.data;
    }
    if (result.status !== 'ready') throw new Error(result.error || 'The HDR merge is not ready. Check the Studio worker and retry.');
    return result.media;
  },
  upload: (files: File[], workflow: WorkflowId, onProgress?: UploadProgressHandler) => studioService.upload(files, workflow, onProgress, `${base}/sources/uploads`),
};

export function studioError(error: unknown): string {
  const response = (error as { response?: { data?: { message?: string; error?: { message?: string }; errors?: Record<string, string[]> } } })?.response?.data;
  return response?.message || response?.error?.message || (error instanceof Error ? error.message : 'Something went wrong. Please try again.');
}
