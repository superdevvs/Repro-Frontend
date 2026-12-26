import type { V4Media } from '@/components/studio/v4/types';

type Directions = Record<number, string>;
const identity = (photo: V4Media) =>
  photo.fileId && photo.shootId ? photo.shootId + '/' + photo.fileId : undefined;

// Keep unsaved directions in this tab only. Reuse media only from a freshly authorized selection.
// Never store portrait files, consent, upload references, private URLs or a payment decision here.
export function rememberShots(key: string | undefined, photos: V4Media[], directions: Directions) {
  if (!key || !photos.length || !photos.every(identity)) return;
  try {
    sessionStorage.setItem(key, JSON.stringify({ order: photos.map(identity), directions }));
  } catch {
    // The editor still has the in-memory copy.
  }
}

export function restoreShots(
  key: string | undefined,
  photos: V4Media[],
  indices: number[],
  allowReuse = false,
) {
  if (!key || !photos.length || !photos.every(identity)) return;
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) || 'null');
    // A listing can have more authorized photos than this saved subset of shots.
    if (
      !Array.isArray(draft?.order) ||
      draft.order.length !== indices.length ||
      (!allowReuse && new Set(draft.order).size !== indices.length) ||
      !draft.directions
    )
      return;
    const available = new Map(photos.map((photo) => [identity(photo), photo]));
    const ordered: V4Media[] = [];
    for (const id of draft.order) {
      const photo = available.get(id);
      if (!photo) return;
      ordered.push(photo);
    }
    const directions: Directions = {};
    for (const i of indices) {
      const text = draft.directions[i];
      if (typeof text === 'string' && text.length <= 300) directions[i] = text;
    }
    return { photos: ordered, directions };
  } catch {
    return;
  }
}

export function forgetShots(key?: string) {
  if (!key) return;
  try {
    sessionStorage.removeItem(key);
  } catch {
    // A saved workspace is still available in the library.
  }
}
