// @vitest-environment jsdom
import { writeFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { V4Workspace } from '@/components/studio/v4/types';
import { studioWorkspaceService as work } from '@/services/studioWorkspaceService';
import { studioVideoService as video } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog, VideoPrice, VideoTimeline } from '@/features/studio-video/types';
import { MediaContext } from '../media/useStudioMedia';
import { shootPhotos } from '../media/mediaApi';
import {
  canFilmContinuous,
  completedMaster,
  continuousTimeline,
  importMaster,
  needsFloorplan,
  sameContinuousOrder,
} from './continuous';
import { continuesTake, duration, sourceWindow, startAt, validRecipe } from './reelModel';
import { reelDisclosure } from './reelDisclosure';
import { matchPhotos, shootPhoto } from './takePhotos';
import { Takes } from './Takes';
import reviewed from './reviewedFilms.json';
import aliases from './filmAliases.json';
import { captionPairStart, presenterMotion, recipeCard } from './verticals';
import { allVerticalCards, continuousCards, classicCards, defaultHost, editorTemplateId, filmCard, orderTemplateId, previewFilms, templateClips, verticalById, verticalCards } from './verticals';

vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { role: 'superadmin' } }) }));
vi.mock('@/components/studio/v4/StudioImage', () => ({ StudioImage: () => null }));
vi.mock('@/components/studio/v4/MediaPicker', () => ({ MediaPicker: () => null }));

const photos = shootPhotos({
  id: 'listing',
  address: 'Demo home',
  city: '',
  state: '',
  zip: '',
  assetCount: 8,
  shootId: 24,
  coverId: '1',
  assets: ['Front', 'Living', 'Kitchen', 'Terrace', 'Pool', 'Pool 2', 'Dining', 'Yard'].map((name, i) => ({
    id: String(i),
    name,
    fileId: i + 1,
    thumbnail: 'private-' + i,
    mime: 'image/jpeg',
  })),
});
const media = photos.map(shootPhoto);
const palm = filmCard(1005, previewFilms(1005)[0].sha256).recipe;
const citrus = filmCard(1005, previewFilms(1005)[1].sha256).recipe;
const direction = palm.shots.map((s) => s.motion);
const floorplan = { shootId: 24, fileId: 99, name: 'Ground floor' };

it('opens the Mica Ridge film and its old hash with Mom, keeping Dad for Citrus Court and ID-only links', () => {
  const [mica, citrusCourt] = previewFilms(1001);
  const old = Object.keys(aliases).find(key => aliases[key] === mica.sha256);
  expect(old).toBeTruthy();
  for (const film of [mica.sha256, old]) {
    const selected = filmCard(1001, film);
    const saved = JSON.parse(JSON.stringify({ ...selected.recipe, film }));
    const reopened = recipeCard(saved);
    expect(reopened.recipe.film).toBe(mica.sha256);
    expect(reopened.tag).toBe('Female presenter');
    expect(saved.shots[0].line).toContain('Mom');
    expect(saved.shots.at(-1).line).toContain('waffles');
    const host = defaultHost(saved.id, saved.film);
    expect(host).toEqual({ mode: 'female' });
    const directions = selected.recipe.shots.map((shot, i) => presenterMotion(shot.motion, host, saved, i));
    expect(directions).toEqual(selected.recipe.shots.map(shot => shot.motion));
    const timeline = continuousTimeline(saved, media.slice(0, saved.shots.length), directions, host);
    expect(timeline.continuousReel.direction).toBe(selected.propertyCheck);
    expect(timeline.variants[0].clips[0].effect).toMatchObject({ presenter: { mode: 'female' } });
    const master = completedMaster(job(timeline, 'completed'));
    for (const open of [saved, filmCard(1001).recipe, filmCard(1005).recipe]) {
      const restored = importMaster(open, master);
      expect(restored.film).toBe(mica.sha256);
      expect(defaultHost(restored.id, restored.film)).toEqual(host);
      expect(recipeCard(restored).propertyCheck).toBe(selected.propertyCheck);
    }
    expect(continuousTimeline(saved, media.slice(0, saved.shots.length), directions,
      {mode: 'male'}).continuousReel.direction).toBeUndefined();
  }
  for (const film of [undefined, citrusCourt.sha256]) {
    const {recipe} = filmCard(1001, film);
    expect(defaultHost(1001, film)).toEqual({mode: 'male'});
    expect(recipe.shots[0].line).toContain('Dad');
    expect(recipe.shots.at(-1).line).toContain('pancakes');
    expect(recipeCard(recipe).presenter).toBeUndefined();
  }
});

it('resolves superseded film hashes only on their own template and keeps Clean paired with its Story', () => {
  const byHash = new Map<string, number>();
  for (const {recipe} of allVerticalCards) {
    const clips = templateClips(recipe.id);
    clips.forEach((clip, i) => {
      byHash.set(clip.sha256, recipe.id);
      if (clip.clean) expect(captionPairStart(clips, i)).toBe(i - 1);
    });
  }
  for (const [old, current] of Object.entries(aliases as Record<string, string>)) {
    const id = byHash.get(current);
    expect(id, current).toBeDefined();
    expect(filmCard(id, old)?.recipe.film).toBe(current);
    expect(filmCard(id === 0 ? 1 : 0, old)?.recipe.film).toBeUndefined();
  }
});

it('keeps the extended preview location out of the client generation instructions', () => {
  for (const film of templateClips(1020)) {
    const { recipe } = filmCard(1020, film.sha256);
    const timeline = continuousTimeline(recipe, media.slice(0, recipe.shots.length), recipe.shots.map(s => s.motion));
    expect(duration(recipe)).toBe(30);
    expect([timeline.continuousReel.direction, ...recipe.shots.map(s => s.motion)].join(' ')).not.toMatch(/Brett Manor/i);
  }
});

it('recovers each older home after saving, including projects created before film IDs', () => {
  for (const id of [1003, 1004, 1005, 1009]) {
    for (const film of previewFilms(id)) {
      const card = filmCard(id, film.sha256);
      const restored = JSON.parse(JSON.stringify(card.recipe));
      expect(restored.film).toBe(film.sha256);
      expect(recipeCard(restored)?.propertyCheck).toBe(card.propertyCheck);
      delete restored.film;
      expect(recipeCard(restored)?.propertyCheck).toBe(card.propertyCheck);
      const route = (selection: typeof restored) => continuousTimeline(
        selection, media.slice(0, selection.shots.length), card.recipe.shots.map(s => s.motion), defaultHost(id),
      ).continuousReel.direction;
      expect(route(restored)).toBe(route(card.recipe));
      expect(recipeCard(restored)?.propertyCheck).not.toBe(verticalById.get(id).propertyCheck);
    }
  }
});

it('orders and restores each complete loop without replacing older projects or linking different photos', () => {
  const loops = allVerticalCards.filter((card) => card.recipe.loop);
  expect(loops.map((item) => item.recipe.id).sort()).toEqual([1003, 1004, 1005, 1009]);
  const films = new Set<string>();
  for (const { recipe } of loops) {
    const [story, clean, previousFilm] = templateClips(recipe.id);
    expect([story.loop, clean.clean]).toEqual([true, true]);
    expect(filmCard(recipe.id, previousFilm.sha256).recipe.loop).toBeFalsy();
    for (const film of [story, clean]) {
      expect(film.sha256).toMatch(/^[a-f0-9]{64}$/);
      films.add(film.sha256);
      const plan = filmCard(recipe.id, film.sha256).recipe;
      expect(plan.showText).toBe(!film.clean);
      expect(validRecipe(plan)).toBe(true);
      const path = plan.shots.map((s) => s.motion);
      expect(() => continuousTimeline(plan, media, path)).toThrow(/opening photo/);
      const order = continuousTimeline(plan, [...media.slice(0, 7), media[0]], path, defaultHost(plan.id));
      expect(order.continuousReel.loop).toBe(true);
      const legacy = structuredClone(order);
      delete legacy.continuousReel.loop;
      expect(sameContinuousOrder(order, legacy)).toBe(false);
      const result = importMaster(recipe, completedMaster(job(order, 'completed')));
      expect(result.loop).toBe(true);
      expect(result.showText).toBe(!film.clean);
      expect(result.shots.at(-1).trim).toBe(25);
    }
  }
  expect(films.size).toBe(8);
  const oldOrder = tour();
  const previous = importMaster(filmCard(1005).recipe, completedMaster(job(oldOrder, 'completed')));
  expect(previous.loop).toBeFalsy();
  expect(previous.shots.map((s) => s.line)).toEqual(palm.shots.map((s) => s.line));
});
const tour = () => continuousTimeline(palm, media.slice(0, 6), direction, defaultHost(1005));
function job(timeline: VideoTimeline, status: 'draft' | 'completed'): V4Workspace {
  const first = timeline.variants[0].clips[0].id;
  return {
    id: 'workspace',
    name: 'Demo',
    presetId: 'video-editor',
    version: 5,
    status,
    media,
    config: { timeline },
    videoFiles: { clips: status === 'completed' ? { [first]: 'private-media' } : {}, renders: {} },
  } as V4Workspace;
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('makes one native 30s order for every reviewed film and keeps its exact editable windows and sound', () => {
  const films = allVerticalCards.flatMap(({ recipe }) =>
    previewFilms(recipe.id).map((f) => filmCard(recipe.id, f.sha256)),
  );
  expect(films).toHaveLength(Object.values(reviewed).flat().length);
  expect(films.length).toBeGreaterThanOrEqual(125);
  for (const { recipe, propertyCheck } of films) {
    expect(canFilmContinuous(recipe)).toBe(true);
    const timeline = continuousTimeline(
      recipe,
      media.slice(0, recipe.shots.length),
      recipe.shots.map((s) => s.motion),
      defaultHost(recipe.id, recipe.film),
      needsFloorplan(recipe.id) ? floorplan : undefined,
      propertyCheck,
    );
    if (propertyCheck) expect(timeline.continuousReel.direction).toBeTruthy();
    expect(timeline.continuousReel.direction?.length ?? 0).toBeLessThanOrEqual(500);
    expect(timeline).toMatchObject({
      format: 'portrait',
      resolution: '720p',
      continuousReel: { templateId: orderTemplateId(recipe.id) },
    });
    expect(timeline.variants[0].clips.map((c) => c.duration)).toEqual(recipe.shots.map((s) => s.sec));
    const result = importMaster(recipe, completedMaster(job(timeline, 'completed')));
    expect(result.showText).toBe(recipe.showText !== false);
    expect(validRecipe(result)).toBe(true);
    expect(duration(result)).toBe(30);
    expect(new Set(result.shots.map((s) => s.source.id)).size).toBe(1);
    result.shots.forEach((s, i) => {
      expect(s).toMatchObject({
        fx: 'cut',
        clipVolume: 1,
        line: recipe.shots[i].line,
        trim: startAt(recipe, i),
      });
      expect(sourceWindow(s, 30).rate).toBeCloseTo(1);
      expect(continuesTake(result.shots, i)).toBe(i > 0);
    });
    expect(JSON.stringify(result)).not.toContain('private-');
  }
});

it('keeps caption state in the approved order and restores clean takes from a different project', () => {
  for (const {recipe} of continuousCards.filter(({recipe}) => !recipe.loop)) {
    const order = continuousTimeline(
      { ...recipe, showText: false }, media.slice(0, recipe.shots.length),
      recipe.shots.map((s) => s.motion), defaultHost(recipe.id, recipe.film),
      needsFloorplan(recipe.id) ? floorplan : undefined,
    );
    expect(order.continuousReel.hideCaptions).toBe(true);
    expect(order.continuousReel.loop).toBeUndefined();
    const changed = structuredClone(order);
    delete changed.continuousReel.hideCaptions;
    expect(sameContinuousOrder(order, changed)).toBe(false);
    const restored = importMaster(palm, completedMaster(job(order, 'completed')));
    expect(restored).toMatchObject({ id: recipe.id, showText: false });
    expect(restored.shots.map((shot) => shot.line)).toEqual(recipe.shots.map((shot) => shot.line));
    expect(importMaster(restored, completedMaster(job(changed, 'completed'))).showText).toBe(true);
  }
});

it('keeps Beat tour out of continuous orders even after retiming to a six-scene tour', () => {
  const recipe = verticalById.get(9001)!.recipe;
  expect(canFilmContinuous(recipe)).toBe(false);
  const shots = recipe.shots.slice(0, 6).map((shot) => ({ ...shot, sec: 5 }));
  expect(canFilmContinuous({ ...recipe, shots })).toBe(false);
});

it('keeps drafts on their original IDs and recovers all 200 approved masters, even from a different editor', () => {
  expect(classicCards).toHaveLength(12);
  expect(continuousCards.map((c) => orderTemplateId(c.recipe.id)).sort((a,b)=>a-b)).toEqual(
    Array.from({length: 200}, (_,i)=>1001+i),
  );
  for (const {recipe, propertyCheck} of continuousCards) {
    expect(canFilmContinuous(recipe), recipe.name).toBe(true);
    const id = recipe.id;
    expect(editorTemplateId(orderTemplateId(id))).toBe(id);
    expect(propertyCheck?.trim().length, recipe.name).toBeGreaterThan(10);
    const route = media.slice(0, recipe.shots.length);
    if (recipe.loop) route[route.length - 1] = route[0];
    const input = continuousTimeline(recipe, route, recipe.shots.map(s=>s.motion), defaultHost(id), needsFloorplan(id) ? floorplan : undefined, propertyCheck);
    expect(input.continuousReel.templateId).toBe(orderTemplateId(id));
    const result = importMaster(palm, completedMaster(job(input, 'completed')));
    expect(result.id).toBe(id);
    expect(duration(result)).toBe(30);
    expect(result.shots.every((s,i) => s.fx==='cut' && s.trim===startAt(recipe,i) && s.line===recipe.shots[i].line)).toBe(true);
  }
});

// Opt in to the cross-repository backend test. These fixtures contain only fake file IDs.
for (const [edition, exportPath] of [
  ['story', process.env.STUDIO_TEST_CONTINUOUS_ORDERS],
  ['clean', process.env.STUDIO_TEST_CONTINUOUS_CLEAN_ORDERS],
] as const) {
  if (!exportPath) continue;
  it('exports the complete set of ' + edition + ' continuous orders for server validation', () => {
    expect(isAbsolute(exportPath) && exportPath.endsWith('.json')).toBe(true);
    const cards = allVerticalCards.filter(({ recipe }) => canFilmContinuous(recipe));
    expect(cards).toHaveLength(200);
    cards.push(filmCard(1005, previewFilms(1005)[1].sha256));
    const orders = cards.map(({ recipe, propertyCheck }) => {
      const selection = media.slice(0, recipe.shots.length);
      selection[selection.length - 1] = recipe.loop ? selection[0] : selection.at(-2);
      return continuousTimeline(
        edition === 'clean' ? { ...recipe, showText: false } : recipe,
        selection,
        recipe.shots.map((s) => s.motion),
        defaultHost(recipe.id, recipe.film),
        needsFloorplan(recipe.id) ? floorplan : undefined,
        propertyCheck,
      );
    });
    writeFileSync(exportPath, JSON.stringify(orders, null, 2), { flag: 'wx' });
  });
}

it('uses the selected crocodile plan, never mixes shoots, and declines changes after approval', () => {
  expect(citrus.shots[5].line).toMatch(/waterbed/);
  expect(palm.shots[5].line).toMatch(/deep end/);
  expect(filmCard(1005).recipe.shots.some((s) => /swim|wake|water/i.test(s.motion))).toBe(true);
  const photos = [...media.slice(0, 5), { ...media[5], shootId: 40 }];
  expect(() => continuousTimeline(palm, photos, direction)).toThrow(/one listing/);
  const before = tour();
  expect(before.variants[0].clips[0].effect).toMatchObject({
    presenter: {
      mode: 'character',
      character: 5,
      wardrobe: 'As pictured',
      delivery: 'Warm',
      framing: 'Waist up',
    },
  });
  const after = structuredClone(before);
  expect(sameContinuousOrder(before, after)).toBe(true);
  expect(sameContinuousOrder(before, { ...after, framing: 'full' })).toBe(false);
  const edited = structuredClone(before);
  edited.variants[0].clips[0].linkedToNext = true;
  expect(sameContinuousOrder(before, edited)).toBe(false);
  expect(completedMaster(job(edited, 'completed'))).toBeUndefined();
  after.continuousReel.beats[0].caption = 'Different opening';
  expect(sameContinuousOrder(before, after)).toBe(false);
  const saved = job(before, 'completed');
  saved.videoFiles.clips = {};
  expect(completedMaster(saved)).toBeUndefined();
  expect(canFilmContinuous({ ...palm, shots: palm.shots.slice(0, 5) })).toBe(false);
});

it('requires a matching plan as separate spatial guidance for each layout tour', () => {
  const layouts = [1105, 1109, 1110, 1111, 1112, 1114, 1115, 1116, 1117, 1130, 1131, 1133, 1135, 1136, 1139, 1140, 1142, 1145, 1147];
  expect(
    verticalCards
      .filter((c) => needsFloorplan(c.recipe.id))
      .map((c) => c.recipe.id)
      .sort(),
  ).toEqual(layouts);
  for (const id of layouts) {
    const story = { ...palm, id };
    const shots = media.slice(0, 6);
    expect(() => continuousTimeline(story, shots, direction)).toThrow(/matching floor plan/);
    expect(() =>
      continuousTimeline(story, shots, direction, undefined, { ...floorplan, shootId: 29 }),
    ).toThrow(/same shoot/);
    expect(() => continuousTimeline(story, shots, direction, undefined, { ...floorplan, fileId: 1 })).toThrow(
      /same shoot/,
    );
    const timeline = continuousTimeline(story, shots, direction, undefined, floorplan);
    expect(timeline.continuousReel.floorplanMediaId).toBe('file:99');
    expect(timeline.variants[0].clips.map((c) => c.mediaId)).not.toContain('file:99');
    const other = structuredClone(timeline);
    other.continuousReel.floorplanMediaId = 'file:100';
    expect(sameContinuousOrder(timeline, other)).toBe(false);
  }
  for (const id of [1111, 1114]) {
    const { recipe } = filmCard(id);
    expect([recipe.brief, ...recipe.shots.map((s) => s.line)].join(' ')).not.toMatch(
      /\bdot\b|\bmap\b|eye on the roof/i,
    );
  }
});

async function openTour(changed = false, recipe = palm) {
  const onClips = vi.fn();
  let reviewed: VideoTimeline;
  vi.spyOn(work, 'list').mockResolvedValue([]);
  vi.spyOn(video, 'catalog').mockResolvedValue({
    creation: { enabled: false, continuousReel: true },
    effects: [],
  } as VideoCatalog);
  vi.spyOn(video, 'validateTimeline').mockImplementation(async (v) => {
    reviewed = structuredClone(v as VideoTimeline);
    if (changed) reviewed.continuousReel.beats[1].caption = 'Changed by server';
    return reviewed;
  });
  vi.spyOn(work, 'create').mockImplementation(async () => job(reviewed, 'draft'));
  vi.spyOn(work, 'run').mockImplementation(async () => job(reviewed, 'completed'));
  vi.spyOn(video, 'price').mockResolvedValue({ required: false } as VideoPrice);
  const signal = new AbortController().signal;
  render(
    <MediaContext.Provider
      value={{
        provided: true,
        restoring: false,
        openMedia: vi.fn(),
        clearMedia: vi.fn(),
        selection: photos.slice(0, 6),
      }}
    >
      <Takes recipe={recipe} autoAttach check={() => signal} index={0} close={vi.fn()} onClips={onClips} />
    </MediaContext.Provider>,
  );
  await screen.findByText(/Full Reel · 30s/);
  if (needsFloorplan(recipe.id)) {
    const plan = await screen.findByLabelText('Floor plan for this shoot');
    expect((screen.getByRole('button', { name: 'Review video order' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(work.create).not.toHaveBeenCalled();
    fireEvent.change(plan, { target: { value: '99' } });
  }
  const choice = await screen.findByLabelText('Photo for shot 6');
  fireEvent.change(choice, { target: { value: 'file:5' } });
  fireEvent.change(screen.getByLabelText('Direction for shot 2'), { target: { value: 'Track the doorway' } });
  fireEvent.click(screen.getByRole('button', { name: 'Review video order' }));
  return onClips;
}

it('checks only the selected shoot and keeps the floor plan out of the photo picker and workspace', async () => {
  const load = vi.spyOn(video, 'reelFloorplans').mockResolvedValue([floorplan]);
  await openTour(false, { ...palm, id: 1111 });
  await screen.findByText('Approve and generate tour');
  expect(load).toHaveBeenCalledWith(24, expect.any(AbortSignal));
  expect(screen.getByText(/example map was finished by hand/)).toBeTruthy();
  const input = vi.mocked(work.create).mock.calls[0][0];
  expect(input.config.timeline.continuousReel.floorplanMediaId).toBe('file:99');
  expect(input.media.map((m) => m.id)).not.toContain('file:99');
  expect(video.validateTimeline).toHaveBeenCalledWith(
    expect.anything(),
    input.media.map((m) => m.id),
  );
  expect(work.run).not.toHaveBeenCalled();
});

it('approves once, deduplicates repeated photos, and delivers only the finished master', async () => {
  const attach = await openTour();
  const submit = await screen.findByText('Approve and generate tour');
  expect(work.run).not.toHaveBeenCalled();
  expect(work.create).toHaveBeenCalledOnce();
  const input = vi.mocked(work.create).mock.calls[0][0];
  expect(input.media.length).toBe(5);
  expect(input.config.timeline.variants[0].clips[1].effect).toMatchObject({ prompt: 'Track the doorway' });
  expect(attach).not.toHaveBeenCalled();
  fireEvent.click(submit);
  await waitFor(() => expect(attach).toHaveBeenCalledOnce());
  expect(work.run).toHaveBeenCalledWith('workspace', 'generate', {
    version: 5,
    requestId: 'takes-workspace-5',
  });
  expect(attach.mock.calls[0][2].source).toMatchObject({ workspace: 'workspace', duration: 30 });
  expect(attach.mock.calls[0][2].directions[1]).toBe('Track the doorway');
  expect(JSON.stringify(attach.mock.calls)).not.toContain('private-media');
});

it('never opens checkout when validation silently changes the story', async () => {
  await openTour(true);
  expect(await screen.findByText(/could not confirm every shot/)).toBeTruthy();
  expect(work.create).not.toHaveBeenCalled();
  expect(video.price).not.toHaveBeenCalled();
  expect(work.run).not.toHaveBeenCalled();
});

it('reuses the correct room for close-ups while preserving distinct views and listing boundaries',()=>{
  const shots = ['Living','Kitchen','Living','Pool','Pool','Kitchen'].map(room=>({...palm.shots[0],room:room.toLowerCase()}));
  const views = media.slice(0,6);
  expect(matchPhotos(shots,views,true).map(p=>p.name)).toEqual(['Living','Kitchen','Living','Pool','Pool 2','Kitchen']);
  expect(matchPhotos(shots,[...views,{...views[0],shootId:52}],true)).toEqual([]);
});
it('never orders a set of separately priced shots as a fallback for a disabled tour',async()=>{
  vi.spyOn(work,'list').mockResolvedValue([]);
  vi.spyOn(video,'catalog').mockResolvedValue({creation:{enabled:true,continuousReel:false},effects:[]} as VideoCatalog);
  const create=vi.spyOn(work,'create');
  render(<Takes recipe={palm} check={()=>new AbortController().signal} close={vi.fn()} onClips={vi.fn()} index={0} />);
  expect(await screen.findByText(/continuous tours are temporarily unavailable/i)).toBeTruthy();
  expect(screen.queryByText('All 6 shots')).toBeNull();
  expect(create).not.toHaveBeenCalled();
});

it('adds disclosure labels only in the editor for the matching generated shots', () => {
  const ids = [1, 1042, 1125, 1105, 1109, 1110, 1117, 1122];
  for (const id of [...ids, 1003]) {
    const {recipe, propertyCheck} = verticalById.get(id);
    const selection = media.slice(0, recipe.shots.length);
    if (recipe.loop) selection[selection.length - 1] = selection[0];
    const order = continuousTimeline(recipe, selection,
      recipe.shots.map((s) => s.motion), defaultHost(id), needsFloorplan(id) ? floorplan : undefined, propertyCheck);
    const result = importMaster(recipe, completedMaster(job(order, 'completed')));
    expect(order.continuousReel.direction).not.toMatch(/disclose|label the|label this/i);
    expect(Boolean(reelDisclosure(result, result.shots[0]))).toBe(ids.includes(id));
    expect(reelDisclosure(result, recipe.shots[0])).toBeUndefined();
    expect(reelDisclosure({...result, category: 'Robbie remix'}, result.shots[0])).toBeUndefined();
  }
});
