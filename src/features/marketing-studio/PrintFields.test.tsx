import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BrandFields } from './PrintFields';
import { PrintStudio } from './PrintStudio';
import { blankBrand, createArt } from './printModel';
import { importImage, loadLibrary, saveLibrary } from './printStore';

vi.mock('./printStore', () => ({ loadLibrary: vi.fn(), saveLibrary: vi.fn(), importImage: vi.fn() }));
vi.mock('./PrintPreview', () => ({ PrintPreview: () => null }));

beforeEach(async () => {
  vi.mocked(loadLibrary).mockResolvedValue({
    brand: blankBrand,
    projects: ['First', 'Second'].map((name) => ({
      id: name,
      name,
      modified: 1,
      archived: false,
      art: createArt('postcard', blankBrand),
      history: [],
    })),
  });
  localStorage.setItem('authToken', 'test-session');
  localStorage.setItem('user', JSON.stringify({ id: 7, role: 'client' }));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/marketing-studio/print']}>
        <PrintStudio scope="7" agent="Alex" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Open First' }));
  fireEvent.click(screen.getByRole('button', { name: 'Photos' }));
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.resetAllMocks();
});

function choosePhoto(label = 'Replace main photo') {
  type ImageId = Awaited<ReturnType<typeof importImage>>;
  let finish!: (id: ImageId) => void;
  let fail!: (error: Error) => void;
  vi.mocked(importImage).mockReturnValueOnce(
    new Promise<ImageId>((resolve, reject) => {
      finish = resolve;
      fail = reject;
    }),
  );
  const file = new File(['photo'], 'listing.jpg', { type: 'image/jpeg' });
  fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } });
  return { finish, fail };
}

it.each(['another project', 'the text panel'])('ignores a late import after opening %s', async (target) => {
  const pending = choosePhoto();
  if (target === 'another project') {
    fireEvent.click(screen.getByRole('button', { name: 'Back to projects' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Second' }));
  } else {
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
  }
  fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'New title' } });
  await act(async () => pending.finish(crypto.randomUUID()));
  expect(screen.getByLabelText('Project name')).toHaveValue('New title');
  expect(saveLibrary).toHaveBeenCalledTimes(1);
});

it('keeps edits made during import and uses only the most recently selected photo', async () => {
  const old = choosePhoto();
  const failed = choosePhoto();
  const current = choosePhoto();
  fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'Updated' } });
  const photoId = crypto.randomUUID();
  await act(async () => current.finish(photoId));
  await act(async () => old.finish(crypto.randomUUID()));
  await act(async () => failed.fail(new Error('Late failure')));
  expect(screen.getByText('Photo saved on this device.')).toBeInTheDocument();
  expect(saveLibrary).toHaveBeenCalledTimes(2);
  expect(vi.mocked(saveLibrary).mock.lastCall?.[1].projects[0]).toMatchObject({
    name: 'Updated',
    art: { hero: photoId },
  });
});

it('keeps failed edits open and retries the current version before leaving', async () => {
  const save = vi.mocked(saveLibrary);
  save.mockRejectedValueOnce(new Error('Storage full'));
  fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'Updated' } });
  await screen.findByRole('button', { name: 'Retry save' });
  const leave = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(leave);
  expect(leave.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Back to projects' }));
  expect(await screen.findByRole('dialog', { name: 'Unsaved changes' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Retry save and leave' }));
  expect(await screen.findByRole('button', { name: 'Open Updated' })).toBeVisible();
  expect(save).toHaveBeenCalledTimes(2);
  expect(save.mock.calls[1][1].projects[0].name).toBe('Updated');
  expect(save.mock.calls[1][2].projects[0].name).toBe('First');
  const done = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(done);
  expect(done.defaultPrevented).toBe(false);
});

it('waits for an in-flight write before exiting and offers recovery on failure', async () => {
  let fail!: (error: Error) => void;
  vi.mocked(saveLibrary).mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
  fireEvent.change(screen.getByLabelText('Project name'), { target: { value: 'Unsaved' } });
  fireEvent.click(screen.getByRole('button', { name: 'Back to projects' }));
  expect(screen.getByLabelText('Project name')).toHaveValue('Unsaved');
  await act(async () => fail(new Error('Storage full')));
  fireEvent.click(await screen.findByRole('button', { name: 'Stay in editor' }));
  expect(screen.getByLabelText('Project name')).toHaveValue('Unsaved');
  fireEvent.click(screen.getByRole('button', { name: 'Back to projects' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Discard unsaved changes' }));
  expect(await screen.findByRole('button', { name: 'Open First' })).toBeVisible();
  expect(vi.mocked(saveLibrary)).toHaveBeenCalledTimes(1);
});

it('keeps a logo removed when a replacement finishes late', async () => {
  const save = vi.fn();
  const fields = (logo: string) => (
    <BrandFields brand={{ ...blankBrand, logo }} scope="7" save={save} />
  );
  const view = render(fields('old'));
  const pending = choosePhoto('Replace logo');
  fireEvent.click(screen.getByRole('button', { name: 'Remove logo' }));
  expect(save).toHaveBeenCalledWith({ logo: '' });
  view.rerender(fields(''));
  await act(async () => pending.finish(crypto.randomUUID()));
  expect(save).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText('Add logo')).toBeInTheDocument();
});
