import type { VideoEffectPreset } from '@/features/studio-video/types';
import type { VideoStyle } from '@/features/studio-video/videoStyles';

const assets = '/studio-assets';
export const LIBRARY_PHOTOS = {
  front: `${assets}/selected-shoot.webp`,
  exterior: `${assets}/workflow-listing-video.webp`,
  interior: `${assets}/queue-photo-enhancement.webp`,
  kitchen: `${assets}/workflow-video-cleanup.webp`,
  detail: `${assets}/workflow-photo-enhancement.webp`,
  dusk: `${assets}/workflow-twilight.webp`,
  arrival: `${assets}/hero-before.webp`,
  airy: `${assets}/queue-video-cleanup.webp`,
  staged: `${assets}/listing-studio/staging.png`,
};

const thumbnails = import.meta.glob<string>('/src/features/studio-video/effect-thumbnails/*.jpg', {
  eager: true, import: 'default', query: '?url',
});

export function effectPoster(effect: VideoEffectPreset): string {
  const ownPoster = thumbnails[`/src/features/studio-video/effect-thumbnails/${effect.slug}.jpg`];
  if (ownPoster) return ownPoster;
  if (effect.illustrative) return LIBRARY_PHOTOS.staged;
  if (effect.sceneTypes.includes('exterior')) return LIBRARY_PHOTOS.front;
  if (effect.sceneTypes.includes('interior')) return LIBRARY_PHOTOS.interior;
  return LIBRARY_PHOTOS.detail;
}

export function stylePoster(style: VideoStyle): string {
  if (style.slug === 'twilight-showcase') return LIBRARY_PHOTOS.dusk;
  if (style.slug === 'luxury-editorial' || style.slug === 'outdoor-living') return LIBRARY_PHOTOS.exterior;
  if (style.slug === 'open-house-invite' || style.slug === 'architecture-study') return LIBRARY_PHOTOS.arrival;
  if (style.slug === 'one-room-feature' || style.slug === 'bright-and-airy') return LIBRARY_PHOTOS.airy;
  if (style.category === 'social') return LIBRARY_PHOTOS.kitchen;
  if (style.category === 'tour') return LIBRARY_PHOTOS.interior;
  if (style.category === 'property') return LIBRARY_PHOTOS.detail;
  return LIBRARY_PHOTOS.front;
}
