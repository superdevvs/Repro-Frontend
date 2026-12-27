import { useEffect, useMemo, useState } from 'react';
import type { V4Media } from '@/components/studio/v4/types';
import { mediaShoots, shootPhotos } from '../media/mediaApi';
import type { StudioMediaItem } from '../media/types';
import type { Listing } from '../social/studioApi';
import type { Shot } from './reelModel';

const rooms: [string, RegExp][] = [
  ['aerial', /\b(aerial|drone|overhead)\b/],
  ['dusk', /\b(dusk|twilight|sunset|evening|night)\b/],
  ['pool', /\b(pool|spa)\b/],
  ['patio', /\b(patio|terrace|deck|balcony|courtyard)\b/],
  ['rear', /\b(rear|back ?yard|back exterior|garden|yard)\b/],
  ['bath', /\b(bath(room)?|ensuite|powder room|restroom)\b/],
  ['bedroom', /\b(bed(room)?|guest room|nursery|primary suite|master suite)\b/],
  ['kitchen', /\b(kitchen|island|pantry)\b/],
  ['dining', /\b(dining|breakfast|dine)\b/],
  ['living', /\b(living|family|great room|lounge|den|sofa)\b/],
  ['office', /\b(office|study|library)\b/],
  ['foyer', /\b(foyer|entrance|entry(way)?|hall(way)?|vestibule|corridor)\b/],
  ['stairs', /\b(stairs?|staircase|stairway|landing)\b/],
  ['basement', /\b(basement|lower level|recreation|rec room)\b/],
  ['garage', /\b(garage|carport)\b/],
  ['facade', /\b(facade|front|exterior|curb|porch|driveway|day|lawn|gate|approach)\b/],
];

export function photoRoom(name: string) {
  const words = name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ');
  return rooms.find(([, pattern]) => pattern.test(words))?.[0];
}

export function shootPhoto(item: StudioMediaItem): V4Media {
  return {
    id: 'file:' + item.fileId,
    fileId: item.fileId,
    shootId: item.shootId,
    name: item.name,
    url: item.url,
    thumbnailUrl: item.thumbnail,
    kind: 'image',
  };
}

// The plan can carry a photo's exact filename (limited to 60 characters) or a room label.
// Reserve exact matches first so an unlabeled opening shot cannot consume a later kitchen.
function named(shot: Shot, photo: V4Media) {
  return !!shot.room && photo.name.slice(0, 60) === shot.room;
}

export function matchesRoom(shot: Shot, photo: V4Media) {
  const room = photoRoom(shot.room ?? '') ?? photoRoom(shot.line);
  return named(shot, photo) || (!!room && photoRoom(photo.name) === room);
}

export function matchPhotos(shots: Shot[], photos: V4Media[], reuseNamed = false) {
  if (reuseNamed) {
    if (!photos.length || new Set(photos.map((p) => p.shootId || 'upload')).size !== 1) return [];
    // Work through the matching angles before repeating one. A detail of the same
    // kitchen should reuse its reference, even if a spare bathroom photo exists.
    const used = new Map<string, number>();
    const route = shots.map((shot) => {
      const exact = photos.find((p) => named(shot, p));
      const match =
        exact ??
        photos
          .filter((p) => matchesRoom(shot, p))
          .sort((a, b) => (used.get(a.id) ?? 0) - (used.get(b.id) ?? 0))[0];
      if (match) used.set(match.id, (used.get(match.id) ?? 0) + 1);
      return match;
    });
    if (route.every(Boolean)) return route;
    // Partial matches are offered only when every gap can be assigned a
    // separate remaining view. The editor continues to show the match count.
    const rest = photos.filter((p) => !used.has(p.id));
    if (used.size && rest.length >= route.filter((v) => !v).length) {
      let cursor = 0;
      return route.map((v) => v ?? rest[cursor++]);
    }
  }
  const pool = new Map(photos.map((p) => [p.id, p]));
  if (pool.size < shots.length) return [];
  const result: V4Media[] = [];
  const assign = (i: number, photo?: V4Media) => {
    if (!photo) return;
    pool.delete(photo.id);
    result[i] = photo;
  };
  for (const matches of [named, matchesRoom]) {
    shots.forEach((shot, i) => {
      if (!result[i])
        assign(
          i,
          [...pool.values()].find((item) => matches(shot, item)),
        );
    });
  }
  // Use distinct rooms for open beats, keeping listing order when no labels are available.
  const seen = new Set(result.flatMap((photo) => photoRoom(photo.name) || []));
  shots.forEach((_, i) => {
    if (result[i]) return;
    const remaining = [...pool.values()];
    const next = remaining.find((photo) => !seen.has(photoRoom(photo.name))) ?? remaining[0];
    assign(i, next);
    const room = photoRoom(next.name);
    if (room) seen.add(room);
  });
  return result;
}

// Only the shared picker's released photo endpoint supplies suggestions. Never upload a local
// file, fetch originals, or send an image to a classifier in the background.
export function useTakeOptions(
  enabled: boolean,
  selection: StudioMediaItem[],
  check: () => AbortSignal,
  listing?: Listing,
  listingId?: string | null,
) {
  const [result, setResult] = useState<{ listing: Listing; items: StudioMediaItem[] }>();
  const expected = listingId || listing?.id;
  const active = enabled && listing?.id === expected && listing?.shootId ? listing : undefined;
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      try {
        check().throwIfAborted();
        const { listings } = await mediaShoots({ shoots: [active.shootId] }, signal);
        if (signal.aborted) return;
        check().throwIfAborted();
        const shoot = listings.find((item) => item.id === active.id && item.shootId === active.shootId);
        const released = new Set(active.assets.map((asset) => asset.fileId));
        const items = shoot ? shootPhotos(shoot).filter((item) => released.has(item.fileId)) : [];
        setResult({ listing: active, items });
      } catch {
        if (!signal.aborted) setResult({ listing: active, items: [] });
      }
    };
    void load();
    return () => controller.abort();
  }, [active, check]);

  return useMemo(() => {
    if (!enabled) return { items: [], loading: false };
    if (active) {
      const loading = result?.listing !== active;
      if (loading) return { items: [], loading };
      // The shared picker may already have resolved an authorized photo without a rendition.
      const selected = new Map(selection.map((item) => [item.id, item]));
      const items = result.items.flatMap((item) => {
        if (item.thumbnail) return item;
        const pick = selected.get(item.id);
        return pick?.thumbnail && pick.shootId === item.shootId && pick.fileId === item.fileId ? pick : [];
      });
      return { items, loading };
    }
    const sameShoot = selection.every(
      (item) =>
        (!expected || item.listingId === expected) &&
        item.shootId &&
        item.shootId === selection[0].shootId &&
        item.fileId &&
        !item.file &&
        (!item.mime || item.mime.startsWith('image/')),
    );
    return { items: sameShoot ? selection : [], loading: false };
  }, [active, enabled, expected, result, selection]);
}
