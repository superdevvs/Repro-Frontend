import { useId, useRef, type ReactNode } from 'react';
import { ArrowRight, CreditCard, Leaf, Loader2, MoonStar, Snowflake, Sofa, Sparkles, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';

import type { StudioAccount, StudioCatalog, StudioFundingMethod, StudioQuote, StudioService } from '@/types/listingStudioClient';
import { StudioPhotoCanvas } from './StudioPhotoCanvas';
import { studioLabels, studioMoney } from './studioPresentation';

const icons = { staging: Sofa, decluttering: Sparkles, grass: Leaf, twilight: MoonStar, holiday: Snowflake };
export function StudioNewEditCanvas(p: {
  account: StudioAccount; catalog: StudioCatalog; file: File | null; preview: string; service: StudioService; roomType: string; style: string;
  holidayControls?: ReactNode; withVideo?: boolean;
  quote: StudioQuote | null; funding: StudioFundingMethod; busy: boolean; step: string; error: string; available: boolean | undefined;
  onBack: () => void; onFile: (file?: File) => void; onService: (service: StudioService) => void; onRoom: (value: string) => void;
  onStyle: (value: string) => void; onFunding: (value: StudioFundingMethod) => void; onReview: () => void; onPurchase: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const actionDisabled = p.busy || !p.available || !p.account.capabilities.canCreateOrder || !p.file || Boolean(p.quote && !(p.funding === 'credits' ? p.quote.fundingOptions.credits.available : p.quote.fundingOptions.card.available));
  const primary = <Button data-variant="primary" disabled={actionDisabled} onClick={p.quote ? p.onPurchase : p.onReview}>{p.busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" /> : <ArrowRight className="mr-2 h-4 w-4" />}{p.busy ? p.step : !p.quote ? 'Review price' : p.funding === 'credits' ? `Confirm · use ${studioMoney(p.quote.pricing.creditCostCents)} credit` : 'Continue to secure checkout'}</Button>;
  return <><input ref={input} type="file" className="sr-only" aria-label="Change listing photo" accept={p.catalog.uploadConstraints.mimeTypes.join(',')} disabled={p.busy} onChange={event => { p.onFile(event.target.files?.[0]); event.target.value = ''; }} /><StudioPhotoCanvas settingsLabel={p.holidayControls ? 'Customize' : undefined} title="Review your edit" subtitle={`${studioLabels[p.service]} · ${p.withVideo ? 'Photo + video' : '1 photo'}`} name={p.file?.name || 'Your photo'} original={p.preview} onBack={p.onBack} onChangeSource={() => input.current?.click()} error={p.error} actions={<><Button variant="outline" disabled={p.busy} onClick={p.onBack}>My edits</Button>{primary}</>} inspector={<StudioCanvasSettings p={p} primary={primary} />} /></>;
}

function StudioCanvasSettings({ p, primary }: { p: Parameters<typeof StudioNewEditCanvas>[0]; primary: ReactNode }) {
  const groupId = useId();
  return <div className="studio-client-settings flex min-h-full flex-col gap-5">
    <div className="flex items-center justify-between border-b pb-4"><h2 className="text-lg font-semibold">Edit settings</h2><span className="rounded-full bg-muted px-3 py-1 text-xs">{p.withVideo ? 'Photo + video' : '1 photo'}</span></div>
    <fieldset disabled={p.busy}>
      <legend className="mb-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Choose an edit</legend>
      <div className="grid grid-cols-2 gap-3">
        {p.catalog.services.filter(s => Object.hasOwn(icons, s.id)).map(s => {
          const Icon = icons[s.id];
          const seasonal = s.id === 'holiday';
          return <label key={s.id} className={`cursor-pointer rounded-xl border p-3 ${seasonal ? 'col-span-2 grid grid-cols-[auto_1fr_auto] items-center gap-2' : 'grid grid-cols-2 gap-y-3'} ${p.service === s.id ? 'border-primary bg-muted/50' : 'border-border'} ${!s.aiAvailable ? 'opacity-50' : ''}`}>
            <input type="radio" className="sr-only peer" name={`${groupId}-service`} checked={p.service === s.id} disabled={!s.aiAvailable} onChange={() => p.onService(s.id)} />
            <Icon className={`h-4 w-4 ${p.service === s.id ? 'text-primary' : 'text-muted-foreground'}`} />
            <span className={`text-xs peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-primary ${seasonal ? '' : 'order-last col-span-2'}`}>{studioLabels[s.id]}</span>
            <span className="text-right text-xs">{studioMoney(s.aiPriceCents)}</span>
          </label>;
        })}
      </div>
    </fieldset>
    {p.service === 'staging' && <div className="grid grid-cols-2 gap-3">{[['Room', p.roomType, p.catalog.stagingOptions.rooms, p.onRoom], ['Style', p.style, p.catalog.stagingOptions.styles, p.onStyle]].map(([label, value, values, onChange]) => <label key={String(label)} className="space-y-2"><span className="text-xs text-muted-foreground">{String(label)}</span><select aria-label={String(label)} disabled={p.busy} value={String(value)} onChange={event => (onChange as (value: string) => void)(event.target.value)} className="h-11 w-full rounded-lg border bg-background px-2 text-xs">{Object.entries(values as Record<string, string>).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>)}</div>}
    {p.holidayControls || <p className="text-xs leading-5 text-muted-foreground">{p.service === 'staging' ? 'One staged variation. Permanent room features stay in place.' : 'Your original photo stays preserved.'}</p>}
    {p.quote ? <><dl className="space-y-3 border-y py-4 text-sm"><div className="flex justify-between gap-2"><dt>{studioLabels[p.quote.service]} · {p.withVideo ? 'Photo + video' : '1 photo'}</dt><dd>{studioMoney(p.quote.pricing.basePriceCents)}</dd></div>{p.quote.pricing.discountCents > 0 && <div className="flex justify-between"><dt>Plan discount</dt><dd>−{studioMoney(p.quote.pricing.discountCents)}</dd></div>}<div className="flex justify-between font-semibold"><dt>Total</dt><dd>{studioMoney(p.quote.pricing.totalPriceCents)}</dd></div></dl><fieldset disabled={p.busy} className="space-y-3"><legend className="sr-only">Payment method</legend>{(['credits', 'card'] as const).map(method => { const enabled = p.quote!.fundingOptions[method].available; const Icon = method === 'credits' ? Wallet : CreditCard; return <label key={method} className={`flex items-center gap-2 rounded-xl border p-3 text-xs ${p.funding === method ? 'border-primary bg-muted/50' : ''} ${enabled ? 'cursor-pointer' : 'opacity-50'}`}><input type="radio" name={`${groupId}-funding`} checked={p.funding === method} disabled={!enabled} onChange={() => p.onFunding(method)} /><Icon className="h-4 w-4" /><span>{method === 'credits' ? `Editing credit · ${studioMoney(p.account.credits.availableCents)} available` : 'Pay by card'}</span></label>; })}</fieldset></> : <p className="rounded-xl bg-muted/40 p-4 text-xs leading-5 text-muted-foreground">Review the exact price before confirming. You can use editing credit or pay by card.</p>}
    <div className="mt-auto space-y-3 pt-5 [&>button]:w-full">{primary}<p className="text-[11px] leading-5 text-muted-foreground">{p.quote && p.funding === 'credits' ? 'Credit is reserved when you confirm and used after your finished photo is saved.' : 'Your photo is processed after payment is confirmed.'}</p><p className="text-[11px] text-muted-foreground">Includes up to 3 AI revisions after completion.</p></div>
  </div>;
}
