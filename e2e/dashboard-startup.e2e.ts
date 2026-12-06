import { expect, test, type Page } from '@playwright/test';
import { dashboardMobileRowNames, installDashboardMobileFixtures } from './helpers/dashboard-mobile-fixtures';

async function holdRequest(page: Page, url: RegExp) {
  let requested = false;
  let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(url, async route => {
    requested = true;
    await gate;
    await route.fallback();
  });
  return { requested: () => requested, release };
}

test('preloads the requested Accounts route while waiting for permissions', async ({ page, baseURL }) => {
  await installDashboardMobileFixtures(page, baseURL, 'admin', true, ['accounts']);
  await page.route(/\/api\/admin\/users\/search(?:\?|$)/, route => route.fulfill({
    json: { users: [], meta: { total: 0, last_page: 1 } },
  }));
  const permissions = await holdRequest(page, /\/api\/me\/permissions(?:\?|$)/);
  const directory = await holdRequest(page, /\/api\/admin\/users\/search(?:\?|$)/);
  const accountsChunk = page.waitForResponse(/\/(?:assets\/Accounts-[^/?]+\.js|src\/pages\/Accounts\.tsx)(?:\?|$)/);
  const otherRouteChunks: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (/\/(?:assets\/(?:Dashboard|BookShoot|ShootHistory|Availability)-[^/]+\.js|src\/pages\/(?:Dashboard|BookShoot|ShootHistory|Availability)\.tsx)$/.test(path)) {
      otherRouteChunks.push(path);
    }
  });

  try {
    await page.goto('/accounts', { waitUntil: 'commit' });
    await expect.poll(permissions.requested, { timeout: 30_000 }).toBe(true);
    const response = await accountsChunk;
    expect(response.ok()).toBe(true);
    await response.finished();
    expect(directory.requested()).toBe(false);
    expect(otherRouteChunks).toEqual([]);

    permissions.release();
    await expect.poll(directory.requested).toBe(true);
    directory.release();
    await expect(page.getByRole('heading', { name: 'Accounts', exact: true })).toBeVisible();
  } finally {
    permissions.release();
    directory.release();
  }
});

test('shows dashboard cards while the overview, roster chunk and later shoot pages are still loading', async ({ page, baseURL }) => {
  await installDashboardMobileFixtures(page, baseURL, 'admin', true, [], { scheduledTwoPages: true });
  const app = await holdRequest(page, /\/(?:assets\/App-[^/?]+\.js|src\/App\.tsx)(?:\?|$)/);
  const overview = await holdRequest(page, /\/api\/dashboard\/overview(?:\?|$)/);
  const card = await holdRequest(page, /\/(?:assets\/AssignPhotographersCard-[^/?]+\.js|src\/components\/dashboard\/v2\/AssignPhotographersCard\.tsx)(?:\?|$)/);
  const laterShoots = await holdRequest(page, /\/api\/shoots\?(?=[^#]*\btab=scheduled\b)(?=[^#]*\bpage=2\b)/);
  const preloader = page.getByRole('status', { name: 'Loading R/E Pro Photos' });
  const upcoming = page.getByRole('heading', { name: dashboardMobileRowNames.firstShoot, exact: true });

  try {
    await page.goto('/', { waitUntil: 'commit' });
    await expect.poll(app.requested, { timeout: 30_000 }).toBe(true);
    await expect(page.locator('[data-app-preloader]')).toBeAttached();
    await expect(preloader).toBeVisible();
    await expect.poll(() => preloader.locator('img').evaluate((logo: HTMLImageElement) => logo.naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByText('Loading…', { exact: true })).toHaveCount(0);
    const originalPreloader = await preloader.elementHandle();

    app.release();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect.poll(overview.requested).toBe(true);
    await expect.poll(card.requested).toBe(true);
    await expect.poll(laterShoots.requested).toBe(true);
    await expect(preloader).toBeHidden();
    await expect(page.getByRole('button', { name: 'Log In' })).toHaveCount(0);
    await expect(upcoming).toBeVisible();
    expect(await originalPreloader?.evaluate(node => node.isConnected)).toBe(true);

    overview.release();
    laterShoots.release();
    card.release();

    const refresh = await holdRequest(page, /\/api\/client-requests(?:\?|$)/);
    try {
      await page.evaluate(() => window.dispatchEvent(new Event('shoot-request-updated')));
      await expect.poll(refresh.requested).toBe(true);
      await expect(preloader).toBeHidden();
      await expect(upcoming).toBeVisible();
    } finally {
      refresh.release();
    }
  } finally {
    app.release();
    overview.release();
    laterShoots.release();
    card.release();
  }
});

test('reveals the dashboard retry action when the initial overview fails', async ({ page, baseURL }) => {
  await installDashboardMobileFixtures(page, baseURL, 'admin', true);
  let failOverview = true;
  await page.route(/\/api\/dashboard\/overview(?:\?|$)/, route => failOverview
    ? route.fulfill({ status: 503, body: 'Service unavailable' })
    : route.fallback());

  await page.goto('/dashboard');
  await expect(page.getByText('Error loading dashboard:', { exact: true })).toBeVisible();
  await expect(page.getByRole('status', { name: 'Loading R/E Pro Photos' })).toBeHidden();

  failOverview = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByText('Error loading dashboard:', { exact: true })).toBeHidden();
});
