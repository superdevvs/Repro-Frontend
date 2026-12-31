import { apiClient } from './api';
import { holidayDefaults, holidaySettings, holidaySummary, type HolidaySettings } from '@/lib/studioHoliday';

export const editLabels = {
  'green-grass': 'Green grass', 'virtual-staging': 'Virtual staging', twilight: 'Twilight',
  'golden-hour': 'Golden hour', 'extend-vertically': 'Extend vertically',
  'sky-replacement': 'Sky replacement', declutter: 'Declutter', holiday: 'Christmas weather',
} as const;

export type EditTool = keyof typeof editLabels;
export type RegionPoint = [number, number];
export type EditRegions = RegionPoint[][];
export type DetectedItem = { label: string; region: RegionPoint[]; approximate?: boolean };
type ItemDetection = { token: string; status: 'preparing' | 'ready'; items?: DetectedItem[] };
export type AreaTool = 'green-grass' | 'sky-replacement';
export type EditSettings = { room_type?: string; style?: string; sky?: string; ratio?: string; regions?: EditRegions; auto_mask?: string }
  & Partial<Pick<HolidaySettings, 'snow' | 'decorations' | 'santa' | 'video'>>;
export const stagingFurnitureStyles: Record<string, string> = { standard: 'Standard', modern: 'Modern', scandinavian: 'Scandinavian', industrial: 'Industrial', midcentury: 'Mid-century', luxury: 'Luxury', farmhouse: 'Farmhouse', coastal: 'Coastal' };
export function sameEditSettings(a: EditSettings, b: EditSettings) {
  return (Object.keys({ ...a, ...b }) as (keyof EditSettings)[]).every(key => JSON.stringify(a[key]) === JSON.stringify(b[key]));
}
export type EditSignal = 'lawn' | 'sky' | 'daylight' | 'emptyRoom' | 'clutter' | 'portraitSuitable';
export type EditScene = {
  scene: 'interior' | 'exterior' | 'unknown'; status: string;
  tools: EditTool[]; suggestions: EditTool[]; signals?: Partial<Record<EditSignal, boolean>>;
};
export type EditStyle = { value: string; label: string; description?: string };
export type ToolAllowance = {
  id: EditTool; label: string; order_label?: string; recipe_version?: string; styles?: EditStyle[]; enabled: boolean;
  availableUntil?: string;
  remaining: number; limit: number; unlimited?: boolean; shared_remaining?: number | null; included_remaining?: number; batch_limit?: number;
  resets_at: string | null; quota_exhausted?: boolean; reason?: string | null;
};

export function canStartEdit(tool?: ToolAllowance) {
  return Boolean(tool?.enabled && (tool.unlimited || tool.remaining > 0));
}

export function editAllowanceLabel(tool: ToolAllowance) {
  const shared = tool.shared_remaining;
  if (shared != null) return (tool.unlimited ? 'Unlimited edits, ' : '') + shared + ' shared credits remaining';
  return tool.unlimited ? 'Unlimited edits' : tool.remaining + ' of ' + tool.limit + ' remaining';
}
export type EditJob = {
  videoStatus?: 'queued' | 'processing' | 'completed' | 'failed' | null;
  id: number; shoot_file_id: number; source_version: number; source_signature?: string; parent_id: number | null;
  tool: EditTool; settings: EditSettings; lineage: EditTool[]; recipe_version?: string; source_scene?: EditScene['scene'] | null; needs_regions?: boolean;
  status: 'queued' | 'processing' | 'reconciling' | 'ready' | 'publishing' | 'published' | 'failed' | 'expired';
  phase?: string | null; width: number | null; height: number | null; expires_at?: string | null;
  created_at?: string | null; published_at?: string | null; undone_at?: string | null; error?: string | null;
  version_id?: string | null; can_undo: boolean; current_version: number; has_preview: boolean; has_download: boolean; has_original?: boolean;
};
export type EditSourceMode = 'review' | 'ordered' | 'raw' | 'delivered';
export type EditCatalog = {
  can_switch_mode?: boolean;
  billing?: { plan: 'free' } | null;
  scene: EditScene; tools: ToolAllowance[]; jobs: EditJob[];
  source: { kind: EditSourceMode; version: number; signature?: string; width?: number; height?: number };
  destination: 'gallery' | 'versions' | 'review' | 'edited';
};

type StartEdit = { tool: EditTool; settings: EditSettings; parent_id?: number; source_kind: EditSourceMode; source_version: number; source_signature?: string; idempotency_key: string; variation: boolean };
type Envelope<T> = { data: T };
export type BatchPhotoInput = { file_id: number; settings: EditSettings; source_kind: EditSourceMode; source_signature: string; source_version: number; idempotency_key: string; stack_file_ids?: number[] };
export type BatchPhotoReceipt = { file_id: number; job_id: number; status: EditJob['status'] };

export const lightboxAiEdits = {
  async startBatch(shootId: string | number, tool: EditTool, photos: BatchPhotoInput[]) {
    return (await apiClient.post<Envelope<BatchPhotoReceipt[]>>('/shoots/' + encodeURIComponent(shootId) + '/ai-edits/batch',
      { tool, photos }, { timeout: 45000 })).data.data;
  },
  async catalog(path: string, parentId: number | undefined, stack: number[], signal: AbortSignal, mode?: EditSourceMode) {
    const query = new URLSearchParams(stack.map(id => ['stack_file_ids[]', String(id)]));
    if (mode) query.set('source_kind', mode);
    if (parentId) query.set('parent_id', String(parentId));
    return (await apiClient.get<Envelope<EditCatalog>>(path, { params: query, signal, timeout: 15000 })).data.data;
  },
  async job(path: string, id: number, signal: AbortSignal) {
    return (await apiClient.get<Envelope<EditJob>>(path + '/' + id, { signal, timeout: 15000 })).data.data;
  },
  async start(path: string, payload: StartEdit, stack: number[]) {
    return (await apiClient.post<Envelope<EditJob>>(path, { ...payload, stack_file_ids: stack.length ? stack : undefined }, { timeout: 25000 })).data.data;
  },
  async correct(path: string, scene: 'interior' | 'exterior', signals: Partial<Record<EditSignal, boolean>>, parentId: number | undefined, stack: number[], signature?: string, mode?: EditSourceMode) {
    return (await apiClient.post<Envelope<EditCatalog>>(path + '/scene', { scene, signals, source_kind: mode, source_signature: signature, parent_id: parentId, stack_file_ids: stack.length ? stack : undefined })).data.data;
  },
  async update(path: string, job: EditJob, action: 'publish' | 'undo', confirmSize = false) {
    return (await apiClient.post<Envelope<EditJob>>(path + '/' + job.id + '/' + action, { expected_version: job.current_version, confirm_size: confirmSize })).data.data;
  },
  async video(path: string, id: number, signal?: AbortSignal) {
    return (await apiClient.get<Blob>(path + '/' + id + '/video', { signal, responseType: 'blob', timeout: 90000 })).data;
  },
  async image(path: string, id: number, kind: 'preview' | 'original' | 'thumbnail' | 'download', signal?: AbortSignal) {
    return (await apiClient.get<Blob>(path + '/' + id + '/' + kind, { signal, responseType: 'blob', timeout: 60000 })).data;
  },
  async selectionSource(path: string, signature: string | undefined, stack: number[], signal: AbortSignal, mode?: EditSourceMode): Promise<Blob | null> {
    const params = new URLSearchParams(stack.map(id => ['stack_file_ids[]', String(id)]));
    if (mode) params.set('source_kind', mode);
    if (signature) params.set('source_signature', signature);
    const response = await apiClient.get<Blob>(path + '/selection-source', { params, signal, responseType: 'blob', timeout: 30000 });
    return response.status === 202 ? null : response.data;
  },
  async startMask(path: string, tool: AreaTool, signature: string, parentId: number | undefined, stack: number[], signal: AbortSignal, mode?: EditSourceMode) {
    const result = await apiClient.post<Envelope<{ token: string }>>(path + '/selection-mask', {
      tool, source_kind: mode, source_signature: signature, parent_id: parentId, stack_file_ids: stack.length ? stack : undefined,
    }, { signal, timeout: 20000 });
    return result.data.data.token;
  },
  async declutterItems(path: string, signature: string, parentId: number | undefined, stack: number[], signal: AbortSignal, token?: string, mode?: EditSourceMode) {
    const source = { tool: 'declutter', source_kind: mode, source_signature: signature, parent_id: parentId, stack_file_ids: stack.length ? stack : undefined };
    const endpoint = path + '/selection-mask';
    const result = token
      ? await apiClient.get<Envelope<ItemDetection>>(endpoint, { params: { ...source, mask_token: token }, signal, timeout: 20000 })
      : await apiClient.post<Envelope<ItemDetection>>(endpoint, source, { signal, timeout: 20000 });
    return result.data.data;
  },
  async mask(path: string, tool: AreaTool, signature: string, parentId: number | undefined, stack: number[], token: string, signal: AbortSignal, mode?: EditSourceMode) {
    const params = new URLSearchParams(stack.map(id => ['stack_file_ids[]', String(id)]));
    if (mode) params.set('source_kind', mode);
    params.set('tool', tool); params.set('source_signature', signature); params.set('mask_token', token);
    if (parentId) params.set('parent_id', String(parentId));
    const result = await apiClient.get<Blob>(path + '/selection-mask', { params, signal, responseType: 'blob', timeout: 20000 });
    return result.status === 202 ? null : result.data;
  },
};

export function defaultSettings(tool: EditTool): EditSettings {
  if (tool === 'holiday') return { ...holidayDefaults };
  if (tool === 'virtual-staging') return { room_type: 'living', style: 'modern' };
  if (tool === 'extend-vertically') return { ratio: '4:5' };
  if (tool === 'sky-replacement') return { sky: 'CLEAR' };
  return {};
}

export function editStyleLabel(tool: ToolAllowance | undefined, settings: EditSettings) {
  if (tool?.id === 'holiday' || (!tool && settings.snow)) return holidaySummary(holidaySettings(settings));
  const value = tool?.id === 'sky-replacement' ? settings.sky : settings.style;
  if (!value) return tool?.styles?.[0]?.label;
  return tool?.styles?.find(style => style.value === value)?.label ?? (tool?.id === 'virtual-staging' ? stagingFurnitureStyles[value] : undefined);
}

export function sceneWorking(scene?: EditScene) {
  return ['pending', 'queued', 'classifying', 'processing', 'detecting'].includes(scene?.status ?? '');
}

export function editWorking(job?: Pick<EditJob, 'status'>) {
  return Boolean(job && ['queued', 'processing', 'reconciling', 'publishing'].includes(job.status));
}

export function currentRecipe(job: EditJob, tool: ToolAllowance | undefined, scene: EditScene) {
  if (!tool || (tool.recipe_version && tool.recipe_version !== job.recipe_version)) return false;
  if (job.tool !== 'golden-hour' || scene.scene === 'unknown') return true;
  return job.source_scene ? job.source_scene === scene.scene : !tool.recipe_version && scene.status !== 'manual';
}
