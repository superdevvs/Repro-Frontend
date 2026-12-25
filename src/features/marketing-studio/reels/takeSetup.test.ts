// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import type { V4Media } from '@/components/studio/v4/types';
import { forgetShots, rememberShots, restoreShots } from './takeSetup';

const key = 'video-setup';
const photo = (fileId: number, shootId = 11): V4Media => ({
  fileId,
  shootId,
  id: 'file:' + fileId,
  name: 'Listing photo',
  url: 'private-url',
  thumbnailUrl: 'private-thumbnail',
  kind: 'image',
});

afterEach(() => forgetShots(key));

it('recovers shot order and text using only newly selected media', () => {
  rememberShots(key, [photo(3), photo(2)], { 0: 'Pan left', 1: '' });
  expect(JSON.parse(sessionStorage.getItem(key)!)).toEqual({
    order: ['11/3', '11/2'],
    directions: { 0: 'Pan left', 1: '' },
  });
  const fresh = { ...photo(3), url: 'renewed' };
  const result = restoreShots(key, [photo(2), fresh], [0, 1]);
  expect(result?.photos[0]).toBe(fresh);
  expect(result?.directions).toEqual({ 0: 'Pan left', 1: '' });
  forgetShots(key);
  expect(restoreShots(key, [photo(2), fresh], [0, 1])).toBeUndefined();
});

it('ignores other shoots, missing photos, duplicate and corrupt records', () => {
  rememberShots(key, [photo(3), photo(2)], { 0: 'Pan left' });
  expect(restoreShots(key, [photo(3, 12), photo(2)], [0, 1])).toBeUndefined();
  expect(restoreShots(key, [photo(3)], [0])).toBeUndefined();
  rememberShots(key, [photo(3), photo(3)], {});
  expect(restoreShots(key, [photo(3), photo(2)], [0, 1])).toBeUndefined();
  sessionStorage.setItem(key, '{');
  expect(restoreShots(key, [photo(3)], [0])).toBeUndefined();
});

it('keeps upload references out of tab storage', () => {
  const upload = { ...photo(3), fileId: undefined, mediaRef: 'private-upload' };
  rememberShots(key, [photo(2), upload], { 0: 'Pan left' });
  expect(sessionStorage.getItem(key)).toBeNull();
});

it('recovers corrected scene assignments from a larger authorized pool, only for the same shot count', () => {
  const pool = [photo(1), photo(2), photo(3)];
  rememberShots(key, [pool[2], pool[1]], { 1: 'Wide shot' });
  expect(restoreShots(key, pool, [0, 1])).toEqual({
    photos: [pool[2], pool[1]],
    directions: { 1: 'Wide shot' },
  });
  expect(restoreShots(key, pool, [0])).toBeUndefined();
});
