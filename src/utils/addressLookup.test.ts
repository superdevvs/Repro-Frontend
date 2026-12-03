import { describe, expect, it } from 'vitest';
import { buildDetailsFromSuggestion, buildNormalizedPropertyDetails } from './addressLookup';

const suggestion = {
  place_id: 'warehouse', description: '40 Market St', main_text: '40 Market St',
  secondary_text: 'Baltimore, MD', types: ['street_address'],
};

describe('property size from address lookup', () => {
  it('keeps a rejected provider size out of every pricing fallback', () => {
    const raw = { sqft: 2000000, livingArea: 2000000, squareFeet: 2000000, square_feet: 2000000,
      living_area: 2000000, lotSize: 2200000, bedrooms: 4 };
    const details = buildDetailsFromSuggestion(suggestion, { property_details: raw });
    expect(details.sqft).toBeUndefined();
    expect(details.property_details).toEqual({ lotSize: 2200000, bedrooms: 4 });
    expect(buildNormalizedPropertyDetails(details)).not.toHaveProperty('sqft');
    expect(raw.sqft).toBe(2000000);
  });

  it('retains a plausible building size alongside the separate lot size', () => {
    const details = buildDetailsFromSuggestion(suggestion, { property_details: { livingArea: 48000, lotSize: 110000 } });
    expect(details.sqft).toBe(48000);
    expect(buildNormalizedPropertyDetails(details)).toMatchObject({ sqft: 48000, squareFeet: 48000, lotSize: 110000 });
  });
});
