import type { Layer } from '../layers';
import type { StudioMediaItem } from '../media';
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
  /** Only local template asset keys are resolved. User photos always use private media IDs. */
  art?: {
    /** Label, headline and details stay attached to their original layers as the stack changes. */
    textLayerIds?: string[];
    sample?: string;
    /** Identifies the original text even when several templates use the same sample photo. */
    samplePage?: { idea: string; index: number };
    second?: string;
    shade?: number;
    frame?: Pick<Layer, 'x' | 'y' | 'w' | 'h'>;
  };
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
  scope?: string;
  design: SocialDesign;
  title: string;
  media?: SocialMedia[];
  onChange: (design: SocialDesign) => void;
  onUpload: (file: File) => Promise<SocialMedia>;
  onImportMedia?: (items: StudioMediaItem[]) => Promise<SocialMedia[]>;
  isSessionCurrent?: () => boolean;
  onBack: () => void;
  onSave: (mode?: 'save' | 'draft') => void;
  generate?: (brief: string, context: Record<string, unknown>) => Promise<Proposal>;
  onReview: () => void;
  onVideoDownload?: (file: Blob) => void;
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

/** Fractional page insets shared by vertical editor guides and newly authored artwork. */
export const verticalSafeArea = { top: 0.106, right: 0.18, bottom: 0.15, left: 0.055 } as const;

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

export function bindTemplateText(scene: SocialScene): SocialScene {
  if (!scene.art || Array.isArray(scene.art.textLayerIds)) return scene;
  // Earlier templates used the original stack position as an ID suffix. Added and
  // duplicated layers have plain UUIDs. Never guess roles for an incomplete set.
  const templateIds = (scene.layers ?? [])
    .filter((layer) => layer.kind === 'text' && /-\d{1,2}$/.test(layer.id))
    .map((layer) => layer.id)
    .sort((a, b) => Number(a.split('-').pop()) - Number(b.split('-').pop()));
  const textLayerIds = templateIds.length === 3 ? templateIds : [];
  return { ...scene, art: { ...scene.art, textLayerIds } };
}

export function templateTextFields(scene: SocialScene) {
  const fields = ['Label', 'Headline', 'Details'];
  const ids = scene.art?.textLayerIds ?? [];
  const layers = (scene.layers ?? []).filter((layer) => layer.kind === 'text' || layer.kind === 'badge');
  const primary = ids.slice(0, fields.length).flatMap((id, index) => {
    const layer = layers.find((item) => item.id === id);
    return layer ? [{ layer, label: fields[index] }] : [];
  });
  const extras = layers
    .filter((layer) => !primary.some((field) => field.layer === layer))
    .map((layer, i) => ({ layer, label: 'Text ' + (i + 1) }));
  return [...primary, ...extras];
}

/**
 * Scene positions and frame boundaries are relative to the page. Keep those anchors in
 * place while scaling lettering and freehand strokes by the limiting side. Circles and
 * paths keep their proportions and their position within the available space.
 */
export function resizeDesign(design: SocialDesign, width: number, height: number) {
  const scale = Math.min(width, height) / Math.min(design.width, design.height);
  const horizontal = (scale * design.width) / width,
    vertical = (scale * design.height) / height;
  const scenes = design.scenes.map((scene) => ({
    ...scene,
    layers: scene.layers?.map((layer) => {
      const next = { ...layer };
      if (layer.size !== undefined) next.size = layer.size * horizontal;
      if (layer.kind === 'ellipse' || layer.kind === 'path') {
        next.w = Math.min(1, layer.w * horizontal);
        next.h = Math.min(1, layer.h * vertical);
        next.x = (1 - next.w) * (layer.w >= 1 ? 0.5 : clamp(layer.x / (1 - layer.w), 0, 1));
        next.y = (1 - next.h) * (layer.h >= 1 ? 0.5 : clamp(layer.y / (1 - layer.h), 0, 1));
      }
      return next;
    }),
  }));
  return { ...design, width, height, scenes };
}

export function moveScene(design: SocialDesign, from: number, to: number) {
  const scenes = [...design.scenes];
  const cover = scenes[design.cover];
  if (!scenes[from] || !scenes[to] || from === to) return design;
  const [moved] = scenes.splice(from, 1);
  scenes.splice(to, 0, moved);
  return { ...design, scenes, cover: Math.max(0, scenes.indexOf(cover)) };
}
