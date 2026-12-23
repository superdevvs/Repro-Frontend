// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { transformShootFromApi } from '@/context/shootNormalization';
import { ShootsContext, type ShootsContextType } from '@/context/shootsContextState';
import { listingStudioClient } from '@/services/listingStudioClientService';
import { CLIENT_BOOKING_PROMPT_KEY } from '../dashboard/utils/clientBookingLogin';
import { checkin, type Offer } from './api';
import { ClientVisitProvider } from './ClientVisitProvider';
import { ClientVisitPrompts, HistoryVisitPrompts } from './ClientVisitPrompts';

const auth = vi.hoisted(() => ({
  role: 'client', user: { id: 7, name: 'Test Client', email: 'client@example.test' },
  isAuthenticated: true, isLoading: false, isImpersonating: false, impersonatedId: null as number | null,
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => auth }));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({
  can: (resource: string, action: string) => resource === 'book-shoot' && action === 'create',
  isLoading: false,
}) }));
vi.mock('@/services/api', () => ({ getImpersonatedUserId: () => auth.impersonatedId }));
vi.mock('./api', () => ({ checkin: vi.fn() }));
vi.mock('@/services/listingStudioClientService', () => ({
  listingStudioClient: { earlyOffer: vi.fn() },
}));

const weekly: Offer = {
  id: 'weekly',
  question: {
    key: '01', type: 'faces', title: 'Overall experience', prompt: 'How did it go?',
    art: 1, audience: 'all', options: [], icons: [], enabled: true, start: null,
  },
};
const account: ShootsContextType = {
  shoots: [transformShootFromApi({
    id: 1, status: 'delivered', workflow_status: 'delivered', scheduled_date: '2026-10-12',
    time: '10:00', client: { ...auth.user },
  })],
  isInitialLoading: false, ensureShootsHydrated: vi.fn(),
  addShoot: vi.fn(), updateShoot: vi.fn(), applyAlternateDate: vi.fn(), deleteShoot: vi.fn(),
  getClientShootsByStatus: vi.fn(), getUniquePhotographers: vi.fn(), getUniqueEditors: vi.fn(),
  getUniqueClients: vi.fn(), fetchShoots: vi.fn(),
};

// Switch the mounted route without replacing the authenticated document.
function page(route: 'dashboard' | 'history', shoots = account) {
  return (
    <MemoryRouter>
      <ShootsContext.Provider value={shoots}>
        <ClientVisitProvider>
          {route === 'history' ? <HistoryVisitPrompts paused={false} /> :
            <ClientVisitPrompts bookingEligible paused={false} />}
        </ClientVisitProvider>
      </ShootsContext.Provider>
    </MemoryRouter>
  );
}

async function advance(ms = 1200) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}
const booking = () => screen.getByRole('button', { name: 'Book a shoot' });
const dismiss = () => fireEvent.click(screen.getByRole('button', { name: 'Maybe later' }));
const showPage = (persisted: boolean) => fireEvent(window, new PageTransitionEvent('pageshow', { persisted }));

describe('Client mobile visits', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T12:00:00Z'));
    vi.stubGlobal('innerWidth', 390);
    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    vi.mocked(checkin).mockResolvedValue({ offer: null });
    vi.mocked(listingStudioClient.earlyOffer).mockResolvedValue(null);
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    localStorage.clear();
    vi.restoreAllMocks();
    vi.resetAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    Object.assign(auth, { isImpersonating: false, impersonatedId: null, role: 'client', isLoading: false });
  });

  it('shows booking once after a fresh login even without browser focus', async () => {
    sessionStorage.setItem(CLIENT_BOOKING_PROMPT_KEY, String(auth.user.id));
    const visit = render(page('dashboard'));
    await advance(1199);
    fireEvent.scroll(window);
    expect(checkin).not.toHaveBeenCalled();
    await advance(1);
    expect(booking()).toBeTruthy();
    expect(sessionStorage.getItem(CLIENT_BOOKING_PROMPT_KEY)).toBeNull();
    dismiss();
    visit.rerender(page('history'));
    await advance();
    visit.rerender(page('dashboard'));
    await advance();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(checkin).toHaveBeenCalledExactlyOnceWith('offer', 'POST');
    expect(listingStudioClient.earlyOffer).toHaveBeenCalledOnce();
  });

  it('starts a visit on restored auth directly in Shoot History with no login marker', async () => {
    auth.isLoading = true;
    const visit = render(page('history'));
    await advance();
    expect(checkin).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(CLIENT_BOOKING_PROMPT_KEY)).toBeNull();
    auth.isLoading = false;
    visit.rerender(page('history'));
    await advance();
    expect(account.ensureShootsHydrated).toHaveBeenCalledOnce();
    expect(booking()).toBeTruthy();
    await advance(12200);
    expect(screen.queryByRole('dialog')).toBeNull();
    visit.unmount();
    render(page('dashboard'));
    await advance();
    expect(booking()).toBeTruthy();
    expect(checkin).toHaveBeenCalledTimes(2);
  });

  it('keeps the reserved question when switching routes during the feedback POST', async () => {
    let resolve!: (result: { offer: Offer }) => void;
    vi.mocked(checkin).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const visit = render(page('history'));
    await advance();
    expect(checkin).toHaveBeenCalledOnce();
    visit.rerender(page('dashboard'));
    await advance();
    expect(listingStudioClient.earlyOffer).not.toHaveBeenCalled();
    await act(async () => { resolve({ offer: weekly }); });
    expect(checkin).toHaveBeenCalledExactlyOnceWith('offer', 'POST');
    expect(listingStudioClient.earlyOffer).toHaveBeenCalledOnce();
    expect(screen.getByText(weekly.question.prompt)).toBeTruthy();
    const stack = screen.getByTestId('mobile-card-stack');
    expect(stack.dataset.position).toBe('1');
    expect(stack.dataset.depth).toBe('1');
    expect(screen.getByTestId('mobile-card-back').dataset.label).toBe('Book a shoot');
    expect(screen.queryByText('1 of 2')).toBeNull();
  });

  it('starts another visit only on a persisted pageshow with no open prompt', async () => {
    render(page('dashboard'));
    await advance();
    const original = booking();
    showPage(true);
    await advance();
    expect(booking()).toBe(original);
    dismiss();
    showPage(false);
    await advance();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(checkin).toHaveBeenCalledOnce();
    showPage(true);
    await advance();
    expect(booking()).toBeTruthy();
    expect(checkin).toHaveBeenCalledTimes(2);
  });

  it('waits while the phone page is hidden and presents after it becomes visible', async () => {
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    render(page('dashboard'));
    await advance(3600);
    expect(checkin).not.toHaveBeenCalled();
    hidden.mockReturnValue(false);
    fireEvent(document, new Event('visibilitychange'));
    await advance();
    expect(booking()).toBeTruthy();
  });

  it('keeps feedback available but excludes booking when shoot data is incomplete', async () => {
    vi.mocked(checkin).mockResolvedValue({ offer: weekly });
    render(page('history', { ...account, refreshIssue: 'Partial refresh' }));
    await advance();
    expect(screen.getByText(weekly.question.prompt)).toBeTruthy();
    expect(screen.getByTestId('mobile-card-stack').dataset.depth).toBe('0');
    expect(screen.queryByTestId('mobile-card-back')).toBeNull();
    fireEvent.click(screen.getByText('Skip this week'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('defers the whole visit after a media download, including across route changes', async () => {
    const visit = render(page('dashboard'));
    await advance(1100);
    fireEvent(window, new Event('shoot-media-download-started'));
    await advance();
    visit.rerender(page('history'));
    await advance();
    expect(checkin).not.toHaveBeenCalled();
    expect(listingStudioClient.earlyOffer).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    { isImpersonating: true }, { impersonatedId: 7 }, { role: 'photographer' },
  ])('does not start a client visit for %j', async state => {
    Object.assign(auth, state);
    const visit = render(page('history'));
    await advance();
    visit.rerender(page('dashboard'));
    await advance();
    expect(account.ensureShootsHydrated).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(CLIENT_BOOKING_PROMPT_KEY)).toBeNull();
    expect(checkin).not.toHaveBeenCalled();
    expect(listingStudioClient.earlyOffer).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
