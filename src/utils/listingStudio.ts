import { listingStudioManageHref, LISTING_STUDIO_CLIENT_PATH, LISTING_STUDIO_WEBSITE_URL } from '@/config/listingStudio';
import { canManageStudioBilling, canViewStudioPricing, studioBillingRole } from '@/lib/studioBillingAccess';

export const LISTING_STUDIO_QUERY = 'listingStudio';

export const listingStudioRole = (role?: string, secondaryRoles?: string[]): string | undefined => {
  const roles = [role, ...(secondaryRoles ?? [])].map(item => {
    const normalized = (item ?? '').toLowerCase().replace(/[_-]/g, '');
    return normalized === 'rep' ? 'salesrep' : normalized;
  });
  return ['superadmin', 'admin', 'editingmanager', 'salesrep', 'client'].find(item => item === 'editingmanager' ? studioBillingRole(role) === item : roles.includes(item));
};

export const canUseListingStudio = (role?: string, secondaryRoles?: string[]): boolean =>
  canManageStudioBilling(role) || Boolean(listingStudioRole(role, secondaryRoles));

export const isMarketingStaff = (role?: string | null) =>
  ['admin', 'superadmin', 'editingmanager'].includes(studioBillingRole(role));

export const isMarketingRep = (role?: string | null) => studioBillingRole(role) === 'salesrep';

export const canOpenMarketing = (role?: string, impersonating = false, active = true) =>
  !impersonating && active !== false && (role === 'client' || isMarketingStaff(role) || isMarketingRep(role));

export const canUseListingStudioDashboard = (role?: string, secondaryRoles?: string[]): boolean =>
  ['salesrep', 'admin', 'superadmin', 'editingmanager'].includes(listingStudioRole(role, secondaryRoles) ?? '');

export const canReviewListingStudio = (role?: string, secondaryRoles?: string[]): boolean =>
  ['admin', 'superadmin'].includes(listingStudioRole(role, secondaryRoles) ?? '');

export const listingStudioIsExternal = (role?: string, secondaryRoles?: string[]): boolean =>
  listingStudioRole(role, secondaryRoles) === 'client' && role?.toLowerCase() !== 'client';

export const canUseListingStudioRevisions = (role?: string, secondaryRoles?: string[]): boolean =>
  [role, ...(secondaryRoles ?? [])].some(value => ['admin', 'superadmin', 'editingmanager', 'editor'].includes((value ?? '').toLowerCase().replace(/[_-]/g, '')));

export const listingStudioHref = (location: { pathname: string; search: string; hash: string }, role?: string, secondaryRoles?: string[]): string => {
  if (studioBillingRole(role) === 'client') return LISTING_STUDIO_CLIENT_PATH;
  if (canViewStudioPricing(role)) return listingStudioManageHref();
  if (listingStudioRole(role, secondaryRoles) === 'client') return listingStudioIsExternal(role, secondaryRoles) ? LISTING_STUDIO_WEBSITE_URL : LISTING_STUDIO_CLIENT_PATH;
  const params = new URLSearchParams(location.search);
  params.set(LISTING_STUDIO_QUERY, '1');
  return `${location.pathname}?${params.toString()}${location.hash}`;
};

// The Studio routes check the full client preview identity before rendering.
export function marketingDestination(
  location: { pathname: string; search: string; hash: string },
  role: string | undefined, secondary: string[] | undefined, impersonating: boolean,
  active?: boolean, originalRole?: string,
) {
  if (active === false) return;
  if (impersonating) return role === 'client' && originalRole === 'superadmin' ? '/marketing-studio' : undefined;
  if (canOpenMarketing(role)) return '/marketing-studio';
  if (canUseListingStudio(role, secondary)) return listingStudioHref(location, role, secondary);
}
