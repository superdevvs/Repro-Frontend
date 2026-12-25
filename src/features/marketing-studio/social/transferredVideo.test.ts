import { afterEach, expect, it, vi } from 'vitest';
import { createDesign, type SocialDesign } from './editorModel';
import type { Saved } from './studioApi';
import { rememberTransferredVideo, takeTransferredVideo, transferredVideoExpiry } from './transferredVideo';

const asset = { id: 'upload', mime: 'video/mp4', name: 'house.mp4' };

function draft() {
  const design = createDesign('reel', [
    { id: asset.id, name: asset.name, kind: 'video', url: '', duration: 18 },
  ]);
  design.template = 'blank';
  design.muteClips = false;
  Object.assign(design.scenes[0], { duration: 18, motion: 'still', shade: 0 });
  const row: Saved = {
    id: 'social',
    version: 1,
    updatedAt: '',
    format: 'reel',
    title: 'House',
    listingId: null,
    assetIds: [asset.id],
    document: structuredClone(design),
  };
  const live = structuredClone(design);
  live.scenes[0].media!.url = 'blob:private';
  return { design, row, live };
}

afterEach(() => {
  vi.useRealTimers();
});

it('only reuses a proven vertical export once, allowing a separate post caption', () => {
  const { row, design, live } = draft();
  expect(takeTransferredVideo('client', row, live)).toBeUndefined();
  rememberTransferredVideo('client', row, design, asset, 30_000_000);
  live.postCaption = 'New caption';
  expect(transferredVideoExpiry('other', row, live)).toBeUndefined();
  expect(transferredVideoExpiry('client', row, live)).toBeGreaterThan(Date.now());
  expect(takeTransferredVideo('client', row, live)).toBe(asset.id);
  expect(transferredVideoExpiry('client', row, live)).toBeUndefined();
  expect(takeTransferredVideo('client', row, live)).toBeUndefined();
});

it('recognizes empty text normalized by the API', () => {
  const { row, design, live } = draft();
  const cleared = { headline: null, subtitle: null, eyebrow: null, caption: null };
  if ('scenes' in row.document) Object.assign(row.document.scenes[0], cleared);
  Object.assign(live.scenes[0], cleared);
  rememberTransferredVideo('client', row, design, asset, 1500);
  expect(takeTransferredVideo('client', row, live)).toBe(asset.id);
});

it('rejects a changed account, draft, revision, listing, saved document or asset list', () => {
  const { row, design, live } = draft();
  const remember = () => rememberTransferredVideo('client', row, design, asset, 1500);
  remember();
  expect(takeTransferredVideo('other', row, live)).toBeUndefined();
  for (const changes of [
    { id: 'other' },
    { version: 2 },
    { listingId: 'shoot' },
    { document: { ...design, muteClips: true } },
    { assetIds: ['unrelated'] },
    { assetIds: [asset.id, 'extra'] },
  ]) {
    remember();
    expect(takeTransferredVideo('client', { ...row, ...changes }, live)).toBeUndefined();
  }
});

const edits: [string, (d: SocialDesign) => void][] = [
  ['mute', (d) => (d.muteClips = true)],
  ['music', (d) => (d.soundtrack = 'piano')],
  ['resize', (d) => (d.width = 720)],
  ['addition', (d) => d.scenes.push(d.scenes[0])],
  ['overlay', (d) => (d.scenes[0].headline = 'Sold')],
  ['crop', (d) => (d.scenes[0].zoom = 1.5)],
  ['trim', (d) => (d.scenes[0].trim = 1)],
  ['replacement', (d) => (d.scenes[0].media!.id = 'other')],
  ['unavailable', (d) => (d.scenes[0].media!.url = '')],
  ['pending changes', (d) => (d.pendingEdits = ['pending'])],
];
it.each(edits)('requires a new render after %s', (_, edit) => {
  const { row, design, live } = draft();
  rememberTransferredVideo('client', row, design, asset, 1500);
  edit(live);
  expect(takeTransferredVideo('client', row, live)).toBeUndefined();
});

it('falls back for invalid files, over-limit exports and expired transfers', () => {
  vi.useFakeTimers();
  const { row, design, live } = draft();
  for (const bytes of [0, 30_000_001]) {
    rememberTransferredVideo('client', row, design, asset, bytes);
    expect(takeTransferredVideo('client', row, live)).toBeUndefined();
  }
  rememberTransferredVideo('client', row, design, { ...asset, mime: 'video/webm' }, 1500);
  expect(takeTransferredVideo('client', row, live)).toBeUndefined();
  rememberTransferredVideo('client', row, design, asset, 1500);
  vi.advanceTimersByTime(15 * 60_000);
  expect(takeTransferredVideo('client', row, live)).toBeUndefined();
});
