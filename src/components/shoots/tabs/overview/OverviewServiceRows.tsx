import { format, parse } from 'date-fns';
import { useAuth } from '@/components/auth/AuthProvider';
import { useShootFiles } from '@/hooks/useShootFiles';
import { getShootFilesCacheKey } from '@/utils/shootFilesCacheKey';
import type { ShootData } from '@/types/shoots';
import type { NormalizedShootServiceItem } from '@/utils/shootServiceItems';
import { getShootSchedule } from '@/utils/shootSchedule';
import { to12Hour } from '@/utils/availabilityUtils';
import { readEditingCapabilities } from '@/utils/shootEditorAssignments';
import { getShootMediaRequirements } from '../media/shootMediaRequirements';
import { canSeeServiceImageCounts, countServicePhotos } from './serviceImageCounts';
import { getServiceProgress } from './serviceProgress';
import { ServiceProgressBadge } from './ServiceProgressBadge';
import { clientServicePaymentText, getShootDeliveryProgress, serviceDeliveryComponents } from '@/utils/shootDeliveryProgress';
import { normalizeShootPaymentSummary } from '@/utils/shootPaymentSummary';
import { serviceMediaTargets } from '../media/serviceMediaTarget';
import './OverviewServiceRows.css';

interface Props {
  shoot: ShootData;
  serviceItems: NormalizedShootServiceItem[];
  role?: string;
  isClient: boolean;
  isPhotographer: boolean;
  isEditor: boolean;
  isAdmin?: boolean;
  onOpenMedia?: (target: import('../media/serviceMediaTarget').ServiceMediaTarget) => void;
  formatServiceLabel: (service: unknown) => string;
  getReadonlyServiceDisplayPrice: (service: unknown) => string;
}

function ServiceSchedule({ item, timezone }: { item: NormalizedShootServiceItem; timezone?: string | null }) {
  const schedule = getShootSchedule({ scheduled_at: item.scheduledAt, timezone });
  const date = schedule.date ? parse(schedule.date, 'yyyy-MM-dd', new Date()) : null;
  const valid = date && !Number.isNaN(date.getTime());
  const full = valid ? format(date, 'MMM d, yyyy') : 'Date unassigned';
  const short = valid ? format(date, date.getFullYear() === new Date().getFullYear() ? 'd MMM' : 'd MMM yy') : 'Date unassigned';
  const time = to12Hour(schedule.time ?? '') || 'Time unassigned';
  const compactTime = time.replace(':00', '');
  return <span className="service-row-schedule" title={`${full} · ${time}`} aria-label={`${full} · ${time}`}>
    <span className="service-row-schedule-full" aria-hidden="true">{full} · {time}</span>
    <span className="service-row-schedule-short" aria-hidden="true">{short} · {compactTime}</span>
  </span>;
}

export function OverviewServiceRows(props: Props) {
  const { user } = useAuth();
  const role = props.role ?? user?.role;
  const capabilities = readEditingCapabilities(user);
  const showCounts = canSeeServiceImageCounts(role, props.isClient)
    && !(props.isEditor && capabilities.includes('video') && !capabilities.includes('photo'));
  // Read the already server-scoped booking contract, independently of upload permissions.
  const requirements = getShootMediaRequirements(props.shoot, []);
  const countServices = requirements.services.filter(service => {
    const item = props.serviceItems.find(row => String(row.shootServiceId ?? '') === service.id);
    if (!item || !props.isEditor || user?.id == null) return true;
    const videoEditor = item.source.video_editor_id ?? item.source.videoEditorId;
    const photoEditor = item.source.editor_id ?? item.source.resolved_editor_id ?? item.source.editor?.id;
    return String(videoEditor ?? '') !== String(user.id) || String(photoEditor ?? '') === String(user.id);
  });
  const hasPhotos = countServices.length > 0;
  const cacheKey = getShootFilesCacheKey(props.shoot);
  const raw = useShootFiles(props.shoot.id, 'raw', { enabled: showCounts && hasPhotos, cacheKey });
  const edited = useShootFiles(props.shoot.id, 'edited', { enabled: showCounts && hasPhotos && !props.isPhotographer, cacheKey });
  const delivery = getShootDeliveryProgress(props.shoot);
  const payment = normalizeShootPaymentSummary(props.shoot);
  const paid = payment.paymentStatus === 'paid';
  const showLineBalance = payment.discountAmount === 0 && payment.taxAmount === 0 && payment.invoiceAdjustmentsTotal === 0;
  return <section className="overview-service-rows" aria-label="Booked services">
    <div className="mb-1 flex items-center justify-between gap-2"><h3 className="text-[10px] font-medium uppercase text-muted-foreground">Services</h3>
      {props.isClient && delivery.hasReleasedContent && <span className="text-[10px] text-primary">{delivery.delivered ? `${delivery.delivered} of ${delivery.total} services delivered` : 'Delivery in progress'}</span>}</div>
    {props.serviceItems.map(item => {
      const id = String(item.shootServiceId ?? '');
      const target = countServices.find(service => service.id === id);
      const linked = (props.shoot.reshootServiceLinks ?? props.shoot.reshoot_service_links ?? []).find(link =>
        String(link.reshootShootServiceId ?? link.reshoot_shoot_service_id ?? '') === id);
      const responsibility = item.source.reshootResponsibility ?? item.source.reshoot_responsibility ?? linked?.responsibility;
      const from = item.source.sourceServiceName ?? item.source.source_service_name
        ?? linked?.sourceService?.name ?? linked?.source_service?.name ?? linked?.sourceServiceName ?? linked?.source_service_name;
      const progress = getServiceProgress(item);
      return <div key={item.id} className="overview-service-row" data-testid={`service-summary-${item.id}`}>
        {progress && <span data-testid="status-dot" data-status={progress.code} data-tone={progress.tone} aria-hidden="true" className="service-row-status" />}
        <div className="service-row-top">
          <div className="service-row-heading">
            <span className="service-row-name">{props.formatServiceLabel(item.source) || item.name}</span>
            <ServiceSchedule item={item} timezone={props.shoot.timezone} />
          </div>
          <span className="service-row-price" aria-label={`${props.isPhotographer || props.isEditor ? 'Pay' : 'Price'} ${props.getReadonlyServiceDisplayPrice(item.source)}`}>{props.getReadonlyServiceDisplayPrice(item.source)}</span>
        </div>
        {props.isClient && <div className="mt-1 space-y-1 text-[11px]">
          {serviceDeliveryComponents(item).map((component, index) => <div key={`${component.kind}-${index}`} className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">{component.kind !== 'legacy' ? component.label : 'Delivery'}</span>
            <span className={component.status === 'delivered' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-300'}>
              {component.without_content ? 'Completed without content' : component.status === 'delivered' ? 'Delivered' : component.status === 'pending' && component.deferred ? 'Pending' : 'Coming soon'}
            </span>
          </div>)}
          {item.isDeliverable && !item.isInvoiceAdjustment && <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
            <span>{clientServicePaymentText(item, paid, showLineBalance)}</span>
            {props.onOpenMedia && serviceMediaTargets(item).map(target => (
              <button key={target} type="button" className="min-h-8 text-primary hover:underline"
                aria-label={`View ${target} for ${item.name}`} onClick={() => props.onOpenMedia?.(target)}>
                View {target === 'videos' ? 'video' : target === 'floorplans' ? 'floor plans' : target} &rarr;
              </button>
            ))}
          </div>}
        </div>}
        <div className="service-row-bottom">
          <div className="service-row-assignee">
            {!props.isPhotographer && !props.isEditor && <span className="service-row-person">{item.photographerName || item.editorName || 'Unassigned'}</span>}
            {progress && <ServiceProgressBadge progress={progress} serviceName={item.name} />}
          </div>
          {showCounts && target && <div className="service-row-counts" aria-label="Image counts">
            <span><span className="service-count-label"><span className="service-count-required-full">Required</span><span className="service-count-required-short" aria-hidden="true">Req</span></span><strong>{target.finalCount ?? '—'}</strong></span>
            <span><span className="service-count-label">Raw</span><strong>{raw.data ? countServicePhotos(raw.data, id) : '—'}<span className="service-count-denominator">/{target.required ?? '—'}</span></strong></span>
            {!props.isPhotographer && <span><span className="service-count-label">Edited</span><strong>{edited.data ? countServicePhotos(edited.data, id) : '—'}<span className="service-count-denominator">/{target.finalCount ?? '—'}</span></strong></span>}
          </div>}
        </div>
        {props.isAdmin && responsibility && <p className="service-row-note text-amber-700 dark:text-amber-300">Reshoot responsibility: {String(responsibility).replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase())}</p>}
        {from && <p className="service-row-note text-muted-foreground">From: {String(from)}</p>}
      </div>;
    })}
  </section>;
}
