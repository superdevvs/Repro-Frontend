import { expect, test } from '@playwright/test';
import { installDashboardMobileFixtures } from './helpers/dashboard-mobile-fixtures';

const address = 'Delivered sticky tabs test';
const deliveredAt = '2026-12-05T15:00:00Z';
const shoots = Array.from({ length: 12 }, (_, index) => ({
  id: 950001 + index,
  address: `${address} ${index + 1}`,
  city: 'Austin',
  state: 'TX',
  zip: '78701',
  scheduled_date: '2026-12-05',
  status: 'delivered',
  workflow_status: 'delivered',
  completed_at: deliveredAt,
  admin_verified_at: deliveredAt,
  hero_image: '/studio-assets/hero-after.webp',
  client: { id: 940001, name: 'Fixture Client' },
  services: [{ id: 1, name: 'Photography' }],
}));

const viewports = [
  { width: 1440, view: 'list' },
  { width: 1440, view: 'photos' },
  { width: 1280, view: 'photos', path: '/shoot-history/' },
  { width: 1279, view: 'photos' },
  { width: 1100, view: 'photos' },
  { width: 844, height: 390, view: 'photos' },
  { width: 720, view: 'photos' },
  { width: 390, view: 'photos' },
  { width: 375, view: 'photos', path: '/Shoot-History/' },
  { width: 320, view: 'photos' },
];

for (const { width, height = 700, view, path = '/shoot-history' } of viewports) {
  test(`Delivered ${view} tabs stay flush when scrolling up and down at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height });
    await installDashboardMobileFixtures(page, baseURL, 'admin', true);
    await page.route('**/api/shoots?**', async route => {
      const request = route.request();
      if (request.method() !== 'GET' || new URL(request.url()).searchParams.get('tab') !== 'delivered') {
        return route.fallback();
      }

      await route.fulfill({
        json: {
          data: shoots,
          meta: { current_page: 1, last_page: 1, per_page: 12, count: shoots.length, total: shoots.length },
        },
      });
    });

    await page.goto(`${path}?tab=delivered&view=${view}`);
    const tabs = page.locator('[data-shoot-history-sticky-tabs]');
    await expect(tabs.getByRole('tab', { name: 'Delivery', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.getByRole('button', { name: 'Awaiting Finalize', exact: true })).toBeVisible();
    await expect(page.getByText(`${address} 1`, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    if (view === 'photos') {
      await expect(page.locator('[data-shoot-history-photo-card]')).toHaveCount(shoots.length);
    }

    const main = page.locator('main');
    const scroller = width >= 1280 ? main.locator('.shoot-history-tabs') : main;
    const gap = () => tabs.evaluate(element => {
      const main = element.closest('main')!;
      return element.getBoundingClientRect().top - main.getBoundingClientRect().top;
    });
    const scrollTo = async (top: number) => {
      await scroller.evaluate((element, scrollTop) => {
        element.scrollTo({ top: scrollTop, behavior: 'instant' });
      }, top);
      await expect(scroller).toHaveJSProperty('scrollTop', top);
    };

    await scrollTo(0);
    const restingGap = await gap();
    expect(restingGap).toBeGreaterThan(24);

    const scrollUpTo = Math.ceil(restingGap) + 40;
    const scrollDownTo = scrollUpTo + 80;
    for (const top of [scrollDownTo, scrollUpTo]) {
      await scrollTo(top);
      await expect.poll(async () => Math.abs(await gap())).toBeLessThanOrEqual(1);
    }

    await page.screenshot({ path: test.info().outputPath('after-scroll-up.png') });
    const bottom = await scroller.evaluate(element => element.scrollHeight - element.clientHeight);
    expect(bottom).toBeGreaterThan(0);
    await scrollTo(bottom);
    await scrollTo(0);
    await expect.poll(async () => Math.abs(await gap() - restingGap)).toBeLessThanOrEqual(1);
  });
}
