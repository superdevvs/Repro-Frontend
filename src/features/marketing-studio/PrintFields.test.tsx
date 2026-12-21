import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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

function choosePhoto() {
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
  fireEvent.change(screen.getByLabelText('Replace main photo'), { target: { files: [file] } });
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
