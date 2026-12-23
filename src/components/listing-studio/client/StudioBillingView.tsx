import type { UseQueryResult } from '@tanstack/react-query';
import { ArrowUpRight, CreditCard, ImagePlus, Layers, Sparkles, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { StudioAccount, StudioCatalog, StudioPlan, StudioTransactionsPage } from '@/types/listingStudioClient';
import { StudioPriceComparison } from '../pricing/StudioPriceComparison';
import { StudioPendingBilling } from './StudioPendingBilling';
import { StudioCreditActivity } from './StudioCreditActivity';
import { studioDate, studioGenerationLabel, studioMoney } from './studioPresentation';
import './StudioBillingView.css';

function BalanceStrip({ account, currentPlan, readOnly }: {
  account: StudioAccount; currentPlan?: StudioPlan; readOnly: boolean;
}) {
  const { subscription, credits } = account;
  const remaining = account.generationCredits?.sharedRemaining;
  const ratio = credits.earnedCents > 0 ? Math.max(0, Math.min(100, credits.availableCents / credits.earnedCents * 100)) : 0;
  return <div className="ls-balances" data-generations={remaining !== undefined}>
    <section aria-label="Current editing plan">
      <h2><Layers aria-hidden size={17} />Current plan</h2>
      {subscription ? <>
        <div className="ls-amount">
          <strong>{currentPlan?.name ?? subscription.planCode}</strong>
          <span className="ls-status" data-active={subscription.status === 'active' && !subscription.cancelAtPeriodEnd}>
            {subscription.cancelAtPeriodEnd ? 'Ending' : subscription.status.replaceAll('_', ' ')}
          </span>
        </div>
        <p>{currentPlan && <b>{studioMoney(currentPlan.monthlyPriceCents)} / month</b>}
          {subscription.periodEnd && <>{currentPlan && ' · '}{subscription.cancelAtPeriodEnd ? 'Ends' : 'Period ends'} {studioDate(subscription.periodEnd)}</>}
        </p>
      </> : <>
        <div className="ls-amount"><strong>Pay per photo</strong></div>
        <p>No active subscription</p>
      </>}
    </section>
    <section aria-label="Editing credit">
      <h2><Wallet size={17} aria-hidden />Available editing credit</h2>
      <div className="ls-amount">
        <strong>{studioMoney(credits.availableCents)}</strong>
        {credits.earnedCents > 0 && <>
          <span>of {studioMoney(credits.earnedCents)}</span>
          <div aria-hidden className="ls-meter"><div style={{ width: ratio + '%' }} /></div>
        </>}
      </div>
      <p>{credits.earnedCents || credits.reservedCents || credits.usedCents ? <>
        <b>{studioMoney(credits.usedCents)} used</b> · {studioMoney(credits.reservedCents)} reserved
        {credits.expiresAt && <> · Expires {studioDate(credits.expiresAt)}</>}
      </> : 'Monthly plans include editing credit.'}</p>
    </section>
    {remaining !== undefined && <section aria-label="Generation credits">
      <h2><Sparkles size={17} aria-hidden />AI generation credits</h2>
      <div className="ls-amount">
        <strong className="ls-generations">{studioGenerationLabel(remaining)}</strong>
        {!readOnly && <Link to="/shoot-history">View shoots<ArrowUpRight size={15} aria-hidden /></Link>}
      </div>
      <p>Use <b>AI edits</b> on delivered photos<span> after the included previews</span>.</p>
    </section>}
  </div>;
}

export function StudioBillingView({ account, catalog, readOnly, selectedPlan, setSelectedPlan, busy, error, notice, navigateBilling, history, page, setPage, onNewEdit, currentPlan }: {
  account: StudioAccount; catalog: StudioCatalog; readOnly: boolean; selectedPlan: StudioPlan | null; setSelectedPlan: (value: StudioPlan | null) => void;
  busy: boolean; error: string; notice: string; navigateBilling: (plan?: StudioPlan) => void;
  history: UseQueryResult<StudioTransactionsPage>; page: number; setPage: (page: number) => void; onNewEdit?: () => void; currentPlan?: StudioPlan;
}) {
  const manage = !readOnly && account.capabilities.canManageBilling ? () => navigateBilling() : undefined;
  return <div className="ls-billing">
    <div className="ls-account-top">
    <header className="ls-account-header">
      <h1><span aria-hidden />Credits and plans</h1>
      {!readOnly && <div>
        {manage && <Button className="ls-manage" variant="outline" disabled={busy} onClick={manage}>
          <CreditCard aria-hidden />{busy ? 'Opening…' : 'Manage billing'}<ArrowUpRight aria-hidden />
        </Button>}
        {onNewEdit && <Button className="ls-start" onClick={onNewEdit}><ImagePlus aria-hidden />Start an edit</Button>}
      </div>}
    </header>
    <BalanceStrip account={account} currentPlan={currentPlan} readOnly={readOnly} />
    </div>
    {!readOnly && <StudioPendingBilling account={account} />}
    {error && !selectedPlan && <p role="alert" className="rounded-xl border border-destructive/30 p-4 text-sm text-destructive">{error}</p>}
    {notice && <p role="status" className="rounded-xl border bg-muted/50 p-4 text-sm">{notice}</p>}
    <StudioPriceComparison catalog={catalog} currentCode={account.subscription?.planCode} busy={busy}
      onChoose={!readOnly && account.capabilities.canSubscribe ? setSelectedPlan : undefined}
      onManage={manage} readOnly={readOnly} />
    <StudioCreditActivity history={history} page={page} setPage={setPage} />
    <Dialog open={!readOnly && Boolean(selectedPlan)} onOpenChange={open => { if (!open && !busy) setSelectedPlan(null); }}><DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-[720px]"><DialogHeader><DialogTitle>Review your {selectedPlan?.name} plan</DialogTitle><DialogDescription>A monthly plan for your listing photos. Review the details before checkout.</DialogDescription></DialogHeader>{selectedPlan && <div className="space-y-6"><dl className="space-y-5 border-y py-5 text-sm"><div className="flex justify-between"><dt>Plan</dt><dd>{selectedPlan.name}</dd></div><div className="flex justify-between"><dt>Monthly price</dt><dd>{studioMoney(selectedPlan.monthlyPriceCents)} / month</dd></div><div className="flex justify-between"><dt>Editing credit each period</dt><dd>{studioMoney(selectedPlan.monthlyCreditCents)}</dd></div></dl><p className="text-sm leading-6 text-muted-foreground">Includes {studioMoney(selectedPlan.monthlyCreditCents)} editing credit each billing period. Unused credit expires at period end and does not roll over.</p><p className="text-xs text-muted-foreground">This is a recurring subscription. Manage future changes and cancellation through your billing portal.</p>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<div className="flex flex-wrap justify-between gap-3"><Button variant="outline" disabled={busy} onClick={() => setSelectedPlan(null)}>Back</Button><Button disabled={busy} onClick={() => navigateBilling(selectedPlan)}>{busy ? 'Opening checkout…' : 'Continue to secure checkout'}</Button></div></div>}</DialogContent></Dialog>
  </div>;
}
