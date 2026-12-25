import type { StudioMediaItem } from '../media';
import type { Listing } from '../social/studioApi';
import { fillCollectionDetails, photo, type Publication } from './publication';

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
  const source = items.find((i) => i.listingId);
  // Keep the full address used by export validation, even when starting from the media picker.
  const listingId = source?.listingId;
  const listing: Publication['listing'] =
    doc.listing ||
    (listingId
      ? ({
          id: listingId,
          address: source.address || '',
          city: source.city || '',
          state: source.state || '',
          zip: source.zip || '',
        } satisfies Pick<Listing, 'id' | 'address' | 'city' | 'state' | 'zip'>)
      : null);
  const assets = doc.assets.slice();
  let next = 0;
  const sections = doc.sections.map((s, i) => {
    if (!items[next] || s.locked || (target ? target.index !== i : s.photos.length > 0)) return s;
    const slot = Math.min(target?.slot || 0, s.photos.length, 2);
    if (target && s.photos[slot]?.assetId === items[next].id) return s;
    const item = items[next++];
    if (!assets.some((a) => a.id === item.id))
      assets.push({ id: item.id, name: item.name, mime: item.mime || item.file?.type || 'image/jpeg' });
    const photos = s.photos.slice();
    photos[slot] = photo(item.id);
    return { ...s, photos };
  });
  if (!next) return doc;
  if (target || next === items.length || !doc.designId) return { ...doc, assets, listing, sections };
  const surplus = items.slice(next);
  const filled = fillCollectionDetails(
    doc,
    sections,
    surplus.map((item) => item.id),
  );
  const used = new Set(filled.flatMap((s) => s.photos.map((p) => p.assetId)));
  for (const item of surplus) {
    if (used.has(item.id) && !assets.some((a) => a.id === item.id)) {
      assets.push({ id: item.id, name: item.name, mime: item.mime || item.file?.type || 'image/jpeg' });
    }
  }
  return { ...doc, assets, listing, sections: filled };
}
