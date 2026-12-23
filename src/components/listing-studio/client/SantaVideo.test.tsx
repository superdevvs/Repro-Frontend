import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SantaVideo } from './SantaVideo';

beforeEach(() => {
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:private-mp4');
    static revokeObjectURL = vi.fn();
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Holiday video playback', () => {
  it('waits for the user to open a ready video, reuses the MP4 for download and releases it on source change', async () => {
    const load = vi.fn().mockResolvedValue(new Blob(['clip'], { type: 'video/mp4' }));
    const { rerender } = render(<SantaVideo sourceId="one" status="queued" load={load} />);
    expect(screen.getByRole('status')).toHaveTextContent('Video queued');
    rerender(<SantaVideo sourceId="one" status="processing" load={load} />);
    expect(screen.getByRole('status')).toHaveTextContent('Creating your 5-second video');
    rerender(<SantaVideo sourceId="one" status="completed" load={load} />);
    expect(load).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'View video' }));
    const video = await screen.findByLabelText('5-second holiday video');
    expect(video).toHaveAttribute('src', 'blob:private-mp4');
    expect(video).toHaveAttribute('controls');
    const link = screen.getByRole('link', { name: 'Download video' });
    expect(link).toHaveAttribute('href', 'blob:private-mp4');
    expect(link).toHaveAttribute('download', 'holiday-video.mp4');
    expect(load).toHaveBeenCalledTimes(1);
    rerender(<SantaVideo sourceId="two" status="completed" load={load} />);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:private-mp4');
    expect(screen.queryByRole('link')).toBeNull();
  });
  it('does not expose a failed or read-only video, or fetch an MP4 without permission', () => {
    const load = vi.fn();
    const { rerender } = render(<SantaVideo status="failed" load={load} />);
    expect(screen.getByRole('status')).toHaveTextContent('Your photo is unchanged');
    rerender(<SantaVideo status="completed" readOnly load={load} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });
  it('aborts loading when the current photo closes', async () => {
    const load = vi.fn((_signal?: AbortSignal) => new Promise<Blob>(() => {}));
    const { unmount } = render(<SantaVideo status="completed" load={load} />);
    await userEvent.click(screen.getByRole('button', { name: 'View video' }));
    unmount();
    expect(load.mock.calls[0][0]?.aborted).toBe(true);
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
