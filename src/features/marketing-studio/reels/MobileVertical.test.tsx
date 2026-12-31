// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { VerticalGallery } from './VerticalGallery';
import ReelEditor from './ReelEditor';
import { PresenterControls, type Casting } from './PresenterControls';
import { useState } from 'react';
import { verticalById, allRecipes, templateClips } from './verticals';
import { duration, deliveryBitrate, sourceWindow, validRecipe } from './reelModel';
import { recoveryKey, writeRecovery } from './reelRecovery';
import { studio } from '../social/studioApi';
import * as previews from './reelShowcaseMedia';

vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('./useReelAvailability', () => ({
  useReelAvailability: (enabled: boolean) => ({ canGenerate: enabled, checking: false }),
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 7 } }) }));
vi.mock('../social/useStudioSession', () => {
  const check = () => new AbortController().signal;
  return { useStudioSession: () => ({ expired: false, check }) };
});
vi.mock('./motion', () => ({
  createMotion: () => ({ ready: vi.fn(async () => true), draw: vi.fn(), stop: vi.fn(), dispose: vi.fn() }),
}));
vi.mock('./sound', () => ({ createScore: () => ({ stop: vi.fn(), dispose: vi.fn() }) }));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});
const button = (name: string) => screen.getByRole('button', { name });
it('previews video without requiring Web Audio or dropping project audio', async () => {
  vi.spyOn(previews, 'approvedShowcase').mockReturnValue(undefined);
  vi.stubGlobal('AudioContext', undefined);
  const { container } = render(
    <MemoryRouter initialEntries={['/marketing-studio/social?format=vertical-videos']}>
      <VerticalGallery />
    </MemoryRouter>,
  );
  fireEvent.click(container.querySelector('.vg-feature'));
  const preview = within(screen.getByRole('dialog'));
  fireEvent.click(preview.getByRole('button', { name: 'Play sample preview' }));
  expect(await preview.findByText('Silent preview')).toBeTruthy();
  expect(preview.queryByRole('alert')).toBeNull();
  fireEvent.click(preview.getByRole('button', { name: 'Pause preview' }));
});

it('features Beat tour first, opens a full preview and carries the listing to the editor', () => {
  const { container } = render(
    <MemoryRouter initialEntries={['/marketing-studio/social?format=vertical-videos&listing=23']}>
      <VerticalGallery />
    </MemoryRouter>,
  );
  const tile = container.querySelector('.cine-hero .cine-view');
  expect(tile.getAttribute('aria-label')).toBe('Preview Beat tour');
  expect(tile.querySelector('img').getAttribute('src')).toBe('/studio-video/beat-tour.jpg?v=hd3');
  expect(tile.querySelector('small').textContent).toBe('26 sec / 9:16');
  fireEvent.click(tile);
  const preview = within(screen.getByRole('dialog'));
  const video = preview.getByLabelText('Beat tour demo');
  expect(preview.getByText('Shot list · 19 scenes')).toBeTruthy();
  expect(video.getAttribute('src')).toBe('/studio-video/beat-tour.mp4?v=hd3');
  expect(video.hasAttribute('controls')).toBe(true);
  expect(preview.getByRole('link', { name: 'Open editor' }).getAttribute('href')).toBe(
    '/marketing-studio/reel?template=9001&listing=23',
  );
  expect(preview.queryByRole('link', { name: 'Remix' })).toBeNull();
});

it('opens Beat tour from a preview link and lets a failed video load be retried', () => {
  render(
    <MemoryRouter initialEntries={['/marketing-studio/social?format=vertical-videos&preview=9001']}>
      <VerticalGallery />
    </MemoryRouter>,
  );
  const preview = within(screen.getByRole('dialog'));
  fireEvent.error(preview.getByLabelText('Beat tour demo'));
  expect(preview.getByText(/Showing the 26s template preview/)).toBeTruthy();
  fireEvent.click(preview.getByRole('button', { name: 'Retry preview' }));
  expect(preview.getByLabelText('Beat tour demo').getAttribute('src')).toBe('/studio-video/beat-tour.mp4?v=hd3');
});

it('renders all 201 ideas, previews a presenter, preserves listing and filters full tours', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-01T00:00:00-05:00'));
  vi.spyOn(previews, 'approvedShowcase').mockReturnValue(undefined);
  const { container } = render(
    <MemoryRouter initialEntries={['/marketing-studio/social?format=vertical-videos&listing=23']}>
      <VerticalGallery />
    </MemoryRouter>,
  );
  expect(container.querySelectorAll('article')).toHaveLength(201);
  const featured = container.querySelectorAll('.cine-hero .cine-view');
  expect(featured).toHaveLength(5);
  [1003, 1015, 1014, 1047].forEach((id, i) => {
    expect(featured[i + 1].querySelector('img').getAttribute('src')).toBe(previews.showcasePoster(id));
    expect(featured[i + 1].querySelector('small').textContent).toBe(
      templateClips(id)[0].loop ? '30s loop / 9:16' : id === 1047 ? 'Light tracing / 30 sec' : '30 sec / 9:16',
    );
  });
  expect(featured[1].getAttribute('aria-description')).toBe('30s full loop');
  fireEvent.click(featured[1]);
  const milo = within(screen.getByRole('dialog'));
  const [captioned, clean] = templateClips(1003);
  expect(milo.getByRole('button', { name: captioned.home }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(milo.getByRole('button', { name: clean.home }));
  expect(milo.getByRole('link', { name: 'Remix' }).getAttribute('href')).toBe(
    '/marketing-studio/reel?template=1003&listing=23&film=' + clean.sha256 + '&start=generate',
  );
  fireEvent.click(milo.getByRole('button', { name: 'Back to videos' }));
  expect(screen.getByRole('link', { name: 'Social Media Studio' }).getAttribute('href')).toBe(
    '/marketing-studio/social?view=home&listing=23',
  );
  fireEvent.click(container.querySelector('.vg-feature'));
  const preview = within(screen.getByRole('dialog'));
  expect(preview.getByText('The Pocket Tour')).toBeTruthy();
  const route = '/marketing-studio/reel?template=1001&listing=23&film=' + templateClips(1001)[0].sha256;
  expect(preview.getByRole('link', { name: 'Remix' }).getAttribute('href')).toBe(
    route + '&start=generate',
  );
  expect(preview.getByRole('link', { name: 'Open editor' }).getAttribute('href')).toBe(
    route,
  );
  fireEvent.click(preview.getByRole('button', { name: 'Save The Pocket Tour' }));
  fireEvent.click(preview.getByRole('button', { name: 'Back to videos' }));
  fireEvent.click(screen.getByText('Full tours'));
  expect(container.querySelectorAll('article')).toHaveLength(50);
  fireEvent.click(screen.getByText('For you'));
  fireEvent.click(screen.getByLabelText('Search designs'));
  fireEvent.click(screen.getByLabelText('Saved videos'));
  expect(container.querySelectorAll('article')).toHaveLength(1);
  expect(container.querySelector('article').textContent).toContain('The Pocket Tour');
});
it('closes a linked preview without losing the selected listing or reopening it on refresh', () => {
  function Location() {
    return <output data-testid="location">{useLocation().search}</output>;
  }
  const view = (query: string) => (
    <MemoryRouter initialEntries={['/marketing-studio/social' + query]}>
      <Location />
      <VerticalGallery />
    </MemoryRouter>
  );
  const gallery = render(view('?format=vertical-videos&listing=lane&preview=9001'));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back to videos' }));
  const current = screen.getByTestId('location').textContent;
  expect(current).toBe('?format=vertical-videos&listing=lane');
  gallery.unmount();
  render(view(current!));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('region', { name: 'Reels' })).toBeTruthy();
});

it('manages personal templates without opening the retired Reel Studio gallery', () => {
  const exit = vi.fn();
  const key = 'reel-templates:v1:7';
  localStorage.setItem(key, JSON.stringify([{ ...verticalById.get(1001).recipe, name: 'Dusk tour' }]));
  render(
    <MemoryRouter initialEntries={['/marketing-studio/reel?library=personal']}>
      <ReelEditor onExit={exit} />
    </MemoryRouter>,
  );
  expect(screen.getByRole('heading', { name: 'My templates' })).toBeTruthy();
  expect(screen.queryByText(/Start with a story|Reel Studio/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /^Dusk tour/ }));
  expect(screen.getByDisplayValue('Dusk tour')).toBeTruthy();
  fireEvent.click(button('Back'));
  fireEvent.click(button('Delete Dusk tour'));
  fireEvent.click(button('Cancel'));
  expect(localStorage.getItem(key)).toContain('Dusk tour');
  fireEvent.click(button('Delete Dusk tour'));
  fireEvent.click(button('Confirm delete Dusk tour'));
  expect(localStorage.getItem(key)).toBe('[]');
  expect(screen.getByText('No templates yet')).toBeTruthy();
  fireEvent.click(button('Browse Reels'));
  expect(exit).toHaveBeenCalledOnce();
});

it('leaves a recovered Robbie edit only after explicit discard and returns to Reels', () => {
  const exit = vi.fn();
  const key = recoveryKey('7');
  writeRecovery(key, {
    projectId: crypto.randomUUID(), version: 0, editIds: [], recipe: verticalById.get(1001).recipe,
  });
  render(
    <MemoryRouter initialEntries={['/marketing-studio/reel?robbie=1']}>
      <ReelEditor onExit={exit} />
    </MemoryRouter>,
  );
  fireEvent.click(button('Back'));
  expect(screen.getByText('Leave this reel?')).toBeTruthy();
  expect(sessionStorage.getItem(key)).toBeTruthy();
  expect(exit).not.toHaveBeenCalled();
  fireEvent.click(button('Discard changes'));
  expect(sessionStorage.getItem(key)).toBeNull();
  expect(exit).toHaveBeenCalledOnce();
  expect(screen.queryByText(/Start with a story|Reel Studio/)).toBeNull();
});

it('edits, reorders, duplicates, deletes and reviews from the phone tools', () => {
  const recipe = verticalById.get(1001).recipe;
  render(
    <MemoryRouter initialEntries={['/marketing-studio/reel?template=1001']}>
      <ReelEditor onExit={vi.fn()} />
    </MemoryRouter>,
  );
  fireEvent.click(button('Shot 2'));
  fireEvent.click(button('Captions'));
  const caption = screen.getByLabelText('On-screen text') as HTMLTextAreaElement;
  expect(caption.value).toBe(recipe.shots[1].line);
  fireEvent.change(caption, { target: { value: 'Welcome to the terrace' } });
  fireEvent.click(button('Move earlier'));
  expect(caption.value).toBe('Welcome to the terrace');
  expect(screen.getByText(`Shot 1 of ${recipe.shots.length}`)).toBeTruthy();
  fireEvent.click(button('Done'));
  fireEvent.click(button('Order'));
  fireEvent.click(button('Duplicate'));
  expect(screen.getByText(`Shot 2 of ${recipe.shots.length + 1}`)).toBeTruthy();
  fireEvent.click(button('Delete'));
  expect(screen.getByText(`Shot 2 of ${recipe.shots.length}`)).toBeTruthy();
  fireEvent.click(button('Done'));
  fireEvent.click(button('Audio'));
  fireEvent.change(screen.getByLabelText('Original score'), { target: { value: 'off' } });
  fireEvent.click(button('Done'));
  fireEvent.click(button('Review and export'));
  expect(screen.getByText('1080 × 1920')).toBeTruthy();
  expect(button('Download sample MP4')).toBeTruthy();
  expect(screen.queryByText('Create Social draft')).toBeNull();
});

it('uses the phone Robbie popup to edit the selected scene and undo through the real editor', () => {
  const recipe = verticalById.get(1001).recipe;
  render(
    <MemoryRouter initialEntries={['/marketing-studio/reel?template=1001']}>
      <ReelEditor onExit={vi.fn()} />
    </MemoryRouter>,
  );
  expect(screen.queryByRole('textbox', { name: 'Edit with Robbie' })).toBeNull();
  fireEvent.click(button('Shot 2'));
  fireEvent.click(button('Robbie'));
  const input = screen.getByLabelText('Edit with Robbie');
  fireEvent.change(input, { target: { value: 'Change the caption to Welcome home' } });
  fireEvent.click(button('Send to Robbie'));
  fireEvent.click(button('Close Robbie'));
  fireEvent.click(button('Captions'));
  const caption = () => (screen.getByLabelText('On-screen text') as HTMLTextAreaElement).value;
  expect(caption()).toBe('Welcome home');
  fireEvent.click(button('Done'));
  fireEvent.click(button('Robbie'));
  fireEvent.click(button('Undo Robbie edit'));
  fireEvent.click(button('Close Robbie'));
  fireEvent.click(button('Shot 2'));
  fireEvent.click(button('Captions'));
  expect(caption()).toBe(recipe.shots[1].line);
});

function reviewRecoveredVideo(editIds: string[] = []) {
  const recipe = verticalById.get(1001).recipe;
  const source = { kind: 'social' as const, id: '123', name: 'Kitchen', duration: 6 };
  writeRecovery(recoveryKey('7'), {
    projectId: crypto.randomUUID(),
    version: 0,
    editIds,
    recipe: { ...recipe, shots: recipe.shots.map((s, i) => (i === 1 ? { ...s, source } : s)) },
  });
  render(
    <MemoryRouter>
      <ReelEditor onExit={vi.fn()} />
    </MemoryRouter>,
  );
  fireEvent.click(button('Review and export'));
}

it('waits for footage, identifies failed shots and resumes review after a successful retry', async () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:kitchen';
      static revokeObjectURL = vi.fn();
    },
  );
  const asset = vi
    .spyOn(studio, 'asset')
    .mockRejectedValueOnce(Error('Offline'))
    .mockResolvedValue(new Blob());
  reviewRecoveredVideo();
  const review = within(screen.getByRole('dialog'));
  expect(review.getByRole('status').textContent).toContain('Opening footage');
  expect(review.queryByText('Save draft')).toBeNull();
  expect((await review.findByRole('alert')).textContent).toContain('Shot 2');
  fireEvent.click(review.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('1080 × 1920')).toBeTruthy();
  expect(asset).toHaveBeenCalledTimes(2);
});

it('targets the missing shot for replacement and omits its broken source from the picker', async () => {
  vi.spyOn(studio, 'asset').mockRejectedValue(Error('Offline'));
  reviewRecoveredVideo();
  const review = within(screen.getByRole('dialog'));
  fireEvent.click(await review.findByRole('button', { name: 'Replace shot 2' }));
  expect(screen.getByRole('dialog', { name: 'Replace footage' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Kitchen' })).toBeNull();
  fireEvent.click(button('Close'));
  expect(button('Shot 2').getAttribute('aria-pressed')).toBe('true');
});

it('keeps the Robbie save requirement ahead of footage loading and retry', async () => {
  vi.spyOn(studio, 'asset').mockRejectedValue(Error('Offline'));
  reviewRecoveredVideo(['pending-edit']);
  const dialog = within(screen.getByRole('dialog'));
  expect(await dialog.findByText('Save the new Robbie work before exporting.')).toBeTruthy();
  expect(dialog.queryByText('Retry')).toBeNull();
});

function Hosts() {
  const [value, change] = useState<Casting>({ host: { mode: 'male' } });
  const [step, setStep] = useState<'choose' | 'style' | 'scenes'>('choose');
  return (
    <PresenterControls
      {...{ value, change, step, setStep }}
      disabled={false}
      nextLabel="Choose listing photos"
    />
  );
}
it('customizes either presenter and requires permission for a phone or camera portrait', async () => {
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 500, height: 750, close: vi.fn() })),
  );
  const create = URL.createObjectURL,
    remove = URL.revokeObjectURL;
  URL.createObjectURL = () => 'blob:portrait';
  URL.revokeObjectURL = vi.fn();
  try {
    render(<Hosts />);
    for (const name of ['Male host', 'Female host']) {
      fireEvent.click(button(name));
      const outfit = screen.getByLabelText('Wardrobe') as HTMLSelectElement;
      fireEvent.change(outfit, { target: { value: 'Linen' } });
      expect(outfit.value).toBe('Linen');
      fireEvent.click(button('Change host'));
    }
    fireEvent.click(screen.getByText('Use my own photo'));
    const camera = screen.getByLabelText('Camera portrait');
    expect(camera.getAttribute('capture')).toBe('user');
    fireEvent.change(camera, { target: { files: [new File(['ok'], 'me.jpg', { type: 'image/jpeg' })] } });
    await screen.findByText('me.jpg');
    const next = button('Choose listing photos') as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(next.disabled).toBe(false);
    fireEvent.click(button('Remove portrait'));
    expect(next.disabled).toBe(true);
  } finally {
    cleanup();
    URL.createObjectURL = create;
    URL.revokeObjectURL = remove;
  }
});
it('retains valid edit and delivery windows when every template receives generated clips', () => {
  for (const r of allRecipes) {
    const generated = {
      ...r,
      shots: r.shots.map((s, i) => ({
        ...s,
        source: {
          kind: 'generated' as const,
          id: String(i),
          workspace: 'review',
          name: r.name,
          duration: 5,
        },
        trim: 0,
        speed: undefined,
      })),
    };
    expect(validRecipe(generated), r.name).toBe(true);
    expect(duration(generated)).toBe(duration(r));
    expect(((deliveryBitrate(duration(r)) + 128000) * duration(r)) / 8).toBeLessThan(30_000_000);
    for (const s of generated.shots) {
      const window = sourceWindow(s, 5);
      expect(window.span).toBeGreaterThan(0);
      expect(window.span + window.trim).toBeLessThanOrEqual(5);
    }
  }
});
