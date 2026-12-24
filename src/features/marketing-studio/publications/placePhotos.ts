import type { StudioMediaItem } from '../media';
import type { Listing } from '../social/studioApi';
import { photo, type Publication } from './publication';

// Dashboard media IDs are opaque and belong to one listing. Private upload IDs can be mixed in.
export function placePhotos(
  doc: Publication,
  items: StudioMediaItem[],
  target?: { index: number; slot: number },
): Publication {
  const ids = new Set(items.map((i) => i.listingId).filter(Boolean));
  if (doc.listing) ids.add(doc.listing.id);
  if (ids.size > 1)
    throw new Error('Choose photos from one property. Use Linked facts to change the listing.');
  const listingId = items.find((i) => i.listingId)?.listingId;
  const address = items.find((i) => i.address)?.address || '';
  const listing: Publication['listing'] =
    doc.listing ||
    (listingId
      ? ({ id: listingId, address, city: '', state: '', zip: '' } satisfies Pick<
          Listing,
          'id' | 'address' | 'city' | 'state' | 'zip'
        >)
      : null);
  const assets = doc.assets.slice();
  let next = 0;
  const sections = doc.sections.map((s, i) => {
    if (!items[next] || s.locked || (target ? target.index !== i : s.photos.length > 0)) return s;
    const item = items[next++];
    if (!assets.some((a) => a.id === item.id))
      assets.push({ id: item.id, name: item.name, mime: item.mime || item.file?.type || 'image/jpeg' });
    const photos = s.photos.slice();
    photos[Math.min(target?.slot || 0, photos.length, 2)] = photo(item.id);
    return { ...s, photos };
  });
  if (!next) return doc;
  return { ...doc, assets, listing, sections };
}
