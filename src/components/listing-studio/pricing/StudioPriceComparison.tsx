import { useId, useRef, useState } from 'react';
import { Armchair, ArrowRight, Check, ChevronDown, CircleCheck, Images, Info, Layers, Leaf, MoonStar, Snowflake, Sparkles, WandSparkles } from 'lucide-react';
import { holidayWindowLabel } from '@/lib/studioHoliday';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { StudioCatalog, StudioCatalogService, StudioPlan } from '@/types/listingStudioClient';
import { studioMoney, studioPresetImages } from '../client/studioPresentation';
import { HolidayBanner, HolidayProvider, HolidayTrim } from './season/Holiday';
import './StudioPriceComparison.css';

type Props = {
  catalog: StudioCatalog;
  staff?: boolean;
  readOnly?: boolean;
  currentCode?: string;
  busy?: boolean;
  onChoose?: (plan: StudioPlan) => void;
  onManage?: () => void;
};
type Details = { plan: StudioPlan } | { service: StudioCatalogService };
const taglines = { starter: 'For occasional listings', pro: 'For regular listings', studio: 'For high-volume teams' };
const icons = { staging: Armchair, decluttering: WandSparkles, grass: Leaf, twilight: MoonStar, holiday: Snowflake };

// Match ListingStudioCatalogService::price, which rounds the discount to cents before subtracting.
function revisionPrice(service: StudioCatalogService, plan?: StudioPlan) {
  const base = service.revisionBasePriceCents;
  return base - Math.round(base * (plan?.revisionDiscountPercent ?? 0) / 100);
}

function RateList({ catalog, plan }: { catalog: StudioCatalog; plan?: StudioPlan }) {
  return <div className="ls-rates">
    <div><span>Per photo</span><span>AI edit</span><span>Revision</span></div>
    {catalog.services.map(s => <div key={s.id}>
      <span>{s.name}</span>
      <strong>{s.aiAvailable ? studioMoney(s.aiPriceCents) : 'Unavailable'}</strong>
      <strong>{s.revisionAvailable ? studioMoney(revisionPrice(s, plan)) : 'Unavailable'}</strong>
    </div>)}
  </div>;
}

function Benefits({ plan, catalog }: { plan?: StudioPlan; catalog: StudioCatalog }) {
  const priority = { staging: 0, twilight: 1, decluttering: 2, grass: 3, holiday: 4 };
  const examples = catalog.services.filter(s => s.aiAvailable && s.aiCreditCents > 0)
    .sort((a, b) => priority[a.id] - priority[b.id])
    .slice(0, 2);
  const available = catalog.services.filter(s => s.aiAvailable).length;
  const features = [
    ...(!plan ? ['No monthly fee'] : []),
    plan?.revisionDiscountPercent ? plan.revisionDiscountPercent + '% off team revisions' : 'Standard team revision rates',
    available ? available + (available === 1 ? ' photo service' : ' photo services') : 'Photo edits temporarily unavailable',
    ...(plan ? ['Use credit across listings'] : []),
  ];
  return <>
    <div className="ls-benefits">
      <h4><Sparkles size={17} aria-hidden />{plan ? <span>{studioMoney(plan.monthlyCreditCents)} editing credit <small>/ month</small></span> : 'One edit at a time'}</h4>
      {examples.map((s, index) => {
        const count = plan ? Math.floor(plan.monthlyCreditCents / s.aiCreditCents) : 0;
        return <p key={s.id}>{plan && count > 0
          ? <>{index ? 'or ' : ''}<b>{count} {count === 1 ? 'photo' : 'photos'}</b> with {s.name.toLowerCase()}</>
          : <><b>{studioMoney(s.aiPriceCents)}</b> for {s.name.toLowerCase()}</>}</p>;
      })}
    </div>
    <div className="ls-extras">
      <h4>What you get</h4>
      <ul>{features.map(feature => <li key={feature}><Check size={16} strokeWidth={3} aria-hidden />{feature}</li>)}</ul>
      {!!catalog.services.length && <details>
        <summary>Service rates <ChevronDown aria-hidden size={14} /></summary>
        <RateList catalog={catalog} plan={plan} />
      </details>}
    </div>
  </>;
}

function PlanCard({ plan, index, settings, open, showRates }: {
  plan?: StudioPlan; index: number; settings: Props; open: (detail: Details) => void; showRates: () => void;
}) {
  const { catalog, currentCode, onChoose, onManage, staff, busy, readOnly } = settings;
  const code = plan?.code ?? 'photo';
  const current = !!plan && currentCode === code;
  const canChoose = !staff && !current && (readOnly || !!onChoose);
  const recommended = !currentCode && code === 'pro';
  const name = plan?.name ?? 'Pay per photo';
  const available = catalog.services.filter(s => s.aiAvailable);
  const price = plan?.monthlyPriceCents ?? (available.length ? Math.min(...available.map(s => s.aiPriceCents)) : null);
  const action = !plan ? 'View photo rates' : current && onManage ? 'Manage plan' : (canChoose ? 'Choose ' : 'View ') + name;
  const act = () => {
    if (!plan) return showRates();
    if (current && onManage) return onManage();
    if (canChoose && onChoose) return onChoose(plan);
    open({ plan });
  };
  return <article className="ls-card" data-tier={code} aria-label={name}>
    {(current || recommended) && <div className="ls-badge">
      {current ? <><CircleCheck size={15} aria-hidden />Current plan</> : <><Sparkles size={15} aria-hidden />Recommended</>}
    </div>}
    <div className="ls-face">
      <HolidayTrim index={index} />
      <svg className="ls-waves" viewBox="0 0 320 260" fill="none" preserveAspectRatio="none" aria-hidden>
        <path d="M0 92 Q200 139 320 30 M0 184 Q244 102 320 132 M0 242 Q175 129 320 156 M0 116 Q180 138 320 52" />
      </svg>
      <img className="ls-house" alt="" src={'/studio-assets/listing-studio/plans/' + code + '.webp'} />
      <h3>{current && readOnly ? name + ' · Current plan' : name}</h3>
      <p>{plan ? taglines[plan.code] : 'No subscription required'}</p>
      <div className="ls-price" data-long={price != null && price % 100 !== 0}>
        {price == null ? 'Temporarily unavailable' : <>
          {!plan && <small>From</small>}<strong>{studioMoney(price)}</strong> / {plan ? 'month' : 'photo'}
        </>}
      </div>
      <button type="button" className="ls-action" disabled={busy || (canChoose && (readOnly || !catalog.checkoutAvailable))} onClick={act}>
        {action}<ArrowRight size={16} aria-hidden />
      </button>
    </div>
    <Benefits catalog={catalog} plan={plan} />
  </article>;
}

function ServiceCard({ service, plans, index, open }: {
  service: StudioCatalogService; plans: StudioPlan[]; index: number; open: (detail: Details) => void;
}) {
  const Icon = icons[service.id] ?? Images;
  return <article className="ls-service" aria-label={service.name}>
    <div className="ls-photo" style={{ backgroundImage: 'linear-gradient(transparent 25%, rgb(0 0 0 / 85%)), url(' + studioPresetImages[service.id] + ')' }}>
      <HolidayTrim index={index} />
      <span><Icon size={16} aria-hidden />{service.id === 'holiday' ? holidayWindowLabel(service.availableUntil) : 'AI photo edit'}</span><h3>{service.name}</h3>
    </div>
    <div className="ls-service-body">
      <div className="ls-price"><strong>{studioMoney(service.aiPriceCents)}</strong> / photo</div>
      <button type="button" className="ls-action" disabled={!service.aiAvailable} onClick={() => open({ service })}>
        {service.aiAvailable ? <>View edit cost <ArrowRight size={16} aria-hidden /></> : 'Temporarily unavailable'}
      </button>
      <h4>{service.revisionAvailable ? 'Team revision per photo' : 'Team revisions unavailable'}</h4>
      {service.revisionAvailable && <dl>{[undefined, ...plans].map(plan => <div key={plan?.code ?? 'photo'}>
        <dt>{plan?.name ?? 'Pay per photo'}{!!plan?.revisionDiscountPercent && <small>−{plan.revisionDiscountPercent}%</small>}</dt>
        <dd>{studioMoney(revisionPrice(service, plan))}</dd>
      </div>)}</dl>}
    </div>
  </article>;
}

function PricingDetails({ details, catalog, currentCode, close }: {
  details: Details; catalog: StudioCatalog; currentCode?: string; close: () => void;
}) {
  const service = 'service' in details ? details.service : undefined;
  const plan = 'plan' in details ? details.plan : catalog.plans.find(p => p.code === currentCode);
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="max-h-[85dvh] overflow-y-auto rounded-2xl">
      <DialogHeader>
        <DialogTitle>{service ? service.name : plan?.name + ' plan'}</DialogTitle>
        <DialogDescription>{service ? 'One AI edit on one photo. Team revisions are optional.' : 'Monthly subscription with editing credit for listing photos.'}</DialogDescription>
      </DialogHeader>
      {service ? <dl className="ls-detail-list">
        <div><dt>AI edit</dt><dd>{studioMoney(service.aiPriceCents)}</dd></div>
        {service.revisionAvailable && <>
          <div><dt>Optional team revision{plan ? ' · ' + plan.name : ''}</dt><dd>{studioMoney(revisionPrice(service, plan))}</dd></div>
          <div><dt>Edit with one revision</dt><dd>{studioMoney(service.aiPriceCents + revisionPrice(service, plan))}</dd></div>
        </>}
      </dl> : plan && <>
        <dl className="ls-detail-list">
          <div><dt>Monthly price</dt><dd>{studioMoney(plan.monthlyPriceCents)}</dd></div>
          <div><dt>Monthly credit</dt><dd>{studioMoney(plan.monthlyCreditCents)}</dd></div>
        </dl>
        <RateList catalog={catalog} plan={plan} />
        <p className="text-sm text-muted-foreground">Unused editing credit expires at the end of each billing period.</p>
      </>}
    </DialogContent>
  </Dialog>;
}

export function StudioPriceComparison(props: Props) {
  const { staff, catalog, readOnly, currentCode } = props;
  const [expanded, setExpanded] = useState(!(readOnly && currentCode));
  const [photo, setPhoto] = useState(false);
  const [details, setDetails] = useState<Details | null>(null);
  const photoButton = useRef<HTMLButtonElement>(null);
  const gridId = useId();
  const discounts = catalog.plans.filter(plan => plan.revisionDiscountPercent > 0)
    .map(plan => plan.revisionDiscountPercent + '% with ' + plan.name);
  const message = discounts.length ? 'Save on team revisions · ' + discounts.join(' or ') : 'Monthly editing credit or pay per photo';
  const count = photo ? catalog.services.length : catalog.plans.length + 1;
  const showRates = () => {
    setPhoto(true);
    photoButton.current?.focus({ preventScroll: true });
    photoButton.current?.scrollIntoView?.({ block: 'center' });
  };

  return <HolidayProvider>
    <section className="ls-comparison" aria-label={staff ? 'Client plans and pricing' : 'Monthly plans'}>
      <div className="ls-toolbar">
        {staff ? <h2 className="sr-only">Monthly client plans</h2> : <h2>
          <button type="button" aria-controls={gridId} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            Compare plans <ChevronDown size={16} aria-hidden />
          </button>
        </h2>}
        {expanded && <>
          <HolidayBanner><span className="ls-offer">{message}</span></HolidayBanner>
          <div className="ls-switch" role="group" aria-label="Compare pricing">
            <button type="button" aria-pressed={!photo} onClick={() => setPhoto(false)}><Layers size={16} aria-hidden />All plans</button>
            <button ref={photoButton} type="button" aria-pressed={photo} onClick={() => setPhoto(true)}><Images size={16} aria-hidden />Per photo</button>
          </div>
        </>}
      </div>
      <div id={gridId} hidden={!expanded}>
        {expanded && <>
          <div className={'ls-price-grid' + (photo ? ' ls-by-photo' : '')} data-count={count}>
            {photo ? catalog.services.map((s, index) =>
              <ServiceCard key={s.id} service={s} index={index} plans={catalog.plans} open={setDetails} />)
              : [...catalog.plans, undefined].map((plan, index) =>
                <PlanCard key={plan?.code ?? 'photo'} index={index} settings={props} plan={plan} open={setDetails} showRates={showRates} />)}
          </div>
          {photo && !count && <p role="status">Photo rates are currently unavailable.</p>}
          <p className="ls-disclosure"><Info size={15} aria-hidden />
            <span>Prices in USD. {photo ? 'Each price covers one AI edit on one photo. Team revisions are optional.' : 'Unused editing credit expires at the end of each billing period. No rollover.'}
              {staff ? ' Client approval is required for a new card payment.' : ' Use either editing credit or a card for each order. Free instant trials are separate.'}</span>
          </p>
        </>}
      </div>
      {details && <PricingDetails details={details} catalog={catalog} currentCode={currentCode} close={() => setDetails(null)} />}
    </section>
  </HolidayProvider>;
}
