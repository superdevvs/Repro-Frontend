import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { robbieDurations } from '@/components/icons/robbieStates';
import ChatWithReproAi from './ChatWithReproAi';

const mocks = vi.hoisted(() => ({ role: 'admin', send: vi.fn(), action: vi.fn(), history: vi.fn(), toast: vi.fn() }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 'me', name: 'Avery', role: mocks.role } }) }));
vi.mock('@/components/layout/DashboardLayout', () => ({ DashboardLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock('@/components/search/PageSearch', () => ({ PageSearch: () => null }));
vi.mock('@/components/ai/RobbieGuideDrawer', () => ({ RobbieGuideDrawer: () => null }));
vi.mock('@/hooks/use-page-loading', () => ({ usePageLoading: vi.fn() }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/context/UploadContext', () => ({ useUpload: () => ({}) }));
vi.mock('@/components/ui/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/services/aiService', () => ({
  sendAiMessage: mocks.send, executeShootOperatorAction: mocks.action, fetchAiSessionMessages: mocks.history,
  fetchAiSessions: async () => ({ data: [{ id: 'history', title: 'A saved chat' }] }),
}));
vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
  motion: { div: ({ children }: { children: ReactNode }) => <div>{children}</div> },
}));

const reply = (content: string) => ({
  sessionId: 'session',
  messages: [{
    id: 'assistant', sender: 'assistant', content, createdAt: '2026-12-01T00:00:00Z',
    metadata: { tool_status: 'success', actions: [{ type: 'apply_shoot_update', label: 'Confirm address', shootId: 123 }] },
  }],
});
function deferred() {
  let resolve!: (response: unknown) => void;
  const promise = new Promise<unknown>(done => { resolve = done; });
  return { promise, resolve: async (data: unknown) => act(async () => { resolve(data); await promise; }) };
}
const icon = () => document.querySelector('svg[data-robbie]');
const mount = async () => {
  render(<MemoryRouter initialEntries={['/chat-with-reproai']}><ChatWithReproAi /></MemoryRouter>);
  await act(async () => {});
};
const send = () => {
  fireEvent.change(screen.getByRole('textbox', { name: 'Message Robbie' }), { target: { value: 'Check this address' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
};
const goHome = () => {
  const home = screen.getByRole('tab', { name: 'Home' });
  fireEvent.pointerDown(home);
  fireEvent.click(home);
};

beforeEach(() => { vi.clearAllMocks(); mocks.role = 'admin'; mocks.history.mockResolvedValue(reply('An older reply')); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Robbie in the dashboard chat', () => {
  it.each(['admin', 'salesRep'])('hands a %s creative request to the director without submitting a paid plan or sending chat', async role => {
    mocks.role = role;
    await mount();
    const value = 'Make a cinematic Reel where our dog explores the new house';
    fireEvent.change(screen.getByRole('textbox', { name: 'Message Robbie' }), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(sessionStorage.getItem('reel-brief:v1:me:new')).toBe(value);
    expect(mocks.send).not.toHaveBeenCalled();
    sessionStorage.removeItem('reel-brief:v1:me:new');
  });
  it('shows one Thinking status and ignores a dismissed request that finishes during a new chat', async () => {
    const old = deferred(), current = deferred();
    mocks.send.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
    await mount();
    expect(icon()).toHaveAttribute('data-motion', 'loop');
    send();
    expect(screen.getByRole('status')).toHaveTextContent('Thinking...');
    expect(screen.getByRole('status').querySelectorAll('svg')).toHaveLength(1);
    expect(icon()).toHaveAttribute('data-state', 'thinking');
    goHome();
    await act(async () => {});
    expect(icon()).toHaveAttribute('data-state', 'ready');
    send();
    await old.resolve(reply('Old reply'));
    expect(screen.queryByText('Old reply')).not.toBeInTheDocument();
    expect(icon()).toHaveAttribute('data-state', 'thinking');
    await current.resolve(reply('New reply'));
    expect(screen.getByText('New reply')).toBeVisible();
    expect(icon()).toHaveAttribute('data-motion', 'off');
    expect(mocks.send).toHaveBeenCalledTimes(2);
  });

  it('keeps history still and plays Done once for a freshly confirmed action', async () => {
    const action = deferred();
    mocks.action.mockReturnValueOnce(action.promise);
    await mount();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /A saved chat/ })); });
    expect(icon()).toHaveAttribute('data-state', 'ready');
    expect(icon()).toHaveAttribute('data-motion', 'off');
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm address' }));
    expect(icon()).toHaveAttribute('data-state', 'working');
    await action.resolve({ success: true });
    expect(icon()).toHaveAttribute('data-state', 'done');
    expect(icon()).toHaveAttribute('data-motion', 'once');
    act(() => vi.advanceTimersByTime(robbieDurations.done));
    expect(icon()).toHaveAttribute('data-state', 'ready');
    expect(icon()).toHaveAttribute('data-motion', 'off');
    expect(mocks.action).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ success: false }, 'worried'],
    [{ success: true, queued_assets: 3 }, 'ready'],
    [{ success: true, status: 'pending' }, 'ready'],
    [{ progress: 100 }, 'ready'],
  ])('never celebrates an unconfirmed response %j', async (result, expected) => {
    mocks.action.mockResolvedValueOnce(result);
    await mount();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /A saved chat/ })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirm address' })); });
    expect(icon()).toHaveAttribute('data-state', expected);
  });

  it('discards an operator completion superseded by a new prompt on the same thread', async () => {
    const action = deferred(), pending = deferred();
    mocks.action.mockReturnValueOnce(action.promise);
    mocks.send.mockReturnValueOnce(pending.promise);
    await mount();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /A saved chat/ })); });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm address' }));
    send();
    await action.resolve({ success: true });
    expect(icon()).toHaveAttribute('data-motion', 'off');
    expect(screen.getByRole('status')).toHaveTextContent('Thinking...');
    await pending.resolve(reply('Current reply'));
    expect(icon()).toHaveAttribute('data-state', 'ready');
  });
});
