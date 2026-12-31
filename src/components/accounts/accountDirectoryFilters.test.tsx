import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountsStatsCards } from './AccountsStatsCards';
import { directoryRole, filterDirectoryAccounts, isActiveAccount } from './accountDirectoryFilters';

vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ role: 'admin' }) }));
afterEach(cleanup);

const photo = { id: '1', role: 'photographer' as const, name: 'Pat Camera', email: 'pat@example.test' };

describe('Active only account filter', () => {
  it('keeps active photographers across all pages and respects additional filters', () => {
    const directory = [
      ...Array.from({ length: 45 }, (_, i) => ({ ...photo, id: String(i + 1), account_status: 'active' })),
      { ...photo, account_status: 'locked', isActive: true },
      { ...photo, account_status: 'active', locked_at: '2026-01-02' },
      { ...photo, account_status: 'active', role: 'client' as const },
    ];
    const filters = { role: directoryRole('photographer'), rep: 'all', search: '', activeOnly: true };
    const getRep = (account: { id: string }) => account.id === '41' ? { name: 'Alex' } : undefined;
    expect(filterDirectoryAccounts(directory, filters, getRep)).toEqual(directory.slice(0, 45));
    expect(filterDirectoryAccounts(directory, { ...filters, rep: 'alex', search: 'PAT' }, getRep)).toEqual([directory[40]]);
    expect(filterDirectoryAccounts(directory, { ...filters, search: 'nonexistent' }, getRep)).toEqual([]);
    expect(filterDirectoryAccounts(directory, { ...filters, activeOnly: false }, getRep)).toHaveLength(47);
  });

  it('uses the account status for exports and supports legacy records', () => {
    expect(isActiveAccount({ ...photo, active: false, account_status: 'active' })).toBe(true);
    expect(isActiveAccount({ ...photo, account_status: ' Active ' })).toBe(true);
    expect(isActiveAccount({ ...photo, account_status: 'locked', active: true })).toBe(false);
    expect(isActiveAccount({ ...photo, isActive: false })).toBe(false);
    expect(isActiveAccount({ ...photo, deleted_at: '2026-01-01' })).toBe(false);
    expect(isActiveAccount({ ...photo, locked_at: '2026-01-01' })).toBe(false);
    expect(isActiveAccount(photo)).toBe(true);
  });

  it('offers an accessible toggle independent of role selection', () => {
    const onActiveOnlyChange = vi.fn();
    const onRoleSelect = vi.fn();
    render(<AccountsStatsCards
      stats={{ total: 45, photographer: 45, superadmin: 0, admin: 0, salesRep: 0, editing_manager: 0, editor: 0, client: 0 }}
      selectedRole="photographer" activeOnly onActiveOnlyChange={onActiveOnlyChange} onRoleSelect={onRoleSelect}
    />);
    const toggle = screen.getByRole('switch', { name: 'Active only' });
    expect(toggle).toBeChecked();
    expect(screen.getByRole('button', { name: /Photographers/, pressed: true })).toHaveTextContent('45');
    fireEvent.click(toggle);
    expect(onActiveOnlyChange).toHaveBeenCalledWith(false);
    expect(onRoleSelect).not.toHaveBeenCalled();
  });
});
