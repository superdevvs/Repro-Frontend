import type { Layer } from '../layers';
import type { Proposal } from '../studioProject';
export interface SocialMedia {
  id: string;
  url: string;
  kind: 'image' | 'video';
  name: string;
  duration?: number;
  poster?: string;
}

export type SocialFormat = 'image' | 'carousel' | 'story' | 'reel' | 'custom';
export type SocialTemplate = 'editorial' | 'classic' | 'minimal' | 'blank';
export interface SceneCopy {
  headline?: string;
  subtitle?: string;
  eyebrow?: string;
  caption?: string;
}
export interface SocialScene extends Required<SceneCopy> {
  layers?: Layer[];
  id: string;
  media?: SocialMedia;
  /** Seconds */
  duration: number;
  trim?: number;
  motion?: 'zoom' | 'out' | 'still' | 'pan';
  transition?: 'dissolve' | 'cut';
  /** Fraction of available crop on each axis */
  x?: number;
  y?: number;
  zoom?: number;
  shade?: number;
  titleScale?: number;
  align?: 'left' | 'center' | 'right';
  color?: string;
  background?: string;
  template?: SocialTemplate;
  font?: 'serif' | 'sans' | 'italic';
  alt?: string;
}
export interface SocialDesign {
  pendingEdits?: string[];
  format: SocialFormat;
  width: number;
  height: number;
  template: SocialTemplate;
  scenes: SocialScene[];
  /** Zero-based scene index for cover export. */
  cover: number;
  /** Suggested copy for post review, separate from the captions printed on each scene. */
  postCaption?: string;
  soundtrack?: 'none' | 'piano' | 'pulse';
  volume?: number;
  muteClips?: boolean;
}
export interface EditorProps {
  design: SocialDesign;
  title: string;
  media?: SocialMedia[];
  onChange: (design: SocialDesign) => void;
  onUpload: (file: File) => Promise<SocialMedia>;
  isSessionCurrent?: () => boolean;
  onBack: () => void;
  onSave: (mode?: 'save' | 'draft') => void;
  generate?: (brief: string, context: Record<string, unknown>) => Promise<Proposal>;
  onReview: () => void;
  onTitleChange?: (title: string) => void;
  saving?: boolean;
  savedVersion?: number;
  unavailable?: boolean;
  status?: string;
  loadMore?: () => void;
  loadingMore?: boolean;
  remaining?: number;
}
export interface RenderOptions {
  index?: number;
  type?: 'image/png' | 'image/jpeg' | 'video/mp4';
  /** Completion fraction between 0 and 1. */
  onProgress?: (value: number) => void;
  signal?: AbortSignal;
}

export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
export const newId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
export const isVertical = (format: SocialFormat) => format === 'story' || format === 'reel';
export const isVideoDesign = (design: SocialDesign) =>
  design.format === 'reel' ||
  (design.format === 'story' &&
    (design.scenes.length > 1 || design.scenes.some((s) => s.media?.kind === 'video')));
export const totalDuration = (design: SocialDesign) => design.scenes.reduce((sum, s) => sum + s.duration, 0);

export function createScene(media?: SocialMedia, text: SceneCopy = {}): SocialScene {
  return {
    id: newId(),
    media,
    headline: text.headline ?? '',
    subtitle: text.subtitle ?? '',
    eyebrow: text.eyebrow ?? '',
    caption: text.caption ?? '',
    duration: media?.kind === 'video' && media.duration ? Math.min(15, media.duration) : 3,
  };
}

export function createDesign(
  format: SocialFormat,
  media: SocialMedia[] = [],
  text: SceneCopy = {},
): SocialDesign {
  const sources: Array<SocialMedia | undefined> = media.length ? media : [undefined];
  const video = media.some((m) => m.kind === 'video');
  if (video && !isVertical(format)) format = 'reel';
  else if (sources.length > 1 && !isVertical(format)) format = 'carousel';
  return {
    format,
    width: 1080,
    height: isVertical(format) ? 1920 : format === 'carousel' ? 1350 : 1080,
    template: !media.length && !text.headline ? 'blank' : isVertical(format) ? 'classic' : 'editorial',
    cover: 0,
    scenes: sources.map((m, i) => createScene(m, i ? { eyebrow: text.eyebrow } : text)),
  };
}

export function moveScene(design: SocialDesign, from: number, to: number) {
  const scenes = [...design.scenes];
  const cover = scenes[design.cover];
  if (!scenes[from] || !scenes[to] || from === to) return design;
  const [moved] = scenes.splice(from, 1);
  scenes.splice(to, 0, moved);
  return { ...design, scenes, cover: Math.max(0, scenes.indexOf(cover)) };
}
