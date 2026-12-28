import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ShootData } from '@/types/shoots';
import { ShootDetailsModalTransientDialogs } from '@/components/shoots/details/ShootDetailsModalTransientDialogs';
import { ManualNotificationDialog } from './ManualNotificationDialog';

const mocks = vi.hoisted(() => {
  const catalogueNotifications = [
    { type: 'shoot_scheduled', label: 'Shoot scheduled', recipients: ['client', 'photographer'], channels: ['email', 'sms'], available: true },
    { type: 'shoot_on_hold', label: 'Shoot on hold', recipients: ['client', 'photographer', 'rep'], channels: ['email', 'sms'], available: true },
    { type: 'shoot_cancelled', label: 'Shoot cancelled', recipients: ['client', 'photographer', 'rep'], channels: ['email', 'sms'], available: true },
    { type: 'shoot_ready', label: 'Shoot ready', recipients: ['client', 'photographer'], channels: ['email', 'sms'], available: true },
    { type: 'shoot_updated', label: 'Shoot Updated', recipients: ['client', 'photographer'], channels: ['email', 'sms'], available: true },
    { type: 'shoot_delivered', label: 'Shoot Delivered', recipients: ['client', 'photographer'], channels: ['email', 'sms'], available: true, aliases: ['shoot_ready'] },
    { type: 'payment_due', label: 'Payment due', recipients: ['client'], channels: ['email', 'sms'], available: true },
    { type: 'payment_receipt', label: 'Payment receipt', recipients: ['client'], channels: ['email', 'sms'], available: true },
  ];
  return {
    catalogueNotifications,
    preview: vi.fn(),
    send: vi.fn(),
    recipients: vi.fn().mockResolvedValue({ recipients: [] }),
    catalogue: vi.fn(async () => ({ shoot_id: 104, dashboard_link: 'https://reprodashboard.com/shoots/104', notifications: catalogueNotifications })),
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  };
});
vi.mock('@/services/messaging', () => ({
  MANUAL_NOTIFICATION_TYPES: ['shoot_scheduled', 'shoot_on_hold', 'shoot_cancelled', 'shoot_ready', 'payment_due', 'payment_receipt'],
  previewManualNotification: mocks.preview,
  sendManualNotification: mocks.send,
  getNotificationRecipients: mocks.recipients,
  getNotificationCatalogue: mocks.catalogue,
}));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/lib/sonner-toast', () => ({ toast: { success: mocks.success, error: mocks.error, info: mocks.info } }));

beforeAll(() => { HTMLElement.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Manual notification channel preview', () => {
  it('starts historical deliveries on Shoot Delivered and resets draft choices when switching shoots', async () => {
    mocks.preview.mockImplementation(async ({ type, channel }) => ({
      body_text: `Preview ${type} ${channel}`, missing_variables: [], can_send: true,
    }));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const dialog = (shoot: Partial<ShootData>) => (
      <QueryClientProvider client={queryClient}>
        <ShootDetailsModalTransientDialogs
          shoot={shoot as ShootData} canSendManualNotification isManualNotificationOpen
          onCloseManualNotification={vi.fn()} submitConfirm={null} submittingRole="admin"
          isSubmittingRaw={false} isSubmittingEdits={false} hasInflightUploads={false}
          onCancelSubmit={vi.fn()} onConfirmSubmit={vi.fn()}
        />
      </QueryClientProvider>
    );
    const delivered = { id: '619', status: 'delivered', deliveryStatus: 'delivered' };
    const { rerender } = render(dialog(delivered));
    expect(await screen.findByText('Preview shoot_delivered email')).toBeVisible();
    expect(mocks.preview).toHaveBeenNthCalledWith(1, { shoot_id: 619, type: 'shoot_delivered', recipient_type: 'client', channel: 'email' });
    fireEvent.click(screen.getByRole('combobox', { name: 'Notification' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Shoot on hold' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sales rep' }));
    fireEvent.click(screen.getByRole('button', { name: 'SMS' }));
    rerender(dialog(delivered));
    expect(await screen.findByText('Preview shoot_on_hold sms')).toBeVisible();
    rerender(dialog({ id: '620', status: 'scheduled' }));
    expect(await screen.findByText('Preview shoot_scheduled email')).toBeVisible();
    expect(mocks.preview).toHaveBeenLastCalledWith({ shoot_id: 620, type: 'shoot_scheduled', recipient_type: 'client', channel: 'email' });
    rerender(dialog({ ...delivered, id: '621', deliveryStatus: 'partially_delivered' }));
    expect(await screen.findByText('Preview shoot_scheduled email')).toBeVisible();
    expect(mocks.preview).toHaveBeenLastCalledWith(expect.objectContaining({ shoot_id: 621, type: 'shoot_scheduled' }));
  });

  it('rechecks delivery links on reopen and prevents sending a cached or blocked preview', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
    const dialog = (open: boolean) => (
      <QueryClientProvider client={queryClient}>
        <ManualNotificationDialog shootId={619} isDelivered open={open} onClose={vi.fn()} />
      </QueryClientProvider>
    );
    let resolvePreview!: (value: unknown) => void;
    const pending = new Promise(resolve => { resolvePreview = resolve; });
    mocks.preview.mockResolvedValueOnce({ body_text: 'Available downloads', can_send: true })
      .mockResolvedValueOnce({ body_text: 'Different notification', can_send: true })
      .mockReturnValueOnce(pending);
    const { rerender } = render(dialog(true));
    expect(await screen.findByText('Available downloads')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Notify' })).toBeEnabled();
    fireEvent.click(screen.getByRole('combobox', { name: 'Notification' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Shoot scheduled' }));
    await screen.findByText('Different notification');
    rerender(dialog(false));
    rerender(dialog(true));
    expect(screen.getByRole('button', { name: 'Notify' })).toBeDisabled();
    expect(mocks.preview).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'shoot_delivered' }));
    await act(async () => resolvePreview({ can_send: false, block_reason: 'No verified media available.' }));
    expect(await screen.findByTestId('manual-notification-block')).toHaveTextContent('No verified media available.');
    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('requires a successful preview with explicit send permission', async () => {
    mocks.preview.mockResolvedValueOnce({ body_text: 'Incomplete preview' }).mockRejectedValueOnce(new Error('Preview failed'));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><ManualNotificationDialog shootId={619} isDelivered open onClose={vi.fn()} /></QueryClientProvider>);
    await screen.findByText('Incomplete preview');
    expect(screen.getByRole('button', { name: 'Notify' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'SMS' }));
    expect(await screen.findByText('Preview failed')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Notify' })).toBeDisabled();
  });

  it.each(['Shoot on hold', 'Shoot cancelled'])('can preview and send %s to the sales rep', async (label) => {
    mocks.preview.mockImplementation(async ({ recipient_type }) => ({ subject: 'Notification', body_text: 'Preview message', body_html: null, missing_variables: [], can_send: true, recipients: recipient_type === 'rep' ? [{ id: 9, name: 'Alex Sales', recipient_type: 'rep' }] : [] }));
    mocks.send.mockResolvedValue({ channel: 'email', status: 'sent' });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><ManualNotificationDialog shootId={104} open onClose={vi.fn()} /></QueryClientProvider>);
    await screen.findByText('Preview message');
    fireEvent.click(screen.getByRole('button', { name: 'Photographer' }));
    await waitFor(() => expect(mocks.preview).toHaveBeenLastCalledWith(expect.objectContaining({ recipient_type: 'photographer' })));
    fireEvent.click(screen.getByRole('combobox', { name: 'Notification' }));
    fireEvent.click(await screen.findByRole('option', { name: label }));
    expect(screen.getByRole('button', { name: 'Photographer' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Sales rep' }));
    expect(await screen.findByText('Alex Sales')).toBeVisible();
    const type = label === 'Shoot on hold' ? 'shoot_on_hold' : 'shoot_cancelled';
    await waitFor(() => expect(mocks.preview).toHaveBeenLastCalledWith({ shoot_id: 104, type, recipient_type: 'rep', channel: 'email' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^Notify$/ })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /^Notify$/ }));
    await waitFor(() => expect(mocks.send).toHaveBeenCalledWith({ shoot_id: 104, type, recipient_type: 'rep', channel: 'email' }));
  });

  it.each([['Shoot cancelled', 'shoot_cancelled'], ['Shoot on hold', 'shoot_on_hold']])('previews and sends %s to the assigned photographer', async (label, type) => {
    mocks.preview.mockResolvedValue({ subject: 'Cancelled', body_text: 'Cancellation message', body_html: null, missing_variables: [], can_send: true });
    mocks.send.mockResolvedValue({ channel: 'email', status: 'sent' });
    mocks.recipients.mockResolvedValue({ recipients: [{ id: 8, name: 'Assigned Photographer', recipient_type: 'photographer' }] });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><ManualNotificationDialog shootId={104} open onClose={vi.fn()} /></QueryClientProvider>);
    await screen.findByText('Cancellation message');
    fireEvent.click(screen.getByRole('button', { name: 'Photographer' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Notification' }));
    fireEvent.click(await screen.findByRole('option', { name: label }));
    expect(screen.getByRole('button', { name: 'Photographer' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Sales rep' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Client' })).toBeVisible();
    await waitFor(() => expect(mocks.preview).toHaveBeenLastCalledWith({ shoot_id: 104, type, recipient_type: 'photographer', channel: 'email' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^Notify$/ })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /^Notify$/ }));
    await waitFor(() => expect(mocks.send).toHaveBeenCalledWith({ shoot_id: 104, type, recipient_type: 'photographer', channel: 'email' }));
  });

  it.each([
    ['Shoot cancelled', 'Photographer', 'Shoot on hold', 'Photographer', 'shoot_on_hold', 'photographer'],
    ['Shoot cancelled', 'Sales rep', 'Shoot scheduled', 'Client', 'shoot_scheduled', 'client'],
    ['Shoot cancelled', 'Sales rep', 'Shoot on hold', 'Sales rep', 'shoot_on_hold', 'rep'],
    ['Shoot on hold', 'Sales rep', 'Shoot cancelled', 'Sales rep', 'shoot_cancelled', 'rep'],
    ['Shoot cancelled', 'Photographer', 'Shoot scheduled', 'Photographer', 'shoot_scheduled', 'photographer'],
  ])('switches %s / %s to %s with %s selected', async (initialLabel, recipient, nextLabel, selected, type, recipientType) => {
    mocks.preview.mockResolvedValue({ subject: 'Notification', body_text: 'Preview message', body_html: null, missing_variables: [], can_send: true });
    mocks.recipients.mockResolvedValue({ recipients: [] });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><ManualNotificationDialog shootId={104} open onClose={vi.fn()} /></QueryClientProvider>);
    await screen.findByText('Preview message');
    fireEvent.click(screen.getByRole('combobox', { name: 'Notification' }));
    fireEvent.click(await screen.findByRole('option', { name: initialLabel }));
    fireEvent.click(screen.getByRole('button', { name: recipient }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Notification' }));
    fireEvent.click(await screen.findByRole('option', { name: nextLabel }));
    expect(screen.getByRole('button', { name: selected })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(mocks.preview).toHaveBeenLastCalledWith({ shoot_id: 104, type, recipient_type: recipientType, channel: 'email' }));
    expect(mocks.preview.mock.calls.some(([payload]) => payload.type === 'shoot_scheduled' && payload.recipient_type === 'rep')).toBe(false);
  });

  it('uses the current type preview recipients and hides a stale roster while hold preview loads', async () => {
    const previous = { id: 8, name: 'Superseded primary', recipient_type: 'photographer' };
    const current = { id: 22, name: 'Current assignee', recipient_type: 'photographer' };
    let resolveHold!: (value: unknown) => void;
    const holdPreview = new Promise((resolve) => { resolveHold = resolve; });
    mocks.recipients.mockResolvedValue({ recipients: [previous, current] });
    mocks.preview.mockImplementation(async ({ type, recipient_type }) => type === 'shoot_on_hold'
      ? holdPreview
      : { subject: 'Scheduled', body_text: 'Scheduled preview', missing_variables: [], can_send: true, recipients: recipient_type === 'photographer' ? [previous, current] : [] });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><ManualNotificationDialog shootId={104} open onClose={vi.fn()} /></QueryClientProvider>);
    await screen.findByText('Scheduled preview');
    fireEvent.click(screen.getByRole('button', { name: 'Photographer' }));
    await screen.findByText('Superseded primary');
    fireEvent.click(screen.getByRole('combobox', { name: 'Notification' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Shoot on hold' }));
    expect(screen.queryByText('Superseded primary')).not.toBeInTheDocument();
    expect(screen.queryByTestId('manual-notification-recipients')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Notify$/ })).toBeDisabled();
    await act(async () => { resolveHold({ subject: 'Hold', body_text: 'Hold preview', missing_variables: [], can_send: true, recipients: [current] }); });
    expect(await screen.findByText('Current assignee')).toBeVisible();
    expect(screen.queryByText('Superseded primary')).not.toBeInTheDocument();
    expect(mocks.recipients).not.toHaveBeenCalled();
  });

  it.each(['BLOCKED', 'QUEUED', 'PENDING', 'SENT'])('reports the actual %s send status', async (status) => {
    mocks.preview.mockResolvedValue({ subject: 'Hold', body_text: 'Message preview', missing_variables: [], can_send: true, recipients: [] });
    mocks.send.mockResolvedValue({ status, channel: 'email', message: status === 'BLOCKED' ? 'Blocked by notification settings.' : undefined });
    const onClose = vi.fn();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><ManualNotificationDialog shootId={104} open onClose={onClose} /></QueryClientProvider>);
    await screen.findByText('Message preview');
    fireEvent.click(screen.getByRole('button', { name: /^Notify$/ }));
    if (status === 'BLOCKED') {
      await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Blocked by notification settings.'));
      expect(onClose).not.toHaveBeenCalled();
      expect(mocks.success).not.toHaveBeenCalled();
    } else if (status === 'SENT') {
      await waitFor(() => expect(mocks.success).toHaveBeenCalledWith('Notification sent', expect.anything()));
    } else {
      await waitFor(() => expect(mocks.info).toHaveBeenCalledWith('Notification queued', expect.anything()));
      expect(mocks.success).not.toHaveBeenCalled();
    }
  });

  it('fetches the SMS template on channel change and uses that channel when sending', async () => {
    mocks.preview.mockImplementation(async ({ channel }: { channel: string }) => ({
      subject: channel === 'sms' ? '' : 'Detailed email',
      body_html: channel === 'sms' ? null : '<p>Full email information</p>',
      body_text: channel === 'sms' ? 'Shoot: 104 Test Lane. Details: /shoots/104' : 'Full email information',
      missing_variables: [], can_send: true,
    }));
    mocks.send.mockResolvedValue({ channel: 'sms', status: 'sent' });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}>
      <ManualNotificationDialog shootId={104} open onClose={vi.fn()} />
    </QueryClientProvider>);

    expect(await screen.findByText('Full email information')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^SMS$/ }));
    expect(await screen.findByText('Shoot: 104 Test Lane. Details: /shoots/104')).toBeInTheDocument();
    expect(mocks.preview).toHaveBeenLastCalledWith({ shoot_id: 104, type: 'shoot_scheduled', recipient_type: 'client', channel: 'sms' });
    expect(screen.queryByText('Full email information')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Notify$/ }));
    await waitFor(() => expect(mocks.send).toHaveBeenCalledWith({ shoot_id: 104, type: 'shoot_scheduled', recipient_type: 'client', channel: 'sms' }));
  });
});
