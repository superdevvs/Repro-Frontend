/**
 * Service pricing utilities for sqft-based variable pricing
 */

import { roundCurrency } from './pricing';

export type AreaPricingFields = {
  area_unit?: 'sqft' | 'sqm' | null;
  area_rate?: number | string | null;
};

export function hasAreaPricing(service: AreaPricingFields): boolean {
  return (service.area_unit === 'sqft' || service.area_unit === 'sqm') && Number.isFinite(Number(service.area_rate)) && Number(service.area_rate) > 0;
}

export function hasValidPricingArea(sqft: number | null | undefined): sqft is number {
  return Number.isSafeInteger(sqft) && Number(sqft) > 0 && Number(sqft) <= 10_000_000;
}

export function formatAreaRate(service: AreaPricingFields): string {
  const rate = Number(service.area_rate).toLocaleString('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 4,
  });
  return `${rate}/${service.area_unit === 'sqm' ? 'm²' : 'ft²'}`;
}

export type PhotographerPayType = 'fixed' | 'percent';

type PaySource = {
  photographer_pay?: number | string | null;
  photographer_pay_type?: PhotographerPayType | string | null;
  photographer_pay_percent?: number | string | null;
};

export type SqftRange = PaySource & {
  id?: number;
  sqft_from: number;
  sqft_to: number;
  duration: number | null;
  price: number;
  photographer_pay: number | null;
  photo_count?: number | null;
};

export type ServiceWithPricing = PaySource & AreaPricingFields & {
  id: string | number;
  name: string;
  price: number | string;
  pricing_type?: 'fixed' | 'variable';
  allow_multiple?: boolean;
  delivery_time?: number | string;
  photographer_pay?: number | string | null;
  sqft_ranges?: SqftRange[];
  sqftRanges?: SqftRange[];
  [key: string]: unknown;
};

const getSqftRanges = (service: ServiceWithPricing): SqftRange[] => {
  return service.sqft_ranges || service.sqftRanges || [];
};

/**
 * Find the matching sqft range for a given square footage
 */
export function findSqftRange(sqftRanges: SqftRange[], sqft: number): SqftRange | null {
  if (!sqftRanges || sqftRanges.length === 0) return null;

  return sqftRanges.find(range =>
    sqft >= range.sqft_from && sqft <= range.sqft_to
  ) || null;
}

/**
 * Calculate the price for a service based on square footage
 * Returns the sqft-based price for variable pricing, or the base price for fixed pricing
 */
export function calculateServicePrice(service: ServiceWithPricing, sqft: number | null | undefined): number {
  if (hasAreaPricing(service)) {
    if (!hasValidPricingArea(sqft)) return 0;
    // Rates have four decimal places. Keep the exact ft²-to-m² conversion
    // (0.09290304) in integer arithmetic, then round the charge to cents once.
    const metric = service.area_unit === 'sqm';
    const rateTenThousandths = BigInt(Math.round(Number(service.area_rate) * 10_000));
    const numerator = BigInt(sqft) * rateTenThousandths * (metric ? 9_290_304n : 1n);
    const denominator = metric ? 10_000_000_000n : 100n;
    return Number((numerator + denominator / 2n) / denominator) / 100;
  }

  const basePrice = typeof service.price === 'string' ? parseFloat(service.price) : service.price;
  const sqftRanges = getSqftRanges(service);

  if (!sqft || service.pricing_type !== 'variable' || !sqftRanges.length) {
    return basePrice || 0;
  }

  const range = findSqftRange(sqftRanges, sqft);
  return range ? Number(range.price) || basePrice || 0 : basePrice || 0;
}

const toFiniteNumber = (value: unknown): number | null => {
  if (value == null || value === '') return null;
  const parsed = typeof value === 'string' ? parseFloat(value) : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/** A booked unit rate, including an intentional zero, takes priority over today's catalog. */
export function resolveBookedPhotographerUnitPay(service: PaySource, catalogPay?: number | null): number {
  return toFiniteNumber(service.photographer_pay) ?? toFiniteNumber(catalogPay) ?? 0;
}

const resolvePayFrom = (source: PaySource, price: number): number | null => {
  if ((source.photographer_pay_type ?? 'fixed') === 'percent') {
    const percent = toFiniteNumber(source.photographer_pay_percent);
    return percent == null ? null : Number((price * (percent / 100)).toFixed(2));
  }

  return toFiniteNumber(source.photographer_pay);
};

/**
 * Calculate the photographer pay for a service based on square footage
 */
export function calculatePhotographerPay(service: ServiceWithPricing, sqft: number | null | undefined): number | null {
  if (hasAreaPricing(service) && service.photographer_pay_type === 'percent') {
    const percent = toFiniteNumber(service.photographer_pay_percent);
    if (percent == null || !hasValidPricingArea(sqft)) return null;
    return roundCurrency(calculateServicePrice(service, sqft) * (percent / 100));
  }

  const basePrice = toFiniteNumber(service.price) ?? 0;
  const sqftRanges = getSqftRanges(service);

  if (!sqft || service.pricing_type !== 'variable' || !sqftRanges.length) {
    return resolvePayFrom(service, basePrice);
  }

  const range = findSqftRange(sqftRanges, sqft);
  if (range) {
    const tierPay = resolvePayFrom(range, toFiniteNumber(range.price) ?? basePrice);
    if (tierPay !== null) {
      return tierPay;
    }
  }

  return resolvePayFrom(service, range ? (toFiniteNumber(range.price) ?? basePrice) : basePrice);
}

/**
 * Calculate the duration for a service based on square footage
 */
export function calculateServiceDuration(service: ServiceWithPricing, sqft: number | null | undefined): number | null {
  const baseTime = service.delivery_time 
    ? (typeof service.delivery_time === 'string' ? parseInt(service.delivery_time) : service.delivery_time)
    : null;
  const sqftRanges = getSqftRanges(service);

  if (!sqft || service.pricing_type !== 'variable' || !sqftRanges.length) {
    return baseTime;
  }

  const range = findSqftRange(sqftRanges, sqft);
  const rangeDuration = range?.duration != null ? Number(range.duration) : null;
  return rangeDuration ?? baseTime;
}

/**
 * Get pricing info for a service at a given sqft
 * Returns an object with calculated price, photographer pay, and duration
 */
export function getServicePricingForSqft(
  service: ServiceWithPricing, 
  sqft: number | null | undefined
): {
  price: number;
  photographerPay: number | null;
  duration: number | null;
  isVariablePricing: boolean;
  matchedRange: SqftRange | null;
} {
  const isVariable = service.pricing_type === 'variable';
  const sqftRanges = getSqftRanges(service);
  const matchedRange = sqft && isVariable && sqftRanges.length
    ? findSqftRange(sqftRanges, sqft) 
    : null;
  
  return {
    price: calculateServicePrice(service, sqft),
    photographerPay: calculatePhotographerPay(service, sqft),
    duration: calculateServiceDuration(service, sqft),
    isVariablePricing: isVariable,
    matchedRange,
  };
}

/**
 * Format price for display
 */
export function formatPrice(price: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(price);
}

/**
 * Get price display string for a service
 * Shows the sqft-based price if applicable, otherwise the base price
 */
export function getServicePriceDisplay(service: ServiceWithPricing, sqft: number | null | undefined): string {
  if (hasAreaPricing(service) && !hasValidPricingArea(sqft)) return formatAreaRate(service);
  const price = calculateServicePrice(service, sqft);
  return formatPrice(price);
}
