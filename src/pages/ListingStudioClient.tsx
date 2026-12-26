import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Eye, Loader2, History, Images, House, Wallet } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StudioNewEdit, type StudioRevisionSource } from '@/components/listing-studio/client/StudioNewEdit';
import { StudioBilling } from '@/components/listing-studio/client/StudioBilling';
import { StudioPhotos } from '@/components/listing-studio/client/StudioPhotos';
import { StudioClientHome } from '@/components/listing-studio/client/StudioClientHome';
import { forgetStudioAction, readStudioPurchase, studioActionKey } from '@/lib/listingStudioPurchase';
import { normalizeApiError } from '@/services/apiError';
import { listingStudioClient, studioCheckoutUrl } from '@/services/listingStudioClientService';
import type { StudioOrder, StudioService } from '@/types/listingStudioClient';
import { useStudioAccount } from '@/hooks/useStudioAccount';
import { studioClientScope } from '@/lib/studioBillingAccess';
import { DashboardReturn, StudioSwitcher } from '@/features/marketing-studio/StudioSwitcher';
import type { StudioMediaItem } from '@/features/marketing-studio/media';
import { ListingGallery } from '@/features/marketing-studio/ListingGallery';
import { useVideoBeta } from '@/features/studio-video/VideoBeta';
import studioStyles from '@/features/marketing-studio/StudioSwitcher.module.css';
import '@/components/listing-studio/client/studioClient.css';

const tabs = ['photos', 'new', 'billing'];
const orderIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ListingStudioClient() {
  const auth = useAuth();
  const scope = studioClientScope(auth);
  if (auth.isLoading) return <p role="status" className="p-6 text-sm">Loading your account…</p>;
  if (!auth.isAuthenticated || !scope) return <div className="space-y-3 p-6"><h1 className="text-2xl font-semibold">Listing Studio</h1><p className="text-sm text-muted-foreground">Use your own client account to manage paid photo edits and billing.</p></div>;
  return <ClientWorkspace key={scope} accountId={scope} readOnly={auth.isImpersonating} />;
}

function ClientWorkspace({ accountId, readOnly }: { accountId: string; readOnly: boolean }) {
  const queryClient = useQueryClient(); const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const tab = params.get('tab');
  const activeTab = tab && tabs.includes(tab) ? tab
    : !readOnly && (tab === 'listing' || (!tab && params.has('listing'))) ? 'listing' : 'new';
  const rawOrderId = params.get('order'); const selectedOrderId = rawOrderId && orderIdPattern.test(rawOrderId) ? rawOrderId : null;
  const [revision, setRevision] = useState<StudioRevisionSource | null>(null);
  const [file, setFile] = useState<File | null>(null); const [service, setService] = useState<StudioService>('staging');
  const [recovering, setRecovering] = useState(() => !readOnly && Boolean(readStudioPurchase(accountId)));
  const { locked: videoLocked } = useVideoBeta();
  const [pausedVideoOrder, setPausedVideoOrder] = useState<string | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false); const [error, setError] = useState(''); const [paymentNotice, setPaymentNotice] = useState(''); const checkoutLock = useRef(false);
  const account = useStudioAccount();
  const returnedFromOffer = activeTab === 'new' && params.get('checkout') === 'returned';
  useEffect(() => {
    if (!returnedFromOffer) return;
    if (account.data?.subscription?.status === 'active') {
      forgetStudioAction(accountId, 'early-access-2026:starter');
      setParams(current => {
        const next = new URLSearchParams(current);
        next.delete('checkout');
        return next;
      }, { replace: true });
      return;
    }
    // A redirect isn't proof of payment. Refresh until the webhook updates the account.
    let remaining = 6;
    const timer = window.setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: ['studio-client', accountId, 'account'] });
      if (--remaining === 0) clearInterval(timer);
    }, 4000);
    return () => clearInterval(timer);
  }, [returnedFromOffer, accountId, account.data?.subscription?.status, queryClient, setParams]);
  const catalog = useQuery({ queryKey: ['studio-client', accountId, 'catalog'], queryFn: listingStudioClient.catalog, staleTime: 60000 });
  useEffect(() => {
    if (!readOnly && account.data?.subscription && ['active', 'trialing'].includes(account.data.subscription.status)) {
      try { forgetStudioAction(accountId, `subscription:${account.data.subscription.planCode}`); } catch { /* This cleanup does not affect a paid subscription. */ }
    }
  }, [accountId, account.data?.subscription, readOnly]);
  const changeTab = (tab: string, orderId?: string) => {
    setParams(current => { const next = new URLSearchParams(current); next.set('tab', tab); next.delete('edit'); if (orderId) next.set('order', orderId); else next.delete('order'); return next; });
  };
  useEffect(() => { const editing = activeTab === 'new' && Boolean(file) && !revision; if ((params.get('edit') === '1') !== editing) setParams(current => { const next = new URLSearchParams(current); if (editing) next.set('edit', '1'); else next.delete('edit'); return next; }, { replace: true }); }, [activeTab, file, revision, params, setParams]);
  const openListing = (photo: StudioMediaItem, preset: StudioService) => {
    if (readOnly || !photo.fileId || !photo.listingId) return;
    const tool = { staging: 'virtual-staging', grass: 'green-grass', decluttering: 'declutter', twilight: 'twilight', holiday: 'holiday' }[preset];
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set('tab', 'listing'); next.set('listing', photo.listingId!); next.set('file', String(photo.fileId)); next.set('preset', tool);
      next.delete('output'); next.delete('order'); next.delete('edit');
      return next;
    });
  };
  const beginRevision = (source: StudioRevisionSource) => { setRevision(source); changeTab('new'); };
  const checkout = async (order: StudioOrder) => {
    if (readOnly || checkoutLock.current) return;
    setError(''); setPaymentNotice('');
    // A recovered request can be a video even when the current form defaults to a photo.
    if (videoLocked && order.service === 'holiday' && (order.item.options?.video || order.item.options?.santa)) {
      setPausedVideoOrder(order.id);
      return;
    }
    checkoutLock.current = true; setCheckoutBusy(true);
    try {
      const result = await listingStudioClient.checkout(order.id, studioActionKey(accountId, `checkout:${order.id}`));
      if (result.url) window.location.assign(studioCheckoutUrl(result.url));
      else {
        if (result.status === 'awaiting_webhook' || result.nextAction?.type === 'await_payment') setPaymentNotice('Your existing order is saved. Payment and editing updates will appear here; you do not need to create another order.');
        await queryClient.invalidateQueries({ queryKey: ['studio-client', accountId] });
      }
    } catch (failure) {
      const details = normalizeApiError(failure);
      const data = (failure as { response?: { data?: { data?: { retryWithNewKey?: boolean }; retryWithNewKey?: boolean } } }).response?.data;
      if (['checkout_expired', 'checkout_failed'].includes(details.code) && (data?.retryWithNewKey || data?.data?.retryWithNewKey)) forgetStudioAction(accountId, `checkout:${order.id}`);
      setError(details.message);
    } finally { checkoutLock.current = false; setCheckoutBusy(false); }
  };
  const created = (order: StudioOrder) => {
    setRevision(null); setFile(null); setRecovering(false); changeTab('photos', order.id);
    void queryClient.invalidateQueries({ queryKey: ['studio-client', accountId] });
    if (order.actions.canCheckout && order.funding.method === 'card') void checkout(order);
  };
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['studio-client', accountId] }); };

  const canvas = (activeTab === 'photos' && Boolean(selectedOrderId)) || (activeTab === 'new' && Boolean(file) && !revision);
  const newEdit = () => { setRevision(null); setFile(null); changeTab('new'); };
  const landing = !readOnly && !file && !revision && !recovering && !returnedFromOffer &&
    !params.has('listing') && !params.has('preset') && (!tab || tab === 'listing');
  const upload = (photo: File, preset: StudioService) => {
    setService(preset);
    setFile(photo);
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set('tab', 'new'); next.set('edit', '1'); next.delete('order');
      return next;
    });
  };
  const pageRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // The dashboard keeps the same scroll container across tab query changes.
    const main = pageRef.current?.closest('main');
    if (main && !canvas) main.scrollTop = 0;
  }, [activeTab, canvas, landing]);

  return <div ref={pageRef} className={canvas ? 'studio-client-page flex h-full min-h-0 flex-1 flex-col' : [studioStyles.page, landing ? '' : studioStyles.inset, 'studio-client-page flex min-w-0 flex-auto flex-col'].join(' ')}>
    {!canvas && !readOnly && <StudioSwitcher compact={landing} />}
    {readOnly && <DashboardReturn/>}
    {readOnly && <div className="flex shrink-0 items-center gap-2 rounded-xl border bg-muted/40 px-3 py-2 text-xs leading-5 text-muted-foreground sm:text-sm">
      <Eye aria-hidden="true" className="h-4 w-4 shrink-0" />
      <p><strong className="font-medium text-foreground">Read-only preview.</strong> Editing, downloads and billing changes are disabled.</p>
    </div>}
    {(account.isPending || catalog.isPending) && <p role="status" className="flex items-center gap-2 py-12 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />Loading your studio…</p>}
    {(account.isError || catalog.isError) && <div role="alert" className="space-y-3 rounded-2xl border border-destructive/30 p-5"><p className="text-sm">Your studio could not be loaded. Your photos and credit are saved.</p><Button variant="outline" onClick={refresh}>Try again</Button></div>}
    {account.data && catalog.data && <>
      {returnedFromOffer && !account.data.subscription && <p role="status" className="rounded-xl bg-muted/50 p-4 text-sm">Checking your subscription. Your editing credit will appear when Stripe confirms payment.</p>}
      {account.data.notice && <p role="status" className="rounded-xl border bg-muted/50 p-4 text-sm leading-6">{account.data.notice}</p>}
      {error && <p role="alert" className="rounded-xl border border-destructive/30 p-4 text-sm text-destructive">{error}</p>}
      {paymentNotice && <p role="status" className="rounded-xl border bg-muted/50 p-4 text-sm">{paymentNotice}</p>}
      {videoLocked && pausedVideoOrder && selectedOrderId === pausedVideoOrder && activeTab === 'photos' && (
        <p role="status" className="rounded-xl border bg-muted/50 p-4 text-sm">Your video order is saved. Return on January 1 to check out. We haven’t started a new payment.</p>
      )}
      {landing ? <ListingGallery scope={accountId} client={{
        catalog: catalog.data, credits: account.data.generationCredits?.sharedRemaining, upload,
      }} /> : <Tabs value={activeTab} onValueChange={tab => changeTab(tab)} className={canvas ? 'flex min-h-0 flex-1 flex-col' : 'studio-client-tabs flex flex-auto flex-col'}>
        {!canvas && (
          <TabsList aria-label="Listing Studio" className="studio-client-dock">
            <TabsTrigger value="new"><House />Studio home</TabsTrigger>
            {!readOnly && <TabsTrigger value="listing"><Images />Photo ideas</TabsTrigger>}
            <TabsTrigger value="photos"><History />My edits</TabsTrigger>
            <TabsTrigger value="billing"><Wallet />Credits &amp; plans</TabsTrigger>
          </TabsList>
        )}
        {!readOnly && <TabsContent value="listing" className="m-0"><ListingGallery scope={accountId} /></TabsContent>}
        <TabsContent value="photos" className={canvas ? 'm-0 flex min-h-0 flex-1 flex-col' : 'm-0'}><StudioPhotos readOnly={readOnly} accountId={accountId} catalog={catalog.data} selectedOrderId={selectedOrderId} onSelectOrder={id => changeTab('photos', id)} onBack={() => changeTab('photos')} onRevision={beginRevision} onNewEdit={newEdit} onCheckout={order => void checkout(order)} checkoutBusy={checkoutBusy} /></TabsContent>
        <TabsContent value="new" className={canvas ? 'm-0 flex min-h-0 flex-1 flex-col' : 'm-0'}>{!readOnly && (file || revision || recovering) ? <StudioNewEdit key={revision ? `${revision.source.kind}:${revision.source.id}` : file ? `${file.name}:${file.lastModified}` : 'recover'} accountId={accountId} account={account.data} catalog={catalog.data} revision={revision} presentation={canvas ? 'canvas' : 'default'} initialFile={file ?? undefined} initialService={service} onBack={() => { setFile(null); changeTab('photos'); }} onCancelRevision={newEdit} onCreated={created} /> : <StudioClientHome onListing={openListing} generations={account.data.generationCredits?.sharedRemaining} readOnly={readOnly} accountId={accountId} catalog={catalog.data} name={user?.name?.split(' ')[0] || 'there'} onFile={upload} onHistory={() => changeTab('photos')} onOrder={id => changeTab('photos', id)} />}</TabsContent>
        <TabsContent value="billing" className="m-0"><StudioBilling readOnly={readOnly} onNewEdit={newEdit} accountId={accountId} account={account.data} catalog={catalog.data} lightbox={params.get('source') === 'lightbox'} initialPlanCode={params.get('plan')} onPlanConsumed={() => setParams(current => { const next = new URLSearchParams(current); next.delete('plan'); return next; }, { replace: true })} /></TabsContent>
      </Tabs>}
    </>}
  </div>;
}
