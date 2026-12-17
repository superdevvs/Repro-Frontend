import { serviceDeliveryComponents } from '@/utils/shootDeliveryProgress';
import type { NormalizedShootServiceItem } from '@/utils/shootServiceItems';

export type ServiceMediaTarget = 'photos' | 'videos' | 'floorplans' | 'tours';
export type ServiceMediaRequest = { shootId: string; target: Exclude<ServiceMediaTarget, 'tours'> };

export function includesVideo(item: NormalizedShootServiceItem) {
  const intake = item.source.upload_intake_type ?? item.source.uploadIntakeType;
  return intake === 'video' || intake === 'photo_video' || /\bvideos?\b/i.test(item.name)
    || item.source.delivery_components?.some(part => part.kind === 'video');
}

export function serviceMediaTargets(item: NormalizedShootServiceItem): ServiceMediaTarget[] {
  const targets = new Set<ServiceMediaTarget>();
  for (const part of serviceDeliveryComponents(item)) {
    if (part.status !== 'delivered' || part.without_content) continue;
    if (part.kind === 'legacy') {
      // Older bookings have one aggregate status, even on a dedicated video line.
      if (includesVideo(item)) {
        if (/\b(?:photos?|hdr|photography)\b/i.test(item.name)
          || (item.source.upload_intake_type ?? item.source.uploadIntakeType) === 'photo_video') targets.add('photos');
        targets.add('videos');
      } else if (/floor\s*plans?/i.test(item.name) && !/photos?|hdr/i.test(item.name)) targets.add('floorplans');
      else targets.add('photos');
    } else if (part.kind === 'tour') targets.add('tours');
    else if (part.kind === 'video') targets.add('videos');
    else if (part.kind === 'floorplan') targets.add('floorplans');
    else targets.add('photos');
  }
  return [...targets];
}
