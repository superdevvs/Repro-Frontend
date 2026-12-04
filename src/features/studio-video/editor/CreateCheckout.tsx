import { useState } from 'react';
import { CreditCard, Loader2, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { VideoBillingChoice, VideoFunding, VideoPrice } from '../types';

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const CREDIT_REASON: Record<string, string> = {
  no_active_subscription: 'You don’t have a Listing Studio plan with editing credit.',
  insufficient_credits: 'Not enough editing credit left this month.',
  billing_attention: 'Your billing needs attention first. Open Listing Studio billing.',
};

type Paid = Extract<VideoPrice, { required: true }>;

/**
 * Confirms what Create video costs before anything paid starts. Credit is reserved now and only
 * used once the videos are ready; card payments open Stripe checkout.
 */
export function CreateCheckout({ price, open, busy, error, onClose, onConfirm }: {
  price: Paid | null;
  open: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (choice: VideoBillingChoice) => void;
}) {
  const [picked, setPicked] = useState<VideoFunding | null>(null);
  const funding: VideoFunding | null = picked && price?.[picked].available ? picked
    : price?.credits.available ? 'credits' : price?.card.available ? 'card' : null;
  const total = price?.pricing.totalPriceCents ?? 0;

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !busy) onClose(); }}>
      <DialogContent className="sv-checkout">
        <DialogHeader>
          <DialogTitle>Create your video</DialogTitle>
          <DialogDescription>You’re only charged once your video is ready. If it can’t be finished, the charge is released.</DialogDescription>
        </DialogHeader>
        {!price ? <p className="sv-checkout-loading" role="status"><Loader2 className="sv-spin" />Working out the price…</p> : !price.available ? (
          <p className="sv-checkout-note" role="alert">Paid video creation isn’t switched on for your account yet. Your draft is saved.</p>
        ) : (
          <>
            <table className="sv-checkout-lines">
              <tbody>
                {price.pricing.lines.map((line) => (
                  <tr key={line.label}><td>{line.label}{line.quantity > 1 ? ` × ${line.quantity}` : ''}</td><td>{money(line.cents)}</td></tr>
                ))}
                <tr className="sv-checkout-total"><td>Total</td><td>{money(total)}</td></tr>
              </tbody>
            </table>
            {price.pricing.reusedClips ? <p className="sv-checkout-note">{price.pricing.reusedClips} AI clip{price.pricing.reusedClips === 1 ? ' is' : 's are'} already made for this project and won’t be charged again.</p> : null}
            <div className="sv-checkout-options" role="radiogroup" aria-label="Pay with">
              <button type="button" role="radio" aria-checked={funding === 'credits'} disabled={!price.credits.available} onClick={() => setPicked('credits')}>
                <Wallet /><span><b>Editing credit</b><small>{price.credits.available ? `${money(price.credits.availableCents)} available this month` : CREDIT_REASON[price.credits.reason ?? ''] ?? 'Not available.'}</small></span>
              </button>
              <button type="button" role="radio" aria-checked={funding === 'card'} disabled={!price.card.available} onClick={() => setPicked('card')}>
                <CreditCard /><span><b>Card</b><small>{price.card.available ? 'Pay securely with Stripe, then creation starts.' : 'Card payment isn’t available right now.'}</small></span>
              </button>
            </div>
          </>
        )}
        {error ? <p className="sv-inline-error" role="alert">{error}</p> : null}
        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={onClose}>Not now</Button>
          <Button disabled={busy || !price?.available || !funding} onClick={() => funding && onConfirm({ funding, expectedCents: total })}>
            {busy ? <Loader2 className="sv-spin" /> : null}
            {funding === 'card' ? `Continue to payment · ${money(total)}` : `Create video · ${money(total)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
