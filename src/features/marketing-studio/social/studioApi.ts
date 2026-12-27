import { apiClient } from '@/services/api';
import type { StudioMediaItem } from '../media';
import type { SceneCopy, SocialDesign, SocialFormat } from './editorModel';
export const root = '/marketing-studio/social';
const prefix = '/social-studio';
export type Asset = { fileId?: number; id: string; mime: string; name: string };
export type Listing = {
  shootId?: number;
  id: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  assetCount: number;
  coverId: string;
  assets: Asset[];
};
export type TemplateLike = { count: number; liked: boolean };
export type Channel = { code: string; name: string; manual: boolean; direct: boolean };
export type Connection = {
  id: string;
  channel: string;
  label: string;
  formats: SocialFormat[];
  disconnectPending?: boolean;
};
export type LinkState = { configured: boolean; channels: string[]; accounts: Connection[] };
export type AutoCopy = SceneCopy & { automated: true };
export type Changes = {
  title: string;
  format: SocialFormat;
  listingId: string | null;
  assetIds: string[];
  document: SocialDesign | AutoCopy;
};
export type Saved = Changes & { id: string; version: number; updatedAt: string };
export type Rule = {
  enabled: boolean;
  format: SocialFormat;
  document: { eyebrow: string; caption: string };
  timezone: string;
  expiresAt: string;
  lastCheckedAt?: string;
};
export type Destination = {
  channel: string;
  mode: 'manual' | 'direct';
  connectionId?: string;
  assetIds: string[];
  caption: string;
  altText: string;
  options?: Record<string, string>;
};
export type Post = Destination & {
  id: string;
  title: string;
  format: SocialFormat;
  designId: string;
  version: number;
  status: string;
  scheduledAt: string;
  timezone: string;
  error?: string;
  receiptId?: string;
  receiptUrl?: string;
};
export type Intent = {
  designId: string;
  version: number;
  approved: true;
  rightsConfirmed: true;
  scheduledAt: string;
  timezone: string;
  destinations: Destination[];
};
export const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const get = async <T>(path: string, signal?: AbortSignal) =>
  (await apiClient.get<{ data: T }>(prefix + path, { signal })).data.data;
const post = async <T>(path: string, body: unknown = {}, key?: string, signal?: AbortSignal) =>
  (
    await apiClient.post<{ data: T }>(prefix + path, body, {
      signal,
      headers: key ? { 'Idempotency-Key': key } : undefined,
    })
  ).data.data;
const put = async <T>(path: string, body: unknown) =>
  (await apiClient.put<{ data: T }>(prefix + path, body)).data.data;
const safeId = (id: string) => encodeURIComponent(id);
export const studio = {
  likes: (signal?: AbortSignal) => get<Record<string, TemplateLike>>('/likes', signal),
  setLike: async (id: string, liked: boolean, signal?: AbortSignal) =>
    (await apiClient.put<{ data: TemplateLike }>(prefix + '/likes/' + safeId(id), { liked }, { signal })).data.data,
  listing: (id: string) => get<Listing>('/listings/' + safeId(id)),
  listings: (q = '', page = 1, signal?: AbortSignal) =>
    get<{ listings: Listing[]; hasMore: boolean }>(
      '/listings?q=' + encodeURIComponent(q) + '&page=' + page,
      signal,
    ),
  designs: (page = 1) => get<(Saved & { isDraft?: boolean })[]>('/designs?page=' + page),
  load: (id: string) => get<Saved>('/designs/' + safeId(id)),
  create: (d: Changes) => post<Saved>('/designs', d),
  save: (id: string, d: Changes, version: number) =>
    put<Saved>('/designs/' + safeId(id), { ...d, version }),
  channels: (signal?: AbortSignal) => get<Channel[]>('/channels', signal),
  connections: (signal?: AbortSignal) => get<LinkState>('/accounts', signal),
  link: (channel: string, signal?: AbortSignal) =>
    post<{ url: string }>('/accounts/link', { channel }, undefined, signal),
  refresh: (signal?: AbortSignal) => post<LinkState>('/accounts/refresh', {}, undefined, signal),
  disconnect: (id: string, signal?: AbortSignal) =>
    post<LinkState>('/accounts/' + safeId(id) + '/disconnect', {}, undefined, signal),
  posts: (page = 1, signal?: AbortSignal) => get<Post[]>('/posts?page=' + page, signal),
  receipts: (key: string, signal?: AbortSignal) => get<Post[]>('/approvals/' + safeId(key), signal),
  schedule: (intent: Intent, key: string, signal?: AbortSignal) =>
    post<Post[]>('/posts', intent, key, signal),
  cancel: (id: string) => post<Post>('/posts/' + safeId(id) + '/cancel'),
  complete: (id: string) => post<Post>('/posts/' + safeId(id) + '/complete', { completed: true }),
  rule: () => get<Rule | null>('/automation'),
  setRule: (r: Rule) => put<Rule>('/automation', r),
  asset: async (id: string, signal?: AbortSignal) =>
    (await apiClient.get<Blob>(prefix + '/assets/' + safeId(id), { responseType: 'blob', signal })).data,
  upload: async (file: File, signal?: AbortSignal) => {
    const data = new FormData();
    data.append('file', file);
    return (
      await apiClient.post<{ data: Asset }>(prefix + '/assets', data, {
        signal,
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    ).data.data;
  },
};
export function describeError(e: unknown) {
  const err = e as {
    response?: { status: number; data?: { message?: string; errors?: Record<string, string[]> } };
  };
  if (err.response?.status === 409)
    return (
      err.response.data?.message ||
      'This request conflicts with a previous change. Refresh before trying again.'
    );
  if (err.response?.status === 403) return 'This account no longer has access to this content.';
  if (err.response?.status === 422)
    return (
      Object.values(err.response.data?.errors ?? {})[0]?.[0] ||
      err.response.data?.message ||
      'Check your selections and try again.'
    );
  return err.response
    ? 'The request could not be completed. Check your connection and try again.'
    : e instanceof Error
      ? e.message
      : 'Please try again.';
}
// Social designs belong to a single shoot and may include private uploads.
// Validate the complete selection before fetching files or changing a draft.
export function designListing(items: StudioMediaItem[], current: string | null = null) {
  let listing = current;
  for (const item of items) {
    if (!item.listingId) {
      if (item.fileId || item.shootId) throw Error('Reselect this listing photo from your shoots.');
      continue;
    }
    if (listing && item.listingId !== listing)
      throw Error('Choose photos from one shoot per design. You can also include your uploads.');
    listing = item.listingId;
  }
  return listing;
}
export function packDesign(title: string, d: SocialDesign, listingId: string | null): Changes {
  const scenes = d.scenes.map((s) => ({
    ...s,
    media: s.media
      ? { id: s.media.id, kind: s.media.kind, name: s.media.name, duration: s.media.duration, url: '' }
      : undefined,
  }));
  return {
    title: title.trim() || 'Untitled design',
    format: d.format,
    listingId,
    assetIds: [...new Set(scenes.flatMap((s) => (s.media ? [s.media.id] : [])))],
    document: { ...d, scenes },
  };
}
export const localInput = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export function scheduleDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || localInput(date) !== value)
    throw Error('Choose a valid time in your current time zone.');
  if (date.getTime() <= Date.now()) throw Error('Choose a time in the future.');
  return date.toISOString();
}
export function weekDates(date: Date) {
  const start = new Date(date);
  start.setHours(12, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}
export const description: Record<string, string> = {
  instagram: 'Feed, carousels, Reels and Stories',
  facebook: 'Page posts, Reels and Stories',
  linkedin: 'Personal profile or company page',
  youtube: 'Videos and Shorts',
  tiktok: 'Vertical video and photos',
  threads: 'Text, photos and video',
  x: 'Posts, photos and video',
  pinterest: 'Image and video Pins',
  google_business: 'Local updates and offers',
  bluesky: 'Posts with photos or video',
  snapchat: 'Stories and Spotlight',
  whatsapp: 'Status or share a file',
  nextdoor: 'Neighborhood posts',
  reddit: 'Community posts',
  mastodon: 'Text and media',
  telegram: 'Channel posts',
};
export const names: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  threads: 'Threads',
  x: 'X',
  pinterest: 'Pinterest',
  google_business: 'Google Business Profile',
  bluesky: 'Bluesky',
  snapchat: 'Snapchat',
  whatsapp: 'WhatsApp',
  nextdoor: 'Nextdoor',
  reddit: 'Reddit',
  mastodon: 'Mastodon',
  telegram: 'Telegram',
};
const status: Record<string, string> = {
  scheduled: 'Scheduled',
  dispatching: 'Sending',
  processing: 'Processing',
  published: 'Published',
  manual_ready: 'Ready to share',
  manual_completed: 'Shared manually',
  cancelled: 'Canceled',
  needs_attention: 'Action needed',
  unknown: 'Check before retrying',
  failed: 'Failed',
};
export function isTikTokDraft(post: Post) {
  return (
    post.channel === 'tiktok' &&
    post.mode === 'direct' &&
    post.status === 'manual_ready' &&
    !!post.receiptId
  );
}
export function postStatus(post: Post) {
  if (isTikTokDraft(post)) return 'Draft sent to inbox';
  return status[post.status] || post.status;
}
export function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
