import type { AreaPricingFields } from '@/utils/servicePricing';

export type CatalogPricing = AreaPricingFields & {
  pricing_type?: 'fixed' | 'variable';
  price: string;
  delivery_time?: string;
};

export function areaRateError(service: CatalogPricing): string | null {
  if (!service.area_unit) return null;
  const rate = String(service.area_rate ?? '').trim();
  if (Number(rate) > 99999999.9999) return 'Enter a rate of $99,999,999.9999 or less.';
  if (!/^(?:\d+(?:\.\d{0,4})?|\.\d{1,4})$/.test(rate) || Number(rate) <= 0) {
    return 'Enter a rate greater than zero with up to four decimal places.';
  }
  return null;
}

export function catalogPricePayload(service: CatalogPricing) {
  return {
    pricing_type: service.pricing_type ?? 'fixed',
    price: service.area_unit ? 0 : Number(service.price || 0),
    area_unit: service.area_unit ?? null,
    area_rate: service.area_unit ? Number(service.area_rate) : null,
  };
}
