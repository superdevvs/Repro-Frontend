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
  const studio = await installStudioFixtures(page, baseURL, [workspaceFixture()], role);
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
      return r.fulfill({
        path: resolve('public/studio-assets/hero-after.webp'),
        contentType: 'image/webp',
      });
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
    return data(path.endsWith('/designs') ? drafts.map((draft) => ({ isDraft: true, ...draft })) : []);
  });
  return { errors, drafts, studio };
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
    const nav = page.getByRole('navigation', {
      name: 'Marketing Studio',
      exact: true,
    });
    await expect(page.getByTestId('application-sidebar')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/dashboard');
    await expect(nav.getByRole('link')).toHaveCount(5);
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
    await expect(page.getByRole('heading', { name: 'Listing Studio', exact: true })).toBeVisible();
    await expect(page.getByRole('slider', { name: /before and after/ })).toHaveCount(12);
    await check(page, 'listing-' + width);
    if (mobile) {
      if (role === 'client') {
        // This fixture can use listing tools but has no access to the Robbie chat route.
        await expect(page.getByRole('button', { name: 'Send to Robbie' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'New edit' })).toBeEnabled();
      }
      await page.getByRole('button', { name: /^Compare Twilight/ }).first().tap({position: {x: 40, y: 55}});
      await expect(page.getByRole('dialog').getByRole('slider')).toBeVisible();
      await check(page, 'ideas-' + width);
      await page.keyboard.press('Escape');
    }
    await nav.getByRole('link', { name: 'Marketing Studio home' }).tap();
    await page.getByRole('link', { name: 'Back to dashboard' }).tap();
    await expect(page).toHaveURL(/\/dashboard/);
    expect(errors).toEqual([]);
  });
}
for (const [width, height, theme] of [
  [1366, 560, 'dark'],
  [1280, 800, 'light'],
  [390, 844, 'dark'],
  [320, 640, 'light'],
  [900, 760, 'dark'],
] as const) {
  test('property desk navigation and comparison draft ' + width, async ({ page, baseURL }) => {
    const { errors, drafts } = await setup(page, baseURL, 'client');
    await page.setViewportSize({ width, height });
    await page.addInitScript(mode => localStorage.setItem('theme', mode), theme);
    await page.goto('/marketing-studio/social');
    const nav = page.getByRole('navigation', { name: 'Marketing Studio', exact: true });
    for (const [name, link] of [
      ['Social Studio', 'Social Media Studio'],
      ['Print Studio', 'Print Studio'],
      ['Listing Studio', 'Listings'],
    ]) {
      if (name !== 'Social Studio') await nav.getByRole('link', { name: link, exact: true }).click();
      await expect(page.getByRole('heading', {name, exact: true})).toBeVisible();
      await expect(nav).toHaveCount(1);
      if (name === 'Social Studio') await expect(page.getByRole('heading', {name:'This week'})).toBeVisible();
      if (name === 'Listing Studio') await expect(page.getByRole('slider')).toHaveCount(12);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, img => img.loading !== 'lazy' ? img.decode() : undefined));
      });
      await check(page, name.split(' ')[0] + '-' + theme + '-' + width);
    }
    const input = page.getByRole('textbox', { name: 'Describe your edit' });
    await input.fill('Change the sky');
    await input.press('Enter');
    const draft = page.getByRole('textbox', {name: 'Edit request'});
    await expect(draft).toHaveValue('Change the sky');
    await draft.fill('Stage the empty room');
    await page.keyboard.press('Escape');
    await expect(input).toHaveValue('Stage the empty room');
    await page.reload();
    await expect(input).toHaveValue('Stage the empty room');
    expect(drafts).toHaveLength(0);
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
  await expect(page.getByRole('heading', { name: 'Listing Studio', exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Describe your edit' }).fill('Keep the existing roof');
  await page.getByRole('button', { name: 'Review your edit' }).tap();
  await page.getByRole('button', { name: 'Open request in photo editor' }).tap();
  await expect(page.getByRole('tab', { name: 'Image', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('textbox', { name: 'Describe your edit' })).toHaveValue(
    'Keep the existing roof',
  );
  expect(errors).toEqual([]);
});

test('mobile campaign drafts survive an old page, filters, a partial retry and reload', async ({
  page,
  baseURL,
}) => {
  const { errors, drafts } = await setup(page, baseURL, 'client');
  await page.setViewportSize({ width: 320, height: 640 });
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' });
  const link = (name: string) => page.getByRole('link', { name, exact: true });
  const created = page.getByRole('link', { name: /8704 Margaret Lane/ });
  await page.route('**/api/marketing-studio/robbie/projects*', (route) => {
    const page = new URL(route.request().url()).searchParams.get('page');
    return route.fulfill({ json: { projects: [], has_more: page === '1' } });
  });
  let failStory = true;
  await page.route('**/api/social-studio/designs', (route) => {
    if (
      route.request().method() === 'POST' &&
      failStory &&
      route.request().postDataJSON().format === 'story'
    ) {
      failStory = false;
      return route.fulfill({ status: 503, json: { message: 'Try again' } });
    }
    return route.fallback();
  });
  await page.goto('/marketing-studio');
  await button('6 photos').tap();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /8704 Margaret Lane/ }).tap();
  for (const i of [0, 1, 2]) await button('Select Photo ' + i).tap();
  await button('Use selected photos').tap();
  await link('Search projects').tap();
  await button('Older').tap();
  await expect(button('Newer')).toBeEnabled();
  await button('Print').tap();
  await page.getByRole('searchbox', { name: 'Search projects' }).fill('Old campaign');
  await link('Back to Marketing Studio').tap();
  await link('Campaign').tap();
  const formats = [/^Post /, /^Story /, /^Carousel /, /^Flyer /];
  for (const format of formats) await button(format).tap();
  await expect(button('Select at least one design')).toBeDisabled();
  await expect(page.getByText('Review your designs')).toHaveCount(0);
  for (const format of formats) await button(format).tap();
  await button('Create 4 designs').tap();
  await expect(page.getByRole('alert')).toContainText('Could not finish');
  expect(drafts).toHaveLength(1);
  await button('Create 3 designs').tap();
  await link('View projects').tap();
  expect(drafts.map((d) => d.format)).toEqual(['image', 'story', 'carousel']);
  await expect(page.getByRole('searchbox', { name: 'Search projects' })).toHaveValue('');
  await expect(button('All')).toHaveAttribute('aria-pressed', 'true');
  await expect(button('Newer')).toBeDisabled();
  await expect(created).toHaveCount(4);
  const filters = page.getByRole('group', { name: 'Project filters' });
  expect(await filters.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  for (const [name, count] of [
    ['Drafts', 4],
    ['Social', 3],
    ['Print', 1],
  ] as const) {
    await button(name).tap();
    await expect(created).toHaveCount(count);
  }
  await page.getByRole('searchbox', { name: 'Search projects' }).fill('Old campaign');
  await button('Show all projects').tap();
  await expect(created).toHaveCount(4);
  await expect(created.locator('img')).toHaveCount(3);
  drafts[1].isDraft = false;
  await page.reload();
  await button('Drafts').tap();
  await expect(created).toHaveCount(3);
  await expect(page.getByRole('link', { name: /8704 Margaret Lane · Story/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('retry a listing before sending Robbie the selected photos, their order and the video prompt', async ({
  page,
  baseURL,
}) => {
  const { errors, studio } = await setup(page, baseURL, 'admin');
  await page.setViewportSize({ width: 390, height: 844 });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const input = page.getByRole('textbox', {
    name: 'Describe your edit',
  });
  const prompt = 'Start in the foyer and move toward the garden';
  await page.goto('/marketing-studio');
  await button('6 photos').tap();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /8704 Margaret Lane/ })
    .tap();
  for (const i of [2, 1, 4, 0]) await button('Select Photo ' + i).tap();
  await button('Use selected photos').tap();
  await page.getByRole('link', { name: 'Listings', exact: true }).tap();
  const pill = page.getByRole('button', {
    name: /8704 Margaret Lane.*4 selected/,
  });
  await expect(pill).toBeVisible();

  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let offline = true;
  await page.route('**/api/marketing-studio/media*', async (route) => {
    if (!offline) return route.fallback();
    await held;
    await route.fulfill({ status: 503, json: { message: 'Offline' } });
  });
  await page.reload();
  await expect(button('Restoring photos…')).toBeVisible();
  await input.fill(prompt);
  await expect(button('Review your edit')).toBeDisabled();
  await expect(button('Restoring photos…')).toBeDisabled();
  await button('New edit').tap();
  for (const name of ['Photo editor', 'Video editor', 'Choose a listing photo'])
    await expect(page.getByRole('menuitem', { name })).toBeDisabled();
  await page.keyboard.press('Escape');
  await input.press('Enter');
  await expect(input).toHaveValue(prompt);
  release();
  await expect(button('Try again')).toBeVisible();
  await expect(button('Review your edit')).toBeDisabled();
  offline = false;
  await button('Try again').tap();
  await expect(pill).toBeVisible();
  await expect(input).toHaveValue(prompt);

  await page.route('**/api/studio/workspaces/capabilities', (route) =>
    route.fulfill({
      json: {
        data: {
          presets: {
            walkthrough: { ready: true },
            'video-editor': { ready: true },
          },
        },
      },
    }),
  );
  await page.route('**/api/studio/videos/catalog', (route) =>
    route.fulfill({
      json: { data: { libraryVersion: 1, effects: [] } },
    }),
  );
  await button('New edit').tap();
  await page.getByRole('menuitem', { name: 'Video editor' }).tap();
  await expect(page.getByRole('dialog', { name: '8704 Margaret Lane' })).toBeVisible();
  await button('Use 4 photos').tap();
  await expect(page.getByRole('textbox', { name: 'Describe your edit' })).toHaveValue(prompt);
  await page
    .getByRole('region', { name: 'Video styles' })
    .getByRole('button', { name: /Listing films Clean Listing Tour/ })
    .tap();
  await expect.poll(() => studio.workspaces.size).toBe(2);
  const created = studio.workspaces.get('ws-created-2')!;
  expect(created.media.map((m) => m.fileId)).toEqual([103, 102, 105, 101]);
  expect(created.config.prompt).toBe(prompt);
  expect(studio.requests.filter((r) => /\/(generate|prepare|revisions)$/.test(r.path))).toHaveLength(0);
  expect(errors).toEqual([]);
});
