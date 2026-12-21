import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PublicationEditor from './PublicationEditor';
import { initialDocument } from './publication';
import type { StudioProject } from '../studioProject';

const post = vi.hoisted(() => vi.fn());
vi.mock('@/services/api', () => ({ apiClient: { post } }));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: '42', name: 'A. Smith' } }),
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
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  post.mockReset();
});
function open() {
  const project: StudioProject = {
    project_id: 'test',
    format: 'presentation',
    title: 'Buyer tour',
    mode: 'draft',
    updated_at: '',
    version: 1,
    document: initialDocument('presentation'),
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
