import { useAuth } from '@/components/auth/AuthProvider';
import { AppPreloader } from '@/app/AppPreloader';
import { canManageStudioBilling, canViewStudioPricing } from '@/lib/studioBillingAccess';
import { StudioPricingOverview } from '@/components/listing-studio/staff/StudioPricingOverview';
import { StudioManagedWorkspace } from '@/components/listing-studio/staff/StudioManagedWorkspace';

export default function ListingStudioManage({ clientId }: { clientId?: string }) {
  const { user, isAuthenticated, isLoading, isImpersonating } = useAuth();
  if (isLoading) return <AppPreloader />;
  const canManage = canManageStudioBilling(user?.role);
  if (!isAuthenticated || !user || !canViewStudioPricing(user.role) || isImpersonating || user.isActive === false || (clientId && !canManage)) {
    return <div className="space-y-3 p-6"><h1 className="text-2xl font-semibold">Client plans & credit</h1><p>Use your own authorized rep or superadmin account to manage client purchases.</p></div>;
  }
  if (clientId && !/^[1-9][0-9]*$/.test(clientId)) return <p role="alert" className="p-6">This client could not be found.</p>;

  return clientId
    ? <StudioManagedWorkspace key={user.id + ':' + clientId} actorId={String(user.id)} clientId={clientId} />
    : <StudioPricingOverview key={user.id} actorId={String(user.id)} role={user.role} />;
}
