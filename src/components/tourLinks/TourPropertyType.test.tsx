import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BrandedPage } from './BrandedPage';
import { GenericMLS } from './GenericMLS';
import { MlsCompliant } from './MlsCompliant';
import { normalizePublicTourData } from './publicTourData';
import { formatTourPropertyType } from './tourDisplayUtils';

vi.mock('@/lib/tourTracking', () => ({
  trackPageView: vi.fn(), trackMediaView: vi.fn(), trackLinkClick: vi.fn(), trackDownload: vi.fn(), trackShare: vi.fn(),
}));

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

const payload = {
  shoot: { id: 42, address: '42 Redwood Avenue', city: 'Austin', state: 'TX' },
  photos: ['https://example.test/property.jpg'],
  property_details: { property_type: 'Multi-Family Residential', propertyType: 'residential' },
};

describe.each([
  { Component: BrandedPage, route: 'branded' },
  { Component: MlsCompliant, route: 'mls' },
  { Component: GenericMLS, route: 'g-mls' },
])('Property type on /tour/$route', ({ Component, route }) => {
  it.each(['default', 'neo', 'landor', 'homeify', 'maison', 'ofen'])('shows one labeled fact on %s without a description', async style => {
    window.history.replaceState({}, '', '/tour/' + route + '?shootId=42');
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...payload, tour_style: style }) });
    vi.stubGlobal('fetch', request);
    render(<Component />);
    const label = await screen.findByText('Property type', { selector: 'dt' }, { timeout: 5000 });
    expect(label.nextElementSibling).toHaveTextContent('Multi-Family Residential');
    if (style === 'neo') expect(label.closest('#details')).not.toBeNull();
    if (style === 'default') expect(label.closest('#about')).not.toBeNull();
    expect(request).toHaveBeenCalledOnce();
  });

  it.each(['default', 'neo'])('omits an empty classification and booking category on %s', async style => {
    window.history.replaceState({}, '', '/tour/' + route + '?shootId=42');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      ...payload, tour_style: style, property_details: { property_type: ' ', propertyType: 'residential' },
    }) }));
    render(<Component />);
    await screen.findByRole('heading', { name: 'Gallery' });
    expect(screen.queryByText('Property type')).not.toBeInTheDocument();
    expect(screen.queryByText('Residential')).not.toBeInTheDocument();
  });
});

it.each([
  [{ property_type: '  Multi-Family Residential  ', propertyType: 'single_family' }, 'Multi-Family Residential', 'Multi-Family Residential'],
  [{ property_type: '', propertyType: 'single_family' }, 'single_family', 'Single Family'],
  [{ property_type: 'Commercial' }, 'Commercial', 'Commercial'],
  [{ propertyType: 'commercial' }, null, ''],
  [{ propertyType: ' RESIDENTIAL ' }, null, ''],
  [{ property_type: '   ' }, null, ''],
  [{}, null, ''],
] as const)('resolves public classification aliases consistently for %j', (details, saved, display) => {
  expect(normalizePublicTourData({ property_details: details }, 'branded').propertyDetails.property_type).toBe(saved);
  expect(formatTourPropertyType(details)).toBe(display);
});
