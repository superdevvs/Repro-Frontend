import { apiClient } from '@/services/api';
import { studio, type Asset, type Listing } from '../social/studioApi';
import type { StudioMediaItem } from './types';

export type MediaShoot = Omit<Listing, 'assets'> & {
  shootId: number;
  deliveredAt?: string;
  photographer?: string;
  client?: string;
  assets: (Asset & { thumbnail?: string; preview?: string })[];
};
export interface MediaFilters {
  q?: string;
  client?: string;
  photographer?: string;
  sort?: 'new' | 'old' | 'address';
  month?: string;
  page?: number;
  shoots?: number[];
}

export async function mediaShoots(params: MediaFilters, signal?: AbortSignal) {
  const result = await apiClient.get<{ listings: MediaShoot[]; hasMore: boolean }>('/marketing-studio/media', {
    signal,
    params,
  });
  return result.data;
}

export function shootPhotos(shoot: MediaShoot): StudioMediaItem[] {
  return shoot.assets.filter(a => !!a.fileId && a.mime.startsWith('image/')).map(asset => ({
    id: asset.id, name: asset.name, mime: asset.mime, listingId: shoot.id, fileId: asset.fileId,
    address: shoot.address, city: shoot.city, state: shoot.state, zip: shoot.zip, shootId: shoot.shootId,
    url: asset.preview || asset.thumbnail || '',
    thumbnail: asset.thumbnail || asset.preview || '',
  }));
}

// Avoid firing a request per photo simultaneously on large book and video selections.
async function inBatches<T, R>(items: T[], load: (item: T) => Promise<R>) {
  const output: R[] = [];
  for (let i = 0; i < items.length; i += 4) {
    output.push(...await Promise.all(items.slice(i, i + 4).map(load)));
  }
  return output;
}

export async function studioMediaFiles(items: StudioMediaItem[], signal?: AbortSignal): Promise<File[]> {
  return inBatches(items, async item => {
    if (item.file) return item.file;
    const blob = await studio.asset(item.id, signal);
    if (!blob.type.startsWith('image/')) throw new Error('Choose an available listing photo.');
    return new File([blob], item.name, { type: blob.type });
  });
}

type StoredRef = { id: string; shootId?: number };
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const maxPicks = 200;
export function savedRefs(key: string): StoredRef[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.filter(ref => ref && typeof ref.id === 'string' &&
      (ref.shootId ? Number.isSafeInteger(ref.shootId) && ref.shootId > 0 && /^f[\w-]{43}$/.test(ref.id) : uuid.test(ref.id))).slice(0, maxPicks);
  } catch { return []; }
}

export function persistMedia(key: string, items: StudioMediaItem[]) {
  try {
    if (items.length) localStorage.setItem(key, JSON.stringify(items.map(({ id, shootId }) => ({ id, shootId }))));
    else localStorage.removeItem(key);
    return true;
  } catch { return false; }
}

export async function resolvePhotos(
  items: StudioMediaItem[], objectUrl: (photo: Blob) => string, signal: AbortSignal,
) {
  return inBatches(items, async item => {
    if (item.url && item.thumbnail) return item;
    const blob = await studio.asset(item.id, signal);
    if (signal.aborted || !blob.type.startsWith('image/')) throw new Error('Photo unavailable');
    const url = objectUrl(blob);
    return { ...item, thumbnail: url, url };
  });
}

export async function restoreMedia(
  refs: StoredRef[], objectUrl: (photo: Blob) => string, signal: AbortSignal,
): Promise<StudioMediaItem[]> {
  const shoots = [...new Set(refs.flatMap(ref => ref.shootId ? [ref.shootId] : []))];
  const approved = new Map<string, StudioMediaItem>();
  for (let i = 0; i < shoots.length; i += 10) {
    const { listings } = await mediaShoots({ shoots: shoots.slice(i, i + 10) }, signal);
    for (const photo of listings.flatMap(shootPhotos)) approved.set(photo.id, photo);
  }
  const selected = await inBatches(refs, async ref => {
    if (ref.shootId) {
      const photo = approved.get(ref.id);
      return photo?.shootId === ref.shootId ? photo : null;
    }
    try {
      const blob = await studio.asset(ref.id, signal);
      if (signal.aborted || !blob.type.startsWith('image/')) return null;
      const name = 'Upload-' + ref.id.slice(0, 8) + '.' + blob.type.slice(6);
      const file = new File([blob], name, { type: blob.type });
      const url = objectUrl(file);
      return { id: ref.id, name, mime: file.type, file, url, thumbnail: url };
    } catch { return null; }
  });
  return resolvePhotos(selected.filter((item): item is StudioMediaItem => !!item), objectUrl, signal);
}