import { API_BASE_URL } from '@/config/env';
import type { ShootData } from '@/types/shoots';

export type FeaturedHomepageImageDraft = {
  shoot_file_id: number;
  sort: number;
  alt: string;
  focal: string;
};

export const normalizeFeaturedHomepageImages = (shoot: Partial<ShootData>): FeaturedHomepageImageDraft[] =>
  (shoot.featured_homepage_images ?? shoot.featuredHomepageImages ?? [])
    .map((value, index) => {
      const image = value as unknown as Record<string, unknown>;
      return {
        shoot_file_id: Number(image.shoot_file_id ?? image.shootFileId),
        sort: Number(image.sort ?? image.sort_order ?? index + 1),
        alt: String(image.alt ?? image.alt_text ?? ''),
        focal: String(image.focal ?? image.focal_point ?? '50% 50%'),
      };
    })
    .filter((image) => Number.isInteger(image.shoot_file_id) && image.shoot_file_id > 0)
    .sort((a, b) => a.sort - b.sort);

export const withHomepageCover = (shoot: Partial<ShootData>, fileId: number): FeaturedHomepageImageDraft[] => {
  const images = normalizeFeaturedHomepageImages(shoot);
  const existingCover = images.find((image) => image.shoot_file_id === fileId);
  const ordered = [
    existingCover ?? { shoot_file_id: fileId, sort: 1, alt: '', focal: '50% 50%' },
    ...images.filter((image) => image.shoot_file_id !== fileId),
  ];
  if (ordered.length > 10) {
    throw new Error('This project already has 10 images. Choose a cover from its existing homepage gallery.');
  }
  return ordered.map((image, index) => ({ ...image, sort: index + 1 }));
};

export const resolveFeaturedHomepageState = (shoot: Partial<ShootData>) => {
  const approved = Boolean(shoot.is_featured ?? shoot.isFeatured);
  const pending = !approved && Boolean(
    shoot.featured_pending ?? shoot.featuredPending
      ?? (shoot.featured_requested_at || shoot.featuredRequestedAt
        || (shoot.featured_status ?? shoot.featuredStatus) === 'pending'),
  );
  return { approved, pending, images: normalizeFeaturedHomepageImages(shoot) };
};

type FeaturedState = ReturnType<typeof resolveFeaturedHomepageState>;

const coverSteps = 'Choose a photo in Media → Set hero image, then go to Settings → Homepage Project Cover → Set project cover.';

export const featuredShootNotice = ({ approved, pending, images }: FeaturedState) => {
  if (approved) {
    return images.length
      ? { title: 'Featured shoot approved', description: 'Homepage project cover saved.' }
      : { title: 'Approved • Cover needed', description: coverSteps };
  }
  return pending
    ? { title: 'Featured request sent', description: 'An admin can approve it in Shoot History.' }
    : { title: 'Featured Shoot removed', description: 'Featured placement was cleared.' };
};

export function featuredShootDescription(
  state: FeaturedState,
  { canApprove, available, isPrivate }: { canApprove: boolean; available: boolean; isPrivate: boolean },
) {
  if (state.approved) {
    if (state.images.length) return 'Approved with a saved homepage project cover.';
    if (isPrivate) return `A cover is required for the public homepage. Saving one will publish this Private Exclusive. ${coverSteps}`;
    return `Approved. A cover is required for the public homepage. ${coverSteps}`;
  }
  if (!available) return 'Available once the shoot reaches Ready or Delivered status.';
  const action = canApprove
    ? 'Approve this shoot for the public homepage.'
    : state.pending ? 'Awaiting admin approval.' : 'Request admin approval for the public homepage.';
  if (state.images.length) return `${action} The saved homepage cover will be used.`;
  if (isPrivate) return `${action} Private Exclusives require a manually selected homepage cover. ${coverSteps}`;
  return `${action} Approval uses the eligible Media hero automatically. To choose one, use Media → Set hero image.`;
}

// All three approval controls use the server's saved gallery. A Media hero alone
// does not establish that the shoot has a homepage cover.
export async function saveFeaturedShoot(id: ShootData['id'], enabled: boolean) {
  const token = localStorage.getItem('authToken') || localStorage.getItem('token');
  const response = await fetch(`${API_BASE_URL}/api/shoots/${id}`, {
    method: 'PATCH',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ is_featured: enabled }),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(json?.message || json?.error
      || (json?.errors && Object.values(json.errors).flat().join(' ')) || `Server ${response.status}`);
  }
  const shoot = json?.data ?? json;
  if (typeof (shoot?.is_featured ?? shoot?.isFeatured) !== 'boolean') {
    throw new Error('Could not verify the featured status. Refresh the shoot and try again.');
  }
  return {
    state: resolveFeaturedHomepageState(shoot),
    requestedAt: shoot.featured_requested_at ?? shoot.featuredRequestedAt ?? null,
  };
}
