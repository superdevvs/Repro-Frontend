import type { StudioItemStatus, StudioOrder, StudioService } from '@/types/listingStudioClient';

export const studioLabels: Record<StudioService, string> = { staging: 'Virtual staging', decluttering: 'Decluttering', grass: 'Green grass', twilight: 'Digital twilight', holiday: 'Christmas weather' };
export const studioStatusLabels: Record<StudioItemStatus, string> = { awaiting_funding: 'Awaiting payment', queued: 'Queued', processing: 'Editing your photo', needs_attention: 'Awaiting recovery', completed: 'Ready', failed: 'Edit failed', cancelled: 'Cancelled' };
export const studioMoney = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
export const studioGenerationLabel = (count: number) => `${count.toLocaleString('en-US')} generation ${count === 1 ? 'credit' : 'credits'}`;
export const studioDate = (date: string | null) => date ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(date)) : '—';
export const studioIsActive = (status: StudioItemStatus) => ['awaiting_funding', 'queued', 'processing', 'needs_attention'].includes(status);
export const studioVideoActive = (order: StudioOrder) => order.item.videoStatus === 'queued' || order.item.videoStatus === 'processing';
export const studioOrderActive = (order: StudioOrder) => studioIsActive(order.item.status) || !!order.aiRevisions?.active || studioVideoActive(order);

export const studioPresetImages: Record<StudioService, string> = {
  staging: '/studio-assets/listing-studio/staging-bedroom-v2.webp',
  decluttering: '/studio-assets/listing-studio/declutter-kitchen-v2.webp',
  grass: '/studio-assets/listing-studio/grass-farmhouse-v2.webp',
  twilight: '/studio-assets/listing-studio/twilight.png',
  holiday: '/images/lightbox-edits/holiday.webp',
};
