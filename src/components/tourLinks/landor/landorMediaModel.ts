import type { PublicTourData } from '../publicTourData';
import { normalizePublicTourUrl } from '../publicIguideModel';
import { normalizePublicZillowTourUrl } from '../publicZillowTour';
import { homeifyEmbedUrl } from '../homeify/homeifyMediaUtils';
import { uniqueTourMediaUrls } from '../tourMediaEmbedUrl';

export type LandorMediaTab = 'photos' | 'plans' | 'video' | 'tour';

/** Shared availability rules keep navigation and the rendered panels in agreement. */
export function getLandorMedia(data: PublicTourData) {
  const photos = data.locked ? [] : data.photos;
  const floorplans = data.locked ? [] : data.floorplans.filter((plan) => [
    plan.image, plan.preview_url, plan.web_url, plan.thumbnail_url,
    ...(Array.isArray(plan.previewImages) ? plan.previewImages : []),
    ...(Array.isArray(plan.preview_images) ? plan.preview_images : []),
  ].some((value) => Boolean(normalizePublicTourUrl(value))));
  const videos = data.locked ? [] : uniqueTourMediaUrls([data.videoLink, ...data.videos]).map((video) => homeifyEmbedUrl(video)).filter(Boolean);
  const embeds = data.locked ? [] : data.embeds.map((embed) => ({ ...embed, url: homeifyEmbedUrl(embed.value) })).filter((embed) => Boolean(embed.url));
  const hasProviders = !data.locked && Boolean(normalizePublicTourUrl(data.iguide.inlineUrl) || normalizePublicTourUrl(data.matterportUrl) || normalizePublicZillowTourUrl(data.zillowUrl));
  const zillowFloorplan = data.locked ? '' : data.zillowFloorplanUrl;
  const plan3d = data.locked ? undefined : data.plan3d;
  const available: { id: LandorMediaTab; label: string }[] = [
    ...(photos.length ? [{ id: 'photos' as const, label: 'Photos' }] : []),
    ...(floorplans.length ? [{ id: 'plans' as const, label: 'Plans' }] : []),
    ...(videos.length ? [{ id: 'video' as const, label: 'Video' }] : []),
    ...(hasProviders || embeds.length ? [{ id: 'tour' as const, label: '3D tour' }] : []),
    ...(!floorplans.length && (zillowFloorplan || plan3d) ? [{ id: 'plans' as const, label: 'Plans' }] : []),
  ];
  return { photos, floorplans, zillowFloorplan, plan3d, videos, embeds, hasProviders, available };
}

export const hasLandorMedia = (data: PublicTourData): boolean => getLandorMedia(data).available.length > 0;
