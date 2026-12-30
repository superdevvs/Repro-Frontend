import { duration } from '../reels/reelModel';
import { reelBookmarkId } from '../reels/reelBookmarks';
import { allVerticalCards, templateClips, verticalById, type VerticalCard } from '../reels/verticals';
import { ideas, samplePhoto, type SocialIdea } from './templateArt';

export type Entry = VerticalCard | SocialIdea;
export const tour = (item: Entry): item is VerticalCard => 'recipe' in item;
export const key = (item: Entry) => (tour(item) ? reelBookmarkId(item.key) : item.id);
export const title = (item: Entry) => (tour(item) ? item.recipe.name : item.pages[0].headline);
export const cover = (item: Entry) => (tour(item) ? item.cover : samplePhoto(item.pages[0].asset)?.url);
export const playable = (item: Entry) => tour(item) && (!!item.previewSrc || templateClips(item.recipe.id).length > 0);

export type FeedKind = SocialIdea['format'] | 'reel' | 'preview';
const artworkLabels = { post: 'Post', carousel: 'Carousel', story: 'Story' };

export function feedFormat(item: Entry): { kind: FeedKind; description: string } {
  if (!tour(item)) return { kind: item.format, description: artworkLabels[item.format] };

  const clip = templateClips(item.recipe.id)[0];
  const film = !!(clip || item.previewSrc);
  const seconds = Math.round(clip?.previewSeconds ?? duration(item.recipe));
  if (clip?.previewSeconds && seconds !== duration(item.recipe)) {
    return { kind: 'reel', description: `Reel, ${seconds}s preview, ${duration(item.recipe)}s Remix` };
  }
  return {
    kind: film ? 'reel' : 'preview',
    description: `Reel, ${seconds}s${clip?.loop ? ' loop' : ''}${film ? '' : ', photo preview'}`,
  };
}

const picks = (...ids: (number | string)[]) =>
  ids.flatMap((id): Entry[] => {
    const item = typeof id === 'number' ? verticalById.get(id) : ideas.find((idea) => idea.id === id);
    return item ? [item] : [];
  });
const opening = picks(
  'p09',
  1025,
  'p17',
  1035,
  'p22',
  'p01',
  9001,
  'p03',
  1026,
  'p08',
  1005,
  'p18',
  1003,
  'p27',
  1015,
  'p02',
  1047,
  'p28',
  0,
);
const spotlight = picks(1026, 1035, 'p09', 9001, 1025, 'p01', 1016);

// Keep the opening edit intact. Interleave the remaining formats in proportion
// to their catalog sizes so smaller collections don't disappear halfway down.
export function cinemaCatalog(artwork: SocialIdea[]) {
  const entries = new Map([...artwork, ...allVerticalCards].map((item) => [key(item), item]));
  const wall = opening.flatMap((item) => {
    const found = entries.get(key(item));
    entries.delete(key(item));
    return found ? [found] : [];
  });
  const groups = new Map<string, Entry[]>();
  for (const item of entries.values()) {
    const format = tour(item) ? (playable(item) ? 'film' : 'storyboard') : item.format;
    const items = groups.get(format) ?? [];
    items.push(item);
    groups.set(format, items);
  }
  const queues = Array.from(groups.values(), (items) => ({ items, size: items.length, used: 0 }));
  const due = (q: (typeof queues)[number]) => (q.used + 0.5) / q.size;
  while (queues.length) {
    const queue = queues.reduce((a, b) => (due(a) <= due(b) ? a : b));
    // Artwork is shared across many templates. Prefer a fresh cover, headline
    // and category, falling back to the next item rather than dropping a design.
    const recent = wall.slice(-10);
    const images = new Set(recent.map(cover));
    const headlines = new Set(recent.map(title));
    const fresh = (item: Entry) => !images.has(cover(item)) && !headlines.has(title(item));
    const categories = new Set(recent.slice(-5).map((item) => item.group));
    const different = queue.items.findIndex((item) => fresh(item) && !categories.has(item.group));
    const index = different >= 0 ? different : Math.max(0, queue.items.findIndex(fresh));
    wall.push(...queue.items.splice(index, 1));
    if (++queue.used === queue.size) queues.splice(queues.indexOf(queue), 1);
  }

  const featured = new Set(spotlight.map(key));
  return {
    wall,
    tours: wall.filter(tour),
    // The rotating hero should never promise playback for a photo-only tour.
    featured: [
      ...spotlight,
      ...wall.filter((item) => !featured.has(key(item)) && (playable(item) || !tour(item))),
    ],
  };
}

export type WallSize = { width: number; gap: number; columns: number };

// Size from the artwork ratios, independent of network and image decode timing.
export function arrange(entries: Entry[], { width, gap, columns }: WallSize, loop: boolean) {
  const tile = Math.max(1, (width - gap * (columns - 1)) / columns);
  const ends = Array<number>(columns).fill(0);
  const counts = ends.slice();
  const slots = entries.map((item) => {
    const top = Math.min(...ends);
    const column = ends.indexOf(top);
    const height = tile * (tour(item) ? 1.5 : item.id === 'p09' ? 1.06 : 1.25);
    ends[column] += height + gap;
    counts[column]++;
    return { item, top, height, column, left: column * (tile + gap), width: tile };
  });
  const height = Math.max(...ends);
  // Spread the small difference across the whole column so the next pass
  // joins it with exactly one gutter, including at the shortest column.
  if (loop && entries.length > columns) {
    const used = ends.map(() => 0);
    for (const slot of slots) {
      const i = slot.column;
      const extra = (height - ends[i]) / counts[i];
      slot.top += used[i]++ * extra;
      slot.height += extra;
    }
  }
  return { slots, height };
}
