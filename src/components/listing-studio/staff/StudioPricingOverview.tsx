import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { FileText, Layers, ReceiptText, RefreshCw, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { canManageStudioBilling, studioBillingRole } from '@/lib/studioBillingAccess';
import { listingStudioService } from '@/services/listingStudioService';
import { StudioPriceComparison } from '../pricing/StudioPriceComparison';
import { StudioClientPicker } from './StudioClientPicker';
import { StudioGenerationCredits } from './StudioGenerationCredits';
import styles from './StudioPricingOverview.module.css';

export function StudioPricingOverview({ actorId, role }: { actorId: string; role: string }) {
  const [params, setParams] = useSearchParams();
  const billingRole = studioBillingRole(role);
  const canManage = canManageStudioBilling(role);
  const canGrant = billingRole === 'superadmin' || billingRole === 'admin';
  const internalStaff = canGrant || billingRole === 'editingmanager';
  const requestedTab = params.get('tab');
  const tab = requestedTab === 'credits' && canGrant ? 'credits' : requestedTab === 'clients' && canManage ? 'clients' : 'pricing';
  const changeTab = (value: string) => setParams(current => {
    const next = new URLSearchParams(current);
    next.set('tab', value);
    return next;
  });
  const legacyHref = (value: 'requests' | 'subscriptions') => {
    const next = new URLSearchParams(params);
    next.set('listingStudio', '1');
    next.set('listingStudioTab', value);
    return '?' + next.toString();
  };
  const catalog = useQuery({ queryKey: ['listing-studio-catalog', actorId, billingRole], queryFn: listingStudioService.catalog, staleTime: 60000 });
  const pricing = catalog.data?.billing;

  return <div className={styles.standalone}>
    <header className={styles.header}>
      <h1>Plans &amp; accounts</h1>
      <div className={styles.actions}>
        <Button asChild variant="outline" className={styles.action}>
          <Link to={legacyHref('requests')}><FileText aria-hidden="true" />Requests</Link>
        </Button>
        {internalStaff && (
          <Button asChild variant="outline" className={styles.action}>
            <Link to={legacyHref('subscriptions')}><ReceiptText aria-hidden="true" />Subscriptions</Link>
          </Button>
        )}
        {canManage && (
          <Button className={styles.choose} onClick={() => changeTab('clients')}>
            <Users aria-hidden="true" />Choose a client
          </Button>
        )}
      </div>
    </header>
    <Tabs value={tab} onValueChange={changeTab}>
      <div className={styles.navigation}>
        <TabsList aria-label="Listing Studio management" className={styles.tabs}>
          <TabsTrigger value="pricing"><Layers aria-hidden="true" />Plans &amp; pricing</TabsTrigger>
          {canManage && <TabsTrigger value="clients"><Users aria-hidden="true" />Client accounts</TabsTrigger>}
          {canGrant && <TabsTrigger value="credits"><Sparkles aria-hidden="true" />Generation credits</TabsTrigger>}
        </TabsList>
        {internalStaff && (
          <div className={styles.note}>
            <span><ShieldCheck aria-hidden="true" />Staff editing doesn’t use client credits.</span>
          </div>
        )}
      </div>
      <TabsContent value="pricing">
        {catalog.isPending ? (
          <div role="status" aria-label="Loading Studio pricing" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map(item => <Skeleton key={item} className="h-72 rounded-2xl" />)}
          </div>
        ) : !pricing ? (
          <div role="alert" className="space-y-3 rounded-2xl border bg-card p-6">
            <h2 className="text-base font-semibold">Pricing is temporarily unavailable</h2>
            <p className="text-sm text-muted-foreground">Refresh to load the current client plans and photo prices.</p>
            <Button variant="outline" onClick={() => void catalog.refetch()}>
              <RefreshCw aria-hidden="true" />Try again
            </Button>
          </div>
        ) : (
          <StudioPriceComparison catalog={pricing} staff />
        )}
      </TabsContent>
      {canManage && (
        <TabsContent value="clients">
          <StudioClientPicker actorId={actorId} embedded />
        </TabsContent>
      )}
      {canGrant && (
        <TabsContent value="credits">
          <StudioGenerationCredits key={actorId + ':' + billingRole} actorId={actorId} repsOnly={billingRole === 'admin'} />
        </TabsContent>
      )}
    </Tabs>
  </div>;
}
