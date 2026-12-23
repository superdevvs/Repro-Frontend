import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, Check, CirclePlay, Loader2, Sparkles, X } from 'lucide-react';
import { getImpersonatedUserId } from '@/services/api';
import { normalizeApiError } from '@/services/apiError';
import { listingStudioClient, studioCheckoutUrl } from '@/services/listingStudioClientService';
import { forgetStudioAction, studioActionKey } from '@/lib/listingStudioPurchase';
import { studioMoney } from '@/components/listing-studio/client/studioPresentation';
import type { StudioEarlyOffer } from '@/types/listingStudioClient';
import { PromptDecor } from '../dashboard/components/PromptDecor';
import { PromptFrame, type CardPosition } from './PromptFrame';
import { loadStudioOffer, dismissStudioOffer } from './studioOffer';
import './studioEarlyAccess.css';

const action = 'early-access-2026:starter';
const busySelector = '[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[aria-modal=true],[data-checkin-busy=true]';

export function StudioEarlyAccess({ accountId }: { accountId: string }) {
  const [offer, setOffer] = useState<StudioEarlyOffer | null>(null);
  const [video, setVideo] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    void loadStudioOffer(accountId, controller.signal).then(data => {
      if (controller.signal.aborted || !data || document.hidden || !document.hasFocus() ||
        document.querySelector(busySelector) ||
        document.activeElement?.matches('input,textarea,select,[contenteditable=true]')) return;
      setVideo(!data.resume);
      setOffer(data);
    });
    return () => controller.abort();
  }, [accountId]);
  if (!offer) return null;
  return <StudioCard accountId={accountId} offer={offer} video={video} setVideo={setVideo}
    finish={() => setOffer(null)} />;
}

interface StudioCardProps {
  accountId: string;
  offer: StudioEarlyOffer;
  video: boolean;
  setVideo: (show: boolean) => void;
  finish: (all?: boolean) => void;
  deck?: CardPosition;
}

export function StudioCard({ accountId, offer, video, setVideo, finish, deck }: StudioCardProps) {
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const closed = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [video]);

  const onExpire = useRef(finish);
  useEffect(() => { onExpire.current = finish; }, [finish]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!locked.current && Date.now() >= Date.parse(offer.expiresAt)) onExpire.current();
    }, 1000);
    return () => clearInterval(timer);
  }, [offer.expiresAt]);

  const { plan } = offer;
  const deadline = Date.parse(offer.expiresAt);
  const close = (all = false) => {
    if (locked.current || closed.current) return;
    if (video) {
      if (deck || all) finish(all);
      else setVideo(false);
      return;
    }
    closed.current = true;
    finish(all);
    if (Date.now() >= deadline) return;
    dismissStudioOffer(accountId, offer.dismissals);
  };

  async function subscribe() {
    if (locked.current || closed.current || getImpersonatedUserId()) return;
    if (Date.now() >= deadline) {
      finish();
      return;
    }
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await listingStudioClient.earlyCheckout(plan, studioActionKey(accountId, action));
      if (!alive.current || getImpersonatedUserId()) return;
      // A response sent before the deadline can arrive after it. Still honor completed payments.
      if (result.url && Date.now() >= deadline) finish();
      else if (result.url) window.location.assign(studioCheckoutUrl(result.url));
      else if (result.status === 'awaiting_webhook' || result.status === 'paid') {
        window.location.assign('/marketing-studio/listing?tab=new&checkout=returned');
      } else setError('Checkout is pending. Try again to check its status.');
    } catch (reason) {
      const details = normalizeApiError(reason);
      if (['checkout_failed', 'checkout_expired'].includes(details.code)) forgetStudioAction(accountId, action);
      setError(details.message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return <PromptFrame className={`client-prompt sea-modal ${video ? 'sea-video' : 'sea-plans'}`}
    deck={deck} close={close} seconds={video ? 25 : 20} locked={busy}
    paused={(video && playing) || Boolean(error)}>
    <div className="client-prompt-card">
      <button type="button" className="client-prompt-close" onClick={() => close(Boolean(deck))} disabled={busy}
        aria-label={video ? (deck ? 'Close Listing Studio' : 'Close video and see offer') : 'Close offer'}><X size={19} aria-hidden /></button>
      {video ? <>
        <header className="client-prompt-hero">
          <PromptDecor />
          <Dialog.Title ref={title} tabIndex={-1}>Listing Studio</Dialog.Title>
          <Dialog.Description>Choose a photo, apply an edit and download the result.</Dialog.Description>
        </header>
        <video controls muted playsInline preload="metadata" aria-describedby="sea-walkthrough" autoPlay={!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
          aria-label="Listing Studio photo editing walkthrough" poster="/videos/listing-studio-early-access.webp"
          src="/videos/listing-studio-early-access.mp4" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onWaiting={() => setPlaying(false)} onEnded={() => setVideo(false)} onError={() => setVideo(false)} />
        <p className="sr-only" id="sea-walkthrough">
          In the Studio tab, choose Digital twilight and upload an exterior photo. Review the price and
          confirm with editing credit. Compare the original and the twilight version, then download the
          full-resolution photo. Other examples show decluttering, virtual staging and grass enhancement.
          Get the Starter plan for {studioMoney(plan.firstMonthCents)} for your first month, then {studioMoney(plan.monthlyPriceCents)} monthly.
          Complete checkout by 11:59 PM Eastern on Dec 31, 2026. Unpaid checkouts start expiring at midnight.
        </p>
        <footer>
          <span><Sparkles size={16} aria-hidden /> Starter · First month</span>
          <button type="button" className="client-prompt-cta" onClick={() => setVideo(false)}>See 90% offer <ArrowRight size={17} aria-hidden /></button>
        </footer>
      </> : <>
        <header className="client-prompt-hero">
          <PromptDecor />
          <p className="client-prompt-label"><Sparkles size={16} aria-hidden /> Listing Studio</p>
          <Dialog.Title ref={title} tabIndex={-1}>Get 90% off your<br />first month</Dialog.Title>
          <div className="sea-price">
            <strong>{studioMoney(plan.firstMonthCents)}</strong>
            <s>{studioMoney(plan.monthlyPriceCents)}</s>
            <span>Starter</span>
          </div>
          <span className="sea-house" aria-hidden />
        </header>
        <section>
          <ul>
            <li><Check size={16} aria-hidden /><span><b>{studioMoney(plan.monthlyCreditCents)} in monthly editing credit</b> from day one. Unused credit expires each month.</span></li>
            <li><Check size={16} aria-hidden /><span>{new Intl.ListFormat('en-US').format(offer.services.map((name, index) => index ? name.toLowerCase() : name))}.</span></li>
            <li><Check size={16} aria-hidden /><span>Saved edits and full-resolution downloads.{offer.humanRevisions && ' Professional revisions cost extra.'}</span></li>
          </ul>
          <Dialog.Description>
            Renews at {studioMoney(plan.monthlyPriceCents)} per month until canceled.
            Complete checkout by 11:59 PM Eastern on Dec 31, 2026. Unpaid checkouts start expiring at midnight.
          </Dialog.Description>
          {error && <p role="alert">{error}</p>}
          <button type="button" className="client-prompt-cta" disabled={busy} onClick={() => void subscribe()}>
            {busy ? <><Loader2 size={18} className="animate-spin motion-reduce:animate-none" /> Opening Stripe…</> :
              <>{offer.resume ? 'Resume checkout' : 'Subscribe now'} · {studioMoney(plan.firstMonthCents)} <ArrowRight size={17} aria-hidden /></>}
          </button>
          <footer>
            <button type="button" className="client-prompt-link" onClick={() => setVideo(true)} disabled={busy}><CirclePlay size={17} aria-hidden /> Replay video</button>
            <button type="button" className="client-prompt-link" onClick={() => close()} disabled={busy}>Maybe later</button>
          </footer>
        </section>
      </>}
    </div>
  </PromptFrame>;
}
