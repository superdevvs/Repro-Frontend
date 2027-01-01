import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EmailCompose from './EmailCompose';
import { easternToday, emailScheduleUtc } from './emailComposeModel';

const mocks = vi.hoisted(() => ({
  mobile: false, role: 'admin', canViewAccounts: true, impersonating: false,
  post: vi.fn(), get: vi.fn(), error: vi.fn(), success: vi.fn(),
}));
vi.mock('@/services/api', () => ({ apiClient: mocks }));
vi.mock('@/lib/sonner-toast', () => ({ toast: mocks }));
vi.mock('@/hooks/use-media-query', () => ({ useMediaQuery: () => mocks.mobile }));
vi.mock('@/hooks/use-page-loading', () => ({ usePageLoading: () => undefined }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ role: mocks.role, isImpersonating: mocks.impersonating, user: { id: 42 } }) }));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ can: () => mocks.canViewAccounts }) }));
vi.mock('@/components/messaging/email/EmailNavigation', () => ({ EmailNavigation: () => null }));
vi.mock('@/components/layout/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/shoots/ServiceSchedulePicker', () => ({
  buildServiceTimeOptions: () => [],
  ServiceDatePicker: ({ onChange }: { onChange: (date: string) => void }) =>
    <button onClick={() => onChange('2035-01-01')}>January 1</button>,
  ServiceTimePicker: ({ onChange }: { onChange: (time: string) => void }) =>
    <button onClick={() => onChange('10:00')}>10 AM</button>,
}));

const path = '/messaging/email/account-groups';
const data = { fingerprint: 'active-groups', groups: [
  { role: 'photographer', eligible: 31, excluded: 2 },
  { role: 'salesRep', eligible: 4, excluded: 1 },
] };
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  mocks.mobile = false;
  mocks.role = 'admin';
  mocks.canViewAccounts = true;
  mocks.impersonating = false;
  mocks.get.mockImplementation(async (url: string) => ({
    data: url === path ? data : url === '/messaging/settings/email' ? { channels: [] } : [],
  }));
  mocks.post.mockResolvedValue({ data: { scheduled: 35 } });
});

function compose() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/messaging/email/compose']}>
        <Routes>
          <Route path="/messaging/email/compose" element={<EmailCompose />} />
          <Route path="/messaging/email/inbox" element={<p>Inbox opened</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Staff update' } });
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Hello {{recipient_first_name}}' } });
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
function addAddresses(field: string, value: string) {
  fireEvent.change(screen.getByLabelText(field), { target: { value } });
  fireEvent.blur(screen.getByLabelText(field));
}
async function selectBoth() {
  click('Account groups');
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Photographers' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Sales reps' }));
  expect(screen.getByRole('link', { name: /Clients/ })).toHaveAttribute('href', '/crm/email?tab=campaigns&audience=client');
  click('Use groups (35)');
}
function setTime() {
  click(mocks.mobile ? 'Schedule send' : 'Schedule');
  expect(screen.getByText(/Eastern time/)).toBeInTheDocument();
  click('January 1');
  click('10 AM');
}

describe('account group email', () => {
  it.each(['restricted', 'impersonating'])('does not offer account groups in a %s session', mode => {
    mocks.canViewAccounts = mode !== 'restricted';
    mocks.impersonating = mode === 'impersonating';
    compose();
    expect(screen.queryByRole('button', { name: 'Account groups' })).toBeNull();
    expect(mocks.get).not.toHaveBeenCalledWith(path);
  });

  it.each([false, true])('reviews both groups and schedules only individual staff copies, mobile=%s', async mobile => {
    mocks.mobile = mobile;
    if (mobile) mocks.role = 'superadmin';
    compose();
    addAddresses('To', 'omit@example.com');
    click('Add Cc / Bcc');
    addAddresses('Bcc', 'other@example.com');
    await selectBoth();
    expect(screen.queryByLabelText('To')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Bcc')).not.toBeInTheDocument();
    expect(screen.getByText(/35 eligible · 3 skipped/)).toBeInTheDocument();
    setTime();
    expect(mocks.post).not.toHaveBeenCalled();
    click('Schedule for 35');
    await screen.findByText('Inbox opened');
    expect(mocks.post).toHaveBeenCalledExactlyOnceWith(path + '/schedule', {
      request_id: expect.stringMatching(/^[a-f0-9-]{36}$/), roles: ['photographer', 'salesRep'],
      fingerprint: 'active-groups', subject: 'Staff update', body_text: 'Hello {{recipient_first_name}}',
      body_html: '<p>Hello {{recipient_first_name}}</p>', scheduled_at: '2035-01-01T15:00:00.000Z',
    });
  }, 20_000);

  it('requires confirmation, preserves a retry key and stops on an audience change', async () => {
    mocks.post.mockRejectedValueOnce(new Error('Connection lost'))
      .mockRejectedValueOnce({ response: { status: 409, data: { message: 'Audience changed' } } });
    compose();
    await selectBoth();
    click('Review group email');
    expect(mocks.post).not.toHaveBeenCalled();
    click('Send now to 35');
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Connection lost'));
    click('Send now to 35');
    await screen.findByText(/Reopen account groups/);
    expect(mocks.post.mock.calls[0][1].scheduled_at).toBeUndefined();
    expect(mocks.post.mock.calls[0][1].request_id).toEqual(mocks.post.mock.calls[1][1].request_id);
    click('Review group email');
    expect(screen.queryByText('Send now to 35')).toBeNull();
    expect(mocks.post).toHaveBeenCalledTimes(2);
  });

  it('blocks a linked invoice from being sent to a staff group', async () => {
    compose();
    fireEvent.change(screen.getByLabelText('Invoice ID'), { target: { value: '10' } });
    click('Account groups');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Photographers' }));
    expect(screen.getByRole('button', { name: 'Use groups (31)' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Remove the linked shoot');
  });

  it('keeps ordinary scheduling in Eastern time without granting groups to editing managers', async () => {
    mocks.role = 'editing_manager';
    compose();
    expect(screen.queryByRole('button', { name: 'Account groups' })).toBeNull();
    addAddresses('To', 'one@example.com');
    setTime();
    click('Schedule send');
    await screen.findByText('Inbox opened');
    expect(mocks.post).toHaveBeenCalledExactlyOnceWith('/messaging/email/schedule',
      expect.objectContaining({ to: 'one@example.com', scheduled_at: '2035-01-01T15:00:00.000Z' }));
  });

  it('blocks oversized Cc and Bcc combined before sending and allows 49', async () => {
    compose();
    addAddresses('To', 'one@example.com');
    click('Add Cc / Bcc');
    addAddresses('Cc', 'onecopy@example.com');
    addAddresses('Bcc', Array.from({ length: 49 }, (_, i) => i + '@example.com').join(','));
    click('Send Email');
    expect(mocks.post).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining('49 Cc and Bcc'));
    click('Remove onecopy@example.com');
    click('Send Email');
    await screen.findByText('Inbox opened');
    expect(mocks.post.mock.calls[0][1].bcc).toHaveLength(49);
  });
});

it('uses the New York calendar date, observes DST, and rejects repeated or missing hours', () => {
  expect(easternToday(new Date('2027-01-01T04:55:00Z'))).toBe('2026-12-31');
  expect(emailScheduleUtc('2027-01-01T10:00')).toBe('2027-01-01T15:00:00.000Z');
  expect(emailScheduleUtc('2027-07-01T10:00')).toBe('2027-07-01T14:00:00.000Z');
  expect(emailScheduleUtc('2027-03-14T02:10')).toBeNull();
  expect(emailScheduleUtc('2027-11-07T01:10')).toBeNull();
});
