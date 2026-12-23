// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listingStudioClient, studioCheckoutUrl } from '@/services/listingStudioClientService';
import type { StudioEarlyOffer } from '@/types/listingStudioClient';
import { CLIENT_BOOKING_PROMPT_KEY } from '../dashboard/utils/clientBookingLogin';
import { checkin, type Offer } from './api';
import { ClientCheckin } from './Checkin';

const auth = vi.hoisted(() => ({ role: 'client', user: { id: 7 }, isImpersonating: false }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => auth }));
vi.mock('@/services/api', () => ({ getImpersonatedUserId: () => null }));
vi.mock('./api', () => ({ checkin: vi.fn() }));
vi.mock('@/services/listingStudioClientService', () => ({
  studioCheckoutUrl: vi.fn(),
  listingStudioClient: { earlyOffer: vi.fn(), earlyCheckout: vi.fn(), dismissEarlyOffer: vi.fn() },
}));

const weekly: Offer = {
  id: 'weekly',
  question: {
    key: '01', type: 'faces', title: 'Overall experience', prompt: 'How did it go?',
    art: 1, audience: 'all', options: [], icons: [], enabled: true, start: null,
  },
};
const starter: StudioEarlyOffer = {
  plan: {
    code: 'starter', name: 'Starter', firstMonthCents: 490, monthlyPriceCents: 4900,
    monthlyCreditCents: 6000, revisionDiscountPercent: 0,
  },
  services: ['Virtual staging', 'Decluttering'], humanRevisions: true,
  dismissals: 1, resume: false, expiresAt: '2027-01-01T00:00:00-05:00',
};
const onBook = vi.fn();
const onFinished = vi.fn();
const originalAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
const advance = async (ms: number) => {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
};
const swipe = async (distance = -110) => {
  const front = screen.getByTestId('mobile-card-front');
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
    const clientX = type === 'pointerdown' ? 150 : 150 + distance;
    const event = new MouseEvent(type, { bubbles: true, clientX, clientY: 120 });
    Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } });
    fireEvent(front, event);
  }
  await advance(250);
};
const closeCard = async () => {
  fireEvent.click(screen.getByRole('button', { name: /^Close(?: |$)/i }));
  await advance(250);
};
function card(position: number, total: number) {
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  const stack = screen.getByTestId('mobile-card-stack');
  expect(stack.dataset.position).toBe(String(position));
  expect(stack.dataset.depth).toBe(String(Math.min(2, total - position)));
  expect(screen.queryAllByTestId('mobile-card-back')).toHaveLength(Math.min(2, total - position));
  expect(screen.queryByTestId('mobile-card-next')).toBeNull();
  expect(screen.queryByTestId('mobile-card-close-all')).toBeNull();
  expect(screen.queryByTestId('mobile-card-pause')).toBeNull();
  expect(stack.querySelector('.mobile-card-controls,.mobile-card-navigation,.mobile-card-count,.mobile-card-progress')).toBeNull();
  expect(screen.queryByText(/^(Next|Done|Close all|Swipe to .+|\d+ of \d+|\d+s)$/i)).toBeNull();
}
const mobile = (bookingEligible: boolean) => <ClientCheckin mobile={{ bookingEligible, onBook, onFinished }} />;
const mount = (bookingEligible = true) => render(mobile(bookingEligible));
const noReview = () => vi.mocked(checkin).mockResolvedValue({ offer: null });
const video = () => screen.getByLabelText('Listing Studio photo editing walkthrough');
const seeOffer = () => fireEvent.click(screen.getByText('See 90% offer'));
const book = () => screen.getByRole('button', { name: 'Book a shoot' });

describe('Client dashboard mobile prompts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T12:00:00Z'));
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    sessionStorage.setItem(CLIENT_BOOKING_PROMPT_KEY, String(auth.user.id));
    vi.mocked(checkin).mockResolvedValue({ offer: weekly });
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue(starter);
    vi.mocked(listingStudioClient.dismissEarlyOffer).mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    if (originalAnimate) Object.defineProperty(Element.prototype, 'animate', originalAnimate);
    else Reflect.deleteProperty(Element.prototype, 'animate');
    sessionStorage.clear();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.resetAllMocks();
    vi.useRealTimers();
    auth.isImpersonating = false;
    auth.role = 'client';
  });

  it('keeps Studio playback, replay and pricing in the second of three splashes', async () => {
    mount();
    await advance(900);
    fireEvent.pointerDown(document.body);
    await advance(1199);
    expect(checkin).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    await advance(2);
    card(1, 3);
    expect(screen.getByText(weekly.question.prompt)).toBeTruthy();
    expect(screen.queryByLabelText(/photo editing walkthrough/)).toBeNull();
    await swipe();
    expect(checkin).toHaveBeenLastCalledWith('weekly/respond', 'POST', { skip: true });
    card(2, 3);
    fireEvent.playing(video());
    await advance(60000);
    card(2, 3);
    fireEvent.ended(video());
    await advance(250);
    card(2, 3);
    expect(screen.getByText('Subscribe now · $4.90')).toBeTruthy();
    expect(screen.getByText(/Renews at \$49 per month/)).toBeTruthy();
    expect(screen.getByText(/\$60 in monthly editing credit/)).toBeTruthy();
    fireEvent.click(screen.getByText('Replay video'));
    await advance(250);
    card(2, 3);
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
    seeOffer();
    card(2, 3);
    await swipe(110);
    card(3, 3);
    expect(listingStudioClient.dismissEarlyOffer).toHaveBeenCalledExactlyOnceWith(1);
    expect(listingStudioClient.earlyCheckout).not.toHaveBeenCalled();
    expect(onBook).not.toHaveBeenCalled();
    fireEvent.click(book());
    expect(onBook).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(checkin).toHaveBeenCalledTimes(2);
  });

  it('keeps an unsent answer and comment, then advances after a single successful submission', async () => {
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue(null);
    mount();
    await advance(1201);
    card(1, 2);
    fireEvent.click(screen.getByLabelText('Good (4/5)'));
    const comment = screen.getByLabelText('Optional comment');
    fireEvent.change(comment, { target: { value: 'Beautiful photos' } });
    await advance(60000);
    card(1, 2);
    expect(comment).toHaveProperty('value', 'Beautiful photos');
    expect(checkin).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText('Send answer'));
    await advance(1);
    expect(screen.getByText('Thank you for sharing!')).toBeTruthy();
    await advance(2300);
    expect(checkin).toHaveBeenLastCalledWith('weekly/respond', 'POST', { answer: '4', comment: 'Beautiful photos' });
    expect(checkin).toHaveBeenCalledTimes(2);
    card(2, 2);
    await swipe();
    expect(onBook).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('advances unattended cards without sending an answer, charging or booking a shoot', async () => {
    mount();
    await advance(1201);
    card(1, 3);
    await advance(20250);
    card(2, 3);
    expect(checkin).toHaveBeenLastCalledWith('weekly/respond', 'POST', { skip: true });
    fireEvent.error(video());
    await advance(250);
    card(2, 3);
    await advance(20250);
    card(3, 3);
    await advance(12250);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(checkin).toHaveBeenCalledTimes(2);
    expect(listingStudioClient.dismissEarlyOffer).toHaveBeenCalledExactlyOnceWith(1);
    expect(listingStudioClient.earlyCheckout).not.toHaveBeenCalled();
    expect(onBook).not.toHaveBeenCalled();
  });

  it('closes the whole set with the question X without dismissing unseen prices or reopening booking', async () => {
    const visit = mount();
    await advance(1201);
    await closeCard();
    expect(checkin).toHaveBeenLastCalledWith('weekly/respond', 'POST', { skip: true });
    expect(checkin).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onFinished).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem(CLIENT_BOOKING_PROMPT_KEY)).toBeNull();
    visit.unmount();
    noReview();
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue(null);
    mount();
    await advance(1201);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
    expect(listingStudioClient.earlyCheckout).not.toHaveBeenCalled();
    expect(onBook).not.toHaveBeenCalled();
  });

  it('closes the whole set with the walkthrough X without consuming a price dismissal', async () => {
    noReview();
    mount();
    await advance(1201);
    card(1, 2);
    expect(video()).toBeTruthy();
    await closeCard();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
    expect(listingStudioClient.earlyCheckout).not.toHaveBeenCalled();
  });

  it('advances one card at a time with Skip this week and Maybe later, then closes booking via X', async () => {
    mount();
    await advance(1201);
    card(1, 3);
    fireEvent.click(screen.getByRole('button', { name: 'Skip this week' }));
    expect(checkin).toHaveBeenLastCalledWith('weekly/respond', 'POST', { skip: true });
    card(2, 3);
    seeOffer();
    fireEvent.click(screen.getByRole('button', { name: 'Maybe later' }));
    card(3, 3);
    expect(listingStudioClient.dismissEarlyOffer).toHaveBeenCalledExactlyOnceWith(1);
    expect(onFinished).not.toHaveBeenCalled();
    await closeCard();
    expect(onFinished).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(listingStudioClient.earlyCheckout).not.toHaveBeenCalled();
    expect(onBook).not.toHaveBeenCalled();
  });

  it('plays the gesture hint once across Studio pricing, replay and the following booking', async () => {
    const animate = vi.fn(() => ({ cancel: vi.fn() }));
    Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
    noReview();
    mount();
    await advance(1201);
    card(1, 2);
    expect(animate).toHaveBeenCalledOnce();
    seeOffer();
    card(1, 2);
    fireEvent.click(screen.getByText('Replay video'));
    card(1, 2);
    fireEvent.ended(video());
    card(1, 2);
    fireEvent.click(screen.getByRole('button', { name: 'Maybe later' }));
    card(2, 2);
    await advance(1000);
    expect(animate).toHaveBeenCalledOnce();
    expect(book()).toBeTruthy();
  });

  it('keeps standalone Studio free of stack controls during playback, pricing and replay', async () => {
    noReview();
    mount(false);
    await advance(1201);
    card(1, 1);
    seeOffer();
    card(1, 1);
    expect(screen.getByText('Subscribe now · $4.90')).toBeTruthy();
    fireEvent.click(screen.getByText('Replay video'));
    card(1, 1);
    fireEvent.ended(video());
    card(1, 1);
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Maybe later'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(listingStudioClient.dismissEarlyOffer).toHaveBeenCalledExactlyOnceWith(1);
    expect(listingStudioClient.earlyCheckout).not.toHaveBeenCalled();
  });

  it('swipes past Studio during the walkthrough without dismissing unseen pricing', async () => {
    noReview();
    mount();
    await advance(1201);
    card(1, 2);
    expect(video()).toBeTruthy();
    await swipe();
    card(2, 2);
    expect(book()).toBeTruthy();
    expect(screen.queryByText('Subscribe now · $4.90')).toBeNull();
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
    expect(listingStudioClient.earlyCheckout).not.toHaveBeenCalled();
  });

  it('shows only the weekly question and its own skip action when nothing else is due', async () => {
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue(null);
    mount(false);
    await advance(1201);
    card(1, 1);
    fireEvent.click(screen.getByText('Skip this week'));
    expect(checkin).toHaveBeenLastCalledWith('weekly/respond', 'POST', { skip: true });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('times out standalone booking after 12 seconds without visible stack controls', async () => {
    noReview();
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue(null);
    mount();
    await advance(1201);
    card(1, 1);
    expect(book()).toBeTruthy();
    await advance(11999);
    expect(book()).toBeTruthy();
    await advance(250);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onBook).not.toHaveBeenCalled();
  });

  it('skips the walkthrough when resuming and records only the displayed price dismissal', async () => {
    noReview();
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue({ ...starter, resume: true });
    mount();
    await advance(1201);
    card(1, 2);
    expect(screen.getByText('Resume checkout · $4.90')).toBeTruthy();
    await closeCard();
    await advance(60000);
    expect(listingStudioClient.dismissEarlyOffer).toHaveBeenCalledExactlyOnceWith(1);
    expect(listingStudioClient.earlyCheckout).not.toHaveBeenCalled();
    expect(onBook).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('locks a pending checkout against repeated taps, timer advances and dismissals', async () => {
    noReview();
    vi.mocked(listingStudioClient.earlyCheckout).mockImplementation(() => new Promise(() => {}));
    mount();
    await advance(1201);
    seeOffer();
    const button = screen.getByText('Subscribe now · $4.90');
    fireEvent.click(button);
    fireEvent.click(button);
    await swipe();
    await closeCard();
    await advance(60000);
    card(1, 2);
    expect(listingStudioClient.earlyCheckout).toHaveBeenCalledExactlyOnceWith(starter.plan, expect.any(String));
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
    expect(studioCheckoutUrl).not.toHaveBeenCalled();
    expect(onBook).not.toHaveBeenCalled();
  });

  it('removes expired Studio cards without charging, dismissing or losing eligible booking', async () => {
    noReview();
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue({
      ...starter, expiresAt: new Date(Date.now() + 3200).toISOString(),
    });
    mount();
    await advance(1201);
    expect(video()).toBeTruthy();
    await advance(3500);
    expect(book()).toBeTruthy();
    expect(listingStudioClient.earlyCheckout).not.toHaveBeenCalled();
    expect(listingStudioClient.dismissEarlyOffer).not.toHaveBeenCalled();
    expect(onBook).not.toHaveBeenCalled();
  });

  it('keeps a fresh booking invitation when feedback cannot load, without offering a promotion', async () => {
    vi.mocked(checkin).mockRejectedValue(new Error('Offline'));
    mount();
    await advance(3601);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(checkin).toHaveBeenCalledTimes(3);
    await advance(1200);
    card(1, 1);
    expect(listingStudioClient.earlyOffer).not.toHaveBeenCalled();
    expect(screen.queryByTestId('mobile-card-close-all')).toBeNull();
    fireEvent.click(book());
    expect(onBook).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('drops the booking card if a new pending shoot appears during feedback', async () => {
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue(null);
    const view = mount();
    await advance(1201);
    card(1, 2);
    view.rerender(mobile(false));
    card(1, 1);
    fireEvent.click(screen.getByText('Skip this week'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onFinished).toHaveBeenCalledOnce();
    expect(onBook).not.toHaveBeenCalled();
  });

  it.each([
    { marker: null, eligible: true },
    { marker: '8', eligible: true },
    { marker: '7', eligible: false },
  ])('omits booking for marker $marker with eligibility $eligible', async ({ marker, eligible }) => {
    noReview();
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue(null);
    if (marker === null) sessionStorage.removeItem(CLIENT_BOOKING_PROMPT_KEY);
    else sessionStorage.setItem(CLIENT_BOOKING_PROMPT_KEY, marker);
    mount(eligible);
    await advance(1201);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onBook).not.toHaveBeenCalled();
  });

  it.each([
    { role: 'photographer', isImpersonating: false },
    { role: 'client', isImpersonating: true },
  ])('does not fetch client prompts for $role with impersonation $isImpersonating', async (state) => {
    Object.assign(auth, state);
    mount();
    await advance(30000);
    expect(checkin).not.toHaveBeenCalled();
    expect(listingStudioClient.earlyOffer).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
