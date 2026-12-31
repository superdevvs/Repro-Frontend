import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { StudioShell } from './SocialStudio';
import { studio } from './studioApi';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import { templateClips } from '../reels/verticals';
import { ideas } from './templateArt';
import type { Post, Saved } from './studioApi';
import type { StudioMediaItem } from '../media';

const picks = vi.hoisted(() => [] as StudioMediaItem[]);
vi.mock('../media', () => ({
  useStudioMedia: () => ({ openMedia: vi.fn(), selection: picks, restoring: false }),
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: '7', role: 'client' } }) }));
vi.mock('@/services/api', () => ({ apiClient: {} }));
afterEach(() => {
  cleanup();
  picks.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

function ReelLocation() {
  return <output>{useLocation().search}</output>;
}

function setup(
  url = '/marketing-studio/social?listing=lane&format=post',
  posts: Post[] = [],
  drafts: Saved[] = [],
) {
  vi.spyOn(studio, 'posts').mockResolvedValue(posts);
  vi.spyOn(studioVideoService, 'reelPreview').mockRejectedValue(new Error('Offline preview'));
  vi.spyOn(studioVideoService, 'catalog').mockRejectedValue(new Error('Offline catalog'));
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(studio, 'designs').mockResolvedValue(drafts);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route
            path="/marketing-studio/social/*"
            element={
              <main aria-label="Marketing Studio">
                <StudioShell scope="7" />
              </main>
            }
          />
          <Route path="/marketing-studio/reel" element={<ReelLocation />} />
          <Route path="/marketing-studio/social/designs/draft" element={<div>Editing draft</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
function phone() {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}
function swipe(target: Element, from: number, to: number, dy = 5) {
  const touches = [{ clientX: from, clientY: 100 }];
  fireEvent.touchStart(target, { touches, changedTouches: touches, targetTouches: touches });
  fireEvent.touchEnd(target, { touches: [], changedTouches: [{ clientX: to, clientY: 100 + dy }] });
}

it('opens Feed first, shares bookmarks and previews, and switches to the Studio search', async () => {
  setup('/marketing-studio/social');
  const feed = screen.getByRole('region', { name: 'Cinema feed' });
  expect(screen.getByRole('button', { name: 'Feed', pressed: true })).toBeVisible();
  expect(screen.queryByRole('navigation', { name: 'Social formats' })).toBeNull();
  expect(screen.getAllByRole('navigation', { name: 'Marketing Studio' })).toHaveLength(1);
  const title = ideas.find((idea) => idea.id === 'p01')!.pages[0].headline;
  press('Save ' + title);
  press('Preview ' + title);
  const dialog = await screen.findByRole('dialog');
  expect(dialog).toHaveTextContent('Use this template');
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(feed).toBeInTheDocument();
  press('Search designs');
  expect(screen.getByRole('button', { name: 'Studio', pressed: true })).toBeVisible();
  expect(screen.getByRole('searchbox')).toHaveFocus();
  press('Saved');
  expect(screen.getByText('The Willow Lane Edit')).toBeVisible();
  press('Feed');
  expect(screen.getByRole('button', { name: 'Save ' + title, pressed: true })).toBeVisible();
});

it('offers the countdown and interest action to clients before launch without starting an order', async () => {
  phone();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-27T10:00:00-05:00'));
  setup('/marketing-studio/social');
  press('I’m interested');
  const dialog = await screen.findByRole('dialog');
  expect(dialog).toHaveTextContent('Video generation opens Jan 1');
  expect(dialog).toHaveTextContent('I’m interested');
  swipe(dialog, 240, 60);
  expect(dialog).toBeInTheDocument();
  expect(studioVideoService.catalog).not.toHaveBeenCalled();
  expect(screen.queryByRole('link', { name: /Remix/ })).toBeNull();
});

it.each([[1003, 'Milo Gets a Vote'], [1004, 'The Tabby Verdict'], [1005, 'Pool Rules'], [1009, 'Mission Backyard']] as const)(
  'keeps template %i and its captioned loop in Studio search when the catalog is offline',
  async (id, title) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-02T00:00:00Z'));
    setup('/marketing-studio/social?view=home&listing=lane&q=' + encodeURIComponent(title));
    const link = await screen.findByRole('link', { name: 'Open editor for ' + title });
    expect(link).toHaveTextContent('30s loop · 8 scenes');
    expect(Object.fromEntries(new URL((link as HTMLAnchorElement).href).searchParams)).toEqual({
      template: String(id), listing: 'lane', film: templateClips(id)[0].sha256,
    });
  },
);

it('enters Studio directly for a search link and keeps All in Studio', () => {
  setup('/marketing-studio/social?q=Willow');
  expect(screen.getByRole('searchbox')).toHaveValue('Willow');
  fireEvent.click(screen.getByRole('link', { name: 'Posts' }));
  fireEvent.click(screen.getByRole('link', { name: 'All' }));
  expect(screen.getByRole('button', { name: 'Studio', pressed: true })).toBeVisible();
  expect(screen.getByRole('button', { name: 'This week' })).toBeVisible();
});

it('reserves mobile controls, the queue and vertical gestures while allowing horizontal page swipes', () => {
  phone();
  setup('/marketing-studio/social?view=home&listing=lane');
  const main = screen.getByRole('main');
  const feed = screen.getByRole('region', { name: 'Cinema feed' });
  expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/dashboard');
  expect(screen.getByRole('link', { name: 'Open calendar' })).toHaveAttribute(
    'href',
    '/marketing-studio/social/calendar',
  );
  expect(screen.queryByRole('button', { name: 'Choose media' })).toBeNull();
  swipe(feed.querySelector('[data-cinema-rail]')!, 240, 50);
  swipe(screen.getByRole('button', { name: 'Next feature' }), 240, 50);
  swipe(feed, 240, 100, 195);
  swipe(feed, 160, 260);
  expect(feed).toBeInTheDocument();
  fireEvent.scroll(main, { target: { scrollTop: 650 } });
  swipe(feed, 240, 60);
  expect(main.scrollTop).toBe(0);
  const formats = screen.getByRole('navigation', { name: 'Social formats' });
  expect(screen.getByRole('link', { name: 'Reels' })).toHaveAttribute(
    'href',
    '/marketing-studio/social?format=vertical-videos&listing=lane',
  );
  swipe(formats, 60, 240);
  expect(screen.getByRole('button', { name: 'Choose media' })).toBeVisible();
  swipe(document.querySelector('.sg-gallery')!, 60, 240);
  expect(screen.getByRole('button', { name: 'Feed', pressed: true })).toBeVisible();
  press('Browse Studio');
  expect(screen.getByRole('button', { name: 'This week' })).toBeVisible();
});

it('uses one gallery route, retaining the selected listing on all four format tabs', async () => {
  setup();
  for (const name of ['Carousels', 'Stories', 'Reels']) {
    const link = screen.getByRole('link', { name });
    expect(link.getAttribute('href')).toContain('listing=lane');
    fireEvent.click(link);
    if (name !== 'Reels')
      expect(screen.getByRole('link', { name }).getAttribute('aria-current')).toBe('page');
  }
  expect(await screen.findByRole('region', { name: 'Reels' })).toBeVisible();
  expect(screen.getByRole('navigation', { name: 'Social formats' })).toBeVisible();
  expect(screen.getByRole('navigation', { name: 'Marketing Studio' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Reels' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Posts' })).toHaveAttribute('href', '/marketing-studio/social?format=post&listing=lane');
  expect(screen.getByRole('button', { name: 'Studio', pressed: true })).toBeVisible();
  press('Feed');
  expect(screen.getByRole('region', { name: 'Cinema feed' })).toBeVisible();
  press('Studio');
  expect(screen.getByRole('link', { name: 'Reels' })).toHaveAttribute('href', '/marketing-studio/social?format=vertical-videos&listing=lane');
});

it('opens the feed for a listing link without requiring a separate view parameter', () => {
  setup('/marketing-studio/social?listing=lane');
  expect(screen.getByRole('region', { name: 'Cinema feed' })).toBeVisible();
});

it('links directly to saved Studio ideas and returns to the Feed', () => {
  setup('/marketing-studio/social?view=home&tab=studio&saved=1');
  expect(screen.getByRole('button', { name: 'Saved', pressed: true })).toBeVisible();
  press('Feed');
  expect(screen.getByRole('region', { name: 'Cinema feed' })).toBeVisible();
});
it('uses a single phone dock and returns to the feed from saved Reels', async () => {
  phone();
  localStorage.setItem('marketing-studio:ideas:7', JSON.stringify(['reel-1003']));
  setup('/marketing-studio/social?format=vertical-videos&saved=1&listing=lane');
  const reels = await screen.findByRole('region', { name: 'Reels' });
  expect(reels.querySelectorAll('article')).toHaveLength(1);
  expect(screen.getByRole('navigation', { name: 'Marketing Studio' })).toBeVisible();
  expect(screen.queryByRole('navigation', { name: 'Reel tools' })).toBeNull();
  const social = screen.getByRole('link', { name: 'Social Media Studio' });
  expect(social).toHaveAttribute('href', '/marketing-studio/social?view=home&listing=lane');
  fireEvent.click(social);
  expect(screen.getByRole('region', { name: 'Cinema feed' })).toBeVisible();
});

it('stores favorites for the current user and creates editable landscape drafts', async () => {
  const create = vi
    .spyOn(studio, 'create')
    .mockResolvedValue({ id: 'draft' } as Awaited<ReturnType<typeof studio.create>>);
  setup();
  fireEvent.change(screen.getByLabelText('Post size'), { target: { value: '1' } });
  fireEvent.click(screen.getByLabelText('Save The Willow Lane Edit'));
  expect(localStorage.getItem('marketing-studio:ideas:7')).toContain('p01');
  press('Saved');
  expect(document.querySelectorAll('.sg-card')).toHaveLength(1);
  fireEvent.click(screen.getByText('The Willow Lane Edit'));
  fireEvent.click(await screen.findByText('Use this template'));
  const draft = create.mock.calls[0][0];
  expect(draft.document).toMatchObject({ width: 1360, height: 1080, format: 'image' });
  expect(JSON.stringify(draft.document)).toContain('18 Willow Lane');
  expect(draft.assetIds).toEqual([]);
});
it.each([false, true])('uses the shoot alongside private uploads (second shoot %s)', async (different) => {
  const base = { name: 'Photo', thumbnail: '', url: '' };
  picks.push(
    { ...base, id: 'upload' },
    { ...base, id: 'front', listingId: 'lane' },
    { ...base, id: 'back', listingId: different ? 'road' : 'lane' },
  );
  const create = vi
    .spyOn(studio, 'create')
    .mockResolvedValue({ id: 'draft' } as Awaited<ReturnType<typeof studio.create>>);
  setup();
  fireEvent.click(screen.getByRole('link', { name: 'Carousels' }));
  fireEvent.click(await screen.findByText('Willow Lane, after hours'));
  fireEvent.click(await screen.findByText('Use this template'));
  if (different) {
    expect(await screen.findByText(/one shoot per design/)).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  } else {
    expect(create.mock.calls[0][0]).toMatchObject({
      listingId: 'lane',
      assetIds: ['upload', 'front', 'back'],
    });
  }
});

it.each([true, false])(
  'previews and saves the selected media without demo facts (shoot %s)',
  async (shoot) => {
    picks.push({
      id: 'front',
      name: 'Front',
      thumbnail: 'blob:thumbnail',
      url: 'blob:private',
      ...(shoot && { listingId: 'shoot-42', address: '8704 Margaret Lane', city: 'Georgetown', state: 'TX' }),
    });
    const create = vi
      .spyOn(studio, 'create')
      .mockResolvedValue({ id: 'draft' } as Awaited<ReturnType<typeof studio.create>>);
    setup();
    fireEvent.click(screen.getByText('The Willow Lane Edit'));
    const heading = (await screen.findByRole('dialog')).querySelector('h2').textContent;
    fireEvent.click(await screen.findByText('Use this template'));
    const draft = create.mock.calls[0][0];
    expect(draft.title).toBe(heading);
    expect(draft.listingId).toBe(shoot ? 'shoot-42' : null);
    expect(draft.assetIds).toEqual(['front']);
    expect(JSON.stringify(draft)).not.toMatch(/Willow Lane|Bethesda|1,285,000|blob:/i);
    expect(JSON.stringify(draft.document)).toContain(shoot ? '8704 Margaret Lane' : 'A closer look');
  },
);

it('shows the current calendar week and real designs and keeps the selected property on video links', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-27T10:00:00-05:00'));
  const scheduledAt = new Date().toISOString();
  const event = {
    id: 'post',
    title: 'Open house announcement',
    format: 'image',
    status: 'scheduled',
    scheduledAt,
    channel: 'instagram',
    assetIds: [],
  } as Post;
  const cancelled = { ...event, id: 'no', title: 'Canceled promotion', status: 'cancelled' };
  const draft = {
    id: 'draft',
    title: 'First draft',
    document: { automated: true },
    version: 1,
    assetIds: [],
    updatedAt: scheduledAt,
  } as Saved;
  setup('/marketing-studio/social?view=home&listing=lane', [event, cancelled], [draft]);
  press('Studio');
  expect(screen.getByRole('heading', { name: 'This week' })).toBeTruthy();
  expect((await screen.findByText(event.title)).closest('a')?.getAttribute('href')).toContain(
    '/calendar?date=',
  );
  expect(screen.queryByText(cancelled.title)).toBeNull();
  expect((await screen.findByText('First draft')).closest('a')?.getAttribute('href')).toContain(
    '/designs/draft',
  );
  expect(screen.getByRole('link', { name: /Step inside/ }).getAttribute('href')).toBe(
    '/marketing-studio/social?format=vertical-videos&listing=lane',
  );
  fireEvent.click(screen.getByRole('button', { name: '1 draft to review' }));
  expect(await screen.findByText('Recent designs')).toBeTruthy();
});

it('keeps the next scheduled post and calendar links when collapsing and reopening This week', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 21, 10));
  const when = new Date(2026, 11, 21, 14, 30);
  const next = {
    id: 'next',
    title: 'Open house announcement',
    format: 'image',
    status: 'scheduled',
    scheduledAt: when.toISOString(),
    channel: 'instagram',
    assetIds: [],
  } as Post;
  setup('/marketing-studio/social?view=home', [
    { ...next, id: 'later', title: 'Later post', scheduledAt: new Date(2026, 11, 22, 10).toISOString() },
    { ...next, id: 'earlier', title: 'Past post', scheduledAt: new Date(2026, 11, 21, 9).toISOString() },
    { ...next, id: 'off', title: 'Canceled post', status: 'cancelled' },
    next,
  ]);
  press('Studio');
  const event = await screen.findByRole('link', { name: /Open house announcement/ });
  const today = screen.getByRole('link', { current: 'date' });
  const toggle = screen.getByRole('button', { name: 'This week', expanded: true });
  const details = document.getElementById(toggle.getAttribute('aria-controls')!);
  fireEvent.scroll(screen.getByRole('main'), { target: { scrollTop: 120 } });
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(details).toHaveAttribute('hidden');
  expect(screen.queryByRole('link', { current: 'date' })).toBeNull();
  const summary = screen.getByRole('link', { name: /Open house announcement/ });
  expect(summary).toHaveAttribute('href', event.getAttribute('href'));
  expect(summary).toHaveTextContent(when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  expect(screen.queryByRole('link', { name: /Later post|Past post|Canceled post/ })).toBeNull();
  fireEvent.click(toggle);
  expect(screen.getByRole('link', { current: 'date' })).toBe(today);
  expect(screen.getByRole('link', { name: /Open house announcement/ })).toBe(event);
});

it('collapses on mobile scroll and refreshes once on a vertical pull from the top', async () => {
  phone();
  setup('/marketing-studio/social?view=home');
  press('Studio');
  const main = screen.getByRole('main');
  const toggle = screen.getByRole('button', { name: 'This week' });
  await screen.findByText('No posts scheduled this week.');
  const touch = (clientX: number, clientY: number) => ({ touches: [{ clientX, clientY }] });
  fireEvent.scroll(main, { target: { scrollTop: 8 } });
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  fireEvent.scroll(main, { target: { scrollTop: 120 } });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  fireEvent.touchStart(main, touch(20, 20));
  fireEvent.scroll(main, { target: { scrollTop: 0 } });
  fireEvent.touchMove(main, touch(20, 120));
  fireEvent.touchStart(main, touch(20, 20));
  fireEvent.touchMove(main, touch(160, 95));
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(studio.posts).toHaveBeenCalledTimes(1);
  fireEvent.touchStart(main, touch(20, 20));
  fireEvent.touchMove(main, touch(20, 35));
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  fireEvent.touchMove(main, touch(22, 100));
  fireEvent.touchMove(main, touch(22, 125));
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(studio.posts).toHaveBeenCalledTimes(2);
  expect(studio.designs).toHaveBeenCalledTimes(2);
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

it('opens the featured carousel through the existing preview, without posting or saving until confirmed', async () => {
  const create = vi.spyOn(studio, 'create').mockResolvedValue({ id: 'draft' } as Saved);
  const schedule = vi.spyOn(studio, 'schedule');
  setup('/marketing-studio/social');
  press('Studio');
  fireEvent.click(screen.getByRole('button', { name: /Carousel.*Open house/i }));
  expect(await screen.findByRole('dialog')).toBeTruthy();
  expect(create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  fireEvent.click(screen.getByRole('button', { name: 'Use this template' }));
  expect(create.mock.calls[0][0].format).toBe('carousel');
  expect(schedule).not.toHaveBeenCalled();
});

it('uses one dock on mobile, keeps shortcuts, and sends the scoped draft to the Reel editor', () => {
  phone();
  setup('/marketing-studio/social?view=home&listing=lane%20%26%20park');
  expect(screen.getAllByRole('navigation', { name: 'Marketing Studio' })).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Listings' })).toHaveAttribute('href', '/marketing-studio/listing');
  expect(screen.queryByRole('textbox', { name: 'Your Reel idea' })).toBeNull();
  press('Saved');
  expect(screen.getByText('No saved ideas yet')).toBeVisible();
  press('Explore feed');
  press('Edit with Robbie');
  const message = 'Sunset at the pool';
  fireEvent.change(screen.getByRole('textbox', { name: 'Your Reel idea' }), { target: { value: message } });
  press('Studio');
  expect(screen.getAllByRole('navigation', { name: 'Marketing Studio' })).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Listings' })).toBeInTheDocument();
  press('Feed');
  press('Edit with Robbie');
  expect(screen.getByRole('textbox', { name: 'Your Reel idea' })).toHaveValue(message);
  press('Start with Robbie');
  expect(screen.getByText('?robbie=1&listing=lane+%26+park')).toBeInTheDocument();
  expect(sessionStorage.getItem('reel-brief:v1:7:lane & park')).toBe(message);
});

it('keeps the featured Like immediately before the main action as the feed advances', async () => {
  localStorage.setItem('user', JSON.stringify({ id: 7, role: 'client' }));
  localStorage.setItem('authToken', 'test');
  vi.spyOn(studio, 'likes').mockResolvedValue({});
  const write = vi.spyOn(studio, 'setLike').mockResolvedValue({ count: 1, liked: true });
  setup('/marketing-studio/social');
  const like = await screen.findByRole('button', { name: 'Like One Last Light, 0 likes' });
  expect(like.nextElementSibling).toHaveClass('cf-use');
  fireEvent.click(like);
  expect(write).toHaveBeenCalledWith('reel-1026', true, expect.any(AbortSignal));
  expect(await screen.findByRole('button', { name: 'Like One Last Light, 1 like', pressed: true })).toBeVisible();
  expect(screen.queryByRole('dialog')).toBeNull();
  press('Next feature');
  press('Next feature');
  const usePost = screen.getByRole('button', { name: 'Use post' });
  expect(usePost.previousElementSibling).toHaveAccessibleName('Like Open house, 0 likes');
});

it('syncs real likes through feed, post preview and Studio without changing bookmarks', async () => {
  localStorage.setItem('user', JSON.stringify({id: 7, role: 'client'}));
  localStorage.setItem('authToken', 'test');
  const read = vi.spyOn(studio, 'likes').mockResolvedValue({p09: {count: 100, liked: false}});
  const write = vi.spyOn(studio, 'setLike').mockResolvedValue({count: 101, liked: true});
  setup('/marketing-studio/social');
  const like = await screen.findByRole('button', {name: 'Like Open house, 100 likes'});
  expect(like.closest('.cf-label')?.querySelector('.cf-kind svg')).toBeInTheDocument();
  fireEvent.click(like);
  expect(await screen.findByRole('button', {name: 'Like Open house, 101 likes', pressed: true})).toBeVisible();
  expect(write).toHaveBeenCalledWith('p09', true, expect.any(AbortSignal));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('button', {name: 'Save Open house'})).toHaveAttribute('aria-pressed', 'false');
  press('Preview Open house');
  const dialog = await screen.findByRole('dialog');
  expect(dialog.querySelector('[data-popular="true"]')).toHaveTextContent('101');
  fireEvent.keyDown(dialog, {key: 'Escape'});
  press('Studio');
  fireEvent.click(screen.getByRole('link', {name: 'Posts'}));
  expect(screen.getByRole('button', {name: /Like .*101 likes/, pressed:true})).toBeInTheDocument();
  expect(read).toHaveBeenCalledTimes(1);
});
