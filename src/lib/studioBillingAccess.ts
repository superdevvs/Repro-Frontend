import type { StudioAccount } from '@/types/listingStudioClient';
import type { StudioManagedAccount } from '@/types/listingStudioStaff';
import type { UserData } from '@/types/auth';

type StudioIdentity = Pick<UserData, 'id' | 'role' | 'isActive'>;

/** Keep preview data separate from the client's own orders and checkout state. */
export function studioClientScope({ user, isImpersonating, originalUser }: {
  user: StudioIdentity | null;
  isImpersonating: boolean;
  originalUser: StudioIdentity | null;
}): string | null {
  if (!user?.id || user.role !== 'client' || user.isActive === false) return null;
  if (!isImpersonating) return String(user.id);
  if (!originalUser?.id || originalUser.role !== 'superadmin' || originalUser.isActive === false
    || String(originalUser.id) === String(user.id)) return null;
  return `preview:${originalUser.id}:${user.id}`;
}

/** Financial access follows the account's primary role, never a secondary-role hint. */
export function studioBillingRole(role?: string | null): string {
  const normalized = (role ?? '').trim().toLowerCase().replace(/[_\s-]/g, '');
  return ['rep', 'representative', 'salesrep'].includes(normalized) ? 'salesrep' : normalized;
}

export function canManageStudioBilling(role?: string | null): boolean {
  return ['salesrep', 'superadmin'].includes(studioBillingRole(role));
}

export function canViewStudioPricing(role?: string | null): boolean {
  return canManageStudioBilling(role) || ['admin', 'editingmanager'].includes(studioBillingRole(role));
}

export function isStudioManagedAccount(account: StudioAccount | undefined): account is StudioManagedAccount {
  const value = account as Partial<StudioManagedAccount> | undefined;
  return typeof value?.client?.id === 'string' && typeof value.client.name === 'string'
    && typeof value.client.email === 'string' && typeof value.management?.canPurchase === 'boolean';
}

export const STUDIO_FINANCIAL_QUERY_ROOTS = [
  'studio-client', 'studio-managed-client', 'studio-managed-clients', 'studio-payment-requests',
  'studio-generation-credits',
] as const;
