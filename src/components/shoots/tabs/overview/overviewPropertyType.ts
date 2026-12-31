export const overviewPropertyTypes = [
  'Single Family Residential',
  'Multi-Family Residential',
  'Condominium',
  'Townhouse',
  'Apartment',
  'Cooperative',
  'Manufactured Home',
  'Commercial',
  'Mixed Use',
  'Vacant Land',
];

export const getOverviewPropertyType = (details: Record<string, unknown>): string => {
  for (const value of [details.property_type, details.propertyType]) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
};
