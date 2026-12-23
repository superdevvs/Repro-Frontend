import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Coins, Loader2, Sparkles, Star } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { listingStudioClient } from '@/services/listingStudioClientService';
import { LISTING_STUDIO_CLIENT_PATH } from '@/config/listingStudio';
import { editLabels } from '@/services/lightboxAiEdits';
import type { StudioAccount, StudioCatalog, StudioOrder, StudioService } from '@/types/listingStudioClient';
import { studioMoney } from '@/components/listing-studio/client/studioPresentation';
import { normalizeApiError } from '@/services/apiError';
import type { LimitRequest } from './useGenerationLimit';
import { StudioLimitOrder } from './StudioLimitOrder';
import './generationLimit.css';

const studioServices: Partial<Record<LimitRequest['feature'], StudioService>> = {
  'virtual-staging': 'staging', 'green-grass': 'grass', twilight: 'twilight', declutter: 'decluttering', holiday: 'holiday',
};

export default function GenerationLimitDialog({ request, accountId, onClose }: { request: LimitRequest; accountId: string; onClose: () => void }) {
  const [data, setData] = useState<{ account: StudioAccount; catalog: StudioCatalog }>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [order, setOrder] = useState<StudioOrder>();
  const [index, setIndex] = useState(0);
  const opener = useRef(document.activeElement);
  const openedPlans = useRef(false);
  useEffect(() => {
    const onReturn = () => { if (openedPlans.current && !document.hidden) onClose(); };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => { window.removeEventListener('focus', onReturn); document.removeEventListener('visibilitychange', onReturn); };
  }, [onClose]);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    void Promise.all([listingStudioClient.account(controller.signal), listingStudioClient.catalog()]).then(([account, catalog]) => {
      if (!controller.signal.aborted) setData({ account, catalog });
    }).catch(cause => { if (!controller.signal.aborted) setError(normalizeApiError(cause).message); });
    return () => controller.abort();
  }, [attempt]);
  const service = data?.catalog.services.find(item => item.id === studioServices[request.feature] && item.aiAvailable);
  const standardStudioStyle = (request.feature === 'green-grass' || request.feature === 'twilight') && Boolean(request.settings?.style);
  const sources = request.sources ?? [];
  const source = sources[index];
  const canPayByCard = data?.catalog.checkoutAvailable && data.account.capabilities.canPayByCard;
  const canUseCredit = service && data?.account.capabilities.canUseCredits && data.account.credits.availableCents >= service.aiCreditCents;
  const canOrder = service && source && data?.account.capabilities.canCreateOrder &&
    (canPayByCard || canUseCredit);
  const canSubscribe = data?.catalog.checkoutAvailable && data.account.capabilities.canSubscribe && data.catalog.plans.some(plan => ['pro', 'studio'].includes(plan.code));
  const left = request.remaining ?? 0;
  const feature = request.feature === 'photo-enhance' ? 'Photo enhancement'
    : request.feature === 'video-enhance' ? 'Video enhancement' : editLabels[request.feature];
  const description = left > 0 && request.needed ? `This selection needs ${request.needed} ${feature.toLowerCase()} generations. You have ${left} left.` : `You've used your free ${feature.toLowerCase()} generations.`;
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className={'generation-limit' + (ordering && !order ? ' generation-limit-order' : '')}
      data-order-busy={busy || undefined} onKeyDown={event => event.stopPropagation()}
      onEscapeKeyDown={event => { event.stopPropagation(); if (busy) event.preventDefault(); }}
      onPointerDownOutside={event => { if (busy) event.preventDefault(); }}
      onCloseAutoFocus={event => { if (opener.current instanceof HTMLElement && opener.current.isConnected) { event.preventDefault(); opener.current.focus({ preventScroll: true }); } }}>
      <div className="generation-limit-header">
        <span className="generation-limit-icon"><Sparkles aria-hidden /></span>
        <DialogTitle>{order ? 'Your Studio order is saved' : ordering ? 'Review your Studio edit' : 'Keep editing your photos'}</DialogTitle>
        <DialogDescription>{order ? 'Follow your edit and payment details in Listing Studio.' : ordering ? source?.name : description}</DialogDescription>
      </div>
      {order ? <a className="generation-limit-choice" href={LISTING_STUDIO_CLIENT_PATH + '?tab=photos&order=' + encodeURIComponent(order.id)} target="_blank" rel="noopener noreferrer"><strong>{order.actions.canCheckout ? 'Open order to pay' : 'View Studio order'}</strong><ArrowRight aria-hidden /></a>
        : ordering && data && source && service ? <StudioLimitOrder source={source} service={service.id} accountId={accountId} account={data.account} catalog={data.catalog} settings={request.settings} onBack={() => setOrdering(false)} onBusyChange={setBusy} onCreated={created => { setBusy(false); setOrder(created); }} />
        : <div className="generation-limit-choices">
          {!data && !error && <p role="status"><Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden />Checking your options…</p>}
          {error && <p role="alert">{error} <button type="button" onClick={() => setAttempt(n => n + 1)}>Try again</button></p>}
          {canOrder && <>{sources.length > 1 && <label>Photo for this Studio order<select value={index} onChange={event => setIndex(Number(event.target.value))}>{sources.map((photo, i) => <option key={photo.fileId} value={i}>{photo.name}</option>)}</select></label>}
            <button type="button" className="generation-limit-choice" onClick={() => setOrdering(true)}><Coins aria-hidden /><span><strong>{standardStudioStyle ? 'Order standard edit' : 'Get this edit'}</strong><small>{studioMoney(service.aiPriceCents)} per photo in Listing Studio. {canUseCredit ? canPayByCard ? 'Use Studio credit or pay by card.' : 'Use available Studio credit.' : 'Pay once by card.'}</small></span><ArrowRight aria-hidden /></button></>}
          {canSubscribe && <a className="generation-limit-choice generation-limit-plan" href={LISTING_STUDIO_CLIENT_PATH + '?tab=billing&source=lightbox'} onClick={() => { openedPlans.current = true; }} target="_blank" rel="noopener noreferrer"><Star aria-hidden /><span><strong>View plans</strong><small>Pro and Studio include more lightbox generations.</small></span><ArrowRight aria-hidden /></a>}
          {data && !canOrder && !canSubscribe && <p role="status">{data.account.notice || 'No purchase options are available for your account right now.'}</p>}
        </div>}
    </DialogContent>
  </Dialog>;
}
