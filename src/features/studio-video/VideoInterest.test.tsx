import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VideoBetaNotice } from './VideoBeta';
import type { InterestSource } from './VideoInterest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const track = vi.hoisted(() => vi.fn());
vi.mock('@/features/system-overview/telemetryClient', () => ({ trackTelemetryAction: track }));
const session = vi.hoisted(() => ({ user: { id: '42', role: 'client' }, isImpersonating: false }));
vi.mock('@/services/api', () => ({ apiClient: api }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => session }));

const endpoint = '/marketing-studio/video-interest';
const dialog = HTMLDialogElement.prototype;
const original = Object.getOwnPropertyDescriptors(dialog);
const submit = { name: 'Email me the offer' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
  session.isImpersonating = false;
  session.user = { id: '42', role: 'client' };
  api.get.mockResolvedValue({ data: { interested: false } });
  api.post.mockResolvedValue({ data: { interested: true, emailStatus: 'queued' } });
  Object.defineProperties(dialog, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  for (const key of ['showModal', 'close'] as const) {
    if (original[key]) Object.defineProperty(dialog, key, original[key]);
    else Reflect.deleteProperty(dialog, key);
  }
});

function openOffer(source?: InterestSource) {
  const view = render(<VideoBetaNotice source={source} />);
  expect(api.get).not.toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /interested/i }));
  expect(track).toHaveBeenCalledWith('studio_video_offer_opened', { source: source ?? 'studio' });
  expect(api.get).toHaveBeenCalledWith(endpoint, { signal: expect.any(AbortSignal) });
  return view;
}

describe('Video beta early subscriber offer', () => {
  it('previews each first-month bonus and lets the client decline without signing up', async () => {
    openOffer();
    const offer = within(screen.getByRole('dialog'));
    expect(await offer.findByRole('button', submit)).toBeEnabled();
    for (const [plan, bonus] of [
      ['Any annual plan', '+100%'], ['Starter monthly', '+20%'],
      ['Pro monthly', '+30%'], ['Studio monthly', '+50%'],
    ]) {
      expect(offer.getByText(plan).parentElement).toHaveTextContent(bonus);
    }
    expect(offer.getByText(/first month only.*don’t combine/i)).toBeVisible();
    expect(offer.getByText(/one email.*won’t start a subscription/i)).toBeVisible();
    fireEvent.click(offer.getByRole('button', { name: 'Close offer' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('disables consent while checking and cancels the lookup when dismissed', () => {
    api.get.mockReturnValueOnce(new Promise(() => {}));
    openOffer();
    expect(screen.getByRole('button', { name: /checking/i })).toBeDisabled();
    const { signal } = api.get.mock.calls[0][1];
    fireEvent(screen.getByRole('dialog'), new Event('cancel'));
    expect(signal.aborted).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });

  it.each([undefined, 'reels', 'video_editor', 'holiday'] as const)('sends explicit consent with source %s', async source => {
    openOffer(source);
    const button = await screen.findByRole('button', submit);
    expect(api.post).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(api.post).toHaveBeenCalledExactlyOnceWith(endpoint, { consent: true, source: source ?? 'studio' });
    expect(await screen.findByText(/offer email is queued/i)).toBeVisible();
    expect(screen.getByText(/subscription hasn’t changed/i)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: 'On the list' })).toBeVisible();
  });

  it('sends just one request for repeated clicks while saving', async () => {
    let finish!: () => void;
    api.post.mockReturnValueOnce(new Promise(resolve => {
      finish = () => resolve({ data: { interested: true, emailStatus: 'sent' } });
    }));
    openOffer();
    const button = await screen.findByRole('button', submit);
    fireEvent.click(button);
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(api.post).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(screen.getByText(/sent the offer to your account email/i)).toBeVisible();
    expect(screen.queryByRole('button', submit)).toBeNull();
  });

  it('requires a successful lookup after a GET error before accepting consent', async () => {
    api.get.mockRejectedValueOnce(new Error('offline'));
    openOffer();
    expect(await screen.findByRole('alert')).toHaveTextContent(/check your signup/i);
    expect(screen.queryByRole('button', submit)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', submit)).toBeEnabled();
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('only retries a failed signup when the client clicks again', async () => {
    api.post.mockRejectedValueOnce(new Error('offline'));
    openOffer('reels');
    fireEvent.click(await screen.findByRole('button', submit));
    expect(await screen.findByRole('alert')).toHaveTextContent(/try again/i);
    expect(api.post).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', submit));
    expect(await screen.findByText(/offer email is queued/i)).toBeVisible();
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(api.post).toHaveBeenLastCalledWith(endpoint, { consent: true, source: 'reels' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['pending', /saved your request for one email/i], ['queued', /offer email is queued/i],
    ['sent', /sent the offer/i], ['failed', /couldn’t send/i], ['skipped', /couldn’t send/i],
  ] as const)('shows a prior %s signup without requesting another email', async (emailStatus, message) => {
    api.get.mockResolvedValueOnce({ data: { interested: true, emailStatus } });
    openOffer();
    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.queryByRole('button', submit)).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('keeps the countdown but hides signup during impersonation', () => {
    session.isImpersonating = true;
    render(<VideoBetaNotice />);
    expect(screen.getByRole('timer')).toBeVisible();
    expect(screen.queryByRole('button')).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalled();
  });
});
