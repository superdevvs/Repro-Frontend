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
  Editor: ({ media, design, title, status, onTitleChange, onSave, onBack, isSessionCurrent, onUpload, onImportMedia, onChange }: EditorProps) => (
    <>
      <output data-testid="assets">{media?.map((m) => m.id).join(',')}</output>
      <output data-testid="pages">{design.scenes.map((s) => s.media?.url || '-').join(',')}</output>
      <input aria-label="Title" value={title} onChange={(e) => onTitleChange?.(e.target.value)} />
      <span data-testid="save-state">{status}</span>
      <button onClick={onBack}>Back</button>
      <button onClick={() => onSave?.()}>Save</button>
      {['lane', 'road'].map((listingId) => (
        <button key={listingId} onClick={async () => {
          try {
            const media = await onImportMedia!([{ id: listingId + '-file', listingId, name: 'Photo', url: '', thumbnail: '' }]);
            onChange(createDesign('image', media));
          } catch (e) {
            onTitleChange?.((e as Error).message);
          }
        }}>Import {listingId}</button>
      ))}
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
  vi.unstubAllGlobals();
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

it('recovers the first shoot on a blank draft and rejects a second shoot before loading its assets', async () => {
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:photo'; }
    static revokeObjectURL() {}
  });
  const row = { id: 'one', version: 1, updatedAt: '', ...packDesign('Blank', createDesign('image'), null) };
  vi.spyOn(studio, 'load').mockResolvedValue(row);
  vi.spyOn(studio, 'listing').mockResolvedValue({ assets: [] } as Awaited<ReturnType<typeof studio.listing>>);
  const asset = vi.spyOn(studio, 'asset').mockResolvedValue(new Blob(['photo'], { type: 'image/jpeg' }));
  const save = vi.spyOn(studio, 'save').mockImplementation(async (_id, changes) => ({ ...row, ...changes, version: 2 }));
  const view = open();
  fireEvent.click(await screen.findByText('Import lane'));
  await waitFor(() => expect(sessionStorage.getItem('social-edits:client:one')).toContain('lane-file'));
  view.unmount();
  open();
  fireEvent.click(await screen.findByText('Import road'));
  await screen.findByDisplayValue(/one shoot per design/);
  expect(asset.mock.calls.map(([id]) => id)).toEqual(['lane-file','lane-file']);
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(save).toHaveBeenCalledWith('one', expect.objectContaining({
    listingId: 'lane', assetIds: ['lane-file'],
  }), 1));
});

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

it('keeps a rejected draft dirty until retry succeeds at the same revision', async () => {
  const row = { id: 'one', version: 1, updatedAt: '', ...packDesign('Post', createDesign('image'), null) };
  const key = 'social-edits:client:one';
  vi.spyOn(studio, 'load').mockResolvedValue(row);
  const save = vi.spyOn(studio, 'save')
    .mockRejectedValueOnce({ response: { status: 503 } })
    .mockImplementation(async (_id, changes) => ({ ...row, ...changes, version: 2 }));
  open();
  fireEvent.change(await screen.findByDisplayValue('Post'), { target: { value: 'Northgate' } });
  fireEvent.click(screen.getByText('Save'));
  const retry = await screen.findByRole('button', { name: 'Retry save' });
  expect(screen.getByTestId('save-state').textContent).toBe('Unsaved changes');
  expect(sessionStorage.getItem(key)).toContain('Northgate');
  fireEvent.click(retry);
  await screen.findByText('Saved to drafts');
  expect(save).toHaveBeenCalledTimes(2);
  expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
  expect(sessionStorage.getItem(key)).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('cancels a failed exit when editing resumes and never offers blind retry on a version conflict', async () => {
  const row = { id: 'one', version: 1, updatedAt: '', ...packDesign('Story', createDesign('story'), null) };
  vi.spyOn(studio, 'load').mockResolvedValue(row);
  vi.spyOn(studio, 'save')
    .mockRejectedValueOnce(new Error('Connection lost'))
    .mockRejectedValueOnce({ response: { status: 409, data: { message: 'Another version exists.' } } });
  open();
  const title = await screen.findByDisplayValue('Story');
  fireEvent.change(title, { target: { value: 'First change' } });
  fireEvent.click(screen.getByText('Back'));
  await screen.findByRole('button', { name: 'Retry & exit' });
  fireEvent.change(title, { target: { value: 'Latest change' } });
  expect(screen.queryByText('Retry & exit')).toBeNull();
  fireEvent.click(screen.getByText('Save'));
  await screen.findByText('Another version exists.');
  expect(screen.queryByRole('button', { name: /Retry/ })).toBeNull();
  expect(screen.getByTestId('save-state').textContent).toBe('Unsaved changes');
  expect(sessionStorage.getItem('social-edits:client:one')).toContain('Latest change');
});

function pendingDraft(video = false) {
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL(file: Blob) { return 'blob:' + file.size; }
    static revokeObjectURL() {}
  });
  const media = ['a', 'b', 'c', 'd', 'e'].map((id) => ({
    id, name: id, url: '', kind: video ? 'video' as const : 'image' as const,
  }));
  const row = {
    id: 'one', version: 1, updatedAt: '',
    ...packDesign('Test draft', createDesign(video ? 'reel' : 'carousel', media), null),
  };
  vi.spyOn(studio, 'load').mockResolvedValue(row);
  const waiting = new Map<string, (bytes: number) => void>();
  const asset = vi.spyOn(studio, 'asset').mockImplementation((id) => new Promise<Blob>((resolve, reject) => {
    waiting.set(id, (bytes) => {
      if (!bytes) reject(new Error('Missing photo'));
      else resolve(new Blob([new Uint8Array(bytes)], { type: video ? 'video/mp4' : 'image/jpeg' }));
    });
  }));
  return { view: open(), asset, waiting };
}

it('loads three photos at a time, preserving draft order and failed page placeholders', async () => {
  const { asset, waiting } = pendingDraft();
  await waitFor(() => expect(asset).toHaveBeenCalledTimes(3));
  waiting.get('b')!(0);
  await waitFor(() => expect(asset).toHaveBeenCalledTimes(4));
  waiting.get('d')!(4);
  await waitFor(() => expect(asset).toHaveBeenCalledTimes(5));
  waiting.get('e')!(5);
  waiting.get('c')!(3);
  waiting.get('a')!(1);
  expect((await screen.findByTestId('assets')).textContent).toBe('a,c,d,e');
  expect(screen.getByTestId('pages').textContent).toBe('blob:1,-,blob:3,blob:4,blob:5');
});

it.each([true, false])('stops queued media requests when leaving a draft with video=%s', async (video) => {
  const { view, waiting, asset } = pendingDraft(video);
  const started = video ? 1 : 3;
  await waitFor(() => expect(asset).toHaveBeenCalledTimes(started));
  view.unmount();
  for (const finish of waiting.values()) finish(1);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(asset).toHaveBeenCalledTimes(started);
  expect(asset.mock.calls.every(([, signal]) => signal?.aborted)).toBe(true);
});
