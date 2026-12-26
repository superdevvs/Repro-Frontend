// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EditorExport } from './EditorExport';
import { createDesign } from './editorModel';
import { canExportReel } from './reelEncode';
import { renderBlob } from './render';

vi.mock('./reelEncode', () => ({ canExportReel: vi.fn() }));
const viewer = vi.hoisted(() => ({ role: 'editing_manager' }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: viewer }) }));
vi.mock('./render', () => ({ renderBlob: vi.fn(), captions: vi.fn() }));

const prototype = HTMLDialogElement.prototype;
const original = Object.getOwnPropertyDescriptors(prototype);
beforeEach(() => {
  Object.defineProperties(prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value() { /* jsdom has no modal dialog API */ } },
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:result'; }
    static revokeObjectURL() {}
  });
});
afterEach(() => {
  cleanup();
  viewer.role = 'editing_manager';
  vi.useRealTimers();
  for (const key of ['showModal', 'close'] as const) {
    if (original[key]) Object.defineProperty(prototype, key, original[key]);
    else Reflect.deleteProperty(prototype, key);
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function setup(caption = '') {
  const design = createDesign('story', ['one', 'two'].map((id) => ({
    id, name: id, url: 'blob:' + id, kind: 'image' as const,
  })));
  design.scenes[0].caption = caption;
  const remember = vi.fn();
  const current = vi.fn(() => true);
  const close = vi.fn();
  const view = render(
    <EditorExport design={design} index={0} title="Tour" isSessionCurrent={current}
      onVideoDownload={remember} onClose={close} />,
  );
  return { ...view, remember, current, close };
}

it('blocks new MP4s during beta on a capable device and preserves stills and captions', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
  viewer.role = 'admin';
  vi.mocked(canExportReel).mockResolvedValue(true);
  vi.mocked(renderBlob).mockResolvedValue(new Blob(['cover'], { type: 'image/jpeg' }));
  const { remember, close } = setup('Home tour');
  await waitFor(() => expect(canExportReel).toHaveBeenCalled());
  expect(screen.getByText('Beta')).toBeTruthy();
  expect(screen.getByRole('timer')).toBeTruthy();
  const download = screen.getByRole('button', { name: 'Download MP4' }) as HTMLButtonElement;
  expect(download.disabled).toBe(true);
  fireEvent.click(download);
  expect(renderBlob).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: /All scenes as stills/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Captions/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cover JPEG' }));
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(remember).not.toHaveBeenCalled();
});

it('shows stills when no MP4 encoder is available and never treats a cover as video', async () => {
  vi.mocked(canExportReel).mockResolvedValue(false);
  vi.mocked(renderBlob).mockResolvedValue(new Blob(['image'], { type: 'image/png' }));
  const { remember, close } = setup();
  await screen.findByText(/MP4 export is unavailable/);
  expect((screen.getByRole('button', { name: 'Download MP4' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByRole('button', { name: /All scenes as stills/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cover PNG' }));
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(remember).not.toHaveBeenCalled();
});

it.each(['complete', 'session change', 'cancel'])('offers only a finished MP4 to review on %s', async (mode) => {
  vi.mocked(canExportReel).mockResolvedValue(true);
  let finish: (file: Blob) => void;
  vi.mocked(renderBlob).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  const { remember, current, unmount } = setup();
  const button = screen.getByRole('button', { name: 'Download MP4' }) as HTMLButtonElement;
  await waitFor(() => expect(button.disabled).toBe(false));
  fireEvent.click(button);
  if (mode === 'session change') current.mockReturnValue(false);
  if (mode === 'cancel') unmount();
  const movie = new Blob(['video'], { type: 'video/mp4' });
  await act(async () => finish(movie));
  if (mode === 'complete') expect(remember).toHaveBeenCalledWith(movie);
  else {
    expect(remember).not.toHaveBeenCalled();
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
  }
});
