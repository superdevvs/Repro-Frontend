// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { V4Workspace } from '@/components/studio/v4/types';
import { studioWorkspaceService as work } from '@/services/studioWorkspaceService';
import { studioVideoService as video } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog, VideoPrice, VideoTimeline } from '@/features/studio-video/types';
import { MediaContext } from '../media/useStudioMedia';
import { shootPhotos } from '../media/mediaApi';
import { Takes } from './Takes';
import { matchPhotos, shootPhoto } from './takePhotos';
import { filmCard } from './verticals';
import * as quality from './photoQuality';

const auth = vi.hoisted(() => ({ user: { role: 'editing_manager' }, isImpersonating: false }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => auth }));
vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('@/components/studio/v4/StudioImage', () => ({ StudioImage: () => null }));
vi.mock('@/components/studio/v4/MediaPicker', () => ({ MediaPicker: () => null }));
vi.mock('@/features/studio-video/VideoInterest', () => ({ VideoInterest: () => null }));

const recipe = filmCard(1005).recipe;
const golden = filmCard(1015).recipe;
const photos = shootPhotos({
  id: 'home',
  address: 'Willow Lane',
  city: '',
  state: '',
  zip: '',
  shootId: 48,
  coverId: '1',
  assetCount: 6,
  assets: ['Exterior', 'Foyer', 'Living', 'Patio', 'Pool', 'Deck'].map((name, i) => ({
    id: String(i + 1),
    thumbnail: 'image-' + i,
    fileId: i + 1,
    mime: 'image/jpeg',
    name,
  })),
});

function setup(
  role: string,
  {
    impersonating = false,
    mobile = false,
    empty = false,
    plan = recipe,
    selection = photos,
    clips = false,
    setupKey = 'staff-test',
  } = {},
) {
  auth.user.role = role;
  auth.isImpersonating = impersonating;
  vi.stubGlobal('matchMedia', () => ({
    matches: mobile,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(work, 'list').mockResolvedValue([]);
  vi.spyOn(video, 'catalog').mockResolvedValue({
    creation: { enabled: clips, continuousReel: true },
    effects: [],
  } as VideoCatalog);
  let draft: V4Workspace;
  vi.spyOn(video, 'validateTimeline').mockImplementation(async (timeline) => timeline as VideoTimeline);
  vi.spyOn(work, 'create').mockImplementation(async (input) => {
    draft = { ...input, id: 'reel', version: 5, status: 'draft' } as V4Workspace;
    return draft;
  });
  vi.spyOn(video, 'price').mockResolvedValue({ required: false } as VideoPrice);
  vi.spyOn(work, 'run').mockImplementation(async () => ({ ...draft, status: 'generating', progress: 15 }));
  vi.spyOn(work, 'get').mockImplementation(async () => ({
    ...draft,
    status: 'completed',
    videoFiles: {
      clips: { [draft.config.timeline.variants[0].clips[0].id]: 'private-preview' },
      renders: {},
    },
  }));
  const delivered = vi.fn();
  const openMedia = vi.fn();
  const signal = new AbortController().signal;
  render(
    <MediaContext.Provider
      value={{
        provided: true,
        restoring: false,
        selection: empty ? [] : selection,
        openMedia,
        clearMedia: vi.fn(),
      }}
    >
      <Takes
        recipe={plan}
        setupKey={setupKey}
        index={0}
        check={() => signal}
        autoAttach
        startWithPhotos
        close={vi.fn()}
        onClips={delivered}
      />
    </MediaContext.Provider>,
  );
  return { openMedia, delivered };
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const action = (name: string | RegExp) => screen.getByRole('button', { name });
const stage = () =>
  screen.getByLabelText('Reel workflow').querySelector('[aria-current="step"]')?.textContent;

const milo = filmCard(1003).recipe;
const angles = ['Kitchen', 'Balcony', 'Deck west', 'Living', 'Dining', 'Yard south', 'Yard north', 'Deck east']
  .map((name, i) => ({ ...photos[0], name, id: String(i + 1), fileId: i + 1 }));
const photo = (n: number) => screen.getByLabelText('Photo for shot ' + n) as HTMLSelectElement;
const loopRoute = () => milo.shots.map((_, i) => photo(i + 1).value);

it('reserves every room for unlabeled loop selections before filling repeated angles', () => {
  const views = angles.map((item) => shootPhoto({ ...item, name: 'DSC' + item.id + '.jpg' }));
  const ordered = (count: number) =>
    matchPhotos(milo.shots, views.slice(0, count), true, milo.loop).map((item) => item.fileId);
  expect(ordered(4)).toEqual([]);
  expect(ordered(5)).toEqual([1, 2, 3, 4, 1, 5, 5, 1]);
  expect(ordered(7)).toEqual([1, 2, 3, 4, 5, 6, 7, 1]);
  expect(matchPhotos(milo.shots, [...views, { ...views[0], shootId: 12 }], true, milo.loop)).toEqual([]);
});

it('matches the deck in the signed-in picker and changes both ends when either photo is replaced', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-02T12:00:00Z'));
  const { openMedia } = setup('client', { plan: milo, selection: angles });
  await screen.findByLabelText('Photo for shot 8');
  expect([photo(1).value, photo(5).value].sort()).toEqual(['file:3', 'file:8']);
  expect(loopRoute().slice(1, 4)).toEqual(['file:4', 'file:5', 'file:1']);
  expect(loopRoute().slice(5, 7).sort()).toEqual(['file:6', 'file:7']);
  expect(photo(8).value).toBe(photo(1).value);
  expect(screen.getByText(/Scenes 1 and 8 share/)).toBeTruthy();
  fireEvent.change(photo(8), { target: { value: 'file:2' } });
  expect(photo(1).value).toBe('file:2');
  fireEvent.change(photo(1), { target: { value: 'file:3' } });
  expect(photo(8).value).toBe('file:3');
  fireEvent.click(action('Change photos'));
  expect(openMedia).toHaveBeenCalledWith(expect.objectContaining({ min: 1, max: 7 }));
  const picker = openMedia.mock.calls[0][0];
  expect(picker.selected).toHaveLength(7);
  const selected = angles.filter((item) => item.fileId !== 2);
  await act(async () => picker.onApply(selected));
  await screen.findByText('Robbie’s picks');
  const reviewed = loopRoute();
  expect(reviewed.slice(0, -1).sort()).toEqual(selected.map((p) => 'file:' + p.fileId).sort());
  expect(reviewed[7]).toBe(reviewed[0]);
  fireEvent.click(action('Review video order'));
  await waitFor(() => expect(work.create).toHaveBeenCalledTimes(1));
  const draft = vi.mocked(work.create).mock.calls[0][0];
  expect(draft.media).toHaveLength(7);
  expect(draft.config.timeline.variants[0].clips.map((c) => c.mediaId)).toEqual(reviewed);
  expect(work.run).not.toHaveBeenCalled();
});

it('keeps the opening and return linked through staff swaps and reopens edits from authorized photos', async () => {
  const options = { plan: milo, selection: angles, mobile: true, setupKey: 'staff-milo' };
  setup('editing_manager', options);
  await screen.findByLabelText('Photo for shot 8');
  const select = (n: number) => fireEvent.click(action(new RegExp('^Scene ' + n + ',')));
  const original = loopRoute();
  select(8);
  fireEvent.click(action('Move photo 8 earlier'));
  expect(photo(1).value).toBe(original[6]);
  expect(photo(8).value).toBe(original[6]);
  expect(photo(7).value).toBe(original[0]);
  select(7);
  fireEvent.click(action('Move photo 7 later'));
  expect(loopRoute()).toEqual(original);
  select(1);
  fireEvent.click(action('Move photo 1 later'));
  expect(photo(8).value).toBe(original[1]);
  select(2);
  fireEvent.click(action('Move photo 2 earlier'));
  expect(loopRoute()).toEqual(original);
  fireEvent.change(photo(2), { target: { value: 'file:2' } });
  expect(photo(8).value).toBe(original[0]);
  const edited = loopRoute();
  cleanup();
  setup('editing_manager', options);
  await screen.findByText(/Recovered scene edits/);
  expect(loopRoute()).toEqual(edited);
  expect(work.create).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
  expect(sessionStorage.getItem('staff-milo:loop:0,1,2,3,4,5,6,7')).toBeTruthy();
});

it('saves a locked loop as a draft with no pricing or generation', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-29T12:00:00Z'));
  setup('client', { plan: milo, selection: angles });
  await screen.findByLabelText('Photo for shot 8');
  expect(photo(8).value).toBe(photo(1).value);
  fireEvent.click(action('Save shot plan'));
  await waitFor(() => expect(work.create).toHaveBeenCalledTimes(1));
  expect(video.price).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});

it('delivers an approved clean Classic for a client after launch and charges only the reviewed amount', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2027-01-01T05:00:01Z'));
  const plan = { ...filmCard(0).recipe, showText: false };
  const { delivered } = setup('client', { plan, mobile: true });
  vi.mocked(video.price).mockResolvedValue({
    required: true, available: true,
    pricing: { totalPriceCents: 1350, creditCostCents: 1350, versions: 1, aiClips: 1, reusedClips: 0, lines: [] },
    credits: { available: true, availableCents: 5000, shortfallCents: 0, reason: null },
    card: { available: true, reason: null },
  });
  await screen.findByLabelText('Photo for shot 3');
  fireEvent.click(action('Review video order'));
  const confirm = await screen.findByRole('button', { name: /Use editing credit · \$13\.50/ });
  expect(screen.getByText(/Captions are off/)).toBeTruthy();
  expect(work.run).not.toHaveBeenCalled();
  expect(vi.mocked(work.create).mock.calls[0][0].config.timeline.continuousReel).toMatchObject({
    templateId: 1089, hideCaptions: true,
  });
  fireEvent.click(confirm);
  await screen.findByRole('progressbar', { name: 'Reel generation' });
  expect(work.run).toHaveBeenCalledExactlyOnceWith('reel', 'generate', {
    version: 5, requestId: 'takes-reel-5', billing: { funding: 'credits', expectedCents: 1350 },
  });
  expect(delivered).not.toHaveBeenCalled();
  fireEvent.click(action('Refresh'));
  await waitFor(() => expect(delivered).toHaveBeenCalledOnce());
  expect(delivered.mock.calls[0][2].plan).toMatchObject({ templateId: 1089, hideCaptions: true });
});

it('regenerates a loop with the return still linked and restores both ends on undo', async () => {
  setup('superadmin', { plan: milo, selection: angles });
  await screen.findByText('Robbie’s picks');
  const before = loopRoute();
  const directions = () => milo.shots.map(
    (_, i) => (screen.getByLabelText('Direction for shot ' + (i + 1)) as HTMLTextAreaElement).value,
  );
  const original = directions();
  fireEvent.click(action('Regenerate'));
  const next = loopRoute();
  expect(next[7]).toBe(next[0]);
  expect(next.every((id) => angles.some((photo) => 'file:' + photo.fileId === id))).toBe(true);
  expect(directions()).not.toEqual(original);
  fireEvent.click(action('Undo regeneration'));
  expect(loopRoute()).toEqual(before);
  expect(directions()).toEqual(original);
  expect(work.create).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});

it.each(['editing_manager', 'superadmin'])(
  'guides a direct %s through editable scenes and explicit approval',
  async (role) => {
    const { delivered } = setup(role, { mobile: role === 'editing_manager' });
    const shot = await screen.findByRole('button', { name: /^Scene 4,.*seconds/ });
    expect(stage()).toContain('Scenes');
    fireEvent.click(shot);
    expect(shot.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    const editor = screen.getByRole('textbox', { name: 'Direction for shot 4' });
    fireEvent.change(editor, { target: { value: '' } });
    expect((action('Review video order') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(action('Previous scene'));
    fireEvent.click(action('Go to scene 4'));
    fireEvent.change(editor, { target: { value: 'Follow the path to the pool' } });
    fireEvent.click(action('Move photo 4 earlier'));
    expect(work.create).not.toHaveBeenCalled();
    fireEvent.click(action('Review video order'));
    const approve = await screen.findByRole('button', { name: 'Approve and generate tour' });
    expect(stage()).toContain('Review');
    expect(screen.getByText(/uses provider resources/i)).toBeTruthy();
    expect(work.run).not.toHaveBeenCalled();
    fireEvent.click(approve);
    await screen.findByRole('progressbar', { name: 'Reel generation' });
    expect(stage()).toContain('Generate');
    expect(work.run).toHaveBeenCalledTimes(1);
    expect(work.run).toHaveBeenCalledWith('reel', 'generate', { version: 5, requestId: 'takes-reel-5' });
    expect(delivered).not.toHaveBeenCalled();
    fireEvent.click(action('Refresh'));
    await waitFor(() => expect(delivered).toHaveBeenCalledTimes(1));
    expect(stage()).toContain('Edit');
    expect(work.run).toHaveBeenCalledTimes(1);
  },
);

it('reserves the last beat for the opening photo in the loop picker', async () => {
  const { openMedia } = setup('editing_manager', { empty: true });
  fireEvent.click(await screen.findByRole('button', { name: /Scene 1,.*Choose photos/ }));
  expect(recipe.loop).toBe(true);
  expect(openMedia).toHaveBeenCalledWith(expect.objectContaining({ min: 1, max: recipe.shots.length - 1 }));
  expect(work.create).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});

it('lets Robbie choose from more photos than the scene count on a non-looping Reel', async () => {
  const { openMedia } = setup('editing_manager', { empty: true, plan: golden });
  fireEvent.click(await screen.findByRole('button', { name: /Scene 1,.*Choose photos/ }));
  expect(openMedia).toHaveBeenCalledWith(expect.objectContaining({ min: 1, max: 200 }));
  expect(work.create).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});

it('explains the presenter photo blocker before approval', async () => {
  setup('superadmin');
  const summary = await screen.findByText(/^Presenter ·/);
  fireEvent.click(summary);
  fireEvent.click(action('My photo'));
  expect(await screen.findByText(/Add a photo in Presenter/)).toBeTruthy();
  expect((action('Review video order') as HTMLButtonElement).disabled).toBe(true);
  expect(work.create).not.toHaveBeenCalled();
});

it.each([
  ['admin', false],
  ['superadmin', true],
] as const)('leaves %s with impersonation %s on the normal workflow', async (role, impersonating) => {
  setup(role, { impersonating });
  await waitFor(() => expect(screen.getByLabelText('Direction for shot 6')).toBeTruthy());
  expect(screen.queryByLabelText('Reel workflow')).toBeNull();
  expect(work.run).not.toHaveBeenCalled();
});

const numbered = Array.from({ length: 13 }, (_, i) => ({
  ...photos[0],
  id: String(i + 1),
  fileId: i + 1,
  name: '49 N 12th St-00' + (i + 10) + '.jpg',
}));
const route = () =>
  golden.shots.map((_, i) => ({
    id: (screen.getByLabelText('Photo for shot ' + (i + 1)) as HTMLSelectElement).value,
    prompt: (screen.getByLabelText('Direction for shot ' + (i + 1)) as HTMLTextAreaElement).value,
  }));

it('preselects the best views, changes every visual beat, and reviews exactly what is visible', async () => {
  const scores = new Map(
    numbered.map((item, i) => ['file:' + item.fileId, { score: i / 13, signature: [] }]),
  );
  vi.spyOn(quality, 'inspectPhotos').mockResolvedValue(scores);
  const { openMedia } = setup('superadmin', { plan: golden, selection: numbered, clips: true });
  await screen.findByText('Robbie’s picks');
  const first = route();
  expect(first[0].id).toBe('file:13');
  expect(new Set(first.map((x) => x.id)).size).toBe(8);
  expect(screen.queryByText(/matched by name/)).toBeNull();
  fireEvent.click(action('Change photos'));
  const picker = openMedia.mock.calls[0][0];
  expect(picker.selected).toHaveLength(13);
  expect(picker.selected.slice(0, 8).map((item: (typeof photos)[number]) => 'file:' + item.fileId)).toEqual(
    first.map((x) => x.id),
  );
  fireEvent.change(screen.getByLabelText('Direction for shot 2'), {
    target: { value: 'Manual camera move' },
  });
  const manual = route();
  fireEvent.click(action('Regenerate'));
  const next = route();
  expect(next.map((s) => s.id)).not.toEqual(first.map((s) => s.id));
  expect(next.every((s, i) => s.prompt !== first[i].prompt)).toBe(true);
  expect(video.validateTimeline).not.toHaveBeenCalled();
  expect(work.create).not.toHaveBeenCalled();
  fireEvent.click(action('Undo regeneration'));
  expect(route()).toEqual(manual);
  fireEvent.click(action('Regenerate'));
  expect(route()).toEqual(next);
  fireEvent.click(action('Review video order'));
  await screen.findByText('Approve and generate tour');
  const timeline = vi.mocked(work.create).mock.calls[0][0].config.timeline;
  expect(timeline.continuousReel.beats.map((b) => b.caption)).toEqual(golden.shots.map((s) => s.line));
  expect(
    timeline.variants[0].clips.map((c) => ({
      id: c.mediaId,
      prompt: 'prompt' in c.effect && c.effect.prompt,
    })),
  ).toEqual(next);
  expect(work.run).not.toHaveBeenCalled();
});

it('uses the highlighted scene for a separate clip and keeps the full plan on return', async () => {
  const { openMedia } = setup('editing_manager', { plan: golden, selection: numbered, clips: true });
  await screen.findByText('Robbie’s picks');
  fireEvent.click(action('Regenerate'));
  fireEvent.click(action(/^Scene 5,/));
  const before = route();
  fireEvent.click(action('Only scene 5 · 5s'));
  expect(screen.getByText(/One separately priced clip/)).toBeTruthy();
  fireEvent.click(action('Change photos'));
  expect(openMedia).toHaveBeenCalledWith(expect.objectContaining({ preserveSelection: true, max: 1 }));
  expect((screen.getByLabelText('Photo for shot 5') as HTMLSelectElement).value).toBe(before[4].id);
  expect((screen.getByLabelText('Direction for shot 5') as HTMLTextAreaElement).value).toBe(before[4].prompt);
  fireEvent.click(action('Full Reel · 30s'));
  expect(route()).toEqual(before);
  expect(work.run).not.toHaveBeenCalled();
});

it('ignores late comparisons after a new selection, including one photo reused for all scenes', async () => {
  const inspect = vi.spyOn(quality, 'inspectPhotos');
  let release: () => void;
  inspect.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = () => resolve(new Map());
      }),
  );
  const { openMedia } = setup('superadmin', { plan: golden, selection: numbered });
  await screen.findByText('Robbie is comparing photos…');
  expect((action('Review video order') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(action('Choose photos'));
  await act(async () => openMedia.mock.calls[0][0].onApply([numbered[4]]));
  await screen.findByText('Robbie’s picks');
  await act(async () => release());
  expect(inspect.mock.calls[0][1].aborted).toBe(true);
  const first = golden.shots.map(
    (_, i) => (screen.getByLabelText('Direction for shot ' + (i + 1)) as HTMLTextAreaElement).value,
  );
  expect(screen.getAllByRole('button', { name: /^Scene \d+,.*49 N 12th St-0014.jpg/ })).toHaveLength(8);
  fireEvent.click(action('Regenerate'));
  expect(
    first.every(
      (prompt, i) =>
        (screen.getByLabelText('Direction for shot ' + (i + 1)) as HTMLTextAreaElement).value !== prompt,
    ),
  ).toBe(true);
  expect(work.run).not.toHaveBeenCalled();
});
