import { expect, test, type Locator } from '@playwright/test';
import { dashboardMobileRowNames, installDashboardMobileFixtures } from './helpers/dashboard-mobile-fixtures';

function textLineCount(locator: Locator) {
  return locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getClientRects().length;
  });
}

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });

test('keeps shoot details readable with the sidebar open on a laptop', async ({ page, baseURL }) => {
  await page.route('**/*', route => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  await page.routeWebSocket(url => !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), socket => socket.close());
  await installDashboardMobileFixtures(page, baseURL, 'admin', true);
  await page.goto('/dashboard');

  const sidebar = page.getByTestId('application-sidebar');
  const heading = page.getByRole('heading', { name: dashboardMobileRowNames.firstShoot, exact: true });
  const historyLabel = sidebar.getByText('Shoot History', { exact: true });
  await expect(heading).toBeVisible();
  await expect(historyLabel).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  for (const width of [1440, 1512]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(sidebar).toHaveAttribute('data-state', 'expanded');
    await expect(sidebar).toHaveCSS('width', '176px');
    await expect.poll(() => textLineCount(historyLabel)).toBe(1);
    await expect.poll(() => textLineCount(heading)).toBe(1);
  }

  for (const name of ['Cancelled shoots', 'Pending requests']) {
    const label = page.getByText(name, { exact: true }).filter({ visible: true });
    await expect(label).toBeVisible();
    expect(await label.evaluate(element => element.scrollWidth <= element.clientWidth), name).toBe(true);
  }

  await sidebar.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(sidebar).toHaveCSS('width', '80px');
  await sidebar.getByRole('button', { name: 'Expand sidebar' }).click();
  await expect(sidebar).toHaveCSS('width', '176px');
  await page.setViewportSize({ width: 1728, height: 900 });
  await expect(sidebar).toHaveCSS('width', '210px');
});
