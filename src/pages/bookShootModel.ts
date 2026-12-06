import { calculateServicePrice, hasAreaPricing, hasValidPricingArea, type AreaPricingFields } from '@/utils/servicePricing';
import { photographerAssignmentIssue } from '@/utils/photographerAssignment';
import type { PricingBreakdown } from '@/utils/pricing';
import { normalizeBookingQuantity } from '@/utils/bookedServiceQuantity';

export type SqftRange = {
  id?: number;
  sqft_from: number;
  sqft_to: number;
  duration: number | null;
  price: number;
  photographer_pay: number | null;
};

export type ServicePackage = AreaPricingFields & {
  id: string;
  name: string;
  price: number;
  pricing_type?: 'fixed' | 'variable';
  allow_multiple?: boolean;
  description: string;
  sqft_ranges?: SqftRange[];
  photographer_required?: boolean;
  financial_only?: boolean;
  allows_photographer_assignment?: boolean;
  photographer_pay?: number | null;
  photographer_pay_type?: 'fixed' | 'percent';
  photographer_pay_percent?: number | null;
  exclude_from_sales_commission?: boolean;
  quantity?: number;
  /** Stored unit price when editing a booked line. */
  booked_price?: number;
  /** Aggregate of independently priced unit lines, used only in the summary. */
  total_price?: number;
  delivery_time?: number | null;
  shoot_duration_minutes?: number | null;
  duration_minutes?: number | null;
  booking_duration_default_minutes?: number | null;
  booking_duration_min_minutes?: number | null;
  booking_duration_max_minutes?: number | null;
  booking_duration_defaults?: { default_minutes: number; min_minutes: number; max_minutes: number };
  booking_duration_tiers?: Array<Pick<SqftRange, 'sqft_from' | 'sqft_to' | 'duration'>>;
  category?: {
    id: string;
    name: string;
  };
  service_groups?: Array<{ id: string; name: string; description?: string | null }>;
  service_group_ids?: string[];
};

export type ServiceScheduleMap = Record<string, { date?: string; time?: string; duration_minutes?: number }>;

export type BookingWizardStep = {
  title: string;
  description: string;
};

const STANDARD_BOOKING_STEPS: BookingWizardStep[] = [
  { title: 'Book a new shoot', description: 'Select a client and enter the property information' },
  { title: 'Services & access', description: 'Choose products, access details, and notes' },
  { title: 'Schedule', description: 'Choose a convenient date and time for the shoot' },
  { title: 'Review & Confirm', description: 'Verify all the details before confirming the booking' },
];

const COMP_RESHOOT_STEPS: BookingWizardStep[] = [
  { title: 'Complimentary reshoot reason', description: 'Choose why the return visit is needed' },
  { title: 'Services needing correction', description: 'Select return-visit work and map it to the original shoot' },
  { title: 'Schedule & assignments', description: 'Choose the date, time, and photographers' },
  { title: 'Review & compensation', description: 'Confirm the $0 client receipt and staff compensation' },
];

export const scrollBookingPageToTop = (root: ParentNode | Document | null = typeof document === 'undefined' ? null : document) => {
  const scope = root instanceof Document || root === document
    ? document
    : root instanceof Element
      ? root.ownerDocument ?? document
      : document;

  const active = scope.activeElement;
  if (active instanceof HTMLElement && active !== scope.body) {
    active.blur();
  }

  if (typeof window !== 'undefined') {
    window.scrollTo(0, 0);
  }

  const main = root?.querySelector?.('main');
  if (main instanceof HTMLElement) {
    main.scrollTop = 0;
  }
};

export const getBookingWizardConfig = (isCompReshoot: boolean) => {
  const steps = isCompReshoot ? COMP_RESHOOT_STEPS : STANDARD_BOOKING_STEPS;
  return {
    steps,
    totalSteps: steps.length,
    finalStep: steps.length,
    servicesStep: 2,
    schedulingStep: 3,
    labels: isCompReshoot
      ? ['Reason', 'Services & source', 'Schedule', 'Review']
      : ['Property Details', 'Services', 'Schedule', 'Review'],
  };
};

export type PropertyDetailsData = Record<string, unknown> & {
  sqft?: number;
  livingArea?: number;
  bedrooms?: number;
  bedRooms?: number;
  bathrooms?: number;
  bathRooms?: number;
  listingType?: 'for_sale' | 'for_rent';
  presenceOption?: 'self' | 'other' | 'lockbox';
  lockboxCode?: string;
  lockboxLocation?: string;
  accessContactName?: string;
  accessContactPhone?: string;
};

export type PropertyDraftSubmission = Record<string, unknown> & {
  clientId?: string;
  completeAddress?: string;
  propertyAddress?: string;
  propertyCity?: string;
  propertyState?: string;
  propertyZip?: string;
  propertyInfo?: string;
  shootNotes?: string;
  companyNotes?: string;
  photographerNotes?: string;
  editorNotes?: string;
  sqft?: number | string | null;
  property_details?: PropertyDetailsData | null;
};

export const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? value as Record<string, unknown> : {};

export const getSchedulingStepErrors = (input: {
  date?: Date | string | null;
  time?: string | null;
  selectedServices: Array<Pick<ServicePackage, 'id' | 'name' | 'photographer_required'>>;
  photographer?: string | null;
  servicePhotographers?: Record<string, string> | null;
  serviceSchedules?: ServiceScheduleMap;
}): Record<string, string> => {
  const errors: Record<string, string> = {};
  if (!input.date && !input.selectedServices.length) {
    errors.date = 'Please select a date';
  }
  if (!input.time && !input.selectedServices.length) {
    errors.time = 'Please select a time';
  }
  if (input.serviceSchedules) {
    input.selectedServices.forEach(service => {
      const schedule = input.serviceSchedules?.[service.id];
      if (!(schedule?.date ?? input.date)) errors[`service.${service.id}.date`] = `Choose a date for ${service.name}`;
      if (!(schedule?.time ?? input.time)) errors[`service.${service.id}.time`] = `Choose a time for ${service.name}`;
    });
  } else {
    if (!input.date) errors.date = 'Please select a date';
    if (!input.time) errors.time = 'Please select a time';
  }
  const photographerError = photographerAssignmentIssue(
    input.selectedServices,
    input.photographer,
    input.servicePhotographers,
  );
  if (photographerError) {
    errors.photographer = photographerError;
  }
  return errors;
};

export const getBookingSubmissionPreflightIssue = (input: {
  isClientAccount: boolean;
  client?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  date?: Date | string | null;
  time?: string | null;
  sqft?: number | null;
  selectedServices: Array<Pick<ServicePackage, 'id' | 'name' | 'photographer_required' | 'area_unit' | 'area_rate' | 'booked_price' | 'total_price'>>;
  photographer?: string | null;
  servicePhotographers?: Record<string, string> | null;
  serviceSchedules?: ServiceScheduleMap;
  isCompReshootMode: boolean;
  canCreateNoProductShoot: boolean;
  checkingExistingBookings?: boolean;
}): { title: string; description: string; errors?: Record<string, string> } | null => {
  if (input.checkingExistingBookings && !input.isCompReshootMode) {
    return {
      title: 'Checking for existing bookings',
      description: 'Try again once the address check finishes.',
    };
  }
  const schedulingErrors = getSchedulingStepErrors(input);
  if (schedulingErrors.photographer) {
    return {
      title: 'Photographer required',
      description: schedulingErrors.photographer,
      errors: schedulingErrors,
    };
  }
  if (Object.keys(schedulingErrors).length) return { title: 'Review service schedules', description: Object.values(schedulingErrors)[0], errors: schedulingErrors };

  if (!input.isCompReshootMode && !hasValidPricingArea(input.sqft) && input.selectedServices.some(service =>
    service.booked_price == null && service.total_price == null && hasAreaPricing(service))) {
    return { title: 'Property size required', description: 'Enter a whole number from 1 to 10,000,000 square feet to price the selected services.' };
  }

  const clientValid = input.isClientAccount || Boolean(input.client);
  const requiresServices = input.isCompReshootMode || input.isClientAccount || !input.canCreateNoProductShoot;
  const missingRequired =
    !clientValid || !input.address || !input.city || !input.state || !input.zip ||
    ((!input.serviceSchedules || input.selectedServices.length === 0) && (!input.date || !input.time)) || (requiresServices && input.selectedServices.length === 0);
  if (!missingRequired) return null;

  const onlyProductMissing =
    requiresServices && input.selectedServices.length === 0 && clientValid &&
    Boolean(input.address && input.city && input.state && input.zip && input.date && input.time);
  return {
    title: onlyProductMissing ? 'Product required' : 'Missing information',
    description: onlyProductMissing
      ? 'Add at least one product to schedule this shoot.'
      : requiresServices
        ? 'Please fill in all required fields and select a service before confirming the booking.'
        : 'Please fill in all required fields before confirming the booking.',
  };
};

export const resolveSelectedServicePrice = (service: ServicePackage, sqft?: number | null) => {
  if (service.booked_price !== undefined) return service.booked_price;
  if (hasAreaPricing(service)) return calculateServicePrice(service, sqft);
  let price = Number(service.price ?? 0);

  if (service.pricing_type === 'variable' && sqft && service.sqft_ranges?.length) {
    const matchingRange = service.sqft_ranges.find(
      (range) => sqft >= range.sqft_from && sqft <= range.sqft_to
    );
    if (matchingRange) {
      price = Number(matchingRange.price);
    }
  }

  return price;
};

export const resolveSelectedServiceSubtotal = (service: ServicePackage, sqft?: number | null) =>
  service.total_price ?? resolveSelectedServicePrice(service, sqft) * normalizeBookingQuantity(service.quantity);

export const isLowPhotoCountServiceForLargeHome = (service: ServicePackage) => {
  const label = `${service.name || ''} ${service.description || ''}`.toLowerCase();
  return /\b25\b/.test(label) && /\bphotos?\b/.test(label);
};

export const shouldWarnForLargeHomePhotoCount = (services: ServicePackage[], sqft?: number | null) => {
  if (!sqft || sqft < 3000) return false;
  return services.some(isLowPhotoCountServiceForLargeHome);
};

export const normalizeAddressPart = (value?: string | null) =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim();

export const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const buildNormalizedAddress = (params: {
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}) => {
  let street = normalizeAddressPart(params.address);
  const cityPart = normalizeAddressPart(params.city);
  const statePart = normalizeAddressPart(params.state);
  const zipPart = normalizeAddressPart(params.zip);

  const trimTrailingToken = (source: string, token: string) => {
    if (!source || !token) return source;
    const pattern = new RegExp(`(?:,\\s*)?${escapeRegExp(token)}\\s*$`, 'i');
    return source.replace(pattern, '').replace(/[\s,]+$/, '').trim();
  };

  const stateZip = [statePart, zipPart].filter(Boolean).join(' ');
  street = trimTrailingToken(street, stateZip);
  street = trimTrailingToken(street, zipPart);
  street = trimTrailingToken(street, statePart);
  street = trimTrailingToken(street, cityPart);

  const locality = [cityPart, [statePart, zipPart].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const parts = [street, locality].filter(Boolean);

  return parts.join(', ');
};

export const normalizeDuplicateAddressKey = (value?: string | null) =>
  normalizeAddressPart(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

export const getDateKey = (value?: Date | string | null) => {
  if (!value) return '';
  if (value instanceof Date) {
    return toDateInputValue(value);
  }

  const raw = String(value).trim();
  const directDate = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (directDate) {
    return directDate[1];
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }

  return toDateInputValue(parsed);
};

export const duplicateCheckIgnoredStatuses = new Set([
  'cancelled',
  'canceled',
  'declined',
  'rejected',
  'archived',
]);

export const duplicateLocationWarningStatuses = new Set([
  'scheduled',
  'booked',
  'uploaded',
  'editing',
  'review',
  'ready',
  'ready_for_review',
  'pending_review',
  'editing_complete',
  'editing_issue',
  'qc',
  'delivered',
  'completed',
  'delivered_to_client',
  'ready_for_client',
  'admin_verified',
]);

export const roundCurrency = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export const parseCurrencyInput = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }

  return roundCurrency(parsed);
};

export const toBackendTime = (value?: string | null) => {
  if (!value) return '';
  const trimmed = value.trim();
  const ampmMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampmMatch) {
    let hours = parseInt(ampmMatch[1], 10);
    const minutes = ampmMatch[2];
    const meridiem = ampmMatch[3].toUpperCase();
    if (meridiem === 'PM' && hours !== 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
    return `${String(hours).padStart(2, '0')}:${minutes}:00`;
  }

  const time24Match = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (time24Match) {
    return `${String(parseInt(time24Match[1], 10)).padStart(2, '0')}:${time24Match[2]}:${(time24Match[3] || '00').padStart(2, '0')}`;
  }

  return '';
};

export const toDateInputValue = (value: Date) => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const toTimeInputValue = (value?: string | null) => toBackendTime(value).slice(0, 5);

export const buildAdminAdjustedPricing = (
  pricing: PricingBreakdown,
  adjustedTotal: number | null,
  taxRate: number,
): PricingBreakdown => {
  if (adjustedTotal === null) {
    return pricing;
  }

  const totalQuote = roundCurrency(adjustedTotal);
  const resolvedTaxRate = Math.max(Number(taxRate || 0), 0);
  const discountedSubtotal = resolvedTaxRate > 0
    ? roundCurrency(totalQuote / (1 + resolvedTaxRate))
    : totalQuote;
  const taxAmount = roundCurrency(totalQuote - discountedSubtotal);

  return {
    ...pricing,
    serviceSubtotal: discountedSubtotal,
    discountType: null,
    discountValue: null,
    discountAmount: 0,
    discountedSubtotal,
    taxAmount,
    totalQuote,
  };
};

export type CompletedBookingSnapshot = {
  date?: Date;
  time: string;
  shootId?: string | number;
  totalAmount: number;
  pricing: PricingBreakdown;
  shootAddress: string;
  shootServices: string[];
  clientName?: string;
  clientEmail?: string;
  /** Canonical ShootResource payload returned by POST /api/shoots. */
  shoot?: unknown;
};
