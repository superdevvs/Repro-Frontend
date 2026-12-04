import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import type { ShootData } from '@/types/shoots';
import { ShootDownloadPaymentSetting } from './ShootDownloadPaymentSetting';

const mocks = vi.hoisted(() => ({ patch: vi.fn(), refresh: vi.fn() }));
vi.mock('@/services/api', () => ({ apiClient: { patch: mocks.patch } }));
vi.mock('@/hooks/useShootMutationRefresh', () => ({ useShootMutationRefresh: () => mocks.refresh }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('persists the shoot policy through its dedicated endpoint before displaying it as enabled', async () => {
  const shoot = { id: '42', require_full_payment_before_downloads: false } as ShootData;
  const policy = { require_full_payment_before_downloads: true, full_payment_downloads_locked: true };
  const onUpdate = vi.fn();
  mocks.patch.mockRejectedValueOnce({ response: { status: 422, data: { message: 'Unable to save this setting.' } } })
    .mockResolvedValueOnce({ data: { data: policy } });

  render(<ShootDownloadPaymentSetting shoot={shoot} onUpdate={onUpdate} />);
  const control = screen.getByRole('switch', { name: 'Require full payment before downloads' });
  fireEvent.click(control);
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to save this setting.');
  expect(control).not.toBeChecked();

  fireEvent.click(control);
  await waitFor(() => expect(control).toBeChecked());
  expect(mocks.patch).toHaveBeenLastCalledWith('/shoots/42/download-payment-policy',
    { require_full_payment_before_downloads: true }, { timeout: 30_000 });
  expect(onUpdate).toHaveBeenCalledWith(policy);
  expect(mocks.refresh).toHaveBeenLastCalledWith('42');
});
