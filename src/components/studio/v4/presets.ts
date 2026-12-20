import { newTimeline, pruneTimeline } from '@/features/studio-video/editorOps';
import type { V4Config, V4Media, V4Preset } from './types';
import { DEFAULT_REEL_LIMIT, FRAME_SECONDS, reelDuration } from './reelSelection';

export const V4_PRESETS: V4Preset[] = [
  { id: 'listing-ready', name: 'Listing ready', description: 'Balanced light. Natural color. Every photo ready.', kind: 'image', tag: 'Most used', icon: 'sparkles', color: 'workflow-photo-enhancement', workflow: 'photo-enhancement' },
  { id: 'twilight', name: 'Day to twilight', description: 'Pink-orange sunset skies and warm window lighting.', kind: 'image', tag: 'Popular', icon: 'moon', color: 'workflow-twilight', workflow: 'twilight' },
  { id: 'virtual-staging', name: 'Virtual staging', description: 'Add furniture, remove what is there, or do both.', kind: 'image', tag: 'New', icon: 'sofa', color: 'workflow-photo-enhancement', workflow: 'photo-enhancement' },
  { id: 'decluttering', name: 'Decluttering', description: 'Clear loose clutter. Keep furniture and decor.', kind: 'image', tag: 'New', icon: 'sparkles', color: 'hero-before', workflow: 'photo-enhancement' },
  { id: 'green-grass', name: 'Green grass', description: 'Restore a lush green lawn within its existing boundaries.', kind: 'image', tag: 'New', icon: 'leaf', color: 'selected-shoot', workflow: 'photo-enhancement' },
  { id: 'walkthrough', name: 'Walkthrough', description: 'Smooth, drone-like motion through the property.', kind: 'video', tag: 'Popular', icon: 'video', color: 'workflow-listing-video', workflow: 'reel-generator' },
  { id: 'color-correction', name: 'Color correction', description: 'True whites, balanced exposure, crisp detail.', kind: 'image', tag: 'Most used', icon: 'sliders', color: 'hero-before', workflow: 'photo-enhancement' },
  { id: 'full-shoot', name: 'Full shoot edit', description: 'A consistent professional finish, across a shoot.', kind: 'image', tag: 'Batch', icon: 'layers', color: 'workflow-batch-ai-jobs', workflow: 'photo-enhancement' },
  { id: 'upscale', name: 'Upscale', description: 'Increase photo resolution with Autoenhance.', kind: 'image', tag: 'Resolution', icon: 'maximize', color: 'workflow-batch-ai-jobs', workflow: 'photo-enhancement' },
  { id: 'sky-replacement', name: 'Sky replacement', description: 'A natural sky, matched to the property light.', kind: 'image', tag: 'New', icon: 'cloud', color: 'workflow-twilight', workflow: 'photo-enhancement' },
  { id: 'perspective-correction', name: 'Perspective correction', description: 'Straighten verticals while preserving the room.', kind: 'image', tag: 'New', icon: 'scan', color: 'hero-after', workflow: 'photo-enhancement' },
  { id: 'video-editor', name: 'Video editor', description: 'Effects, animated text, music and transitions, previewed live.', kind: 'video', tag: 'New', icon: 'film', color: 'workflow-listing-video', workflow: 'reel-generator' },
  { id: 'property-reel', name: 'Property reel', description: 'Turn your best rooms into a property story.', kind: 'video', tag: 'Most used', icon: 'film', color: 'workflow-reel-generator', workflow: 'reel-generator' },
  { id: 'social-teaser', name: 'Social teaser', description: 'A short first impression, made for social.', kind: 'video', tag: 'New', icon: 'play', color: 'workflow-video-cleanup', workflow: 'reel-generator' },
];
export const findPreset = (id?: string | null) => V4_PRESETS.find(p => p.id === id) || V4_PRESETS[0];
/** Keep the draft order and append only new sources. A deselected photo stays deselected. */
export function reselectedConfig(preset: V4Preset, media: V4Media[], current: V4Config, previousMedia: V4Media[], maxFrames = DEFAULT_REEL_LIMIT): V4Config {
  const photos = media.filter(m => m.kind !== 'video');
  if (preset.id === 'video-editor') {
    return current.timeline
      ? { ...current, timeline: pruneTimeline(current.timeline, photos.map(m => m.id)) }
      : initialConfig(preset, media, current.prompt);
  }
  const available = new Set(photos.map(m => m.id));
  const previous = new Set(previousMedia.map(m => m.id));
  const retained = current.frames.filter(frame => available.has(frame.mediaId));
  const added = photos.filter(m => !previous.has(m.id)).map(m => ({
    mediaId: m.id, method: 'extend' as const, duration: FRAME_SECONDS,
  }));
  if (preset.kind === 'image') return { ...current, frames: [...retained, ...added] };

  const frames = [...retained, ...added.slice(0, Math.max(0, maxFrames - retained.length))];
  const mediaChanged = previousMedia.length !== media.length || previousMedia.some((item, index) => item.id !== media[index].id);
  if (!mediaChanged) return current;
  return { ...current, frames, duration: reelDuration(frames.length), reviewedFrameIds: [] };
}

export function initialConfig(preset: V4Preset, media: V4Media[], prompt = ''): V4Config {
  if (preset.id === 'video-editor') {
    // The editor keeps its whole draft in the timeline; the legacy frame list stays empty.
    return { prompt, ratio: '16:9', duration: 30, transition: 'none', transitionDuration: 0.5, text: { title: '', subtitle: '', style: 'none', position: 'bottom' }, adjustments: {}, frames: [],
      timeline: newTimeline(media.filter(m => m.kind !== 'video').map(m => m.id)) };
  }
  const photos = media.filter(m => m.kind !== 'video');
  const frames = (preset.kind === 'video' ? photos.slice(0, DEFAULT_REEL_LIMIT) : photos)
    .map(m => ({ mediaId: m.id, method: 'extend' as const, duration: FRAME_SECONDS }));
  return { prompt, ratio: preset.kind === 'video' ? '9:16' : '16:9', duration: preset.kind === 'video' ? reelDuration(frames.length) : 30, transition: 'none', transitionDuration: 0.5,
    text: { title: '', subtitle: '', style: 'none', position: 'bottom' }, adjustments: preset.id === 'virtual-staging'
      ? { roomType: 'living', furnitureStyle: 'modern', removal: 'off', addFurniture: true, variationCount: 1, watermark: false, resolution: 'default', useDetectedMask: false }
      : {}, frames };
}
