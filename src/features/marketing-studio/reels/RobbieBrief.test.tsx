// @vitest-environment jsdom
import { showcasePoster } from './reelShowcaseMedia';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { RobbieBrief } from './RobbieBrief';
import { MediaContext } from '../media/useStudioMedia';
import type { Listing } from '../social/studioApi';
import { asksForMontage, reelDirection, reelIdeas } from './reelIdeas';
import { allVerticalCards, approvedLoop, defaultHost, verticalById } from './verticals';
import { canFilmContinuous, continuousTimeline } from './continuous';
import { matchPhotos } from './takePhotos';
import { validRecipe } from './reelModel';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import type { VideoCatalog } from '@/features/studio-video/types';

vi.mock('@/services/api', () => ({ apiClient: {} }));

const listing: Listing = {
  id: 'first', shootId: 8, address: '28 Boulevard', city: '', state: '', zip: '', coverId: 'front', assetCount: 3,
  assets: ['front', 'kitchen', 'backyard'].map((id, i) => ({ id, fileId: i + 11, name: id + '.jpg', mime: 'image/jpeg' })),
};
function mount(props: Partial<ComponentProps<typeof RobbieBrief>> = {}, openMedia = vi.fn()) {
  const generate = vi.fn(async (_text: string, context: { assets: string[] }) => ({
    edit_id: 'approval-id',
    plan: {
      title: 'The Last Ray', summary: 'Find the warmest spot.', accent: '#ca52ff', pages: [],
      shots: Array.from({ length: 6 }, (_, i) => ({
        assetIndex: Math.floor(i * context.assets.length / 6), caption: 'Caption ' + i, title: 'Shot ' + i,
        motion: 'Move forward', audio: 'Soft steps', duration: 5, transition: 'wipe',
      })),
    },
  }));
  const adopt = vi.fn();
  const onBriefChange = vi.fn();
  const importVideo = vi.fn();
  const studio = { generate } as unknown as ComponentProps<typeof RobbieBrief>['studio'];
  render(
    <MediaContext.Provider value={{ selection: [], restoring: false, clearMedia: vi.fn(), provided: true, openMedia }}>
      <RobbieBrief listing={listing} close={vi.fn()} {...{ studio, adopt, onBriefChange, importVideo }} {...props} />
    </MediaContext.Provider>,
  );
  return { generate, adopt, onBriefChange, importVideo };
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('hands a named loop to the order editor with both custom lines, directions and its opening photo', async () => {
  vi.spyOn(studioVideoService, 'catalog').mockResolvedValue({
    creation: { enabled: false, continuousReel: true },
  } as VideoCatalog);
  const { generate, adopt } = mount({ initialBrief: 'Follow Milo in a seamless loop.' });
  generate.mockResolvedValueOnce({
    edit_id: 'loop-id',
    plan: {
      title: 'Milo’s return', summary: 'Go back to the door.', accent: '#D8C293', pages: [],
      shots: [4, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 5].map((duration, i) => ({
        assetIndex: [2, 1, 0, 1, 2, 1, 0, 2][i], duration, title: 'View ' + i, caption: 'Line ' + i,
        motion: 'Custom direction ' + i, audio: 'Paws', transition: 'cut',
      })),
    },
  });
  fireEvent.change(screen.getByLabelText('Opening line'), { target: { value: 'He has a plan.' } });
  fireEvent.change(screen.getByLabelText('Final invitation'), { target: { value: 'One more lap?' } });
  click('Build shot plan');
  const review = await screen.findByRole('button', { name: 'Review video order' });
  expect(generate).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    continuousReel: true, loopTemplateId: 1003, seconds: 30,
    direction: expect.stringMatching(/exactly eight scenes.*opening photo/),
  }));
  expect(screen.getAllByLabelText('Caption')).toHaveLength(8);
  expect(screen.getAllByLabelText('Camera and action')).toHaveLength(8);
  expect(adopt).not.toHaveBeenCalled();
  fireEvent.change(within(screen.getByRole('region', { name: 'Payoff' })).getByLabelText('Camera and action'),
    { target: { value: 'Circle to face Milo again.' } });
  fireEvent.click(review);
  expect(adopt).toHaveBeenCalledWith(expect.objectContaining({ id: 1003, loop: true }), 'loop-id', true, listing);
  const plan = adopt.mock.calls[0][0];
  expect(validRecipe(plan)).toBe(true);
  expect(canFilmContinuous(plan)).toBe(true);
  const photos = listing.assets.map((a) => ({
    ...a, shootId: listing.shootId, url: '', thumbnailUrl: '', kind: 'image' as const,
  }));
  const ordered = matchPhotos(plan.shots, photos, true, plan.loop);
  const order = continuousTimeline(plan, ordered, plan.shots.map((s: { motion: string }) => s.motion), defaultHost(plan.id));
  expect(order.continuousReel).toMatchObject({ templateId: 1003, loop: true });
  expect(order.continuousReel.beats.map((b) => b.seconds)).toEqual([4, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 5]);
  expect(order.continuousReel.beats.map((b) => b.caption)).toEqual([
    'He has a plan.', 'Line 1', 'Line 2', 'Line 3', 'Line 4', 'Line 5', 'Line 6', 'One more lap?',
  ]);
  expect(order.variants[0].clips.map((clip) => clip.mediaId)).toEqual([
    'backyard', 'kitchen', 'front', 'kitchen', 'backyard', 'kitchen', 'front', 'backyard',
  ]);
  expect(order.variants[0].clips[2].effect).toMatchObject({ prompt: 'Custom direction 2' });
  expect(order.variants[0].clips[7].effect).toMatchObject({ prompt: 'Circle to face Milo again.' });
});

it('recognizes approved template and edition names, without turning all character stories into loops', () => {
  for (const { recipe } of allVerticalCards) {
    const approved = approvedLoop(recipe.id);
    if (!approved) continue;
    for (const name of [recipe.name, approved.title]) {
      const idea = reelIdeas('Use ' + name + ' here.', []).ideas[0];
      expect(idea, name).toMatchObject({ templateId: recipe.id, named: true, loop: true });
    }
    expect(reelIdeas(recipe.name + ' without a loop', []).ideas[0].loop).toBeUndefined();
  }
  expect(reelIdeas('A continuous tour with Milo', []).ideas[0].loop).toBeUndefined();
  expect(reelIdeas('Make this loop', [], 1003).ideas[0]).toMatchObject({ templateId: 1003, loop: true });
  expect(reelIdeas('A Cut on Every Leaf loop', []).ideas[0].loop).toBeUndefined();
});

it('keeps plain tours and explicit montages separate from loops even with the same template', async () => {
  vi.spyOn(studioVideoService, 'catalog').mockResolvedValue({
    creation: { enabled: true, continuousReel: true },
  } as VideoCatalog);
  const { generate, adopt } = mount({ initialBrief: 'Milo Gets a Vote without a loop' });
  click('Build shot plan');
  fireEvent.click(await screen.findByRole('button', { name: 'Use this plan' }));
  expect(generate.mock.calls[0][1]).not.toHaveProperty('loopTemplateId');
  expect(adopt.mock.calls[0][0].shots).toHaveLength(6);
  expect(adopt.mock.calls[0][0].loop).toBeUndefined();
  cleanup();
  const montage = mount({ initialBrief: 'Milo Gets a Vote with quick cuts' });
  click('Build shot plan');
  fireEvent.click(await screen.findByRole('button', { name: 'Use this plan' }));
  expect(montage.generate.mock.calls[0][1]).not.toHaveProperty('continuousReel');
  expect(montage.adopt.mock.calls[0][0].loop).toBeUndefined();
});

it('does not offer a separate order for a malformed loop reply', async () => {
  vi.spyOn(studioVideoService, 'catalog').mockResolvedValue({
    creation: { enabled: true, continuousReel: true },
  } as VideoCatalog);
  const { generate, adopt } = mount({ initialBrief: verticalById.get(1003).recipe.name });
  click('Build shot plan');
  expect((await screen.findByRole('alert')).textContent).toContain('eight scenes');
  expect(generate).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: 'Review video order' })).toBeNull();
  expect(adopt).not.toHaveBeenCalled();
});

it('keeps a continuous brief editable when the catalog is unavailable', async () => {
  vi.spyOn(studioVideoService, 'catalog').mockRejectedValue(new Error('Could not check tour availability.'));
  const { generate, adopt } = mount({ initialBrief: 'A continuous tour with Milo' });
  click('Build shot plan');
  expect((await screen.findByRole('alert')).textContent).toMatch(/check tour availability/);
  expect(generate).not.toHaveBeenCalled();
  expect(adopt).not.toHaveBeenCalled();
});

it('keeps the selected lifelike guide in a continuous photo plan for approval', async () => {
  vi.spyOn(studioVideoService, 'catalog').mockResolvedValue({
    creation: { enabled: false, continuousReel: true },
  } as VideoCatalog);
  const { generate, adopt } = mount({ initialBrief: 'A pet crocodile gives a continuous house tour.' });
  click(/The Nap Test/);
  click('Build shot plan');
  const review = await screen.findByRole('button', { name: 'Review video order' });
  expect(generate).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    continuousReel: true, direction: expect.stringMatching(/The Nap Test.*exactly six scenes/),
  }));
  expect(adopt).not.toHaveBeenCalled();
  fireEvent.click(review);
  const [story] = adopt.mock.calls[0];
  expect(story.id).toBe(1005);
  expect(story.shots.every((s: { fx: string }) => s.fx === 'cut')).toBe(true);
});

it('suggests three directions before sending only the selected story to the planner', async () => {
  vi.spyOn(studioVideoService, 'catalog').mockResolvedValue({
    creation: { enabled: true, continuousReel: false },
  } as VideoCatalog);
  const { generate, adopt, onBriefChange } = mount();
  const brief = 'Follow Milo in one continuous shot.';
  fireEvent.change(screen.getByLabelText('Direction'), { target: { value: brief } });
  expect(onBriefChange).toHaveBeenCalledWith(brief);
  click('Suggest ideas');
  expect(screen.getByText(/front exterior → kitchen → backyard/)).toBeTruthy();
  expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(2);
  click(/The Last Ray/);
  expect(generate).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Opening line'), { target: { value: 'Where is he going?' } });
  fireEvent.change(screen.getByLabelText('Final invitation'), { target: { value: 'Come see it.' } });
  click('Build shot plan');
  const use = await screen.findByRole('button', { name: 'Use this plan' });
  expect(generate).toHaveBeenCalledOnce();
  expect(generate).toHaveBeenCalledWith(brief, expect.objectContaining({
    assets: ['front.jpg', 'kitchen.jpg', 'backyard.jpg'], seconds: 30, listing: listing.address,
    direction: expect.stringMatching(/The Last Ray.*continuous take/),
  }));
  expect(adopt).not.toHaveBeenCalled();
  const hook = within(screen.getByRole('region', { name: 'Hook' }));
  expect(hook.getByDisplayValue('Where is he going?')).toBeTruthy();
  fireEvent.change(hook.getByLabelText('Camera and action'), { target: { value: 'Move closer' } });
  fireEvent.click(use);
  expect(adopt).toHaveBeenCalledWith(expect.any(Object), 'approval-id', false, listing);
  const recipe = adopt.mock.calls[0][0];
  expect(validRecipe(recipe)).toBe(true);
  expect(recipe.shots[0]).toMatchObject({ fx: 'cut', motion: 'Move closer', room: 'front.jpg' });
  expect(recipe.shots.at(-1)).toMatchObject({ line: 'Come see it.', room: 'backyard.jpg' });
});

it('picks one new shoot through the shared library and hands off an explicit motion review request', async () => {
  const open = vi.fn(({ onApply }) => onApply([{ id: 'p', address: 'Pine Road', listingId: 'another', fileId: 98, shootId: 92, name: 'patio.jpg' }]));
  const { generate, adopt } = mount({ initialBrief: 'Golden hour' }, open);
  click('3 photos');
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ shootsOnly: true }));
  expect(screen.getByText('Pine Road')).toBeTruthy();
  const length = screen.getByLabelText('Target length') as HTMLSelectElement;
  expect([...length.options].map((opt) => Number(opt.value))).toEqual([9,12,15,20,30,35,40]);
  fireEvent.change(length, { target: { value: '40' } });
  click('Build shot plan');
  fireEvent.click(await screen.findByRole('button', { name: 'Review video order' }));
  expect(generate.mock.calls[0][1]).toMatchObject({ listing: 'Pine Road', assets: ['patio.jpg'], seconds: 40 });
  expect(adopt).toHaveBeenCalledWith(expect.any(Object), 'approval-id', true, expect.objectContaining({ id: 'another' }));
});

it('keeps a failed brief editable, does not retry, and trims real walkthrough footage in order', async () => {
  const { generate, adopt, importVideo } = mount({ initialBrief: 'FPV', listing: {
    ...listing, assets: [{ id: 'a', name: 'Walk.mp4', mime: 'video/mp4' }],
  } });
  importVideo.mockResolvedValueOnce({ duration: 1 })
    .mockResolvedValue({ kind: 'social', id: 'a', name: 'Walk.mp4', duration: 45 });
  click('Build shot plan');
  expect((await screen.findByRole('alert')).textContent).toMatch(/too short/);
  expect(generate).not.toHaveBeenCalled();
  generate.mockRejectedValueOnce(new Error('Try again later.'));
  click('Build shot plan');
  expect((await screen.findByRole('alert')).textContent).toBe('Try again later.');
  expect(generate).toHaveBeenCalledOnce();
  click('Build shot plan');
  const use = await screen.findByRole('button', { name: 'Use this plan' });
  expect(screen.queryByRole('button', { name: 'Review video order' })).toBeNull();
  fireEvent.click(use);
  expect(adopt.mock.calls[0][0].shots.map((s: { trim: number }) => s.trim)).toEqual([0, 5, 10, 15, 20, 25]);
});

it('offers different hooks and endings without assuming an unknown property layout', () => {
  for (const brief of ['Milo', 'Cat named Iris', 'Freeze time', 'Golden hour', 'Furniture makeover', 'Fly fast', 'Kitchen']) {
    const { ideas, route } = reelIdeas(brief, ['DSC_1298.jpg']);
    expect(route).toBe('');
    expect(new Set(ideas.map((idea) => idea.hook)).size).toBe(3);
    expect(new Set(ideas.map((idea) => idea.payoff)).size).toBe(3);
    expect(ideas.every((idea) => !!idea.cover)).toBe(true);
  }
  expect(reelIdeas('Follow a blue bicycle through the house.', []).ideas.every(
    (idea) => idea.payoff.includes('blue bicycle'),
  )).toBe(true);
});

it('keeps the previous listing when a picker selection spans properties', () => {
  const open = vi.fn(({ onApply }) => onApply([
    { id: 'x1', listingId: 'east', fileId: 1, shootId: 5, name: 'front.jpg' },
    { id: 'x2', listingId: 'west', fileId: 2, shootId: 6, name: 'kitchen.jpg' },
  ]));
  const { generate, adopt } = mount({ initialBrief: 'One continuous take' }, open);
  click('3 photos');
  expect(screen.getByRole('alert').textContent).toMatch(/one shoot/);
  expect(screen.getByText('28 Boulevard')).toBeTruthy();
  expect(generate).not.toHaveBeenCalled();
  expect(adopt).not.toHaveBeenCalled();
});

it('recognizes a named Beat tour as a montage', () => {
  const brief = 'Use Beat tour';
  const choice = reelIdeas(brief, []).ideas[0];
  expect(choice.templateId).toBe(9001);
  expect(asksForMontage(brief, choice)).toBe(true);
});

it('keeps the original artwork for every named story, including ID zero', () => {
  for (const {recipe, cover} of allVerticalCards) {
    const idea = reelIdeas('Use ' + recipe.name + ' here.', ['living.jpg']).ideas[0];
    expect(idea.templateId,recipe.name).toBe(recipe.id);
    expect(idea.cover,recipe.name).toBe(showcasePoster(recipe.id) ?? cover);
    const direction = reelDirection(idea,'living room',true,'photos');
    expect(direction).toContain(recipe.shots[0].motion);
    expect(direction.length).toBeLessThanOrEqual(3800);
  }
});

it.each([1192,1194,10])('never confuses a named tour containing cut with a montage (%i)', async id=>{
  const card = allVerticalCards.find((c)=>c.recipe.id===id);
  const name = card.recipe.name;
  const choice = reelIdeas(name,[]).ideas[0];
  expect(asksForMontage(name,choice)).toBe(false);
  expect(asksForMontage(name + ' with quick cuts',choice)).toBe(true);
  vi.spyOn(studioVideoService,'catalog').mockResolvedValue({creation:{enabled:true,continuousReel:true}} as VideoCatalog);
  const {generate,adopt}=mount({initialBrief:name});
  click('Build shot plan');
  fireEvent.click(await screen.findByRole('button',{name:'Review video order'}));
  expect(generate.mock.calls[0][1]).toMatchObject({continuousReel:true});
  expect(adopt.mock.calls[0][0].id).toBe(id);
});
it('preserves a named draft without offering a multi-clip order when continuous is disabled',async()=>{
  vi.spyOn(studioVideoService,'catalog').mockResolvedValue({creation:{enabled:true,continuousReel:false}} as VideoCatalog);
  const {adopt}=mount({initialBrief:'A Cut on Every Leaf'});
  click('Build shot plan');
  const save = await screen.findByRole('button',{name:'Use this plan'});
  expect(screen.queryByRole('button',{name:'Review video order'})).toBeNull();
  fireEvent.click(save);
  expect(adopt.mock.calls[0][0].id).toBe(1194);
});
