import { useState } from 'react';
import { useStudioMedia, type StudioMediaItem } from '../media';
import { shootPhotos } from '../media/mediaApi';
import { designListing, type Listing } from '../social/studioApi';
import { samples } from './recipes';
import { shotName, type Recipe, type Shot } from './reelModel';

function fromPhotos(items: StudioMediaItem[]): Listing {
  const first = items[0];
  const id = designListing(items);
  if (!id || !items.every((item) => item.fileId && item.shootId === first.shootId))
    throw Error('Choose listing photos from one shoot.');
  return {
    id, shootId: first.shootId, address: first.address || '', city: first.city || '',
    state: first.state || '', zip: first.zip || '', coverId: first.id, assetCount: items.length,
    assets: items.map(({ name, id, mime, fileId }) => ({ name, id, fileId, mime: mime || 'image/jpeg' })),
  };
}

export const placeholder = (index: number): Shot => ({
  clip: index % samples.length, sec: 3, fx: 'cut', line: '',
});

export function useRobbieSources(current: Listing | undefined, recipe: Recipe | undefined, fail: (s: string) => void) {
  const media = useStudioMedia();
  const [picked, setPicked] = useState<Listing>();
  const [source, choose] = useState<string>();
  const listing = picked?.id === current?.id ? current : picked || current;
  const owned = listing?.id === current?.id ? recipe?.shots.filter((s) => s.source) || [] : [];
  const videos = listing?.assets.filter((a) => a.mime.startsWith('video/')) || [];
  const selected = media.selection.every((item) => item.listingId === listing?.id && !!item.fileId)
    ? media.selection : [];
  const photos = selected.length ? selected : listing?.assets.filter((a) => a.mime.startsWith('image/')) || [];
  const fallback = owned.length ? 'current' : photos.length ? 'photos' : videos[0]?.id || 'sample';
  const chosen = source || fallback;
  const file = videos.find((v) => v.id === chosen);
  const names = file ? [file.name]
    : chosen === 'current' ? owned.map(shotName)
    : chosen === 'photos' ? photos.map((p) => p.name)
    : samples.map((_, i) => shotName(placeholder(i)));
  const open = () => {
    fail('');
    media.openMedia({
      shootsOnly: true,
      max: 100,
      selected: selected.length ? selected : listing?.shootId
        ? shootPhotos({ ...listing, shootId: listing.shootId }).slice(0, 100)
        : [],
      onApply: (items) => {
        try {
          setPicked(fromPhotos(items));
          choose('photos');
        } catch (e) {
          fail((e as Error).message);
        }
      },
    });
  };
  return {
    listing, chosen, names, file, videos, owned, photos, open, choose,
    cover: selected[0]?.thumbnail || selected[0]?.url,
    thumbnails: selected.map((item) => item.thumbnail || item.url),
    available: media.provided,
    restoring: media.restoring,
  };
}
