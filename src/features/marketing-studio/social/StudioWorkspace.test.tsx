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
  Editor: ({ title, onTitleChange, onSave }: EditorProps) => (
    <>
      <input aria-label="Title" value={title} onChange={(e) => onTitleChange?.(e.target.value)} />
      <button onClick={() => onSave?.()}>Save</button>
    </>
  ),
}));
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
});
function open() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/designs/one']}>
        <Routes>
          <Route path="/designs/:id" element={<Workspace scope="client" />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it.each([503, 404, 403])(
  'restores edits across navigation after a %i listing lookup',
  async (status) => {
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
  },
);
