import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnhancementState } from '@/services/mediaEnhancement';
import type { MediaFile } from '@/hooks/useShootFiles';
import { MediaViewer } from './MediaViewer';

const api = vi.hoisted(() => ({ status: vi.fn(), start: vi.fn(), apply: vi.fn(), file: vi.fn() }));
vi.mock('@/services/mediaEnhancement', () => ({ mediaEnhancement: api }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 44 }, role: 'client' }) }));
vi.mock('@/services/api', () => ({ getApiHeaders: () => ({}), getImpersonatedUserId: () => null, apiClient: { get: vi.fn() } }));
vi.mock('framer-motion', async importOriginal => ({ ...await importOriginal<typeof import('framer-motion')>(), useReducedMotion: () => true }));
const source: MediaFile = { id: '18', shoot_id: 6, filename: 'kitchen.jpg', workflowStage: 'todo', fileType: 'image/jpeg', web_url: '/kitchen.jpg', content_version: 1 };
const tour: MediaFile = { ...source, filename: 'tour.mp4', fileType: 'video/mp4', original_url: '/tour.mp4' };
function reportDuration(seconds: number) {
  const video = screen.getByRole('region', { name: 'Media preview' }).querySelector('.media-viewer-stage > video')!;
  Object.defineProperty(video, 'duration', { configurable: true, value: seconds });
  fireEvent.durationChange(video);
}
const viewer = {
  isOpen: true, onClose: vi.fn(), onIndexChange: vi.fn(), currentIndex: 0, files: [source],
  isClient: true, getImageUrl: (file: MediaFile) => file.web_url ?? '',
};
const photo: EnhancementState = { kind: 'photo', pro: false, enabled: true, remaining: 10, limit: 10, can_apply: true, destination: 'private', job: null };
const ready = { ...photo, remaining: 9, job: { id: 22, status: 'ready', error: null, version_id: null } };
const path = '/shoots/6/files/18/enhancement';
beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, writable: true, value: vi.fn() });
  vi.stubGlobal('URL', class extends URL { static createObjectURL = vi.fn(() => 'blob:fixture'); static revokeObjectURL = vi.fn(); });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Enhance in the media viewer', () => {
  it('starts a photo once, then reopens its saved review without consuming another use', async () => {
    const processing = { ...ready, job: { ...ready.job, status: 'processing' } };
    api.status.mockResolvedValueOnce(photo).mockResolvedValueOnce(processing);
    api.start.mockResolvedValue(processing);
    const first = render(<MediaViewer {...viewer} />);
    const button = await screen.findByRole('button', { name: 'Enhance, 10/10 remaining, Pro' });
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByRole('button', { name: /Enhancing.*9\/10/ })).toBeDisabled());
    expect(screen.getByText('Editing photo…').closest('.media-viewer-stage')).toContainElement(document.querySelector('.media-viewer-photo'));
    expect(screen.getByText('Editing photo…').closest('.photo-processing-badge')?.querySelector('.photo-processing-emblem')).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.media-enhance-working')).toBeNull();
    expect(api.file).not.toHaveBeenCalled();
    first.unmount();
    api.status.mockResolvedValue(ready);
    api.file.mockResolvedValue(new Blob(['preview'], { type: 'image/jpeg' }));
    render(<MediaViewer {...viewer} />);
    const dialog = screen.getByRole('dialog', { name: 'Media Viewer' });
    const stage = within(dialog).getByRole('region', { name: 'Media preview' }).querySelector('.media-viewer-stage');
    const scroller = stage!.querySelector('.media-viewer-photo-scroller')!;
    expect(scroller).toContainElement(stage!.querySelector('.media-viewer-photo'));
    const edit = await screen.findByRole('button', { name: /View edited.*9\/10/ });
    expect(stage).toContainElement(edit);
    expect(stage).not.toHaveAttribute('data-processing-photo');
    expect(document.querySelector('.photo-processing-animation')).toBeNull();
    expect(scroller).not.toContainElement(edit);
    expect(screen.queryByRole('region', { name: 'Review enhancement' })).not.toBeInTheDocument();
    fireEvent.click(edit);
    const review = await within(dialog).findByRole('region', { name: 'Review enhancement' });
    expect(stage).toContainElement(review);
    expect(scroller).not.toContainElement(review);
    expect(screen.getAllByRole('dialog', { hidden: true })).toEqual([dialog]);
    const enhanced = await within(review).findByAltText('Enhanced preview');
    const actions = within(review).getByRole('group', { name: 'Enhancement actions' });
    const save = within(actions).getByRole('button', { name: 'Save enhanced photo' });
    expect(save).toBeDisabled();
    expect(within(actions).getByRole('button', { name: 'Close review' })).toBeEnabled();
    fireEvent.load(enhanced);
    expect(enhanced.style.clipPath).toBe('');
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Compare original' }));
    fireEvent.change(screen.getByRole('slider'), { target: { value: '70' } });
    expect(enhanced).toHaveStyle({ clipPath: 'inset(0 0 0 70%)' });
    expect(api.start).toHaveBeenCalledExactlyOnceWith(path, undefined);
    expect(api.file).toHaveBeenCalledWith(path, 22, 'preview', expect.any(AbortSignal));
    const applied = { ...ready, job: { ...ready.job, status: 'applied' } };
    api.apply.mockResolvedValue(applied);
    api.status.mockResolvedValue(applied);
    fireEvent.click(save);
    await waitFor(() => expect(api.apply).toHaveBeenCalledExactlyOnceWith(path, 22));
    expect(await within(actions).findByRole('button', { name: 'Download enhancement' })).toBeEnabled();
  });
  it('shows server phases and recovers a pending read when returning to the tab', async () => {
    const job = { ...ready.job, status: 'processing' };
    let staleSignal: AbortSignal | undefined;
    let finishStale: ((value: typeof ready) => void) | undefined;
    api.status.mockResolvedValueOnce({ ...photo, job: { ...job, status: 'pending', phase: 'queued' } })
      .mockImplementationOnce((_path, signal) => {
        staleSignal = signal;
        return new Promise(resolve => { finishStale = resolve; });
      })
      .mockResolvedValueOnce({ ...photo, job: { ...job, phase: 'merging' } })
      .mockResolvedValueOnce({ ...photo, job: { ...job, phase: 'enhancing' } })
      .mockResolvedValueOnce(ready);
    render(<MediaViewer {...viewer} />);
    expect(await screen.findByText('Queued for editing')).toBeVisible();
    fireEvent(window, new Event('focus'));
    await waitFor(() => expect(staleSignal).toBeDefined());
    fireEvent(document, new Event('visibilitychange'));
    expect(await screen.findByText('Merging exposures…')).toBeVisible();
    expect(staleSignal?.aborted).toBe(true);
    await act(async () => { finishStale?.({ ...ready, job }); });
    expect(screen.getByText('Merging exposures…')).toBeVisible();
    fireEvent(window, new Event('online'));
    expect(await screen.findByText('Enhancing photo…')).toBeVisible();
    fireEvent(window, new Event('focus'));
    expect(await screen.findByRole('button', { name: /View edited/ })).toBeEnabled();
    expect(api.status).toHaveBeenLastCalledWith(path + '?job_id=22', expect.any(AbortSignal));
    expect(api.start).not.toHaveBeenCalled();
  });

  it('makes Check status read the same job after a connection error without spending another use', async () => {
    api.status.mockResolvedValueOnce(photo).mockRejectedValueOnce(new Error('Connection lost')).mockResolvedValueOnce(ready);
    api.start.mockResolvedValue({ ...photo, job: { ...ready.job, status: 'processing', phase: 'merging' } });
    render(<MediaViewer {...viewer} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Enhance,/ }));
    const check = await screen.findByRole('button', { name: /^Check status,/ });
    expect(screen.getByText('Reconnecting…')).toBeVisible();
    expect(document.querySelector('.photo-processing-animation')).toBeNull();
    expect(check).toBeEnabled();
    fireEvent.click(check);
    expect(await screen.findByRole('button', { name: /View edited/ })).toBeEnabled();
    expect(api.status).toHaveBeenLastCalledWith(path + '?job_id=22', expect.any(AbortSignal));
    expect(api.start).toHaveBeenCalledTimes(1);
    expect(api.apply).not.toHaveBeenCalled();
  });

  it('returns focus to the edited photo overlay on Escape or Close review and leaves the viewer open', async () => {
    const user = userEvent.setup();
    api.status.mockResolvedValue(ready);
    api.file.mockResolvedValue(new Blob(['preview']));
    const second = { ...source, id: '19', filename: 'hall.jpg', web_url: '/hall.jpg' };
    render(<MediaViewer {...viewer} files={[source, second]} />);
    const trigger = await screen.findByRole('button', { name: /View edited.*9\/10/ });
    await user.click(trigger);
    fireEvent.load(await screen.findByAltText('Enhanced preview'));
    await user.click(screen.getByRole('button', { name: 'Compare original' }));
    const slider = await screen.findByRole('slider', { name: 'Original photo visible' });
    const touch = { clientX: 180, clientY: 100 };
    fireEvent.touchStart(slider, { touches: [touch], changedTouches: [touch] });
    fireEvent.touchEnd(slider, { touches: [], changedTouches: [{ clientX: 60, clientY: 100 }] });
    slider.focus();
    await user.keyboard('{ArrowRight}{Escape}');
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Review enhancement' })).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /View edited/ })).toHaveFocus();
    expect(viewer.onIndexChange).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fixture');
    await user.click(screen.getByRole('button', { name: /View edited/ }));
    await user.click(await screen.findByRole('button', { name: 'Close review' }));
    expect(screen.getByRole('dialog', { name: 'Media Viewer' })).toBeVisible();
    expect(screen.getByRole('button', { name: /View edited/ })).toHaveFocus();
    expect(viewer.onClose).not.toHaveBeenCalled();
    expect(api.start).not.toHaveBeenCalled();
    expect(api.apply).not.toHaveBeenCalled();
  });
  it('clears the prior review and aborts the preview request when the current photo changes', async () => {
    const user = userEvent.setup();
    api.status.mockResolvedValueOnce(ready).mockResolvedValue(photo);
    let resolvePreview!: (blob: Blob) => void;
    api.file.mockImplementation(() => new Promise<Blob>(resolve => { resolvePreview = resolve; }));
    const files = [source, { ...source, id: '19', filename: 'hall.jpg', web_url: '/hall.jpg' }];
    const view = render(<MediaViewer {...viewer} files={files} />);
    await user.click(await screen.findByRole('button', { name: /View edited/ }));
    await waitFor(() => expect(api.file).toHaveBeenCalledWith(path, 22, 'preview', expect.any(AbortSignal)));
    const signal: AbortSignal = api.file.mock.calls[0][3];
    await user.click(screen.getByRole('button', { name: 'View hall.jpg' }));
    expect(viewer.onIndexChange).toHaveBeenCalledWith(1);
    view.rerender(<MediaViewer {...viewer} files={files} currentIndex={1} />);
    expect(await screen.findByRole('button', { name: /Enhance, 10\/10/ })).toBeEnabled();
    expect(signal.aborted).toBe(true);
    await act(async () => { resolvePreview(new Blob(['first photo'])); });
    expect(screen.queryByRole('region', { name: 'Review enhancement' })).not.toBeInTheDocument();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(api.apply).not.toHaveBeenCalled();
  });
  it('lets the user retry a failed preview from the overlay without starting or applying a job', async () => {
    const user = userEvent.setup();
    api.status.mockResolvedValue(ready);
    api.file.mockRejectedValueOnce({ response: { status: 503, data: { message: 'Preview temporarily unavailable' } } }).mockResolvedValue(new Blob(['preview']));
    render(<MediaViewer {...viewer} />);
    await user.click(await screen.findByRole('button', { name: /View edited/ }));
    const review = await screen.findByRole('region', { name: 'Review enhancement' });
    const actions = within(review).getByRole('group', { name: 'Enhancement actions' });
    expect(await within(review).findByRole('alert')).toHaveTextContent('Preview temporarily unavailable');
    expect(within(actions).queryByRole('button', { name: 'Save enhanced photo' })).not.toBeInTheDocument();
    await user.click(within(actions).getByRole('button', { name: 'Reload preview' }));
    const enhanced = await within(review).findByAltText('Enhanced preview');
    fireEvent.load(enhanced);
    expect(within(actions).getByRole('button', { name: 'Save enhanced photo' })).toBeEnabled();
    expect(api.file).toHaveBeenCalledTimes(2);
    expect(api.start).not.toHaveBeenCalled();
    expect(api.apply).not.toHaveBeenCalled();
  });
  it.each([[false, 1, 1], [true, null, null]])('keeps pending video setup disabled for Pro=%s', async (pro, remaining, limit) => {
    api.status.mockResolvedValue({ ...photo, kind: 'video', enabled: false, pro, remaining, limit });
    render(<MediaViewer {...viewer} files={[{ ...source, filename: 'tour.mp4', fileType: 'video/mp4', web_url: '/tour.mp4' }]} />);
    const button = await screen.findByRole('button', { name: /Video enhancement is coming soon/ });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent(pro ? 'Included in Pro' : '1/1 remaining');
    fireEvent.click(button);
    expect(api.start).not.toHaveBeenCalled();
  });
  it.each([
    { pro: false, cap: 15, caption: '15 sec max' },
    { pro: true, cap: 120, caption: '2 min max' },
  ])('shows the server limit and stops an overlong new submission for Pro=$pro', async ({ pro, cap, caption }) => {
    api.status.mockResolvedValue({ ...photo, kind: 'video', pro, remaining: pro ? null : 1, limit: pro ? null : 1, max_duration_seconds: cap });
    const { rerender } = render(<MediaViewer {...viewer} files={[tour]} />);
    const button = await screen.findByRole('button', { name: /Enhance, .* max, Pro/ });
    expect(button).toHaveTextContent(caption);
    reportDuration(cap);
    expect(button).toBeEnabled();
    reportDuration(cap + 0.1);
    expect(button).toHaveAccessibleName(/Video too long/);
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(api.start).not.toHaveBeenCalled();
    const second = { ...tour, id: '19', filename: 'second.mp4', original_url: '/second.mp4' };
    rerender(<MediaViewer {...viewer} files={[tour, second]} currentIndex={1} />);
    expect(await screen.findByRole('button', { name: /Enhance, .* max, Pro/ })).toBeEnabled();
  });
  it('keeps review, upgrade, and older server states usable beyond the duration limit', async () => {
    const videoState = { ...photo, kind: 'video', max_duration_seconds: 15, remaining: 0, limit: 1 };
    api.status.mockResolvedValue({ ...videoState, job: ready.job });
    const first = render(<MediaViewer {...viewer} files={[tour]} />);
    const review = await screen.findByRole('button', { name: /Review enhancement/ });
    reportDuration(120);
    expect(review).toBeEnabled();
    first.unmount();
    api.status.mockResolvedValue(videoState);
    const second = render(<MediaViewer {...viewer} files={[tour]} />);
    const upgrade = await screen.findByRole('button', { name: /View Pro plans/ });
    reportDuration(120);
    fireEvent.click(upgrade);
    expect(screen.getByRole('link', { name: 'View plans' })).toBeVisible();
    second.unmount();
    api.status.mockResolvedValue({ ...photo, kind: 'video', remaining: 1, limit: 1 });
    render(<MediaViewer {...viewer} files={[tour]} />);
    const legacy = await screen.findByRole('button', { name: 'Enhance, 1/1 remaining, Pro' });
    reportDuration(120);
    expect(legacy).toBeEnabled();
    expect(api.start).not.toHaveBeenCalled();
  });
  it('opens plans at zero remaining while a finished job remains reviewable at zero', async () => {
    api.status.mockResolvedValue({ ...photo, remaining: 0 });
    const first = render(<MediaViewer {...viewer} />);
    fireEvent.click(await screen.findByRole('button', { name: /Enhance, 0\/10/ }));
    expect(screen.getByRole('link', { name: 'View plans' })).toHaveAttribute('href', '/marketing-studio/listing?tab=billing');
    expect(api.start).not.toHaveBeenCalled();
    first.unmount();
    api.status.mockResolvedValue({ ...ready, remaining: 0 });
    render(<MediaViewer {...viewer} />);
    expect(await screen.findByRole('button', { name: /View edited, 0\/10/ })).toBeEnabled();
  });
  it('omits the affordance for watermarked access and a denied file', async () => {
    const first = render(<MediaViewer {...viewer} files={[{ ...source, uses_watermark: true }]} />);
    expect(api.status).not.toHaveBeenCalled();
    first.unmount();
    api.status.mockRejectedValue({ response: { status: 403 } });
    render(<MediaViewer {...viewer} />);
    await waitFor(() => expect(api.status).toHaveBeenCalledOnce());
    expect(screen.queryByRole('button', { name: /Enhance/ })).toBeNull();
  });
  it('only requests photo enhancement on raw originals, including raw-lane JPEGs with legacy workflow data', async () => {
    api.status.mockResolvedValue(photo);
    const jpeg = { ...source, workflowStage: undefined };
    const { rerender } = render(<MediaViewer {...viewer} sourceTab="edited" files={[jpeg]} />);
    for (const file of [{ ...source, workflowStage: 'verified' }, { ...source, media_type: 'edited' }, { ...source, isAiEdited: true }, { ...source, source_file_id: 99 }]) {
      rerender(<MediaViewer {...viewer} sourceTab="uploaded" files={[file]} />);
    }
    expect(api.status).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /enhanc/i })).toBeNull();
    rerender(<MediaViewer {...viewer} sourceTab="uploaded" files={[jpeg]} />);
    expect(await screen.findByRole('button', { name: 'Enhance, 10/10 remaining, Pro' })).toBeEnabled();
    api.status.mockResolvedValue({ ...photo, kind: 'video', limit: 1, remaining: 1 });
    rerender(<MediaViewer {...viewer} sourceTab="edited" files={[tour]} />);
    expect(await screen.findByRole('button', { name: 'Enhance, 1/1 remaining, Pro' })).toBeEnabled();
  });
  it('reads and starts the displayed inferred stack, then requests its ready preview by job id', async () => {
    const ids = [17, 18, 19];
    api.status.mockResolvedValue(photo);
    api.start.mockResolvedValue(ready);
    api.file.mockResolvedValue(new Blob(['edit']));
    render(<MediaViewer {...viewer} stackFileIds={ids} />);
    const button = await screen.findByRole('button', { name: /Enhance, 10\/10/ });
    const query = new URLSearchParams(api.status.mock.calls[0][0].split('?')[1]);
    expect(query.getAll('stack_file_ids[]')).toEqual(['17', '18', '19']);
    api.status.mockResolvedValue(ready);
    fireEvent.click(button);
    fireEvent.click(await screen.findByRole('button', { name: /View edited/ }));
    expect(api.start).toHaveBeenCalledExactlyOnceWith(path, ids);
    expect(api.file).toHaveBeenCalledWith(path, 22, 'preview', expect.any(AbortSignal));
  });
});
