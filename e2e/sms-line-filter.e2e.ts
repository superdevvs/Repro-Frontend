import { expect, test } from '@playwright/test';
import { installDashboardMobileFixtures } from './helpers/dashboard-mobile-fixtures';

const lines = [
  { number: '+12025550101', label: 'Main' },
  { number: '+12025550102', label: 'Editing' },
];

for (const width of [390, 1440]) {
  test(`SMS business line persists at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 840 });
    await installDashboardMobileFixtures(page, baseURL, 'admin', true, ['messaging', 'messaging-sms']);
    await page.route('**/api/messaging/templates**', route => route.fulfill({ json: [] }));
    await page.route('**/api/messaging/sms/groups', route => route.fulfill({ json: [] }));
    const thread = (id: string, name: string, line: number, direction: string) => ({
      id, unread: false, businessNumber: lines[line].number, lastDirection: direction,
      contact: { id, name, primaryNumber: '+12025550111', numbers: [] },
      lastMessageSnippet: 'Test conversation', inboxScope: 'inbox',
    });
    const rows = [
      thread('1', 'Morgan Green', 0, 'INBOUND'),
      thread('2', 'Riley Park', 1, 'INBOUND'),
      thread('3', 'Taylor West', 1, 'OUTBOUND'),
    ];
    await page.route('**/api/messaging/sms/threads**', async route => {
      const url = new URL(route.request().url());
      if (route.request().method() !== 'GET') return route.fulfill({ json: { success: true } });
      if (!url.pathname.endsWith('/threads')) {
        const selected = rows.find(row => row.id === url.pathname.split('/').pop()) ?? rows[0];
        return route.fulfill({ json: { thread: selected, contact: selected.contact, messages: [] } });
      }
      const query = url.searchParams;
      const data = rows.filter(row =>
        (!query.has('line') || row.businessNumber === query.get('line')));
      await route.fulfill({ json: { data, lines, meta: { current_page: 1, last_page: 1, total: data.length } } });
    });

    await page.goto('/messaging/sms');
    const picker = page.getByLabel('Business phone line');
    const contact = (name: string) => page.locator('[data-pagination-list]').getByText(name, { exact: true });
    await expect(contact('Morgan Green')).toBeVisible();
    await picker.selectOption(lines[1].number);
    await expect(contact('Taylor West')).toBeVisible();
    await expect(contact('Morgan Green')).toHaveCount(0);
    await page.reload();
    await expect(picker).toHaveValue(lines[1].number);
    await expect(contact('Riley Park')).toBeVisible();
    await expect(contact('Morgan Green')).toHaveCount(0);
    await expect(contact('Taylor West')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: test.info().outputPath('filtered-inbox.png') });
    await picker.selectOption('');
    for (const row of rows) await expect(contact(row.contact.name)).toBeVisible();
  });
}
