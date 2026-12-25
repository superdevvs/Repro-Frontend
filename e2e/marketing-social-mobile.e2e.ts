import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { installStudioFixtures } from './helpers/studio-v4-fixtures';
import fixtures from '../src/components/listing-studio/client/studioFixtures.test-data.json' with { type: 'json' };

test.use({
  video: 'off',
  serviceWorkers: 'block',
  isMobile: true,
  hasTouch: true,
  viewport: { width: 390, height: 844 },
});

async function install(page: Page, baseURL?: string) {
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
  );
  await installStudioFixtures(page, baseURL, [], 'client');
  await page.route('**/api/listing-studio/client/account', (route) =>
    route.fulfill({ json: { data: fixtures.account } }),
  );
  await page.addInitScript(() => {
    localStorage.setItem('theme', 'light');
    localStorage.setItem('onboarding_complete', 'true');
  });
  let design: Record<string, unknown>;
  await page.route('**/api/social-studio/**', (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const data = (value: unknown) => route.fulfill({ json: { data: value } });
    if (path.endsWith('/accounts')) return data({ configured: false, channels: [], accounts: [] });
    if (path.endsWith('/channels'))
      return data([{ code: 'instagram', name: 'Instagram', direct: false, manual: true }]);
    if (path.endsWith('/designs') && req.method() === 'POST') {
      design = { ...req.postDataJSON(), id: '1', version: 1, updatedAt: '2026-12-01T10:00:00Z' };
      return data(design);
    }
    if (path.endsWith('/designs/1')) {
      if (req.method() === 'PUT') design = { ...design, ...req.postDataJSON(), version: 2 };
      return data(design);
    }
    if (path.endsWith('/designs')) return data(design ? [design] : []);
    if (path.endsWith('/posts')) return data([]);
    return route.fulfill({ status: 501 });
  });
  await page.goto('/marketing-studio/social');
  await expect(page.getByRole('heading', { name: 'Social Studio' })).toBeVisible();
}
async function capture(page: Page, name: string) {
  await expect
    .poll(() =>
      page.locator('main[aria-label="Marketing Studio"]').evaluate((el) => el.scrollWidth - el.clientWidth),
    )
    .toBeLessThanOrEqual(1);
  if (process.env.E2E_SOCIAL_PROOF)
    await page.screenshot({ path: resolve(process.env.E2E_SOCIAL_PROOF, name + '.png') });
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
for (const format of ['Post', 'Carousel', 'Story']) {
  test('Social mobile · ' + format + ' template, edit, save, review', async ({ page, baseURL }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, baseURL);
    if (format === 'Post') await capture(page, 'hub');
    await page.getByRole('link', { name: format === 'Story' ? 'Stories' : format + 's', exact: true }).tap();
    const card = page.locator('.sg-card').first();
    await expect(card).toBeVisible();
    await expect
      .poll(() =>
        card
          .locator('canvas')
          .evaluate((el: HTMLCanvasElement) => el.getContext('2d')!.getImageData(1, 1, 1, 1).data[3]),
      )
      .toBe(255);
    await capture(page, format + '-gallery');
    await card.tap();
    await button(page, 'Use this template').tap();
    await expect(button(page, 'Review')).toBeVisible();
    await expect(page.locator('.se-art')).toBeVisible();
    await expect(page.locator('.se-art')).toBeInViewport({ ratio: 0.99 });
    await expect
      .poll(() =>
        page
          .locator('.se-art canvas')
          .evaluate((el: HTMLCanvasElement) => el.getContext('2d')!.getImageData(1, 1, 1, 1).data[3]),
      )
      .toBe(255);
    await capture(page, format + '-edit');
    if (format === 'Post') {
      await page.locator('.se-dock').getByRole('button', { name: 'Layers' }).tap();
      await capture(page, 'post-layers');
      await button(page, 'Bring forward').tap();
      await button(page, 'Close controls').tap();
      await button(page, 'Text').tap();
      await expect(page.getByRole('textbox', { name: 'Headline', exact: true })).toHaveValue('18 Willow Lane');
      await button(page, 'Close controls').tap();
      await page.locator('.se-dock').getByRole('button', { name: 'Layers' }).tap();
      await button(page, 'Send backward').tap();
      await button(page, 'Delete layer').tap();
      await button(page, 'Undo').tap();
      await button(page, 'Close controls').tap();
      await button(page, 'Resize').tap();
      await page.getByRole('combobox', { name: 'Format', exact: true }).selectOption('1360x1080');
      await button(page, 'Close controls').tap();
      await expect(page.locator('.se-art canvas')).toHaveAttribute('width', '1360');
    } else if (format === 'Carousel') {
      await page.getByRole('button', { name: /Arrange/ }).tap();
      await button(page, 'Later').tap();
      await capture(page, 'carousel-arrange');
      await button(page, 'Close controls').tap();
      await expect(button(page, 'Select page 2')).toHaveAttribute('aria-pressed', 'true');
    } else {
      await button(page, 'Timing').tap();
      const timing = page.getByRole('spinbutton', { name: 'Duration (s)' });
      await timing.fill('8');
      await timing.blur();
      await button(page, 'Close controls').tap();
      await expect(page.getByText('8s · Timing')).toBeVisible();
      await page.setViewportSize({ width: 667, height: 375 });
      await button(page, 'Play').tap();
      await button(page, 'Pause').tap();
      await capture(page, 'story-landscape-playback');
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await button(page, 'Text').tap();
    await page.getByRole('textbox', { name: 'Headline', exact: true }).fill('Custom property');
    await button(page, 'Close controls').tap();
    if (format === 'Post') {
      await page.route('**/api/social-studio/designs/1', (route) =>
        route.fulfill({ status: 503, json: { message: 'Temporarily unavailable' } }), { times: 1 });
      await button(page, 'Save').tap();
      const retry = button(page, 'Retry save');
      await expect(retry).toBeInViewport();
      await expect(button(page, 'Save')).toHaveText('Unsaved changes');
      await expect(button(page, 'Save').locator('svg')).toHaveCount(0);
      await capture(page, 'post-retry');
      await retry.tap();
    } else await button(page, 'Save').tap();
    await expect(page.getByText('Saved to drafts')).toBeVisible();
    await page.reload();
    if (format === 'Carousel') await button(page, 'Select page 2').tap();
    await button(page, 'Text').tap();
    await expect(page.getByRole('textbox', { name: 'Headline', exact: true })).toHaveValue('Custom property');
    await button(page, 'Close controls').tap();
    if (format === 'Post') {
      await expect(page.locator('.se-art canvas')).toHaveAttribute('width', '1360');
      await button(page, 'More actions').tap();
      await button(page, 'Download').tap();
      const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Download PNG').tap()]);
      expect(file.suggestedFilename()).toMatch(/\.png$/);
      await button(page, 'Close controls').tap();
    }
    await button(page, 'Review').tap();
    await expect(button(page, 'Schedule')).toBeEnabled();
    await capture(page, format + '-review');
    await button(page, 'Schedule').tap();
    await expect(page.getByRole('heading', { name: 'Review and schedule' })).toBeVisible();
    await expect(button(page, 'Instagram')).toBeVisible();
    await capture(page, format + '-schedule');
    expect(errors).toEqual([]);
  });
}
test('Social mobile · small screen touch drag and layer stacking', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await install(page, baseURL);
  await page.getByRole('link', { name: 'Posts', exact: true }).tap();
  await page.locator('.sg-card').first().tap();
  await button(page, 'Use this template').tap();
  await expect(button(page, 'Review')).toBeVisible();
  const session = await page.context().newCDPSession(page);
  async function drag(x: number, y: number, dx: number, dy: number) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 5; i++)
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + (dx * i) / 5, y: y + (dy * i) / 5 }],
      });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  const headline = button(page, 'Move 18 Willow Lane');
  await expect(headline).toBeInViewport();
  const before = (await headline.boundingBox())!;
  await drag(before.x + before.width / 2, before.y + before.height / 2, 0, -35);
  await expect.poll(async () => (await headline.boundingBox())!.y).toBeLessThan(before.y - 25);
  await capture(page, 'small-drag');
  await page.locator('.se-dock').getByRole('button', { name: 'Layers' }).click();
  const grip = page.locator('[data-sort-index="1"] > button:first-child').first();
  const target = page.locator('[data-sort-index="2"]');
  await expect(grip).toBeInViewport();
  const a = (await grip.boundingBox())!;
  const b = (await target.boundingBox())!;
  await drag(a.x + a.width / 2, a.y + a.height / 2, 0, b.y - a.y);
  await expect(target).toHaveAttribute('data-selected', 'true');
  await capture(page, 'small-layers');
  await button(page, 'Close controls').tap();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(button(page, 'Review')).toBeInViewport();
  await capture(page, 'landscape');
});

test('Social mobile applies saved contact details and type without a brand color', async ({ page, baseURL }) => {
  await install(page, baseURL);
  const tap = (name: string) => button(page, name).tap();
  await page.goto('/marketing-studio/print?tab=Brand+kit');
  await page.getByRole('button', { name: /Logo and agent details/ }).tap();
  await page.getByLabel('Phone', { exact: true }).fill('202-555-0177');
  await page.getByLabel('Website or email').fill('agent@example.org');
  await tap('Back to Brand Kit');
  await page.getByRole('button', { name: /Typography/ }).tap();
  await tap('Body');
  await page.getByRole('button', { name: /Font family/ }).tap();
  await page.getByLabel('Find a font').fill('Verdana');
  await page.getByRole('dialog').getByText('Verdana', { exact: true }).tap();
  await tap('Back to Brand Kit');
  await expect(page.getByText('Saved on this device', { exact: false })).toBeVisible();

  await page.goto('/marketing-studio/social');
  await page.getByRole('link', { name: 'Posts', exact: true }).tap();
  await page.locator('.sg-card').first().tap();
  await tap('Use this template');
  await tap('More actions');
  await tap('Brand');
  await expect(button(page, 'agent@example.org')).toBeVisible();
  await tap('Body · Verdana');
  await tap('202-555-0177');
  await tap('Save');
  await expect(page.getByText('Saved to drafts')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /Font family.*Verdana/ })).toBeVisible();
  await button(page, 'Layers').first().tap();
  await expect(page.getByText('202-555-0177', { exact: true }).first()).toBeVisible();
});
