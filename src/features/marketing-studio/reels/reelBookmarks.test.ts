// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { readStudioBookmarks, reelBookmarkId, reelBookmarkKeys, writeStudioBookmarks } from './reelBookmarks';

const ideas = 'marketing-studio:ideas:7';
const videos = 'studio-video-bookmarks:7';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

it('merges both collections for the signed-in account and counts only videos in the gallery', () => {
  localStorage.setItem(ideas, JSON.stringify(['p01', 'reel-0', 'private-tour', 'reel-1026']));
  localStorage.setItem(videos, JSON.stringify(['0', '1001', '1026', '1001']));
  const favorites = readStudioBookmarks('7');
  expect(favorites).toEqual(['p01', 'private-tour', 'reel-1026', 'reel-1001']);
  expect(reelBookmarkKeys(favorites)).toEqual(['0', '1026', '1001']);
  expect(readStudioBookmarks('8')).toEqual([]);
});

it('removes a legacy bookmark from both collections without dropping non-video favorites', () => {
  localStorage.setItem(ideas, JSON.stringify(['p01', 'story-12', 'private-tour']));
  localStorage.setItem(videos, JSON.stringify(['0', '1026']));
  writeStudioBookmarks('7', readStudioBookmarks('7').filter((id) => id !== reelBookmarkId('0')));
  expect(JSON.parse(localStorage.getItem(ideas)!)).toEqual(['p01', 'story-12', 'reel-1026']);
  expect(JSON.parse(localStorage.getItem(videos)!)).toEqual(['1026']);
  expect(readStudioBookmarks('7')).toEqual(['p01', 'story-12', 'reel-1026']);
});

it('writes the classic alias once and leaves the other account untouched', () => {
  expect(writeStudioBookmarks('7', ['p01', 'reel-0', reelBookmarkId('0'), reelBookmarkId('1026')])).toBe(true);
  writeStudioBookmarks('8', []);
  expect(JSON.parse(localStorage.getItem(ideas)!)).toEqual(['p01', 'private-tour', 'reel-1026']);
  expect(JSON.parse(localStorage.getItem(videos)!)).toEqual(['0', '1026']);
});

it('recovers from a malformed collection independently and ignores invalid video keys', () => {
  localStorage.setItem(ideas, 'broken');
  localStorage.setItem(videos, JSON.stringify(['0', null, 'other', '1x', '1026']));
  expect(readStudioBookmarks('7')).toEqual(['private-tour', 'reel-1026']);
  localStorage.setItem(ideas, JSON.stringify(['p01', null]));
  localStorage.setItem(videos, '{}');
  expect(readStudioBookmarks('7')).toEqual(['p01']);
});

it('allows session-only use when browser storage is unavailable', () => {
  const blocked = () => {
    throw new Error('Storage blocked');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
  expect(readStudioBookmarks('7')).toEqual([]);
  expect(writeStudioBookmarks('7', ['private-tour'])).toBe(false);
});
