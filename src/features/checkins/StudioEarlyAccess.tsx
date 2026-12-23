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
import './studioEarlyAccess.css';

const action = 'early-access-2026:starter';
const busySelector = '[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[aria-modal=true],[data-checkin-busy=true]';
const dismissKey = (id: string) => `repro:listing-studio:early-2026:dismissed:${id}`;

// Persist before sending. The server compares the expected count, so a lost
// response or a concurrent dismissal in another tab cannot double-count.
function recordDismissal(accountId: string, expected: number) {
  const key = dismissKey(accountId) + ':pending';
  try { localStorage.setItem(key, String(expected)); } catch { /* Try the server directly. */ }
  void listingStudioClient.dismissEarlyOffer(expected).then(() => {
    if (localStorage.getItem(key) === String(expected)) localStorage.removeItem(key);
  }).catch(() => { /* Retry on the next eligible visit. */ });
}

export function StudioEarlyAccess({ accountId }: { accountId: string }) {
  const [offer, setOffer] = useState<StudioEarlyOffer | null>(null);
  const [video, setVideo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const closed = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    if (getImpersonatedUserId()) return;
    try {
      const pending = localStorage.getItem(dismissKey(accountId) + ':pending');
      if (pending !== null && /^[012]$/.test(pending)) {
        recordDismissal(accountId, Number(pending));
        return;
      }
      if (Number(localStorage.getItem(dismissKey(accountId))) > Date.now()) return;
    } catch { /* Server-side suppression still applies. */ }
    void listingStudioClient.earlyOffer(controller.signal).then(data => {
      if (controller.signal.aborted || !data || getImpersonatedUserId() || document.hidden ||
        !document.hasFocus() || document.querySelector(busySelector) ||
        document.activeElement?.matches('input,textarea,select,[contenteditable=true]') ||
        data.plan.code !== 'starter' || data.dismissals >= 3 || !(Date.parse(data.expiresAt) > Date.now())) return;
      setVideo(!data.resume);
      setOffer(data);
    }).catch(() => { /* The dashboard remains usable if the optional offer cannot load. */ });
    return () => {
      controller.abort();
      alive.current = false;
    };
  }, [accountId]);

  useEffect(() => {
    if (!offer) return;
    title.current?.focus();
    const timer = window.setInterval(() => {
      if (!locked.current && Date.now() >= Date.parse(offer.expiresAt)) setOffer(null);
    }, 1000);
    return () => clearInterval(timer);
  }, [offer, video]);

  if (!offer) return null;
  const { plan } = offer;
  const deadline = Date.parse(offer.expiresAt);
  const close = () => {
    if (locked.current || closed.current) return;
    if (video) { setVideo(false); return; }
    closed.current = true;
    setOffer(null);
    try {
      localStorage.setItem(dismissKey(accountId), String(Date.now() + 86_400_000));
    } catch { /* Suppression is also recorded on the account. */ }
    if (!getImpersonatedUserId()) recordDismissal(accountId, offer.dismissals);
  };

  async function subscribe() {
    if (locked.current || closed.current || getImpersonatedUserId()) return;
    if (Date.now() >= deadline) {
      setOffer(null);
      return;
    }
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await listingStudioClient.earlyCheckout(plan, studioActionKey(accountId, action));
      if (!alive.current || getImpersonatedUserId()) return;
      // A response sent before the deadline can arrive after it. Still honor completed payments.
      if (result.url && Date.now() >= deadline) setOffer(null);
      else if (result.url) window.location.assign(studioCheckoutUrl(result.url));
      else if (result.status === 'awaiting_webhook' || result.status === 'paid') {
        window.location.assign('/listing-studio?tab=new&checkout=returned');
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

  return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="client-prompt-scrim" />
      <Dialog.Content className={`client-prompt sea-modal ${video ? 'sea-video' : 'sea-plans'}`}
        onOpenAutoFocus={event => { event.preventDefault(); title.current?.focus(); }}>
        <div className="client-prompt-card">
          <button type="button" className="client-prompt-close" onClick={close} disabled={busy}
            aria-label={video ? 'Close video and see offer' : 'Close offer'}><X size={19} aria-hidden /></button>
          {video ? <>
            <header className="client-prompt-hero">
              <PromptDecor />
              <Dialog.Title ref={title} tabIndex={-1}>Listing Studio</Dialog.Title>
              <Dialog.Description>Choose a photo, apply an edit and download the result.</Dialog.Description>
            </header>
            <video controls muted playsInline preload="metadata" aria-describedby="sea-walkthrough" autoPlay={!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
              aria-label="Listing Studio photo editing walkthrough" poster="/videos/listing-studio-early-access.webp"
              src="/videos/listing-studio-early-access.mp4" onEnded={() => setVideo(false)} onError={() => setVideo(false)} />
            <p className="sr-only" id="sea-walkthrough">
              In the Studio tab, choose Digital twilight and upload an exterior photo. Review the price and
              confirm with editing credit. Compare the original and the twilight version, then download the
              full-resolution photo. Other examples show decluttering, virtual staging and grass enhancement.
              Get the Starter plan for {studioMoney(plan.firstMonthCents)} for your first month, then {studioMoney(plan.monthlyPriceCents)} monthly.
              Complete checkout by 11:59 PM Eastern on Dec 31, 2026. Unpaid checkouts start expiring at midnight.
            </p>
            <footer>
              <span><Sparkles size={16} aria-hidden /> Starter · First month</span>
              <button type="button" className="client-prompt-cta" onClick={close}>See 90% offer <ArrowRight size={17} aria-hidden /></button>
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
                <button type="button" className="client-prompt-link" onClick={close} disabled={busy}>Maybe later</button>
              </footer>
            </section>
          </>}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
