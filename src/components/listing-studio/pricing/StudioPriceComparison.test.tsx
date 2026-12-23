import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { StudioCatalog } from '@/types/listingStudioClient';
import fixtures from '../client/studioFixtures.test-data.json';
import { StudioPriceComparison } from './StudioPriceComparison';

const catalog = fixtures.catalog as StudioCatalog;
afterEach(cleanup);

it('uses the current plan for management and opens other plans for review without billing', () => {
  const manage = vi.fn();
  render(<StudioPriceComparison catalog={catalog} currentCode="pro" onManage={manage} />);
  expect(screen.getByRole('button', { name: 'Compare plans' })).toHaveAttribute('aria-expanded', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'View Studio' }));
  expect(screen.getByRole('dialog', { name: 'Studio plan' })).toHaveTextContent('$375');
  expect(manage).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.click(screen.getByRole('button', { name: 'Manage plan' }));
  expect(manage).toHaveBeenCalledOnce();
});

it('uses credit cost for photo quantities and the cheapest available price for individual edits', () => {
  const pricing = structuredClone(catalog);
  pricing.services[0].aiCreditCents = 1700;
  pricing.services.find(s => s.id === 'grass')!.aiAvailable = false;
  render(<StudioPriceComparison catalog={pricing} onChoose={vi.fn()} />);
  expect(within(screen.getByRole('article', { name: 'Starter' })).getByText('3 photos')).toBeVisible();
  const photo = within(screen.getByRole('article', { name: 'Pay per photo' }));
  expect(photo.getByText('$10', { selector: '.ls-price strong' })).toBeVisible();
  fireEvent.click(photo.getByRole('button', { name: 'View photo rates' }));
  expect(screen.getByRole('button', { name: 'Per photo' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Temporarily unavailable' })).toBeDisabled();
});

it('rounds the discount before subtracting it and includes the optional revision in the estimate', () => {
  const pricing = structuredClone(catalog);
  pricing.services[0].revisionBasePriceCents = 1505;
  render(<StudioPriceComparison catalog={pricing} currentCode="studio" />);
  fireEvent.click(screen.getByRole('button', { name: 'Per photo' }));
  const staging = within(screen.getByRole('article', { name: 'Virtual staging' }));
  fireEvent.click(staging.getByRole('button', { name: 'View edit cost' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('$10.53');
  expect(screen.getByRole('dialog')).toHaveTextContent('$25.53');
});

it('does not offer checkout when the catalog disables it', () => {
  render(<StudioPriceComparison catalog={{ ...catalog, checkoutAvailable: false }} onChoose={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Choose Pro' })).toBeDisabled();
});
