// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { workspaceSources } from '@/services/studioWorkspaceService';
import type { StudioMediaItem } from '../media/types';
import { suggestPhotos, directScene } from './robbiePlan';
import { roomMismatch, shootPhoto } from './takePhotos';
import { selectedPhotos, prepareMedia, selectionIssue } from './useRemixPlan';
import { allVerticalCards, defaultHost, filmCard } from './verticals';

vi.mock('@/services/api', () => ({ apiClient: {} }));
afterEach(() => vi.restoreAllMocks());
const { recipe } = filmCard(1015);
const items: StudioMediaItem[] = Array.from({ length: 12 }, (_, i) => ({
  id: 'item-' + i,
  fileId: i + 1,
  listingId: 'home',
  shootId: 51,
  name: 'Photo-' + i + '.jpg',
  url: 'preview-' + i,
  thumbnail: 'thumb-' + i,
}));

it('uses fresh releases in selection order and never widens a disallowed subset', () => {
  const subset = [items[7], items[5], items[3]];
  const released = items.slice(0, 6);
  const plan = selectedPhotos(released, subset, 'home');
  expect(plan.pool.map((p) => p.fileId)).toEqual([6, 4]);
  expect(selectedPhotos(released, [items[10]], 'home').pool).toEqual([]);
  expect(selectedPhotos(released, [{ ...items[2], shootId: 99 }], 'home').pool).toEqual([]);
  expect(selectedPhotos(released, [], 'home').pool).toHaveLength(6);
  expect(selectionIssue([items[0], { ...items[3], shootId: 88 }])).toMatch(/one listing/);
  expect(selectionIssue([items[0]], 'other')).toMatch(/this listing/);
});

it('prioritizes clean, distinct views, then changes the order without losing required references', () => {
  const photos = items.map(shootPhoto);
  photos[6].name = 'Kitchen.jpg';
  const shots = recipe.shots.map((s, i) => (i === 6 ? { ...s, room: 'Photo-9.jpg' } : s));
  const quality = new Map(
    photos.map((p, i) => [
      p.id,
      {
        score: i === 0 ? 1 : i === 1 ? 0.99 : 0.8 - i / 20,
        signature: [i === 1 ? 0.01 : i / 12],
      },
    ]),
  );
  const first = suggestPhotos(shots, photos, quality);
  expect(first[0]).toBe(photos[0]);
  expect(first[3]).toBe(photos[6]);
  expect(first[6]).toBe(photos[9]);
  expect(first).not.toContain(photos[1]);
  expect(new Set(first).size).toBe(8);
  const second = suggestPhotos(shots, photos, quality, first, 1);
  expect(second).not.toEqual(first);
  expect(second[3]).toBe(photos[6]);
  expect(second[6]).toBe(photos[9]);
  expect(suggestPhotos(shots, [photos[0], { ...photos[1], shootId: 1 }], quality)).toEqual([]);
});

it('reserves a named deck for its own scene and calls out clear filename conflicts', () => {
  const photos = ['Deck east.jpg', 'Balcony wide.jpg', 'Living Room.jpg'].map(
    (name, i) => shootPhoto({ ...items[i], name }),
  );
  const shots = ['terrace', 'deck', 'living'].map((room) => ({...recipe.shots[0], room}));
  const route = suggestPhotos(shots, photos, new Map());
  expect(route.map((item) => item.name)).toEqual(['Balcony wide.jpg', 'Deck east.jpg', 'Living Room.jpg']);
  expect(roomMismatch(shots[0], route[0])).toBeUndefined();
  expect(roomMismatch(shots[2], route[1])).toContain('living scene');
  expect(roomMismatch(shots[2], shootPhoto(items[0]))).toBeUndefined();
  expect(roomMismatch(shots[2], { ...photos[2], name: 'Twilight.jpg' })).toBeUndefined();
});

it('ranks loop photos without consuming a required room or dropping the return', () => {
  const { shots } = filmCard(1003).recipe;
  const photos = items.map(shootPhoto);
  const scores = new Map([
    [photos[6].id, { score: 1, signature: [0.2] }],
    [photos[7].id, { score: 0.99, signature: [0.21] }],
  ]);
  expect(suggestPhotos(shots, photos.slice(0, 4), scores, [], 0, true)).toEqual([]);
  const minimum = suggestPhotos(shots, photos.slice(0, 5), scores, [], 0, true);
  expect(minimum.map((p) => p.fileId)).toEqual([1, 2, 3, 4, 1, 5, 5, 1]);
  const first = suggestPhotos(shots, photos, scores, [], 0, true);
  expect(first[0]).toBe(photos[6]);
  expect(first.at(-1)).toBe(first[0]);
  expect(first).not.toContain(photos[7]);
  const next = suggestPhotos(shots, photos, scores, first, 1, true);
  expect(next.at(-1)).toBe(next[0]);
  expect(next[0]).not.toBe(first[0]);
  expect(new Set(next).size).toBe(7);
  expect(suggestPhotos(shots, [...photos, { ...photos[0], shootId: 2 }], scores, [], 0, true)).toEqual([]);
});

it('keeps deck and yard angles on their own beats when regenerating a loop', () => {
  const { shots } = filmCard(1003).recipe;
  const photos = [
    'Kitchen',
    'Balcony',
    'Deck west',
    'Living',
    'Dining',
    'Yard south',
    'Yard north',
    'Deck east',
  ].map((name, i) => shootPhoto({ ...items[i], name }));
  const first = suggestPhotos(shots, photos, new Map(), [], 0, true);
  expect(first.map((p) => p.fileId)).toEqual([3, 4, 5, 1, 8, 6, 7, 3]);
  const next = suggestPhotos(shots, photos, new Map(), first, 1, true);
  expect(next.map((p) => p.fileId)).toEqual([8, 4, 5, 1, 3, 7, 6, 8]);
});

it('preserves the approved return camera and subject action in every loop variation', () => {
  const photo = shootPhoto(items[0]);
  for (const id of [1003, 1004, 1005, 1009]) {
    const { recipe } = filmCard(id);
    const last = recipe.shots.length - 1;
    const closing = directScene(recipe, last, photo, 1, defaultHost(id));
    expect(closing.prompt).toContain(recipe.shots[last].motion);
    expect(closing.prompt).toContain('opening angle');
    expect(closing.prompt.length).toBeLessThanOrEqual(300);
    const changedHost = directScene(recipe, last, photo, 1, { mode: 'female' });
    expect(changedHost.prompt).toContain('opening angle');
    expect(changedHost.prompt).not.toContain(recipe.shots[last].motion);
  }
});

it('preserves required template actions, captions and presenter replacements in regenerated scenes', () => {
  const photo = shootPhoto(items[0]);
  for (const { recipe } of allVerticalCards) {
    const host = defaultHost(recipe.id);
    for (const [i, shot] of recipe.shots.entries()) {
      const alternate = directScene(recipe, i, photo, 1, host);
      expect(alternate.prompt.length, recipe.name).toBeLessThanOrEqual(300);
      expect(alternate.prompt.trim()).not.toBe('');
      if (recipe.id !== 1015) expect(alternate.prompt, recipe.name).toContain(shot.motion);
    }
  }
  const replacement = directScene(filmCard(1005).recipe, 0, photo, 1, { mode: 'female' });
  expect(replacement.prompt).toContain('presenter welcomes');
  expect(replacement.prompt).not.toMatch(/Gus/);
});

it('retains a custom camera cue on Golden Hour even with an unnamed reference', () => {
  const motion = 'Track left around the island. Ease past the stools.';
  const custom = { ...recipe, shots: [{ ...recipe.shots[0], motion }, ...recipe.shots.slice(1)] };
  for (const variation of [0, 1, 2, 3])
    expect(directScene(custom, 0, shootPhoto(items[0]), variation).prompt).toContain(motion);
});

it('defers local files until review and resolves only used photos once, including repeats', async () => {
  const photos = items.slice(0, 2).map((item) => ({
    ...item,
    fileId: undefined,
    shootId: undefined,
    file: new File(['local'], item.name, { type: 'image/jpeg' }),
  }));
  const upload = vi.spyOn(workspaceSources, 'upload').mockResolvedValue({
    accepted: [
      { id: 21, mediaRef: 'private', mediaType: 'image', filename: 'view.jpg', previewUrl: 'photo' },
    ],
  } as unknown as Awaited<ReturnType<typeof workspaceSources.upload>>);
  expect(selectedPhotos(items, [items[1], photos[1]]).pool).toEqual([]);
  expect(selectedPhotos(items, photos, 'home', true).pool).toEqual([]);
  const { pool } = selectedPhotos([], photos);
  const sequence = suggestPhotos(recipe.shots, pool, new Map());
  expect(upload).not.toHaveBeenCalled();
  const result = await prepareMedia([sequence[1], sequence[1]], photos, () => new AbortController().signal);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(result.map((item) => item.id)).toEqual(['upload:21', 'upload:21']);
});
