import type { ComponentProps } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import { getNotificationRecipients } from '@/services/messaging';
import { ShootDetailsModalDialogs } from './ShootDetailsModalDialogs';

vi.mock('@/services/messaging', () => ({ getNotificationRecipients: vi.fn(async () => ({ recipients: [] })) }));
vi.mock('@/components/payments/MarkAsPaidDialog', () => ({ MarkAsPaidDialog: () => null }));
vi.mock('@/components/payments/StripePaymentDialog', () => ({ StripePaymentDialog: () => null }));
vi.mock('@/components/integrations/BrightMlsImportDialog', () => ({ BrightMlsImportDialog: () => null }));
vi.mock('@/components/integrations/MmmPunchoutDialog', () => ({ MmmPunchoutDialog: () => null }));
vi.mock('../ShootApprovalModal', () => ({ ShootApprovalModal: () => null }));
vi.mock('../ShootDeclineModal', () => ({ ShootDeclineModal: () => null }));
vi.mock('./ShootDownloadCenterDialog', () => ({ ShootDownloadCenterDialog: () => null }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function showConfirmation(pendingUpdates: Record<string, unknown>) {
  const handleConfirmSave = vi.fn();
  const props = {
    shoot: { id: '7', services: [] }, pendingUpdates, isSaveConfirmOpen: true,
    onHoldReason: '', handleConfirmSave, canNotifyClient: true, canNotifyPhotographer: true,
    isOnHoldDialogOpen: false, isCancelShootDialogOpen: false, isCancellationFeeDialogOpen: false,
  } as unknown as ComponentProps<typeof ShootDetailsModalDialogs>;
  render(<QueryClientProvider client={new QueryClient()}><ShootDetailsModalDialogs {...props} /></QueryClientProvider>);
  return handleConfirmSave;
}

it.each([false, true])('confirms a property type correction without looking up recipients (year=%s)', withYear => {
  const handleConfirmSave = showConfirmation({
    editVersion: 'version-1', notify_client: false, notify_photographer: false,
    propertyDetails: { property_type: 'Multi-Family Residential', ...(withYear ? { year_built: 1985, yearBuilt: 1985 } : {}) },
  });
  expect(screen.getByText('Multi-Family Residential')).toBeVisible();
  expect(Boolean(screen.queryByText('1985'))).toBe(withYear);
  expect(screen.getByText(/No notifications will be sent/)).toBeVisible();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(getNotificationRecipients).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(handleConfirmSave).toHaveBeenCalledOnce();
});

it.each([
  { propertyDetails: { year_built: 1985 } },
  { propertyDetails: { property_type: 'Condominium', beds: 2 } },
  { propertyDetails: { property_type: 'Condominium' }, scheduledDate: '2027-01-01' },
])('keeps ordinary notifications for a mixed or year-only save', updates => {
  showConfirmation(updates);
  expect(screen.getByText(/Choose who should receive/)).toBeVisible();
  expect(screen.getAllByRole('checkbox')).toHaveLength(2);
});
