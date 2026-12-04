import { DEFAULT_TRANSITION, newId, snapToBeats } from './timeline';
import type { PhotoScene, ScenePhoto, TimelineClip, TimelineVariant, VideoEffectPreset } from './types';

/** Tour order a buyer would walk: arrive, live, cook, eat, rest, wash, step outside, leave. */
const ROOM_ORDER = ['living', 'family', 'kitchen', 'dining', 'office', 'bedroom', 'primary', 'bathroom', 'laundry', 'basement', 'backyard', 'patio', 'pool'];

/** Rooms a home usually has several of: two bedrooms side by side are rarely the same room. */
const SEVERAL = ['bedroom', 'bathroom', 'office', 'other', 'lower level', 'unknown'];

const roomRank = (room?: string | null) => {
  const key = (room ?? '').toLowerCase();
  const i = ROOM_ORDER.findIndex((r) => key.includes(r));
  return i < 0 ? ROOM_ORDER.length : i;
};

export interface PickOptions {
  maxPhotos?: number;
  clipSeconds?: number;
  beats?: number[];
  presets?: VideoEffectPreset[];
  motionEffect?: string;
  motionEffectCount?: number;
}

/**
 * "Pick for me": build a ready-to-play sequence from the listing photos.
 * Opens and closes on the front exterior, walks rooms in tour order, links consecutive
 * shots of the same room into one continuous move, adds a gentle motion effect to a few
 * outdoor shots, and lands every cut on the music's beat when beats are known.
 */
export function pickForMe(photos: ScenePhoto[], options: PickOptions = {}): TimelineVariant {
  const { maxPhotos = 14, clipSeconds = 2.5, beats = [], presets = [], motionEffect = 'gentle-breeze', motionEffectCount = 2 } = options;
  if (photos.length === 0) return { name: 'Video 1', clips: [], transitions: [], text: [], audio: null };

  const exteriors = photos.filter((p) => p.scene === 'exterior');
  const front = exteriors.find((p) => p.isFront) ?? exteriors[0] ?? photos[0];
  const rest = photos.filter((p) => p !== front);
  const interiors = rest.filter((p) => p.scene !== 'exterior')
    .map((p, i) => ({ p, i })).sort((a, b) => roomRank(a.p.room) - roomRank(b.p.room) || a.i - b.i).map(({ p }) => p);
  const outside = rest.filter((p) => p.scene === 'exterior');

  // Leave room for the closing exterior, and keep at least one outdoor shot when we have one.
  const budget = Math.max(1, maxPhotos - (photos.length > 1 ? 2 : 1));
  const outdoorShare = outside.length ? Math.max(1, Math.round(budget * 0.25)) : 0;
  const chosenOutside = outside.slice(0, outdoorShare);
  const chosenInside = interiors.slice(0, budget - chosenOutside.length);
  const ordered = [front, ...chosenInside, ...chosenOutside];
  if (photos.length > 1) ordered.push(front);

  const durations = snapToBeats(ordered.map(() => clipSeconds), beats);
  const motion = presets.find((p) => p.slug === motionEffect && !p.blocksLinking);
  let motionLeft = motion ? motionEffectCount : 0;

  const clips: TimelineClip[] = ordered.map((photo, i) => ({
    id: newId('c'), mediaId: photo.mediaId, duration: durations[i], crop: null, effect: null, linkedToNext: false,
  }));
  clips.forEach((clip, i) => {
    const photo = ordered[i];
    const next = ordered[i + 1];
    const sameRoom = next && photo.scene !== 'exterior' && photo.room && photo.room === next.room && photo.mediaId !== next.mediaId
      && !SEVERAL.some((room) => photo.room!.toLowerCase().includes(room));
    if (sameRoom && !clips[i - 1]?.linkedToNext) clip.linkedToNext = true;
    // Outdoor middle shots get motion; the opening and closing frames stay clean for titles.
    if (motionLeft > 0 && photo.scene === 'exterior' && i > 0 && i < clips.length - 1 && !clip.linkedToNext) {
      clip.effect = { preset: motion!.slug };
      motionLeft -= 1;
    }
  });

  const transitions = clips.slice(0, -1).map((clip) =>
    clip.linkedToNext
      ? { afterClipId: clip.id, type: 'cut', duration: 0 }
      : { afterClipId: clip.id, type: DEFAULT_TRANSITION.type, duration: DEFAULT_TRANSITION.duration });

  return { name: 'Video 1', clips, transitions, text: [], audio: null };
}

const FRONT = ['front_exterior', 'front_approach', 'aerial'];

/** Photos with what the server's classifier saw (room, inside or out, front of the home). */
export function scenePhotos(mediaIds: string[], scenes: Record<string, PhotoScene> | null): ScenePhoto[] {
  return mediaIds.map((mediaId) => {
    const found = scenes?.[mediaId];
    const usable = found && found.place && found.confidence !== 'low';
    return usable
      ? { mediaId, scene: found.place!, room: found.scene.replace(/_/g, ' '), isFront: FRONT.includes(found.scene) }
      : { mediaId, scene: 'unknown' as const };
  });
}
