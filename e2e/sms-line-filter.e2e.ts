import { expect, test } from '@playwright/test';
import { installDashboardMobileFixtures } from './helpers/dashboard-mobile-fixtures';

const lines = [
  { number: '+12025550101', label: 'Main', unanswered: 0 },
  { number: '+12025550102', label: 'Editing', unanswered: 2 },
];

for (const width of [320, 390, 1440]) {
  test(`SMS line, direction and Unanswered stay scoped at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 840 });
    await installDashboardMobileFixtures(page, baseURL, 'superadmin', true, ['messaging', 'messaging-sms']);
    await page.route('**/api/voice/browser/config', route => route.fulfill({ json: {
      enabled: false, ready: false, blockers: [], capabilities: { human_outbound: false, receive_calls: false },
    } }));
    await page.route('**/api/messaging/templates**', route => route.fulfill({ json: [] }));
    await page.route('**/api/messaging/sms/groups', route => route.fulfill({ json: [] }));
    const seen: URLSearchParams[] = [];
    const thread = (id: string, name: string, line: number, direction: string) => ({
      id, unread: false, needsReply: id === '2' || id === '3', businessNumber: lines[line].number, lastDirection: direction,
      contact: { id, name, primaryNumber: '+12025550111', numbers: [] },
      lastMessageSnippet: 'Test conversation', inboxScope: 'inbox',
    });
    const rows = [
      thread('1', 'Morgan Green', 0, 'INBOUND'),
      thread('2', 'Riley Park', 1, 'INBOUND'),
      thread('3', 'Taylor West', 1, 'OUTBOUND'),
      thread('4', 'Casey East', 1, 'INBOUND'),
    ];
    await page.route('**/api/messaging/sms/threads**', async route => {
      const url = new URL(route.request().url());
      if (route.request().method() !== 'GET') return route.fulfill({ json: { success: true } });
      if (!url.pathname.endsWith('/threads')) {
        const selected = rows.find(row => row.id === url.pathname.split('/').pop()) ?? rows[0];
        return route.fulfill({ json: { thread: selected, contact: selected.contact, messages: [] } });
      }
      const query = url.searchParams;
      seen.push(query);
      const data = rows.filter(row =>
        (!query.has('line') || row.businessNumber === query.get('line')) &&
        (!query.has('incoming') || row.lastDirection === 'INBOUND') &&
        (query.get('filter') !== 'unanswered' || row.needsReply));
      await route.fulfill({ json: { data, lines, incoming: query.get('incoming') === '1', meta: { current_page: 1, last_page: 1, total: data.length } } });
    });

    await page.goto('/messaging/sms');
    const picker = page.getByLabel('Business phone line');
    const received = page.getByRole('button', { name: 'Incoming', exact: true });
    const contact = (name: string) => page.locator('[data-pagination-list]').getByText(name, { exact: true });
    await expect(contact('Morgan Green')).toBeVisible();
    await picker.selectOption(lines[1].number);
    await expect(contact('Taylor West')).toBeVisible();
    await expect(contact('Morgan Green')).toHaveCount(0);
    await received.click();
    await expect(contact('Riley Park')).toBeVisible();
    await expect(contact('Taylor West')).toHaveCount(0);
    await expect(contact('Casey East')).toBeVisible();
    const unanswered = page.getByRole('tab', { name: 'Unanswered' });
    await unanswered.click();
    await expect.poll(() => seen.at(-1)?.get('filter')).toBe('unanswered');
    expect(seen.at(-1)?.get('line')).toBe(lines[1].number);
    expect(seen.at(-1)?.get('incoming')).toBe('1');
    await expect(contact('Riley Park')).toBeVisible();
    await expect(contact('Casey East')).toHaveCount(0);
    seen.length = 0;
    await page.reload();
    await expect(unanswered).toHaveAttribute('aria-selected', 'true');
    await expect.poll(() => seen.at(-1)?.get('filter')).toBe('unanswered');
    await expect(contact('Casey East')).toHaveCount(0);
    await expect(picker).toHaveValue(lines[1].number);
    await expect(received).toHaveAttribute('aria-pressed', 'true');
    await expect(contact('Riley Park')).toBeVisible();
    await expect(contact('Morgan Green')).toHaveCount(0);
    await expect(contact('Taylor West')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    const selection = picker.locator('option:checked');
    await expect(selection).toHaveAttribute('aria-label', 'Editing (202) 555-0102 · 2 unanswered');
    await expect(selection).toContainText('0102');
    await expect(selection).toContainText('2 unanswered');
    // Leave room for the distinguishing last four digits, even at phone widths.
    expect(await picker.evaluate(element => {
      const select = element as HTMLSelectElement;
      const context = document.createElement('canvas').getContext('2d')!;
      context.font = getComputedStyle(select).font;
      return select.clientWidth - context.measureText(select.selectedOptions[0].text).width;
    })).toBeGreaterThanOrEqual(32);
    await page.screenshot({ path: test.info().outputPath('filtered-inbox.png') });
    await received.click();
    await expect(contact('Taylor West')).toBeVisible();
    await expect(contact('Casey East')).toHaveCount(0);
    await expect(contact('Morgan Green')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Inbox', exact: true }).click();
    await expect(contact('Casey East')).toBeVisible();
    await picker.selectOption('');
    for (const row of rows) await expect(contact(row.contact.name)).toBeVisible();
  });
}
