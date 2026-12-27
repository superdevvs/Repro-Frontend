// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { workspaceSources } from '@/services/studioWorkspaceService';
import type { StudioMediaItem } from '../media/types';
import { suggestPhotos, directScene } from './robbiePlan';
import { shootPhoto } from './takePhotos';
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

it('preserves required template actions, captions and presenter replacements in regenerated scenes', () => {
  const photo = shootPhoto(items[0]);
  for (const { recipe } of allVerticalCards) {
    const host = defaultHost(recipe.id);
    for (const [i, shot] of recipe.shots.entries()) {
      const alternate = directScene(recipe, i, photo, 1, host);
      expect(alternate.prompt.length, recipe.name).toBeLessThanOrEqual(300);
      expect(alternate.prompt.trim()).not.toBe('');
      if ([1, 1042, 1122, 1125].includes(recipe.id))
        expect(alternate.prompt).toContain(shot.motion.slice(shot.motion.indexOf('. ') + 2));
    }
  }
  const replacement = directScene(filmCard(1005).recipe, 0, photo, 1, { mode: 'female' });
  expect(replacement.prompt).toContain('presenter welcomes');
  expect(replacement.prompt).not.toMatch(/Gus/);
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
