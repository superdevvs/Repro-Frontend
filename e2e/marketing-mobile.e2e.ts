import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { installStudioFixtures, workspaceFixture } from './helpers/studio-v4-fixtures';
import fixtures from '../src/components/listing-studio/client/studioFixtures.test-data.json' with { type: 'json' };

test.use({ video: 'off', serviceWorkers: 'block', hasTouch: true });

async function setup(page: Page, baseURL: string | undefined, role: 'client' | 'admin' | 'editing_manager') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
  );
  await installStudioFixtures(page, baseURL, [workspaceFixture()], role);
  const photos = [
    'hero-after',
    'workflow-photo-enhancement',
    'selected-shoot',
    'workflow-twilight',
    'hero-before',
    'workflow-listing-video',
  ];
  const listing = {
    id: '42',
    shootId: 42,
    address: '8704 Margaret Lane',
    city: 'Georgetown',
    state: 'TX',
    zip: '78626',
    client: 'Avery Blake',
    coverId: '101',
    assetCount: photos.length,
    assets: photos.map((src, i) => ({
      id: 'f' + String(i).padStart(43, '0'),
      fileId: 101 + i,
      mime: 'image/webp',
      name: 'Photo ' + i,
      thumbnail: '/studio-assets/' + src + '.webp',
    })),
  };
  await page.route('**/api/listing-studio/client/**', (r) =>
    r.fulfill({
      json: {
        data: r.request().url().endsWith('catalog')
          ? fixtures.catalog
          : r.request().url().endsWith('account')
            ? fixtures.account
            : { orders: [] },
      },
    }),
  );
  await page.route('**/api/marketing-studio/media*', (r) =>
    r.fulfill({ json: { listings: [listing], hasMore: false } }),
  );
  await page.route('**/api/marketing-studio/robbie/projects*', (r) =>
    r.fulfill({ json: { projects: [], has_more: false } }),
  );
  const drafts: Record<string, unknown>[] = [];
  await page.route('**/api/social-studio/**', (r) => {
    const req = r.request();
    const path = new URL(req.url()).pathname;
    const data = (value: unknown) => r.fulfill({ json: { data: value } });
    if (path.endsWith('/listings')) return data({ listings: [listing], hasMore: false });
    if (path.endsWith('/listings/42')) return data(listing);
    if (path.includes('/assets/'))
      return r.fulfill({ path: resolve('public/studio-assets/hero-after.webp'), contentType: 'image/webp' });
    if (path.endsWith('/designs') && req.method() === 'POST') {
      const entry = {
        ...req.postDataJSON(),
        id: String(drafts.length + 1),
        version: 1,
        updatedAt: '2026-12-01T10:00:00Z',
      };
      drafts.push(entry);
      return data(entry);
    }
    return data(path.endsWith('/designs') ? drafts : []);
  });
  return { errors, drafts };
}
async function check(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  const main = page.locator('main[aria-label="Marketing Studio"]');
  await expect(main).toHaveCount(1);
  expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  if (process.env.E2E_EVIDENCE_DIR)
    await page.screenshot({
      animations: 'disabled',
      path: resolve(process.env.E2E_EVIDENCE_DIR, name + '.png'),
    });
}

for (const [role, width, height] of [
  ['client', 390, 844],
  ['editing_manager', 320, 740],
  ['admin', 844, 390],
  ['editing_manager', 768, 1024],
  ['admin', 1440, 900],
] as const) {
  test('standalone studio ' + role + ' ' + width, async ({ page, baseURL }) => {
    const { errors, drafts } = await setup(page, baseURL, role);
    await page.setViewportSize({ width, height });
    await page.goto('/marketing-studio');
    const mobile = width < 768 || (width <= 1024 && height <= 500);
    const nav = page.getByRole('navigation', { name: 'Marketing Studio', exact: true });
    await expect(page.getByTestId('application-sidebar')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/dashboard');
    await expect(nav.getByRole('link')).toHaveCount(mobile ? 5 : 4);
    await expect(page.getByRole('heading', { name: '8704 Margaret Lane' })).toBeVisible();
    await check(page, 'home-' + width);
    if (mobile) {
      await page.getByRole('button', { name: '6 photos' }).tap();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('8704 Margaret Lane').first()).toBeVisible();
      await check(page, 'shoot-' + width);
      await dialog.getByRole('button', { name: 'Filters' }).tap();
      await expect(dialog.getByText('Photographer', { exact: true })).toHaveCount(role === 'client' ? 0 : 1);
      await dialog.getByRole('button', { name: 'Filters' }).tap();
      await dialog.getByRole('button', { name: /8704 Margaret Lane/ }).tap();
      for (const i of [0, 1, 2])
        await dialog.getByRole('button', { name: 'Select Photo ' + i, exact: true }).tap();
      await check(page, 'media-' + width);
      await dialog.getByRole('button', { name: 'Use selected photos' }).tap();
      await expect(dialog).toBeHidden();
      await page.getByRole('link', { name: 'Campaign', exact: true }).tap();
      await page.getByRole('button', { name: 'Open house', exact: true }).tap();
      await check(page, 'campaign-' + width);
      await page.getByRole('button', { name: 'Create 4 designs' }).tap();
      await expect(page.getByText('Review your designs')).toBeVisible();
      expect(drafts).toHaveLength(3);
      await page.getByRole('link', { name: 'View projects' }).tap();
      await expect(page.getByRole('link', { name: /8704 Margaret Lane/ })).toHaveCount(4);
      await check(page, 'projects-' + width);
      await page.getByRole('link', { name: 'Back to Marketing Studio' }).tap();
      await check(page, 'resume-' + width);
    }
    await nav.getByRole('link', { name: 'Listings' }).tap();
    if (mobile) await expect(page.getByRole('heading', { name: 'Luxury Listing Studio' })).toBeVisible();
    else await expect(page.getByRole('heading', { name: 'Edit listing photos' })).toBeVisible();
    await check(page, 'listing-' + width);
    if (mobile) {
      await page.getByRole('link', { name: 'See all', exact: true }).tap();
      await expect(page.getByRole('heading', { name: 'Photo ideas' })).toBeVisible();
      await check(page, 'ideas-' + width);
    }
    await nav.getByRole('link', { name: 'Marketing Studio home' }).tap();
    await page.getByRole('link', { name: 'Back to dashboard' }).tap();
    await expect(page).toHaveURL(/\/dashboard/);
    expect(errors).toEqual([]);
  });
}
test('old studio links redirect to listing without losing workspace or hash', async ({ page, baseURL }) => {
  const { errors } = await setup(page, baseURL, 'admin');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/ai-editing?workspace=ws-fixture-1#open');
  await expect(page).toHaveURL(/marketing-studio\/listing\?workspace=ws-fixture-1#open/);
  await expect(page.getByRole('region', { name: 'Editing workspace' })).toBeVisible();
  await expect(page.getByText('Opening your workspace…')).toHaveCount(0);
  await check(page, 'workspace');
  await page.goto('/ai-editing');
  await expect(page).toHaveURL(/marketing-studio\/listing$/);
  await expect(page.getByRole('heading', { name: 'Luxury Listing Studio' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Ask Robbie about this listing' }).fill('Keep the existing roof');
  await page.getByRole('button', { name: 'Send to Robbie' }).tap();
  await expect(page.getByRole('textbox', { name: 'Describe your edit' })).toHaveValue(
    'Keep the existing roof',
  );
  expect(errors).toEqual([]);
});
