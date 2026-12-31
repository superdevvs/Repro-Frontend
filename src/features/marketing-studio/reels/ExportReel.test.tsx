// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { canEncodeAudio, canEncodeVideo } from 'mediabunny';
import { canExportReel } from '../social/reelEncode';
import { ExportReel } from './ExportReel';
import { hasReelAudio, type Recipe } from './reelModel';
import { verticalById } from './verticals';

vi.mock('mediabunny', () => ({
  canEncodeAudio: vi.fn(),
  canEncodeVideo: vi.fn(),
}));
vi.mock('@/services/api', () => ({ apiClient: {} }));
const viewer = vi.hoisted(() => ({ role: 'editing_manager' }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: viewer }) }));

const sample = verticalById.get(1001).recipe;
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const capture = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'captureStream');
beforeEach(() => {
  vi.stubGlobal('MediaRecorder', undefined);
  vi.stubGlobal('OfflineAudioContext', class {});
  vi.stubGlobal('AudioContext', undefined);
  vi.mocked(canEncodeVideo).mockResolvedValue(false);
  vi.mocked(canEncodeAudio).mockResolvedValue(false);
});
afterEach(() => {
  cleanup();
  viewer.role = 'editing_manager';
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  if (capture) Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', capture);
  else Reflect.deleteProperty(HTMLCanvasElement.prototype, 'captureStream');
});
function review(recipe: Recipe) {
  const saveDraft = vi.fn();
  render(
    <MemoryRouter>
      <ExportReel
        scope="client"
        recipe={recipe}
        urls={{}}
        time={0}
        close={vi.fn()}
        replace={vi.fn()}
        saveDraft={saveDraft}
        check={() => new AbortController().signal}
      />
    </MemoryRouter>,
  );
  return saveDraft;
}
it('checks the Beat tour download and the size-limited Social draft separately', async () => {
  const beat = verticalById.get(9001).recipe;
  vi.mocked(canEncodeVideo).mockResolvedValue(true);
  vi.mocked(canEncodeAudio).mockResolvedValue(true);
  review({
    ...beat,
    shots: beat.shots.map((s, i) => ({
      ...s, demoStill: undefined, focus: undefined, photo: true,
      source: { kind: 'social', name: 'photo', duration: 5, id: String(i) },
    })),
  });
  await waitFor(() => expect(button('Download MP4').disabled).toBe(false));
  expect(button('Create Social draft').disabled).toBe(false);
  expect(vi.mocked(canEncodeVideo).mock.calls.map(([, config]) => config.bitrate)).toEqual([16_000_000, 7_872_000]);
});

it('keeps the existing Beat tour download on lower bitrate encoders', async () => {
  vi.mocked(canEncodeVideo).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  vi.mocked(canEncodeAudio).mockResolvedValue(true);
  review(verticalById.get(9001).recipe);
  await waitFor(() => expect(button('Download sample MP4').disabled).toBe(false));
  expect(vi.mocked(canEncodeVideo).mock.calls.map(([, config]) => config.bitrate)).toEqual([16_000_000, 8_000_000]);
});

it('disables both fresh MP4 renders during beta but keeps photo covers and editable drafts', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
  viewer.role = 'client';
  vi.mocked(canEncodeVideo).mockResolvedValue(true);
  const saveDraft = review({
    ...sample,
    shots: sample.shots.map((s, i) => ({
      ...s,
      source: { kind: 'social', name: 'video', duration: 15, id: String(i) },
    })),
  });
  expect(screen.getByRole('timer')).toBeTruthy();
  expect(button('Download MP4').disabled).toBe(true);
  expect(button('Create Social draft').disabled).toBe(true);
  expect(button(/^Cover/).disabled).toBe(false);
  expect(canEncodeVideo).not.toHaveBeenCalled();
  fireEvent.click(button('Save editable draft'));
  expect(saveDraft).toHaveBeenCalledTimes(1);
});

it('offers an editable draft and a cover before a failed MP4 download can be attempted', async () => {
  const saveDraft = review(sample);
  expect(await screen.findByText(/MP4 export isn’t supported/)).toBeTruthy();
  expect(button('Download sample MP4').disabled).toBe(true);
  expect(button(/^Cover/).disabled).toBe(false);
  expect(button('Use my footage').disabled).toBe(false);
  fireEvent.click(button('Save editable draft'));
  expect(saveDraft).toHaveBeenCalledTimes(1);
});
it('does not block silent exports when Web Audio is missing, including tracks muted with volume zero', async () => {
  vi.stubGlobal('OfflineAudioContext', undefined);
  vi.mocked(canEncodeVideo).mockResolvedValue(true);
  const silent = {
    ...sample,
    volume: 0,
    shots: sample.shots.map((s) => ({ ...s, clipVolume: 0 })),
  };
  expect(hasReelAudio(silent)).toBe(false);
  expect(
    hasReelAudio({
      ...silent,
      shots: [{ ...silent.shots[0], clipVolume: 0.5 }],
    }),
  ).toBe(true);
  expect(await canExportReel(true)).toBe(false);
  review(silent);
  await waitFor(() => expect(button('Download sample MP4').disabled).toBe(false));
  expect(canEncodeAudio).not.toHaveBeenCalled();
  expect(canEncodeVideo).toHaveBeenCalledWith('avc', {
    width: 1080,
    height: 1920,
    bitrate: 8000000,
    frameRate: 30,
  });
});
it('recognizes MediaRecorder as a fallback and requires an audio context only when needed', async () => {
  vi.mocked(canEncodeVideo).mockRejectedValue(new Error('No WebCodecs'));
  const stream = vi.fn();
  Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
    configurable: true,
    value: stream,
  });
  vi.stubGlobal('MediaRecorder', {
    isTypeSupported: (type: string) => type === 'video/mp4',
  });
  expect(await canExportReel(false)).toBe(true);
  expect(await canExportReel(true)).toBe(false);
  vi.stubGlobal('AudioContext', class {});
  expect(await canExportReel(true)).toBe(true);
  expect(stream).not.toHaveBeenCalled();
});
it('checks the Social bitrate independently of the master for real footage', async () => {
  vi.mocked(canEncodeVideo).mockImplementation(async (_, opts) => Number(opts?.bitrate) < 8000000);
  vi.mocked(canEncodeAudio).mockResolvedValue(true);
  review({
    ...sample,
    shots: sample.shots.map((s, i) => ({
      ...s,
      sec: 15,
      source: { kind: 'social', name: 'video', duration: 15, id: String(i) },
    })),
  });
  expect(await screen.findByText(/smaller Social draft only/)).toBeTruthy();
  expect(button('Download MP4').disabled).toBe(true);
  expect(button('Create Social draft').disabled).toBe(false);
  expect(screen.getByLabelText('Social caption')).toBeTruthy();
});
it('keeps caption input out of a draft that cannot be rendered', async () => {
  review({
    ...sample,
    shots: sample.shots.map((s, i) => ({
      ...s,
      source: { kind: 'social', name: 'video', duration: 15, id: String(i) },
    })),
  });
  expect(await screen.findByText(/MP4 export isn’t supported/)).toBeTruthy();
  expect(button('Create Social draft').disabled).toBe(true);
  expect(screen.queryByLabelText('Social caption')).toBeNull();
});

it('checks the landscape deck encoder at the actual output resolution', async () => {
  vi.mocked(canEncodeVideo).mockResolvedValue(true);
  const frame = { width: 1920, height: 1080 };
  expect(await canExportReel(false, undefined, frame)).toBe(true);
  expect(canEncodeVideo).toHaveBeenCalledWith('avc', expect.objectContaining(frame));
  expect(canEncodeAudio).not.toHaveBeenCalled();
});
