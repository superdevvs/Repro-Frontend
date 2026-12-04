import type { ShootData } from '@/types/shoots';
import { normalizeShootPaymentSummary } from '@/utils/shootPaymentSummary';
import { getShootServiceItems } from '@/utils/shootServiceItems';
import { getShootUnits } from '@/features/shoot-units/shootUnitData';
import { serviceDeliveryComponents, serviceHasReleasedContent } from '@/utils/shootDeliveryProgress';

type CanonicalPaymentStatus = 'paid' | 'unpaid' | 'partial' | null;

const resolveBypassPaywall = (shoot: ShootData | null): boolean =>
  !shoot?.require_full_payment_before_downloads && Boolean(shoot?.bypassPaywall ?? shoot?.bypass_paywall);

export const isFullPaymentDownloadLocked = (shoot: ShootData | null): boolean =>
  Boolean(shoot?.require_full_payment_before_downloads &&
    (shoot.full_payment_downloads_locked ?? normalizeShootPaymentSummary(shoot).paymentStatus !== 'paid'));

export const hasPayableShootBalance = (shoot: ShootData | null, amountDue: number): boolean =>
  shoot?.require_full_payment_before_downloads ? Math.round(amountDue * 100) > 0 : amountDue > 0.01;

/** Provider shortcuts must follow the booked tour's own payment and release. */
export const canClientOpenIguide = (shoot: ShootData | null): boolean => {
  if (!shoot || ['cancelled', 'canceled', 'declined'].includes(shoot.workflowStatus ?? shoot.status ?? '')) return false;
  const strictPolicy = shoot.require_full_payment_before_downloads === true;
  if (strictPolicy && isFullPaymentDownloadLocked(shoot)) return false;
  const paid = strictPolicy || normalizeShootPaymentSummary(shoot).paymentStatus === 'paid' || resolveBypassPaywall(shoot);
  const items = getShootServiceItems(shoot);
  if (!items.length) return paid;
  return items.some(item => {
    const isIguide = /iguide|i[ -]?guide/i.test(item.name)
      || /\b3d\b/i.test(item.name) && !/matterport|cubicasa|zillow/i.test(item.name);
    if (!item.isDeliverable || item.isInvoiceAdjustment || (!paid && !item.isUnlockedForDelivery)
      || !isIguide || ['cancelled', 'canceled'].includes(item.workflowStatus ?? '')
      || ['cancelled', 'canceled'].includes(item.deliveryStatus ?? '')) return false;
    // Imported delivery history can predate component receipts and line states.
    if (!item.source.delivery_components?.length && paid
      && (shoot.deliveryStatus === 'delivered' || shoot.workflowStatus === 'delivered' || shoot.status === 'delivered')) return true;
    const components = serviceDeliveryComponents(item);
    return components.some(component => ['tour', 'legacy'].includes(component.kind)
      && component.status === 'delivered' && !component.without_content);
  });
};

export interface ShootClientReleaseAccess {
  paymentStatus: CanonicalPaymentStatus;
  isBypassPaywall: boolean;
  isPaidInFull: boolean;
  isClientReleaseLocked: boolean;
  hasUnlockedServiceDownloads: boolean;
  canClientDownload: boolean;
  canClientDownloadWholeShoot: boolean;
  canClientAccessTours: boolean;
  shouldUseWatermarkedMessaging: boolean;
}

export const getShootClientReleaseAccess = (
  shoot: ShootData | null,
  isClient: boolean,
): ShootClientReleaseAccess => {
  const paymentSummary = shoot ? normalizeShootPaymentSummary(shoot) : null;
  const paymentStatus = paymentSummary?.paymentStatus ?? null;
  const isBypassPaywall = resolveBypassPaywall(shoot);
  const fullPaymentLocked = isFullPaymentDownloadLocked(shoot);
  const isPaidInFull = shoot?.require_full_payment_before_downloads
    ? !fullPaymentLocked : paymentStatus === 'paid' || isBypassPaywall;
  const isClientReleaseLocked = Boolean(isClient && shoot && !isPaidInFull);
  const units = getShootUnits(shoot);
  const hasUnlockedServiceDownloads = Boolean(
    isClient &&
      !fullPaymentLocked &&
      shoot &&
      getShootServiceItems(shoot).some((item) =>
        item.isDeliverable &&
        item.isUnlockedForDelivery &&
        (serviceHasReleasedContent(item) || ['ready', 'delivered'].includes(String(item.deliveryStatus ?? '').toLowerCase())) &&
        item.workflowStatus !== 'cancelled',
      ),
  );

  return {
    paymentStatus,
    isBypassPaywall,
    isPaidInFull,
    isClientReleaseLocked,
    hasUnlockedServiceDownloads,
    canClientDownload: !isClientReleaseLocked || hasUnlockedServiceDownloads,
    canClientDownloadWholeShoot: !isClientReleaseLocked,
    canClientAccessTours: !isClient || (!fullPaymentLocked && (units.length
      ? units.some(unit => Number(unit.ready_service_count) > 0) || hasUnlockedServiceDownloads
      : !isClientReleaseLocked || hasUnlockedServiceDownloads)),
    shouldUseWatermarkedMessaging: isClientReleaseLocked,
  };
};
