// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { RobbieBrief } from './RobbieBrief';
import { MediaContext } from '../media/useStudioMedia';
import type { Listing } from '../social/studioApi';
import { asksForMontage, reelDirection, reelIdeas } from './reelIdeas';
import { allVerticalCards } from './verticals';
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

it('keeps every named story selectable, including IDs without a film and ID zero', () => {
  for (const {recipe} of allVerticalCards) {
    const idea = reelIdeas('Use ' + recipe.name + ' here.', ['living.jpg']).ideas[0];
    expect(idea.templateId,recipe.name).toBe(recipe.id);
    expect(idea.cover,recipe.name).toBeTruthy();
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
