type TourTypeFields = { property_type?: unknown; propertyType?: unknown };

/** The camelCase field may only describe the booking category. */
export function resolveTourPropertyType(details?: TourTypeFields | null): string | null {
  const saved = details?.property_type;
  if (typeof saved === 'string' && saved.trim()) return saved.trim();
  const legacy = typeof details?.propertyType === 'string' ? details.propertyType.trim() : '';
  return legacy && !/^(residential|commercial)$/i.test(legacy) ? legacy : null;
}
