import { describe, expect, it } from 'vitest';
import { extractAptSuite, buildDetailsFromSuggestion } from './addressLookup';

describe('booking address selection', () => {
  it.each([
    ['1101 Steelton Ave', '1101 Steelton Avenue'],
    ['506 Eastern Ave NE', '506 Eastern Ave NE'],
    ['10 Steeple Ct', '10 Steeple Court'],
    ['44 Unity Rd', '44 Unity Road'],
    ['22 Captain St', '22 Captain Street'],
    ['12 Main Steelton', '12 Main Steelton'],
  ])('preserves %s through lookup and booking', (input, expected) => {
    const details = buildDetailsFromSuggestion({
      place_id: 'test', description: input, main_text: input, secondary_text: '', types: ['address'],
    });
    expect(details.apt_suite).toBeUndefined();
    expect(extractAptSuite(details.address!)).toEqual({ streetAddress: expected, aptSuite: '' });
  });

  it.each(['Ste. 4B', 'Suite 4B', 'Apt 4B', 'Apartment 4B', 'Unit #4B', '#4B', 'Ste4B'])(
    'keeps a real unit for %s', marker => {
      expect(extractAptSuite('506 Eastern Ave NE ' + marker)).toEqual({
        streetAddress: '506 Eastern Ave NE', aptSuite: '4B',
      });
    },
  );
});
