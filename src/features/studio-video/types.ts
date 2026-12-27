/** Listing Studio video timeline, schema version 2. Mirrors the backend TimelineValidator. */
export type VideoFormat = 'landscape' | 'portrait';
export type VideoBranding = 'unbranded' | 'branded' | 'both';
export type VideoResolution = '720p' | '1080p' | '4K';
export type EffectCategory = 'exterior_vfx' | 'interior_vfx' | 'motion';
export type SceneType = 'interior' | 'exterior' | 'any';

export interface EffectPoint { x: number; y: number }

export interface PresetClipEffect {
  preset: string;
  /** One of the preset's looks (for example the material of a text drop); none means its default. */
  style?: string;
  referenceMediaIds?: string[];
  anchor?: EffectPoint;
  endAnchor?: EffectPoint;
  path?: EffectPoint[];
  label?: string;
}

export type VideoHost = {
  mode: 'character' | 'male' | 'female' | 'portrait';
  character?: number;
  assetId?: string;
  consent?: boolean;
  wardrobe?: string;
  age?: string;
  hair?: string;
  skin?: string;
  delivery?: string;
  framing?: string;
};
export type ClipEffect = PresetClipEffect | { prompt: string; presenter?: VideoHost };

export interface ClipCrop { x: number; y: number; width: number; height: number }

export interface TimelineClip {
  id: string;
  mediaId: string;
  duration: number;
  crop?: ClipCrop | null;
  effect?: ClipEffect | null;
  linkedToNext?: boolean;
}

export interface TimelineTransition { afterClipId: string; type: string; duration: number }

export interface TimelineText {
  id: string;
  content: string;
  start: number;
  duration: number;
  style: string;
  position: string;
}

export interface TimelineAudio {
  trackId?: string | null;
  uploadId?: string | null;
  volume: number;
  fadeIn: boolean;
  fadeOut: boolean;
  beatSync: boolean;
  loop?: boolean;
}

export interface TimelineVariant {
  name: string;
  look?: 'bright-airy' | 'luxury-editorial';
  clips: TimelineClip[];
  transitions: TimelineTransition[];
  text: TimelineText[];
  audio: TimelineAudio | null;
}

/** One reviewed, uninterrupted camera pass. Clip boundaries are editable beats of one file. */
export interface ContinuousReel {
  loop?: true;
  hideCaptions?: true;
  templateId: number;
  title: string;
  direction?: string;
  floorplanMediaId?: string;
  beats: { seconds: number; caption: string }[];
}

export interface VideoTimeline {
  continuousReel?: ContinuousReel;
  version: 2;
  format: VideoFormat;
  /** Reels only: 'full' keeps the photo's whole width (AI extends it above and below); 'fill' cuts the sides. Default 'full'. */
  framing?: 'full' | 'fill';
  branding: VideoBranding;
  resolution: VideoResolution;
  variants: TimelineVariant[];
}

export interface VideoEffectPreset {
  slug: string;
  name: string;
  category: EffectCategory;
  description: string;
  sceneTypes: SceneType[];
  blocksLinking: boolean;
  hasSample: boolean;
  renderMode?: 'render' | 'ai';
  sourceHint?: string | null;
  illustrative?: boolean;
  collection?: string | null;
  input?: {
    referenceCount?: 1 | 2;
    anchor?: 'optional' | 'required';
    endAnchor?: 'optional' | 'required';
    pathMinPoints?: 2 | 3;
    label?: 'optional' | 'required';
  } | null;
  /** Looks the effect offers; the first is the default. Empty or missing when it has only one. */
  styles?: { id: string; name: string }[];
}

export interface MusicTrack {
  slug: string;
  name: string;
  mood: string;
  durationSeconds: number;
  bpm: number | null;
  beatCount: number;
  previewUrl?: string | null;
}

export interface AvatarTemplateSummary {
  slug: string;
  name: string;
  category: 'education' | 'listings' | 'personal-brand';
  recommended: boolean;
  runtimeSeconds: number;
  aspect: string;
  priceKey: string;
  hasSample: boolean;
}

export interface VideoLimits {
  variants: number;
  clips: number;
  clip_seconds: { min: number; max: number };
  total_seconds: { min: number; max: number };
  text_items: number;
  text_chars: number;
  motion_prompt_chars: number;
  transition_seconds: { min: number; max: number };
}

export interface VideoCatalog {
  version: number;
  libraryVersion?: number;
  effects: VideoEffectPreset[];
  music: MusicTrack[];
  avatarTemplates: AvatarTemplateSummary[];
  limits: VideoLimits;
  formats: VideoFormat[];
  branding: VideoBranding[];
  resolutions: VideoResolution[];
  transitions: string[];
  textStyles: string[];
  textPositions: string[];
  /** Whether Create video can run on this server (paid generation switched on and the renderer installed). */
  creation?: { enabled: boolean; continuousReel?: boolean };
}

/** A photo the editor can place, with whatever scene knowledge we have. */
export interface ScenePhoto {
  mediaId: string;
  scene: 'interior' | 'exterior' | 'unknown';
  room?: string | null;
  isFront?: boolean;
}

/** What a project photo shows, from the server's photo classifier (cached per photo). */
export interface PhotoScene {
  scene: string;
  place: 'interior' | 'exterior' | null;
  confidence: 'high' | 'medium' | 'low' | string;
}

export interface VideoPriceLine { label: string; quantity: number; unitCents: number; cents: number }

/** What Create video costs this user. Staff renders are free (required: false). */
export type VideoPrice =
  | { required: false }
  | {
    required: true;
    available: boolean;
    pricing: { totalPriceCents: number; creditCostCents: number; versions: number; aiClips: number; reusedClips: number; extendedPhotos?: number; lines: VideoPriceLine[] };
    credits: { available: boolean; availableCents: number; shortfallCents: number; reason: string | null };
    card: { available: boolean; reason: string | null };
  };

export type VideoFunding = 'credits' | 'card';
export interface VideoBillingChoice { funding: VideoFunding; expectedCents: number }
