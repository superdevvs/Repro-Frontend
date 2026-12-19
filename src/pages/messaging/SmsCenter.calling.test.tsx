import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SmsMessageDetail, SmsThreadSummary } from '@/types/messaging';
import SmsCenter from './SmsCenter';

const state = vi.hoisted(() => ({
  mobile: false, role: 'superadmin', impersonating: false, denied: '',
  phone: {
    eligible: true, active: false, busy: false, session: { offers: [] as object[] },
    config: { ready: true, capabilities: { human_outbound: true } },
    startHuman: vi.fn(), cancelPending: vi.fn(),
  },
  getVoiceNumbers: vi.fn(), getVoiceDirectory: vi.fn(), placeVoiceCall: vi.fn(),
  getSmsThread: vi.fn(), getSmsThreads: vi.fn(), getSmsSenders: vi.fn(), sendSmsMessageToThread: vi.fn(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 7 }, role: state.role, isImpersonating: state.impersonating }) }));
vi.mock('@/context/PermissionsContext', () => ({ usePermissions: () => ({ can: (resource: string, action: string) => resource === 'voice-calls' && state.denied !== action }) }));
vi.mock('@/context/BrowserPhoneContext', () => ({ useBrowserPhone: () => state.phone }));
vi.mock('@/hooks/use-media-query', () => ({ useMediaQuery: () => state.mobile }));
vi.mock('@/hooks/use-page-loading', () => ({ usePageLoading: () => false }));
vi.mock('@/hooks/use-sms-realtime', () => ({ useSmsRealtime: () => undefined }));
vi.mock('@/components/layout/DashboardLayout', () => ({ DashboardLayout: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/services/voice', () => ({ ...state, getVoiceHealth: vi.fn() }));
vi.mock('@/services/messaging', () => ({
  ...state, markSmsThreadRead: vi.fn().mockResolvedValue(undefined), getTemplates: vi.fn().mockResolvedValue([]),
  getSmsGroups: vi.fn().mockResolvedValue([]), getSmsRecipients: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/services/messageMedia', () => ({ getSmsMessageAttachments: vi.fn().mockResolvedValue({}) }));

const main = { id: 1, label: 'REPro Photos Main', phone_number: '+12028681663', can_call_from: true };
const alternate = { id: 2, label: 'Operations', phone_number: '+12025550199', can_call_from: true, is_default: true };
const first: SmsThreadSummary = {
  id: '1', unread: false, businessNumber: alternate.phone_number,
  contact: { id: '101', name: 'Sample A', primaryNumber: '(202) 555-0111', numbers: [] },
};
const second: SmsThreadSummary = {
  id: '2', unread: false, businessNumber: alternate.phone_number,
  contact: { id: '102', name: 'Sample B', primaryNumber: '+12025550122', numbers: [] },
};
const customers = [first, second];
const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
const mount = async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/messaging/sms?thread=1']}>
      <QueryClientProvider client={client}>
        <Routes><Route path="/messaging/sms" element={<SmsCenter />} /></Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  await screen.findByPlaceholderText(/Write a message to/);
  return user;
};
const openCall = async (user: ReturnType<typeof userEvent.setup>, name = 'Sample A') => {
  await user.click(await screen.findByRole('button', { name: `Call ${name}` }));
  return within(await screen.findByRole('dialog'));
};
const lineInput = () => screen.findByRole('combobox', { name: 'Business line' });
const senderInput = () => screen.findByRole('combobox', { name: 'SMS sender number' });
const confirm = () => within(screen.getByRole('dialog')).getByRole('button', { name: /^Call / });
beforeEach(() => {
  state.mobile = false;
  state.role = 'superadmin';
  state.denied = '';
  state.impersonating = false;
  state.phone.active = false;
  state.phone.busy = false;
  state.phone.session.offers = [];
  state.phone.config.capabilities.human_outbound = true;
  state.phone.startHuman.mockReset().mockResolvedValue({ id: 900 });
  state.getVoiceNumbers.mockReset().mockResolvedValue([alternate, main]);
  state.getSmsSenders.mockReset().mockResolvedValue([alternate, main]);
  state.getSmsThreads.mockResolvedValue({ data: customers, meta: {} });
  state.getSmsThread.mockReset().mockImplementation(async (id: string) => {
    const thread = customers.find(item => item.id === id)!;
    return { thread, contact: thread.contact, messages: [] };
  });
});
afterEach(() => {
  cleanup();
  client.clear();
  expect(state.sendSmsMessageToThread).not.toHaveBeenCalled();
  expect(state.placeVoiceCall).not.toHaveBeenCalled();
  expect(state.getVoiceDirectory).not.toHaveBeenCalled();
  vi.clearAllMocks();
});

describe('calling from a conversation', () => {
  it.each([true, false])('confirms the selected line, keeps the draft and changes recipient with the chat (mobile: %s)', async mobile => {
    state.mobile = mobile;
    const user = await mount();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    await user.selectOptions(await senderInput(), String(main.id));
    await user.type(screen.getByPlaceholderText('Write a message to Sample A'), 'Unsent');
    const dialog = await openCall(user);
    expect(await lineInput()).toHaveValue(main.phone_number);
    expect(dialog.getByText(/Caller ID/)).toHaveTextContent(main.phone_number);
    expect(dialog.getByText('+12025550111')).toBeVisible();
    expect(state.phone.startHuman).not.toHaveBeenCalled();
    await user.click(confirm());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(state.phone.startHuman).toHaveBeenCalledWith({ to: '+12025550111', from: main.phone_number, reason: undefined });
    expect(screen.getByPlaceholderText('Write a message to Sample A')).toHaveValue('Unsent');

    if (mobile) await user.click(screen.getByRole('button', { name: 'Back to messages' }));
    await user.click(await screen.findByRole('button', { name: /Sample B/ }));
    await openCall(user, 'Sample B');
    expect(await lineInput()).toHaveValue(alternate.phone_number);
    await user.click(confirm());
    await waitFor(() => expect(state.phone.startHuman).toHaveBeenCalledTimes(2));
    expect(state.phone.startHuman).toHaveBeenLastCalledWith({ to: '+12025550122', from: alternate.phone_number, reason: undefined });
  });

  it.each(['INBOUND', 'OUTBOUND'] as const)('uses the latest %s participant in this thread, ignoring sibling history', async direction => {
    state.role = 'admin';
    const remote = '+12025550144';
    const messages: SmsMessageDetail[] = [
      { threadId: '1', id: '10', direction: 'INBOUND', from: '+12025550133', body: 'Previous' },
      { threadId: '1', id: '11', direction, from: direction === 'INBOUND' ? remote : alternate.phone_number, to: direction === 'OUTBOUND' ? remote : alternate.phone_number, body: 'Current' },
      { threadId: '2', id: '12', direction: 'OUTBOUND', to: '+12025550155', body: 'Reminder' },
    ];
    state.getSmsThread.mockResolvedValue({ thread: first, contact: first.contact, messages });
    const user = await mount();
    const dialog = await openCall(user, remote);
    expect(dialog.queryByText(/Sample A/)).toBeNull();
    expect(await lineInput()).toHaveValue(alternate.phone_number);
    await user.click(confirm());
    await waitFor(() => expect(state.phone.startHuman).toHaveBeenCalledWith({ to: remote, from: alternate.phone_number, reason: undefined }));
  });

  it.each(['view', 'operate', 'impersonating', 'group', 'business', 'missing'])('hides calling for %s and never falls back to the device', async reason => {
    state.denied = reason;
    state.impersonating = reason === 'impersonating';
    if (reason === 'group') state.getSmsThread.mockResolvedValue({ thread: { ...first, group: { id: 1, name: 'Group', memberCount: 3 } }, contact: first.contact, messages: [] });
    if (reason === 'business' || reason === 'missing') state.getSmsThread.mockResolvedValue({ thread: first, contact: { ...first.contact, primaryNumber: reason === 'business' ? main.phone_number : '' }, messages: [] });
    await mount();
    expect(screen.queryByRole('button', { name: /^Call / })).toBeNull();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(state.getVoiceNumbers).not.toHaveBeenCalled();
  });

  it.each([{ can_call_from: false }, { can_call_from: undefined }, { line_policy: { mode: 'sms_only' } }])('requires explicit choice if the SMS line cannot call (%j)', async restriction => {
    state.getVoiceNumbers.mockResolvedValue([alternate, { ...main, ...restriction }]);
    const user = await mount();
    await user.selectOptions(await senderInput(), String(main.id));
    const dialog = await openCall(user);
    const input = await lineInput();
    expect(input).toHaveValue('');
    expect(dialog.getByRole('alert')).toHaveTextContent(/unavailable for calls/);
    expect(dialog.queryByRole('option', { name: /REPro Photos Main/ })).toBeNull();
    expect(confirm()).toBeDisabled();
    expect(state.phone.startHuman).not.toHaveBeenCalled();
    await user.selectOptions(input, alternate.phone_number);
    expect(dialog.getByText(/Caller ID/)).toHaveTextContent(alternate.phone_number);
    await user.click(confirm());
    await waitFor(() => expect(state.phone.startHuman).toHaveBeenCalledWith(expect.objectContaining({ from: alternate.phone_number })));
    expect(await senderInput()).toHaveValue(String(main.id));
  });

  it('does not pick a default when the SMS sender is missing or the chosen line is revoked', async () => {
    state.getSmsSenders.mockResolvedValue([]);
    const user = await mount();
    await openCall(user);
    const input = await lineInput();
    expect(input).toHaveValue('');
    expect(confirm()).toBeDisabled();
    await user.selectOptions(input, main.phone_number);
    expect(confirm()).toBeEnabled();
    act(() => { client.setQueryData(['voice-numbers', 'sms', '7:superadmin'], [alternate]); });
    await waitFor(() => expect(confirm()).toBeDisabled());
    expect(input).toHaveValue('');
    expect(state.phone.startHuman).not.toHaveBeenCalled();
  });

  it.each(['active', 'busy', 'offer', 'disabled', 'no lines', 'line error', 'business target'])('blocks dialing during %s', async reason => {
    state.phone.active = reason === 'active';
    state.phone.busy = reason === 'busy';
    if (reason === 'offer') state.phone.session.offers = [{}];
    if (reason === 'disabled') state.phone.config.capabilities.human_outbound = false;
    if (reason === 'no lines') state.getVoiceNumbers.mockResolvedValue([]);
    if (reason === 'line error') state.getVoiceNumbers.mockRejectedValue(new Error('Unavailable'));
    if (reason === 'business target') state.getVoiceNumbers.mockResolvedValue([alternate, { id: 3, phone_number: '+12025550111' }]);
    const user = await mount();
    const dialog = await openCall(user);
    await waitFor(() => expect(dialog.queryByText('Checking business lines…')).toBeNull());
    expect(confirm()).toBeDisabled();
    expect(state.phone.startHuman).not.toHaveBeenCalled();
  });
});
