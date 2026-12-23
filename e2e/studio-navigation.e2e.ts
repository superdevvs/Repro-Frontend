import { expect, test } from '@playwright/test';

import { installStudioFixtures } from './helpers/studio-v4-fixtures';
import fixtures from '../src/components/listing-studio/client/studioFixtures.test-data.json' with { type: 'json' };

test.use({ video: 'off', serviceWorkers: 'block' });

test.describe('AI Editing Studio shell', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await page.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
    await page.addInitScript(() => localStorage.setItem('onboarding_complete', 'true'));
  });

  test('keeps one application sidebar across Image, Video and Listing Studio', async ({ page, baseURL }) => {
    await installStudioFixtures(page, baseURL);
    await page.route('**/api/listing-studio/catalog', route => route.fulfill({
      json: { data: { billing: fixtures.catalog } },
    }));
    await page.goto('/ai-editing?d=command-center');

    const sidebar = page.getByTestId('application-sidebar');
    await expect(sidebar).toHaveCount(1);
    await expect(sidebar.getByRole('link', { name: 'Listing Studio', exact: true })).toHaveCount(0);
    const sections = page.getByRole('tablist', { name: 'AI Editing sections' });
    await expect(sections.getByRole('tab')).toHaveText(['Image', 'Video']);
    await expect(sections.getByRole('tab', { name: 'Image', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('combobox', { name: 'Editing preset' })).toContainText('Listing ready');

    await sections.getByRole('tab', { name: 'Video', exact: true }).click();
    await expect(sections.getByRole('tab', { name: 'Video', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('combobox', { name: 'Editing preset' })).toContainText('Walkthrough');
    await page.getByRole('button', { name: 'Editing history' }).click();
    await expect(page.getByRole('heading', { name: 'Your editing history' })).toBeVisible();
    await page.getByRole('button', { name: 'Back to Studio' }).click();
    await expect(page.getByRole('textbox', { name: 'Describe your edit' })).toBeVisible();

    await page.goto('/ai-editing?section=listing-studio');
    await expect(page).toHaveURL(/marketing-studio\/listing\/manage/);
    await expect(page.getByRole('heading', { name: 'Monthly client plans' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Studio revisions' })).toHaveAttribute('href', '/dashboard?requests=editing&editingSource=studio');
    await expect(sidebar).toHaveCount(1);
    await expect(sidebar.getByRole('link', { name: 'Marketing Studio', exact: true })).toHaveAttribute('data-sidebar-active', 'true');
  });

  test('offers the Studio revisions workflow to editing managers', async ({ page, baseURL }) => {
    await installStudioFixtures(page, baseURL, [], 'editing_manager');
    await page.route('**/api/listing-studio/catalog', route => route.fulfill({
      json: { data: { billing: fixtures.catalog } },
    }));
    await page.goto('/marketing-studio/listing/manage');
    await expect(page.getByRole('link', { name: 'Studio revisions' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Monthly client plans' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Insights' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Generation credits' })).toHaveCount(0);
    await expect(page.getByTestId('application-sidebar').getByRole('link', { name: 'Listing Studio', exact: true })).toHaveCount(0);
  });

  test('offers the client a single Marketing Studio shortcut', async ({ page, baseURL }) => {
    await installStudioFixtures(page, baseURL, [], 'client');
    await page.route('**/api/listing-studio/client/account', route => route.fulfill({ json: { data: fixtures.account } }));
    await page.goto('/ai-editing?section=listing-studio');
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('tablist', { name: 'AI Editing sections' })).toHaveCount(0);
    await expect(page.getByTestId('application-sidebar').getByRole('link', { name: 'Marketing Studio', exact: true })).toHaveAttribute('href', '/marketing-studio');
  });
});
