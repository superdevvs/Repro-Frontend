import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import { useIsMobile } from '@/hooks/use-mobile';
import { ShareExport } from './ShareExport';

vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: vi.fn() }));

const file = new File(['front', 'back'], 'Willow Way.pdf', { type: 'application/pdf' });
const share = vi.fn();
const canShare = vi.fn();
beforeEach(() => {
  vi.mocked(useIsMobile).mockReturnValue(true);
  canShare.mockReturnValue(true);
  vi.stubGlobal('navigator', { share, canShare });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it('offers file sharing only for an active mobile export', () => {
  const view = render(<ShareExport />);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  vi.mocked(useIsMobile).mockReturnValue(false);
  view.rerender(<ShareExport file={file} />);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  vi.mocked(useIsMobile).mockReturnValue(true);
  view.rerender(<ShareExport file={file} />);
  expect(screen.getByRole('button', { name: 'Share PDF' })).toBeEnabled();
  view.rerender(<ShareExport />);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(share).not.toHaveBeenCalled();
});

it('uses the downloaded file and does not share twice while a picker is open', async () => {
  let done!: () => void;
  share.mockImplementation(() => new Promise<void>((resolve) => { done = resolve; }));
  render(<ShareExport file={file} />);
  const action = screen.getByRole('button', { name: 'Share PDF' });
  fireEvent.click(action);
  expect(action).toBeDisabled();
  fireEvent.click(action);
  expect(share).toHaveBeenCalledTimes(1);
  expect(share.mock.calls[0][0].files[0]).toBe(file);
  done();
  await waitFor(() => expect(action).toBeEnabled());
});

it('offers a local fallback when the device rejects this file type', () => {
  canShare.mockReturnValue(false);
  render(<ShareExport file={file} />);
  expect(screen.getByText(/Downloads/)).toBeVisible();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(share).not.toHaveBeenCalled();
});

it('does not open sharing after a session change', () => {
  const check = () => { throw new Error('Signed out'); };
  render(<ShareExport file={file} check={check} />);
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByRole('alert')).toHaveTextContent(/session changed/);
  expect(share).not.toHaveBeenCalled();
});

it('silently handles a cancellation, surfaces an error, and allows retry', async () => {
  share.mockRejectedValueOnce(new DOMException('Canceled', 'AbortError'))
    .mockRejectedValueOnce(new Error('Denied'))
    .mockResolvedValueOnce(undefined);
  render(<ShareExport file={file} />);
  const action = screen.getByRole('button');
  fireEvent.click(action);
  await waitFor(() => expect(action).toBeEnabled());
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  fireEvent.click(action);
  expect(await screen.findByRole('alert')).toHaveTextContent(/Retry/);
  fireEvent.click(action);
  await waitFor(() => expect(action).toBeEnabled());
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(share).toHaveBeenCalledTimes(3);
});
