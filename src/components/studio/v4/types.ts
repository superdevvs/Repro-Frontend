import type { VideoTimeline } from '@/features/studio-video/types';
import type { StudioCapabilities } from '@/services/studioProviderService';
export type StudioMediaKind = 'image' | 'video' | 'raw';
export type StudioRatio = '9:16' | '16:9' | '1:1' | '4:5';
export interface V4Media { id: string; stackFileIds?: number[]; shootId?: number; fileId?: number; mediaRef?: string; url: string; thumbnailUrl: string; name: string; kind: StudioMediaKind }
export interface V4Preset { id: string; name: string; description: string; kind: 'image' | 'video'; tag: string; icon: string; color: string; workflow: 'photo-enhancement' | 'twilight' | 'listing-video' | 'reel-generator'; }
export interface V4Frame { mediaId: string; method: 'extend' | 'crop' | 'fit'; duration: number; prompt?: string }
export interface V4Config {
  prompt: string; ratio: StudioRatio; duration: number; transition: string; transitionDuration: number;
  text: { title: string; subtitle: string; style: 'none' | 'minimal' | 'editorial' | 'lower-third' | 'graphic'; position: 'top' | 'center' | 'bottom'; timing?: 'last-scene' | 'all' };
  adjustments: Record<string, string | number | boolean>; frames: V4Frame[];
  reviewedOutputIds?: string[]; reviewedFrameIds?: string[];
  /** Listing Studio video editor draft (preset `video-editor` only). */
  timeline?: VideoTimeline | null;
}
export interface V4Output { name?: string; sourceMediaIds?: string[]; sourceFileIds?: number[]; id: string; mediaId: string; url: string; thumbnailUrl?: string; kind: 'image' | 'video'; version: number; status: string; label?: string }
export interface V4PreparedFrame { mediaId: string; url: string; method: 'extend' | 'crop' | 'fit'; ratio?: StudioRatio; status: string; version: number }
export interface V4Workspace {
  capabilities?: { video?: { maxFrames?: number } };
  photoGroups?: { mediaId: string; sourceMediaIds: string[]; sourceFileIds: number[]; name: string }[] | null;
  requiresReview?: boolean;
  shootId?: number | null;
  parentWorkspaceId?: string | null;
  version?: number;
  generation?: { phase: 'payment' | 'submitting' | 'generating' | 'rendering'; total: number; submitted: number; completed: number; rendered?: number; renders?: number } | null;
  /** Video editor: short-lived signed links to finished videos (by render id) and generated clips (by clip id). */
  videoFiles?: { clips: Record<string, string>; renders: Record<string, { url: string; downloadUrl: string; posterUrl: string }> } | null;
  generationScope?: { mediaIds: string[] | null; completedMediaIds: string[] } | null;
  operationReceipt?: { id: string; type: string | null; requestId: string | null; attempt?: number } | null;
  videoNotificationEnabled?: boolean | null;
  id: string; name: string; presetId: string; media: V4Media[]; config: V4Config;
  status: 'draft' | 'preparing' | 'ready' | 'generating' | 'completed' | 'failed' | 'cancelled';
  progress: number | null; error: string | null; outputs: V4Output[]; preparedFrames: V4PreparedFrame[];
  createdAt: string; updatedAt: string;
}
export interface V4Region { x: number; y: number; width: number; height: number }
export interface PhotoEditRecipe {
  logo?: { id: string; x: number; y: number; width: number; opacity?: number };
  color?: Partial<Record<'red' | 'orange' | 'yellow' | 'green' | 'aqua' | 'blue' | 'purple' | 'magenta', { hue?: number; saturation?: number; lightness?: number }>>;
  exposure?: number; contrast?: number; temperature?: number; tint?: number; saturation?: number;
  highlights?: number; shadows?: number; whites?: number; blacks?: number;
  sharpen?: number; denoise?: number; rotation?: number; flip?: boolean; caption?: string;
  crop?: V4Region; blur?: V4Region[]; marks?: (V4Region & { kind: 'pin' | 'boundary'; label?: string })[];
}
export interface PhotoEditTarget { mediaId: string; outputId: string }
export interface V4Feedback { customEdit?: boolean; outputId?: string; mediaId: string; prompt: string; region?: V4Region; drawing?: { x: number; y: number }[][]; referenceMediaIds?: string[] }
export interface V4Segment { id: string; label: string; region: V4Region }
export interface V4WorkspaceProps {
  workspace: V4Workspace; preset: V4Preset; busy: boolean; error: string | null;
  capabilities?: StudioCapabilities | null;
  onBack: () => void; onChangeMedia: () => void;
  onChangeMediaWithDraft?: (config: V4Config) => void;
  onSave: (config: V4Config) => Promise<void>;
  onApproveShoot?: () => Promise<void>;
  /** `body` carries extra request fields, such as how a client pays for a video. */
  onGenerate: (config: V4Config, body?: Record<string, unknown>) => Promise<void>;
  onPrepare: (config: V4Config) => Promise<void>;
  onRefine: (feedback: V4Feedback) => Promise<void>;
  onUpscale?: (mediaId: string, outputId: string) => Promise<void>;
  onApplyEdits?: (edits: PhotoEditRecipe, targets: PhotoEditTarget[]) => Promise<void>;
  onCancel: () => Promise<void>; onRefresh: () => void;
  onDetect: (mediaId: string) => Promise<V4Segment[]>;
}
