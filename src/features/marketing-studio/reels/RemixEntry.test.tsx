import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SocialGallery } from '../social/SocialGallery';
import { studio, type Listing } from '../social/studioApi';
import { VerticalGallery } from './VerticalGallery';
import { filmCard, templateClips, verticalById } from './verticals';
import { canFilmContinuous } from './continuous';
import { duration } from './reelModel';
import * as media from './reelShowcaseMedia';
import ReelEditor from './ReelEditor';
import type { StudioProject } from '../studioProject';

const session = vi.hoisted(() => ({
  user: { id: 7, role: 'editing_manager' },
  isImpersonating: false,
  canGenerate: true,
}));
vi.mock('./useReelAvailability', () => ({
  useReelAvailability: (enabled: boolean) => ({ canGenerate: enabled && session.canGenerate, checking: false }),
}));
const takes = vi.hoisted(() => vi.fn<(_props: unknown) => null>(() => null));
vi.mock('./Takes', () => ({ Takes: takes }));
vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('./reviewedFilms.json', async (original) => ({
  default: {
    ...(await original<{ default: typeof import('./reviewedFilms.json') }>()).default,
    1089: [{ home: 'Demo house', sha256: 'a'.repeat(64) }, { home: 'Clean tour', sha256: 'b'.repeat(64), clean: true }],
  },
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => session }));
vi.mock('../social/useStudioSession', () => {
  const run = (fn: () => Promise<unknown>) => fn();
  const check = () => new AbortController().signal;
  return { useStudioSession: () => ({ expired: false, run, check }) };
});
vi.mock('./motion', () => ({
  createMotion: () => ({ ready: vi.fn(async () => true), draw: vi.fn(), stop: vi.fn(), dispose: vi.fn() }),
}));
vi.mock('./sound', () => ({ createScore: () => ({ stop: vi.fn(), dispose: vi.fn() }) }));

const listing = { id: 'lane & park', address: 'Willow Lane' } as Listing;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-27T12:00:00-05:00'));
  session.user.role = 'editing_manager';
  session.isImpersonating = false;
  session.canGenerate = true;
  vi.spyOn(studio, 'listing').mockResolvedValue(listing);
  vi.spyOn(media, 'approvedShowcase').mockReturnValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

function start(home: boolean, mobile = false) {
  vi.stubGlobal('matchMedia', () => ({
    matches: mobile,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const noop = () => {};
  const social = (
    <SocialGallery
      scope="7"
      format="home"
      blank={noop}
      listing={noop}
      recent={noop}
      desk={{
        posts: [],
        drafts: [],
        loading: false,
        failed: false,
        retry: noop,
        calendarLoading: false,
        calendarFailed: false,
      }}
    />
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/marketing-studio/social?listing=lane+%26+park' + (home ? '&tab=studio' : '')]}>
        <Routes>
          <Route path="/marketing-studio/social" element={home ? social : <VerticalGallery />} />
          <Route path="/marketing-studio/reel" element={<ReelEditor onExit={noop} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it.each([true, false])('reopens the Citrus Villa project with its own guidance, saved film ID %s', async (withId) => {
  const film = templateClips(1005).find(item => item.home === 'Citrus Villa')!;
  const card = filmCard(1005, film.sha256)!;
  const recipe = structuredClone(card.recipe);
  if (!withId) delete recipe.film;
  const project: StudioProject = {
    project_id: crypto.randomUUID(), version: 1, title: recipe.name, format: 'reel', mode: 'draft',
    updated_at: new Date().toISOString(), document: { v: 1, recipe },
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/marketing-studio/reel/saved?start=generate']}>
        <ReelEditor project={project} onExit={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(takes).toHaveBeenCalled());
  expect(takes.mock.calls.at(-1)?.[0]).toMatchObject({ film: film.sha256, propertyCheck: card.propertyCheck });
});

it.each(['editing_manager', 'superadmin'])('opens the featured continuous tour for %s', async role => {
  session.user.role = role;
  start(true, role === 'editing_manager');
  const card = verticalById.get(1026);
  const film = templateClips(1026)[0];
  const remix = screen.getByRole('link', { name: 'Remix One Last Light' });
  const search = new URL((remix as HTMLAnchorElement).href).searchParams;
  expect(Object.fromEntries(search)).toEqual({
    template: '1026',
    listing: listing.id,
    film: film.sha256,
    start: 'generate',
  });
  expect(remix.querySelector('img')?.getAttribute('src')).toBe(card.cover);
  expect(card.recipe.name).toBe('One Last Light');
  expect(card.recipe.shots).toHaveLength(6);
  expect(card.recipe.loop).toBeFalsy();
  expect(duration(card.recipe)).toBe(30);
  expect(canFilmContinuous(card.recipe)).toBe(true);
  expect(screen.getByRole('link', { name: 'Verticals' }).getAttribute('href')).toBe(
    '/marketing-studio/social?format=vertical-videos&listing=lane+%26+park',
  );
  fireEvent.click(remix);
  await waitFor(() => expect(takes).toHaveBeenCalled());
  expect(takes.mock.calls.at(-1)?.[0]).toMatchObject({
    recipe: card.recipe,
    startWithPhotos: true,
    listingId: listing.id,
    autoAttach: true,
  });
});

it('opens remix to clients when the Eastern time launch gate lifts', () => {
  session.user.role = 'client';
  vi.setSystemTime(new Date('2027-01-01T00:00:00-05:00'));
  start(true);
  const remix = screen.getByRole('link', { name: 'Remix One Last Light' }) as HTMLAnchorElement;
  expect(new URL(remix.href).searchParams.get('start')).toBe('generate');
  expect(screen.queryByText('Beta')).toBeNull();
});

it('leaves both the classic and featured tour editable when generation is unavailable', () => {
  session.canGenerate = false;
  localStorage.setItem('marketing-studio:ideas:7', JSON.stringify(['private-tour', 'reel-1026']));
  start(true);
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  for (const [title, template] of [['One Last Light', '1026'], ['Step inside', '0']]) {
    const link = screen.getByRole('link', { name: 'Open editor for ' + title }) as HTMLAnchorElement;
    const url = new URL(link.href);
    expect(url.pathname).toBe('/marketing-studio/reel');
    expect(url.searchParams.get('template')).toBe(template);
    expect(url.searchParams.get('listing')).toBe(listing.id);
    expect(url.searchParams.has('start')).toBe(false);
  }
});

it('keeps the saved Beat tour length, listing and editor link in Social Studio', () => {
  localStorage.setItem('studio-video-bookmarks:7', JSON.stringify(['9001']));
  start(true);
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  const link = screen.getByRole('link', { name: 'Open editor for Beat tour' }) as HTMLAnchorElement;
  expect(link.textContent).toContain('19 scenes · 26 sec · 9:16');
  expect(Object.fromEntries(new URL(link.href).searchParams)).toEqual({ template: '9001', listing: listing.id });
});

it('finds a saved Verticals template in Studio and removes it from both bookmark lists', () => {
  localStorage.setItem('studio-video-bookmarks:7', JSON.stringify(['1025']));
  start(true);
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  const link = screen.getByRole('link', { name: 'Remix Thread the Arch' }) as HTMLAnchorElement;
  expect(new URL(link.href).searchParams.get('template')).toBe('1025');
  fireEvent.click(screen.getByRole('button', { name: 'Unsave Thread the Arch' }));
  expect(localStorage.getItem('studio-video-bookmarks:7')).toBe('[]');
  expect(localStorage.getItem('marketing-studio:ideas:7')).toBe('[]');
});

it.each([['client', true], ['superadmin', false]] as const)(
  'keeps the Verticals preview editable without generation for %s when locked or unavailable',
  async (role, canGenerate) => {
    session.user.role = role;
    session.canGenerate = canGenerate;
    start(false);
    fireEvent.click(await screen.findByLabelText('Preview ' + verticalById.get(1025)!.recipe.name));
    const preview = within(screen.getByRole('dialog'));
    expect(preview.queryByRole('link', { name: 'Remix' })).toBeNull();
    expect(preview.getByRole('link', { name: 'Open editor' }).getAttribute('href')).not.toContain('start=');
    if (role === 'client') expect(preview.getByText(/Video generation opens/)).toBeTruthy();
    else expect(preview.getByText(/Continuous tours are unavailable/)).toBeTruthy();
  },
);

it('opens the clean Classic from the gallery with editable captions hidden and no automatic checkout', async () => {
  session.user.role = 'client';
  vi.setSystemTime(new Date('2027-01-01T00:00:01-05:00'));
  start(false, true);
  fireEvent.click(screen.getByLabelText('Preview Step inside'));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.click(dialog.getByRole('button', { name: 'Clean' }));
  const link = dialog.getByRole('link', { name: 'Remix' }) as HTMLAnchorElement;
  expect(Object.fromEntries(new URL(link.href).searchParams)).toEqual({
    template: '0', listing: listing.id, film: 'b'.repeat(64), start: 'generate',
  });
  expect(takes).not.toHaveBeenCalled();
  fireEvent.click(link);
  await waitFor(() => expect(takes).toHaveBeenCalled());
  expect(takes.mock.calls.at(-1)?.[0]).toMatchObject({
    recipe: { id: 0, showText: false, shots: verticalById.get(0).recipe.shots },
    film: 'b'.repeat(64), startWithPhotos: true, listingId: listing.id, autoAttach: true,
  });
});

it('keeps a previously saved classic distinct from the new featured tour', async () => {
  localStorage.setItem('marketing-studio:ideas:7', JSON.stringify(['private-tour']));
  start(true);
  fireEvent.click(screen.getByRole('button', { name: 'Save One Last Light' }));
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  expect(screen.getByRole('link', { name: 'Remix One Last Light' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Unsave One Last Light' }));
  expect(screen.queryByRole('link', { name: 'Remix One Last Light' })).toBeNull();
  expect(JSON.parse(localStorage.getItem('marketing-studio:ideas:7'))).toEqual(['private-tour']);
  fireEvent.click(screen.getByRole('link', { name: 'Remix Step inside' }));
  await waitFor(() => expect(takes).toHaveBeenCalled());
  expect(takes.mock.calls.at(-1)?.[0]).toMatchObject({
    recipe: { id: 0, name: 'Step inside' },
    startWithPhotos: true,
    listingId: listing.id,
    autoAttach: true,
  });
});

it.each([
  ['editing_manager', 1005, 3],
  ['superadmin', 1015, 0],
] as const)('keeps the chosen film and plan through %s Remix', async (role, id, index) => {
  session.user.role = role;
  start(false, role === 'editing_manager');
  const film = templateClips(id)[index];
  const { recipe, propertyCheck } = filmCard(id, film.sha256);
  fireEvent.click(screen.getByLabelText('Preview ' + verticalById.get(id).recipe.name));
  const preview = within(screen.getByRole('dialog'));
  if (index) fireEvent.click(preview.getByRole('button', { name: film.home }));
  const remix = preview.getByRole('link', { name: 'Remix' });
  const search = new URL((remix as HTMLAnchorElement).href).searchParams;
  expect(Object.fromEntries(search)).toEqual({
    template: String(id),
    listing: listing.id,
    film: film.sha256,
    start: 'generate',
  });
  expect(screen.getByText(/review the scenes.*without charging the client/)).toBeTruthy();
  expect(takes).not.toHaveBeenCalled();
  fireEvent.click(remix);
  await waitFor(() => expect(takes).toHaveBeenCalled());
  expect(takes.mock.calls.at(-1)?.[0]).toMatchObject({
    recipe,
    listingId: listing.id,
    propertyCheck,
    autoAttach: true,
  });
});

it.each([
  ['client', false],
  ['superadmin', true],
  ['editing_manager', true],
] as const)('keeps the gallery entry for %s with impersonation %s', (role, isImpersonating) => {
  session.user.role = role;
  session.isImpersonating = isImpersonating;
  start(true);
  expect(screen.queryByRole('link', { name: /Remix/ })).toBeNull();
  expect(screen.getByRole('link', { name: /Browse Verticals/ }).getAttribute('href')).toBe(
    '/marketing-studio/social?format=vertical-videos&listing=lane+%26+park',
  );
});
