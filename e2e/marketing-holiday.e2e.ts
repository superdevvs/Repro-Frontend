import { expect, test } from '@playwright/test';
import { installStudioFixtures } from './helpers/studio-v4-fixtures';
import fixtures from '../src/components/listing-studio/client/studioFixtures.test-data.json' with { type: 'json' };

test.use({ video: 'off', serviceWorkers: 'block' });

const listing = {
  id: 'l' + 'x'.repeat(43), shootId: 42, address: '8704 Margaret Lane', city: 'Georgetown', state: 'TX', zip: '78626',
  assetCount: 1, coverId: 'front', assets: [{ id: 'front', fileId: 101, mime: 'image/webp', name: 'Front.webp' }],
};
const date = '2026-12-23T12:00:00Z';
const period = { startsOn: '2026-12-01', endsOn: '2027-01-06' };
const holiday = { id: 'holiday', label: 'Christmas weather', enabled: true, remaining: 3, limit: 3,
  availableUntil: '2027-01-07T05:00:00Z', recipe_version: 'lightbox-v2' };

for (const role of ['client', 'admin', 'editing_manager', 'superadmin'] as const) {
  test('Marketing listing photo and seasonal controls for ' + role, async ({ page, baseURL }) => {
    await page.setViewportSize(role === 'client' || role === 'editing_manager'
      ? { width: 390, height: 844 } : { width: 1440, height: 920 });
    await page.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
    await installStudioFixtures(page, baseURL, [], role);
    await page.addInitScript(() => localStorage.setItem('onboarding_complete', 'true'));
    await page.route('**/api/voice/browser/config', route => route.fulfill({ json: { ready: false, blockers: [], presence_verification: 'provider' } }));
    let paused = false;
    const changes: boolean[] = [];
    const generations: string[] = [];
    await page.route('**/api/listing-studio/client/**', route => {
      const url = new URL(route.request().url());
      if (route.request().method() !== 'GET') generations.push(url.pathname);
      const data = url.pathname.endsWith('account') ? fixtures.account : url.pathname.endsWith('catalog') ? fixtures.catalog : null;
      return route.fulfill({ json: { data } });
    });
    await page.route('**/api/marketing-studio/insights*', route => route.fulfill({json: {
      days: 30, asOf: date, projects: 36, byFormat: { print: 8, reel: 12, presentation: 3, book: 4, social: 9 },
      socialDesigns: 11, socialPosts: 8, publishedPosts: 7, photoOrders: 26, holidayOrders: 8,
      completedOrders: 25, videoRenders: 18, previews: 90, holidayPreviews: 31, publishedPreviews: 48,
      requests: 12, revisions: 9, current: { activeSubscriptions: 37, pendingRequests: 3, openRevisions: 4,
        ordersNeedingAttention: 0, postsNeedingAttention: 1 }, recent: [],
    }}));
    await page.route('**/api/marketing-studio/holiday', route => {
      if (route.request().method() === 'PUT') {
        paused = route.request().postDataJSON().paused;
        changes.push(paused);
      }
      return route.fulfill({ json: { ...period, paused, inSeason: true, ordersEnabled: !paused, previewsEnabled: !paused } });
    });
    await page.route('**/api/social-studio/listings*', route => route.fulfill({ json: { data: { listings: [listing], hasMore: false } } }));
    await page.route('**/api/social-studio/listings/*', route => route.fulfill({ json: { data: listing } }));
    await page.route('**/api/shoots/42/files?*', route => route.fulfill({ json: { data: [101, 102].map(id => ({
      id, shoot_id: 42, filename: id === 101 ? 'Front.webp' : 'Private.webp', workflow_stage: 'verified',
      file_type: 'image/webp', media_type: 'edited', grid_url: '/studio-assets/hero-after.webp',
      web_url: '/studio-assets/hero-after.webp', can_interact: true, can_download: true,
    })) }}));
    await page.route('**/api/shoots/42/files/101/ai-edits*', route => {
      if (route.request().method() !== 'GET') generations.push(route.request().url());
      return route.fulfill({ json: { data: {
        source: {kind: 'delivered', version: 1, signature: 'test-source'}, destination: 'versions',
        scene: { scene: 'exterior', status: 'ready', signals: { lawn: true }, tools: ['holiday'], suggestions: [] },
        tools: [holiday], jobs: [],
      }}});
    });
    await page.goto('/marketing-studio/listing?listing=' + listing.id);
    const insights = page.getByRole('link', { name: 'Insights', exact: true });
    await expect(page.getByRole('button', { name: 'Edit Front.webp' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit Private.webp' })).toHaveCount(0);
    if (role === 'client') {
      await expect(insights).toHaveCount(0);
      await page.getByRole('button', { name: 'All listings' }).click();
      await expect(page.getByRole('heading', { name: 'Choose a listing' })).toBeVisible();
      await page.goto('/marketing-studio/listing?listing=' + listing.id);
    } else {
      await insights.click();
      await expect(page.getByText(/31 holiday/)).toBeVisible();
      await page.getByRole('button', { name: 'Pause preset' }).click();
      expect(changes).toEqual([]);
      await page.getByRole('button', { name: 'Confirm pause' }).click();
      await expect(page.getByRole('button', { name: 'Resume preset' })).toBeVisible();
      await page.reload();
      await page.getByRole('button', { name: 'Resume preset' }).click();
      await page.getByRole('button', { name: 'Confirm resume' }).click();
      await expect(page.getByRole('button', { name: 'Pause preset' })).toBeVisible();
      expect(changes).toEqual([true, false]);
      await page.goto('/marketing-studio/listing?listing=' + listing.id);
    }
    await page.getByRole('button', { name: 'Edit Front.webp' }).click();
    await page.getByRole('button', { name: /Christmas weather,/ }).click();
    await page.getByText('No snow', { exact: true }).click();
    await page.getByText('Maximum', { exact: true }).click();
    await expect(page.getByText(/snow sculptures on clear ground/i)).toBeVisible();
    await expect(page.getByText(/Image unavailable/)).toHaveCount(0);
    const santa = page.getByRole('switch', { name: 'Add Santa' });
    await santa.click();
    const video = page.getByRole('radio', { name: /Photo \+ video/ });
    await expect(video).toBeChecked();
    const summary = page.locator('.holiday-controls [aria-live]');
    const previous = await summary.innerText();
    await page.getByRole('button', { name: 'Randomize', exact: true }).click();
    await expect(summary).not.toHaveText(previous);
    await expect(santa).toBeChecked();
    await expect(video).toBeChecked();
    expect(generations).toEqual([]);
  });
}
