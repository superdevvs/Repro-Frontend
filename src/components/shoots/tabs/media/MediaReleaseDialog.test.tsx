import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MediaReleaseDialog } from './MediaReleaseDialog';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), changed: vi.fn(), refresh: vi.fn() }));
vi.mock('@/services/api', () => ({ apiClient: { get: mocks.get, post: mocks.post } }));
vi.mock('@/hooks/useShootMutationRefresh', () => ({ useShootMutationRefresh: () => mocks.refresh }));

const row = { id: 1, filename: 'Garden.jpg', state: 'ready', version: 3, unit_id: 12, unit: 'House',
  service: 'Photos', component_id: '1:photo', payment_locked: true, reason: null };
const files = [row, { ...row, id: 2, filename: 'Gate.jpg' },
  { ...row, id: 3, filename: 'Office.jpg', unit_id: 13, unit: 'Office' },
  { ...row, id: 4, filename: 'Study.jpg', state: 'restore' },
  { ...row, id: 5, filename: 'Basement.jpg', state: 'blocked', reason: 'Safety review' },
  { ...row, id: 6, filename: 'Plan.pdf', state: 'released' }];
const plan = { data: { data: { revision: 'abc', files } } };
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  mocks.get.mockResolvedValue(plan);
  mocks.post.mockResolvedValue({ data: { data: { status: 'released' } } });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

async function open(selected: string[] = []) {
  render(<MediaReleaseDialog shootId="81" files={[]} selected={new Set(selected)} unitId="12" onChanged={mocks.changed} />);
  expect(mocks.get).not.toHaveBeenCalled();
  fireEvent.click(button('Release media'));
  await screen.findByRole('button', { name: 'Ready 2' });
}

it('uses the exact chosen file and version-bound review, then checks the fresh release state', async () => {
  await open(['1']);
  expect(screen.getByRole('checkbox', { name: 'Garden.jpg version 3' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Gate.jpg version 3' })).not.toBeChecked();
  expect(screen.getByText(/1 file will still require payment/)).toBeVisible();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'For review' } });
  fireEvent.click(button('Release 1 file'));
  await waitFor(() => expect(mocks.changed).toHaveBeenCalledOnce());
  expect(mocks.post).toHaveBeenCalledWith('/shoots/81/media-release', {
    action: 'release', file_ids: [1], revision: 'abc', confirmed: true, reason: 'For review', idempotency_key: expect.any(String),
  });
  expect(mocks.get).toHaveBeenCalledTimes(2);
  expect(await screen.findByText(/Released 1 file/)).toBeVisible();
});

it('selects all ready files only in the active unit and never includes hidden or blocked files', async () => {
  await open();
  expect(button('Release 0 files')).toBeDisabled();
  fireEvent.click(button('Select all ready'));
  expect(screen.queryByText('Office.jpg')).not.toBeInTheDocument();
  fireEvent.click(button('Release 2 files'));
  await waitFor(() => expect(mocks.post).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ file_ids: [1, 2] })));
});

it('restores staff visibility separately and does not offer a safety override', async () => {
  await open(['4']);
  expect(screen.getByText('Study.jpg')).toBeVisible();
  fireEvent.click(button('Unavailable 1'));
  expect(screen.getByText('Safety review')).toBeVisible();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  fireEvent.click(button('Hidden 1'));
  fireEvent.click(button('Select all hidden'));
  mocks.post.mockResolvedValue({ data: { data: { status: 'restored' } } });
  fireEvent.click(button('Restore 1 file'));
  expect(await screen.findByText(/Staff hold removed/)).toBeVisible();
  expect(mocks.post).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ action: 'restore', file_ids: [4] }));
});

it('clears stale selections and requires a new review before retrying', async () => {
  await open(['2']);
  mocks.post.mockRejectedValue({ response: { status: 409, data: { message: 'Media changed' } } });
  fireEvent.click(button('Release 1 file'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Media changed');
  expect(await screen.findByRole('button', { name: 'Release 0 files' })).toBeDisabled();
  expect(mocks.post).toHaveBeenCalledOnce();
});

it('polls the exact receipt before refreshing the shoot and confirming release', async () => {
  await open(['1']);
  mocks.post.mockResolvedValueOnce({ data: { data: { status: 'pending' } } });
  mocks.get.mockResolvedValueOnce({ data: { data: { status: 'released' } } });
  fireEvent.click(button('Release 1 file'));
  expect(mocks.changed).not.toHaveBeenCalled();
  expect(await screen.findByText(/Released 1 file/, {}, { timeout: 3000 })).toBeVisible();
  const key = mocks.post.mock.calls[0][1].idempotency_key;
  expect(mocks.get).toHaveBeenCalledWith('/shoots/81/media-release', { params: { operation: key } });
  expect(mocks.refresh).toHaveBeenCalledWith('81');
});

it('never silently preselects a version that changed since opening the grid', async () => {
  render(<MediaReleaseDialog shootId="81" files={[{ id: '1', filename: 'Garden.jpg', content_version: 2 }]}
    selected={new Set(['1'])} unitId="12" onChanged={mocks.changed} />);
  fireEvent.click(button('Release media'));
  expect(await screen.findByRole('alert')).toHaveTextContent('A selected file changed');
  expect(button('Release 0 files')).toBeDisabled();
});
