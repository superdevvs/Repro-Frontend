import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PublicationEditor from './PublicationEditor';
import * as printStore from '../printStore';
import { blankBrand } from '../printModel';
import { initialDocument, photo } from './publication';
import { studio } from '../social/studioApi';
import type { StudioProject } from '../studioProject';
import { canExportReel } from '../social/reelEncode';

const post = vi.hoisted(() => vi.fn());
const viewer = vi.hoisted(() => ({ id: '42', name: 'A. Smith', role: 'client' }));
vi.mock('../social/reelEncode', () => ({ canExportReel: vi.fn(async () => true) }));
vi.mock('@/services/api', () => ({ apiClient: { post } }));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ user: viewer }),
}));
beforeEach(() => {
  localStorage.setItem('authToken', 'test-only');
  localStorage.setItem('user', JSON.stringify({ id: 42, role: 'client' }));
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  post.mockImplementation(async (url: string) => {
    if (url.endsWith('/plan'))
      return {
        data: {
          edit_id: 'op1',
          plan: {
            title: 'Robbie proposal',
            summary: 'Warm editorial direction',
            pages: [1, 2, 3, 4].map((i) => ({
              title: 'Chapter ' + i,
              assetIndex: 0,
              caption: '',
              notes: 'Private',
              layout: 'feature',
              body: 'New description',
            })),
          },
        },
      };
    if (url.endsWith('/quote'))
      return {
        data: {
          quote_id: 'q',
          can_save: true,
          amount_cents: 100,
          available_cents: 700,
          remaining_cents: 600,
        },
      };
    if (url.endsWith('/save')) return { data: { version: 2, amount_cents: 100, remaining_cents: 600 } };
    throw Error('Unexpected request');
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  viewer.role = 'client';
  vi.mocked(canExportReel).mockClear();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  post.mockReset();
});
function open(document = initialDocument('presentation'), version = 1) {
  const project: StudioProject = {
    project_id: 'test',
    format: 'presentation',
    title: 'Buyer tour',
    mode: 'draft',
    updated_at: '',
    version,
    document,
  };
  return render(
    <MemoryRouter>
      <PublicationEditor format="presentation" project={project} onExit={vi.fn()} />
    </MemoryRouter>,
  );
}
const press = (name: string | RegExp) => {
  const element = screen.queryByLabelText(name, { selector: 'button' }) ?? screen.getByText(name);
  fireEvent.click(element.closest('button')!);
};
it('blocks only timed MP4 generation during the video beta', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
  const deck = initialDocument('presentation');
  deck.sections[0].caption = 'Welcome';
  open(deck);
  press('Export');
  expect(screen.getByRole('timer')).toBeVisible();
  expect(screen.getByText('Beta')).toBeVisible();
  expect(screen.getByRole('button', { name: /Timed video/ })).toBeDisabled();
  for (const label of ['Searchable PDF', 'Two-slide handout', 'Editable PowerPoint', 'Slide captions · SRT']) {
    expect(screen.getByText(label)).toBeEnabled();
  }
  expect(canExportReel).not.toHaveBeenCalled();
});

it.each(['superadmin', 'editing_manager'])('keeps timed MP4 export available to %s', async (role) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
  viewer.role = role;
  open();
  press('Export');
  expect(await screen.findByRole('button', { name: /Timed video/ })).toBeEnabled();
  expect(screen.queryByRole('timer')).toBeNull();
  expect(canExportReel).toHaveBeenCalled();
});

it('preserves edits across layouts and tab recovery, and supports undo without posting a save', () => {
  const first = open();
  press(/Heading and text/);
  fireEvent.change(screen.getByLabelText('Heading'), { target: { value: 'An evening tour' } });
  press('Book');
  expect(screen.getByRole('heading', { name: 'Front cover' })).toBeVisible();
  expect(screen.getByLabelText(/Section 1/)).toHaveAccessibleName(/An evening tour/);
  press('Undo');
  expect(screen.getByRole('heading', { name: 'Presentation' })).toBeVisible();
  first.unmount();
  open();
  expect(screen.getByText(/Recovered edits/)).toBeVisible();
  expect(screen.getByLabelText(/Section 1/)).toHaveAccessibleName(/An evening tour/);
  press('Discard');
  expect(screen.getByLabelText(/Section 1/)).toHaveAccessibleName(/A place to call home/);
  expect(post).not.toHaveBeenCalled();
});
it('previews proposals, removes undone work from credit, and asks once before an explicit save', async () => {
  open();
  press('Robbie');
  press('Propose outline');
  await screen.findByText('Warm editorial direction');
  expect(screen.getByText('Save')).toBeDisabled();
  press('Use changes');
  press('Export');
  expect(screen.getByText('Editable PowerPoint')).toBeDisabled();
  press('Undo');
  expect(screen.getByText('Editable PowerPoint')).toBeEnabled();
  press('Redo');
  press('Save');
  expect(await screen.findByText('Review your save')).toBeVisible();
  expect(post).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(/direct cost|multiplier|api cost/i)).toBeNull();
  press(/Save .*\$1.00/);
  await waitFor(() => expect(post).toHaveBeenCalledTimes(3));
  const sent = post.mock.calls[2][1];
  expect(sent).toMatchObject({
    mode: 'save',
    version: 1,
    edit_ids: ['op1'],
    quote_id: 'q',
    document: { title: 'Robbie proposal' },
  });
  await waitFor(() => expect(screen.getByText('Editable PowerPoint')).toBeEnabled());
  expect(sessionStorage.getItem('publication:v1:42:presentation:test')).toBeNull();
});
it('supports keyboard navigation, exit, static and animated presenter without exposing private notes', () => {
  open();
  press('Motion');
  press(/Slide timing/);
  press('Presenter notes');
  fireEvent.change(screen.getByLabelText('Private notes'), { target: { value: 'Never show this' } });
  press('Present');
  expect(screen.getByRole('dialog')).not.toHaveTextContent('Never show this');
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(screen.getByRole('dialog')).toHaveTextContent('2 / 5');
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('leaves editing and saving available after rejecting a proposal', async () => {
  open();
  press('Robbie');
  press('Propose outline');
  await screen.findByText('Warm editorial direction');
  press('Before');
  expect(screen.getByText('Save')).toBeDisabled();
  expect(screen.getByLabelText('Project title')).toBeDisabled();
  press('Discard');
  expect(screen.getByText('Save')).toBeEnabled();
  expect(screen.getByLabelText('Project title')).toHaveValue('Buyer tour');
  expect(screen.getByLabelText(/Section 1/)).toBeEnabled();
  expect(post).toHaveBeenCalledTimes(1);
});
it('keeps a manual recovery copy across a concurrent save until its owner chooses a version', () => {
  const draft = open();
  fireEvent.change(screen.getByLabelText('Project title'), { target: { value: 'Recovered title' } });
  draft.unmount();
  const key = 'publication:v1:42:presentation:test';
  const backup = sessionStorage.getItem(key);
  expect(backup).toContain('Recovered title');
  open(initialDocument('presentation'), 2);
  expect(screen.getByText('A newer version was saved')).toBeVisible();
  expect(screen.getByText('Recovered title')).toBeVisible();
  expect(sessionStorage.getItem(key)).toBe(backup);
  press('Keep local edits');
  expect(screen.getByLabelText('Project title')).toHaveValue('Recovered title');
  expect(JSON.parse(sessionStorage.getItem(key)!).version).toBe(2);
  press('Undo');
  expect(screen.getByLabelText('Project title')).toHaveValue('Buyer tour');
  expect(post).not.toHaveBeenCalled();
});
it('never attaches stale paid work to a different version or client', async () => {
  const draft = open();
  press('Robbie');
  press('Propose outline');
  await screen.findByText('Warm editorial direction');
  press('Use changes');
  draft.unmount();
  open(initialDocument('presentation'), 2);
  expect(screen.queryByText('Keep local edits')).toBeNull();
  expect(screen.getByText('Robbie proposal')).toBeVisible();
  press('Discard local draft');
  expect(screen.getByLabelText('Project title')).toHaveValue('Buyer tour');
  expect(sessionStorage.getItem('publication:v1:42:presentation:test')).toBeNull();
  expect(post).toHaveBeenCalledTimes(1);
});
it('retains a crop and its alt text when selecting the active photo again', () => {
  vi.spyOn(studio, 'asset').mockRejectedValue(Error('Preview unavailable'));
  const d = initialDocument('presentation');
  d.assets = [{ id: 'img', name: 'House facade', mime: 'image/jpeg' }];
  d.sections[0].photos = [{ ...photo('img'), alt: 'Twilight facade', zoom: 165 }];
  open(d);
  press('Listing photos');
  press('House facade');
  expect(screen.getByLabelText('Photo description')).toHaveValue('Twilight facade');
  expect(screen.getByLabelText(/Zoom/)).toHaveValue('165');
});
it('ignores a recovery entry from a different client or project', () => {
  const doc = { ...initialDocument('presentation'), title: 'Another property' };
  const cached = JSON.stringify({ doc, edits: ['private-edit'], version: 1, id: 'other' });
  sessionStorage.setItem('publication:v1:18:presentation:test', cached);
  sessionStorage.setItem('publication:v1:42:presentation:test', cached);
  open();
  expect(screen.getByLabelText('Project title')).toHaveValue('Buyer tour');
  expect(screen.queryByText(/Recovered edits/)).toBeNull();
  expect(sessionStorage.getItem('publication:v1:18:presentation:test')).toBe(cached);
  expect(post).not.toHaveBeenCalled();
});
it('respects native input undo and sends shortcut saves through review', async () => {
  open();
  const title = screen.getByLabelText('Project title');
  fireEvent.change(title, { target: { value: 'Evening tour' } });
  fireEvent.keyDown(title, { ctrlKey: true, key: 'z' });
  expect(title).toHaveValue('Evening tour');
  fireEvent.keyDown(window, { ctrlKey: true, key: 'z' });
  expect(title).toHaveValue('Buyer tour');
  fireEvent.keyDown(window, { metaKey: true, shiftKey: true, key: 'Z' });
  expect(title).toHaveValue('Evening tour');
  fireEvent.keyDown(window, { ctrlKey: true, key: 's' });
  expect(await screen.findByText('Review your save')).toBeVisible();
  expect(post).toHaveBeenCalledTimes(1);
  expect(post.mock.calls[0][0]).toMatch(/\/quote$/);
  press('Keep editing');
  expect(post).toHaveBeenCalledTimes(1);
});
it('advances one chapter per tap in the phone reading view', () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  open(initialDocument('book'));
  press('Digital edition');
  const player = screen.getByRole('dialog');
  expect(player).toHaveTextContent('1 / 8');
  press('Next page');
  expect(player).toHaveTextContent('2 / 8');
  press('Next page');
  expect(player).toHaveTextContent('3 / 8');
  press('Previous page');
  press('Previous page');
  press('Reading view');
  const next = screen.getByLabelText('Next page');
  fireEvent.click(next);
  expect(screen.getByRole('article')).toHaveTextContent('First impressions.');
  fireEvent.click(next);
  expect(screen.getByRole('article')).toHaveTextContent('Room to gather.');
});

it('uses the saved identity only on request, preserving the template and supporting undo', async () => {
  const brand = {
    ...blankBrand,
    firm: 'Reed & Co.',
    agent: 'Morgan Reed',
    phone: '202-555-0177',
    ink: '#103d3d',
  };
  const load = vi.spyOn(printStore, 'loadLibrary').mockResolvedValue({ projects: [], brand });
  const d = initialDocument('presentation', false, 'Original contact');
  open(d);
  press('Brand');
  const useKit = await screen.findByRole('button', { name: 'Use Brand Kit details' });
  expect(load).toHaveBeenCalledWith('42');
  expect(screen.getByLabelText('Brand or section line')).toHaveValue(d.brand);
  fireEvent.click(useKit);
  expect(screen.getByLabelText('Brand or section line')).toHaveValue(brand.firm);
  expect(screen.getByLabelText('Contact or disclosure')).toHaveValue('Morgan Reed · 202-555-0177');
  const saved = JSON.parse(sessionStorage.getItem('publication:v1:42:presentation:test')!);
  expect(saved.doc.ink).toBe(brand.ink);
  press('Undo');
  expect(screen.getByLabelText('Brand or section line')).toHaveValue(d.brand);
  expect(screen.getByLabelText('Contact or disclosure')).toHaveValue(d.contact);
});

it('keeps the book ink and contact when the saved color lacks contrast or the contact is absent', async () => {
  const d = initialDocument('book', false, 'Original contact');
  vi.spyOn(printStore, 'loadLibrary').mockResolvedValue({
    projects: [],
    brand: { ...blankBrand, firm: 'Walker Homes', ink: '#f5efe3' },
  });
  open(d);
  press('Brand');
  fireEvent.click(await screen.findByRole('button', { name: 'Use Brand Kit details' }));
  expect(screen.getByText(/Keeping the template ink/)).toBeVisible();
  const saved = JSON.parse(sessionStorage.getItem('publication:v1:42:presentation:test')!);
  expect(saved.doc).toMatchObject({ ink: d.ink, contact: d.contact, brand: 'Walker Homes' });
});

it('switches an existing draft between collection and classic layouts without replacing edits', async () => {
  vi.spyOn(printStore, 'loadLibrary').mockResolvedValue({ projects: [], brand: blankBrand });
  const d = initialDocument('presentation', false, 'Original contact');
  d.sections[0].title = 'The house on Hill Street';
  open(d);
  press('Brand');
  const select = screen.getByLabelText('Page style');
  expect(select).toHaveValue('Classic');
  fireEvent.change(select, { target: { value: 'table' } });
  const saved = () => JSON.parse(sessionStorage.getItem('publication:v1:42:presentation:test')!).doc;
  await waitFor(() => expect(saved().designId).toBe('table'));
  expect(saved().style).toBe('Offset');
  expect(saved().sections).toEqual(d.sections);
  fireEvent.change(select, { target: { value: 'Framed' } });
  expect(saved().designId).toBeUndefined();
  expect(saved().style).toBe('Framed');
  press('Undo');
  expect(select).toHaveValue('table');
  expect(saved().contact).toBe('Original contact');
});
