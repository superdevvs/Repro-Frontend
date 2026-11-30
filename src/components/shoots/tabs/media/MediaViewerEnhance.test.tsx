import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnhancementState } from '@/services/mediaEnhancement';
import type { MediaViewerModel } from './MediaViewerActions';
import { MediaViewerEnhance } from './MediaViewerEnhance';

const api = vi.hoisted(() => ({ status: vi.fn(), start: vi.fn(), apply: vi.fn(), file: vi.fn() }));
vi.mock('@/services/mediaEnhancement', () => ({ mediaEnhancement: api }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 44 }, role: 'client' }) }));
const source = { id: '18', filename: 'kitchen.jpg', content_version: 1 };
const viewer = { isClient: true, currentFile: source, shoot: { id: 6 }, isImg: true, displayFilename: 'kitchen.jpg', imageUrl: '/original.jpg', toast: vi.fn() } as unknown as MediaViewerModel;
const photo: EnhancementState = { kind: 'photo', pro: false, enabled: true, remaining: 10, limit: 10, can_apply: true, destination: 'private', job: null };
const ready = { ...photo, remaining: 9, job: { id: 22, status: 'ready', error: null, version_id: null } };
const path = '/shoots/6/files/18/enhancement';
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('URL', class extends URL { static createObjectURL = vi.fn(() => 'blob:fixture'); static revokeObjectURL = vi.fn(); });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Enhance in the media viewer', () => {
  it('starts a photo once, then reopens its saved review without consuming another use', async () => {
    const processing = { ...ready, job: { ...ready.job, status: 'processing' } };
    api.status.mockResolvedValueOnce(photo).mockResolvedValueOnce(processing);
    api.start.mockResolvedValue(processing);
    const first = render(<MediaViewerEnhance model={viewer} />);
    const button = await screen.findByRole('button', { name: 'Enhance, 10/10 remaining, Pro' });
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByRole('button', { name: /Enhancing.*9\/10/ })).toBeDisabled());
    first.unmount();
    api.status.mockResolvedValue(ready);
    api.file.mockResolvedValue(new Blob(['preview'], { type: 'image/jpeg' }));
    render(<MediaViewerEnhance model={viewer} />);
    fireEvent.click(await screen.findByRole('button', { name: /Review enhancement.*9\/10/ }));
    const enhanced = await screen.findByAltText('Enhanced preview');
    fireEvent.load(enhanced);
    fireEvent.change(screen.getByRole('slider'), { target: { value: '70' } });
    expect(enhanced).toHaveStyle({ clipPath: 'inset(0 0 0 70%)' });
    expect(api.start).toHaveBeenCalledExactlyOnceWith(path);
    expect(api.file).toHaveBeenCalledWith(path, 22, 'preview', expect.any(AbortSignal));
    fireEvent.click(screen.getByRole('button', { name: 'Save enhanced photo' }));
    await waitFor(() => expect(api.apply).toHaveBeenCalledExactlyOnceWith(path, 22));
  });
  it.each([[false, 1, 1], [true, null, null]])('keeps pending video setup disabled for Pro=%s', async (pro, remaining, limit) => {
    api.status.mockResolvedValue({ ...photo, kind: 'video', enabled: false, pro, remaining, limit });
    render(<MediaViewerEnhance model={{ ...viewer, currentFile: { ...source, filename: 'tour.mp4' }, isImg: false, isVid: true }} />);
    const button = await screen.findByRole('button', { name: /Video enhancement is coming soon/ });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent(pro ? 'Included in Pro' : '1/1 remaining');
    fireEvent.click(button);
    expect(api.start).not.toHaveBeenCalled();
  });
  it('opens plans at zero remaining while a finished job remains reviewable at zero', async () => {
    api.status.mockResolvedValue({ ...photo, remaining: 0 });
    const first = render(<MediaViewerEnhance model={viewer} />);
    fireEvent.click(await screen.findByRole('button', { name: /Enhance, 0\/10/ }));
    expect(screen.getByRole('link', { name: 'View plans' })).toHaveAttribute('href', '/listing-studio?tab=billing');
    expect(api.start).not.toHaveBeenCalled();
    first.unmount();
    api.status.mockResolvedValue({ ...ready, remaining: 0 });
    render(<MediaViewerEnhance model={viewer} />);
    expect(await screen.findByRole('button', { name: /Review enhancement, 0\/10/ })).toBeEnabled();
  });
  it('omits the affordance for watermarked access and a denied file', async () => {
    const first = render(<MediaViewerEnhance model={{ ...viewer, currentFile: { ...source, uses_watermark: true } }} />);
    expect(api.status).not.toHaveBeenCalled();
    first.unmount();
    api.status.mockRejectedValue({ response: { status: 403 } });
    render(<MediaViewerEnhance model={viewer} />);
    await waitFor(() => expect(api.status).toHaveBeenCalledOnce());
    expect(screen.queryByRole('button')).toBeNull();
  });
});
