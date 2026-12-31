import { accountMatchesSearch } from '@/components/search/accountMatchesSearch';
import type { UserData, UserRole } from '@/types/auth';

type DirectoryAccount = UserData & {
  account_status?: string | null;
  accountStatus?: string | null;
  deleted_at?: string | null;
  locked_at?: string | null;
  active?: boolean;
};

const roles: UserRole[] = ['admin', 'superadmin', 'salesRep', 'photographer', 'editor', 'editing_manager', 'client'];

export function directoryRole(value: string | null): UserRole | 'all' {
  return roles.find(role => role === value) ?? 'all';
}

export function isActiveAccount(user: DirectoryAccount): boolean {
  if (user.deleted_at || user.locked_at) return false;
  const status = (user.account_status ?? user.accountStatus)?.trim().toLowerCase();
  if (status) return status === 'active';
  // Older directory records can predate account_status.
  return user.isActive ?? user.active ?? true;
}

type Filters = { role: UserRole | 'all'; rep: string; search: string; activeOnly: boolean };

// Both local sorting and exports work on the entire visible directory, before pagination.
export function filterDirectoryAccounts<T extends DirectoryAccount>(
  directory: T[],
  filters: Filters,
  getRep: (user: T, directory: T[]) => { name?: string } | undefined,
): T[] {
  return directory.filter(user => {
    if (filters.activeOnly && !isActiveAccount(user)) return false;
    if (filters.role !== 'all' && user.role !== filters.role) return false;
    if (!accountMatchesSearch(user, filters.search)) return false;
    if (filters.rep === 'all') return true;
    const rep = getRep(user, directory);
    return filters.rep === 'unassigned' ? !rep : rep?.name?.trim().toLowerCase() === filters.rep;
  });
}
