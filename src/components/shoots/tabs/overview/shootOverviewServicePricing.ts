import { calculateServicePrice, hasAreaPricing } from '@/utils/servicePricing';
import type { ServiceOption } from './shootOverviewEditorSupport';

export const resolveServicePrice = (service: ServiceOption, sqft: number | null, overrideValue?: string) => {
  const serviceWithPrice = { ...service, price: service.price ?? 0 };
  const rawBasePrice = calculateServicePrice(serviceWithPrice, sqft);
  const basePrice = Number.isFinite(rawBasePrice) ? rawBasePrice : 0;
  const parsedOverride = overrideValue !== undefined && overrideValue !== '' ? Number(overrideValue) : NaN;
  const differsFromCatalog = hasAreaPricing(service)
    ? parsedOverride !== basePrice
    : (basePrice === 0 && parsedOverride > 0) || (basePrice > 0 && Math.abs(parsedOverride - basePrice) > 0.01);
  const hasOverride = Number.isFinite(parsedOverride) && differsFromCatalog;

  return {
    price: hasOverride ? parsedOverride : basePrice,
    basePrice,
    hasOverride,
  };
};
