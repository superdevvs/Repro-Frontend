// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createDesign, type EditorProps } from './editorModel';
import { packDesign, studio } from './studioApi';
import Workspace from './StudioWorkspace';

vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('./StudioReview', () => ({ Review: () => null }));
vi.mock('./Editor', () => ({
  Editor: ({ title, onTitleChange, onSave, isSessionCurrent, onUpload }: EditorProps) => (
    <>
      <input aria-label="Title" value={title} onChange={(e) => onTitleChange?.(e.target.value)} />
      <button onClick={() => onSave?.()}>Save</button>
      <button
        onClick={() => {
          if (isSessionCurrent?.()) void onUpload(new File(['video'], 'clip.mp4', { type: 'video/mp4' }));
        }}
      >
        Upload clip
      </button>
    </>
  ),
}));
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});
function open() {
  localStorage.setItem('user', JSON.stringify({ id: 'client', role: 'client' }));
  localStorage.setItem('authToken', 'session-for-test');
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/designs/one']}>
        <Routes>
          <Route path="/designs/:id" element={<Workspace scope="client" />} />
          <Route path="/marketing-studio/social/designs/copy" element={<p>Recovered copy</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it.each([false, true])(
  'resolves stale drafts explicitly and never copies unpaid edits (pending %s)',
  async (pending) => {
    const key = 'social-edits:client:one';
    const row = {
      id: 'one',
      version: 2,
      updatedAt: '',
      ...packDesign('Latest', createDesign('custom'), null),
    };
    const design = createDesign('custom');
    if (pending) design.pendingEdits = ['edit'];
    sessionStorage.setItem(
      key,
      JSON.stringify({ ...row, version: 1, ...packDesign('Earlier', design, null) }),
    );
    vi.spyOn(studio, 'load').mockResolvedValue(row);
    const create = vi.spyOn(studio, 'create').mockResolvedValue({ ...row, id: 'copy' });
    const save = vi.spyOn(studio, 'save');
    open();
    await screen.findByText('A newer version was saved');
    expect(sessionStorage.getItem(key)).toContain('Earlier');
    if (pending) {
      expect(screen.queryByText('Keep my changes as a new draft')).toBeNull();
      fireEvent.click(screen.getByText('Discard local changes and open latest'));
      await screen.findByDisplayValue('Latest');
      expect(create).not.toHaveBeenCalled();
    } else {
      fireEvent.click(screen.getByText('Keep my changes as a new draft'));
      await screen.findByText('Recovered copy');
      expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Earlier · Copy' }));
    }
    expect(save).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(key)).toBeNull();
  },
);
it('checks the active stored client before uploading selected media', async () => {
  vi.spyOn(studio, 'load').mockResolvedValue({
    id: 'one',
    version: 1,
    updatedAt: '',
    ...packDesign('Design', createDesign('custom'), null),
  });
  const upload = vi.spyOn(studio, 'upload');
  open();
  const button = await screen.findByText('Upload clip');
  localStorage.setItem('user', JSON.stringify({ id: 'other', role: 'client' }));
  fireEvent.click(button);
  expect(screen.getByRole('alert').textContent).toContain('sign-in changed');
  expect(upload).not.toHaveBeenCalled();
});

it.each([503, 404, 403])('restores edits across navigation after a %i listing lookup', async (status) => {
  const row = {
    id: 'one',
    version: 1,
    updatedAt: '2026-12-18T15:00:00Z',
    ...packDesign('Original', createDesign('custom'), 'listing'),
  };
  vi.spyOn(studio, 'load').mockResolvedValue(row);
  vi.spyOn(studio, 'listing').mockRejectedValue({ response: { status } });
  const save = vi
    .spyOn(studio, 'save')
    .mockImplementation(async (_id, changes) => ({ ...row, ...changes, version: 2 }));
  const view = open();
  fireEvent.change(await screen.findByDisplayValue('Original'), { target: { value: 'My work' } });
  view.unmount();
  open();
  expect(await screen.findByDisplayValue('My work')).toBeTruthy();
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      'one',
      expect.objectContaining({ title: 'My work', listingId: status === 503 ? 'listing' : null }),
      1,
    ),
  );
  await waitFor(() => expect(sessionStorage.getItem('social-edits:client:one')).toBeNull());
});
