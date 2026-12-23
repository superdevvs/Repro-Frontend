import { expect, test, type Page, type Route } from '@playwright/test';
import { resolve } from 'node:path';
import { installStudioFixtures } from './helpers/studio-v4-fixtures';
import fixtures from '../src/components/listing-studio/client/studioFixtures.test-data.json' with { type: 'json' };

test.use({ video: 'off', serviceWorkers: 'block' });

async function install(page: Page, baseURL: string | undefined, theme: 'dark' | 'light') {
  await page.route('**/*', route => new URL(route.request().url()).origin === baseURL
    ? route.continue() : route.abort());
  await installStudioFixtures(page, baseURL, [], 'client');
  await page.route('**/api/listing-studio/client/account', route =>
    route.fulfill({ json: { data: fixtures.account } }));
  await page.addInitScript(value => {
    localStorage.setItem('theme', value);
    localStorage.setItem('onboarding_complete', 'true');
  }, theme);
  const photos = ['hero-after', 'workflow-photo-enhancement', 'workflow-listing-video', 'workflow-twilight', 'hero-before'];
  const listing = {
    id: '42', address: '8704 Margaret Lane', city: 'Georgetown', state: 'TX', zip: '78626',
    coverId: '101', assetCount: photos.length,
    assets: photos.map((_, i) => ({
      id: String(101 + i), mime: 'image/webp', name: 'Georgetown - Photo ' + (i + 1) + '.webp',
    })),
  };
  let design: Record<string, unknown>;
  await page.route('**/api/social-studio/**', route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const data = (value: unknown) => route.fulfill({ json: { data: value } });
    if (path.endsWith('/listings')) return data({ listings: [listing], hasMore: false });
    if (path.endsWith('/listings/42')) return data(listing);
    if (path.includes('/assets/')) return route.fulfill({
      path: resolve('public/studio-assets/' + photos[Number(path.split('/').pop()) - 101] + '.webp'),
      contentType: 'image/webp',
    });
    if (path.endsWith('/designs') && req.method() === 'POST') {
      design = { ...req.postDataJSON(), id: '1', version: 1, updatedAt: '2026-12-01T10:00:00Z' };
      return data(design);
    }
    if (path.endsWith('/designs/1')) {
      if (req.method() === 'PUT') design = { ...design, ...req.postDataJSON(), version: 2 };
      return data(design);
    }
    if (path.endsWith('/posts') || path.endsWith('/designs')) return data([]);
    return route.fulfill({ status: 501 });
  });
}

test('Social Studio offers Post for Me connection only for enabled channels', async ({ page, baseURL }) => {
  await install(page, baseURL, 'dark');
  let enabled = false;
  const requests: string[] = [];
  await page.route('**/api/social-studio/accounts**', route => {
    const request = route.request();
    requests.push(request.method() + ' ' + new URL(request.url()).pathname);
    return route.fulfill({ json: { data: {
      configured: enabled, channels: enabled ? ['instagram'] : [], accounts: [],
    } } });
  });
  await page.goto('/marketing-studio/social/accounts');
  await expect(page.getByText(/Direct connections are currently off/)).toBeVisible();
  await expect(page.getByText('Finish in app', { exact: true })).toHaveCount(16);
  await expect(page.getByRole('button', { name: 'Refresh accounts' })).toBeDisabled();

  enabled = true;
  await page.reload();
  const instagram = page.getByRole('button', { name: /^Instagram .*Connect$/ });
  await expect(instagram).toBeVisible();
  await expect(page.getByText('Finish in app', { exact: true })).toHaveCount(15);
  await instagram.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/through Post for Me/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Connect Instagram/ })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(requests).toEqual(['GET /api/social-studio/accounts', 'GET /api/social-studio/accounts']);
});

test('Social Studio syncs Instagram after the mobile Post for Me return in both tabs', async ({ page, context, baseURL }) => {
  const viewport = { width: 390, height: 844 };
  await page.setViewportSize(viewport);
  await install(page, baseURL, 'dark');
  const accounts = '/marketing-studio/social/accounts';
  const auth = 'https://app.postforme.dev/connect/instagram?state=fixture';
  const callback = new URL(accounts + '?provider=instagram&isSuccess=true&projectId=dummy&accountIds=fake', baseURL);
  const profile = { id: 'local-ig-1', channel: 'instagram', label: '@studio_fixture', formats: ['image'] };
  let authorized = false;
  let synced = false;
  const writes: string[] = [];
  const social = async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace('/api/social-studio/', '');
    const data = (value: unknown) => route.fulfill({ json: { data: value } });
    if (req.method() === 'OPTIONS') return route.fulfill({ json: {} });
    if (req.method() !== 'GET') writes.push(req.method() + ' ' + path);
    if (path === 'accounts/link' && req.method() === 'POST') {
      expect(req.postDataJSON()).toEqual({ channel: 'instagram' });
      return data({ url: auth });
    }
    if (path === 'accounts/refresh' && req.method() === 'POST') {
      expect(req.postDataJSON()).toEqual({});
      synced = authorized;
    } else if (path !== 'accounts' || req.method() !== 'GET') {
      return req.method() === 'GET' ? data([]) : route.abort();
    }
    return data({ configured: true, channels: ['instagram'], accounts: synced ? [profile] : [] });
  };
  await page.route('**/api/social-studio/**', social);
  await page.goto(accounts);
  await page.getByRole('button', { name: /^Instagram .*Connect$/ }).click();
  const user = await page.evaluate(() => JSON.parse(localStorage.getItem('user')!));

  // Intercept the popup's first navigation at context level. Reinstalling the page
  // fixture there would clear the shared client session and pending login marker.
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.href === auth) return route.fulfill({
      contentType: 'text/html', body: '<a href="' + callback.href + '">Authorize Instagram</a>',
    });
    if (url.href === callback.href) authorized = true;
    if (url.pathname.startsWith('/api/social-studio/')) return social(route);
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/user') return route.fulfill({ json: user });
      if (url.pathname === '/api/listing-studio/client/account') return route.fulfill({ json: { data: fixtures.account } });
      return route.fulfill({ json: { data: [], notifications: [], unread_count: 0 } });
    }
    return url.origin === baseURL && route.request().method() === 'GET' ? route.continue() : route.abort();
  });
  const opened = context.waitForEvent('page');
  await page.getByRole('dialog').getByRole('button', { name: /Connect Instagram/ }).click();
  const popup = await opened;
  await popup.setViewportSize(viewport);
  await popup.waitForURL(auth);
  expect(await popup.evaluate(() => window.opener === null)).toBe(true);
  await popup.getByRole('link', { name: 'Authorize Instagram' }).click();

  const expectConnected = async (tab: Page) => {
    const card = tab.getByRole('button', { name: /^Instagram / });
    await expect(card.getByText('Connected', { exact: true })).toBeVisible();
    await expect(card.getByText(profile.label, { exact: true })).toBeVisible();
  };
  await expectConnected(popup);
  await page.bringToFront();
  await expectConnected(page);
  await page.reload();
  await expectConnected(page);
  expect(writes).toEqual(['POST accounts/link', 'POST accounts/refresh']);
});

async function expectDashboardBackground(page: Page) {
  const result = await page.locator('main h1').first().evaluate(heading => {
    const main = heading.closest('main')!;
    const background = getComputedStyle(main).backgroundColor;
    const painted: string[] = [];
    for (let node = heading.parentElement; node && node !== main; node = node.parentElement) {
      const fill = getComputedStyle(node).backgroundColor;
      if (fill !== 'rgba(0, 0, 0, 0)' && fill !== background) painted.push(fill);
    }
    return { painted, overflow: main.scrollWidth - main.clientWidth };
  });
  expect(result.painted).toEqual([]);
  expect(result.overflow).toBeLessThanOrEqual(1);
}

for (const [width, height, theme] of [
  [1440, 960, 'dark'], [1440, 960, 'light'], [1080, 810, 'dark'], [820, 1180, 'light'],
  [390, 844, 'dark'], [320, 740, 'light'], [1366, 560, 'dark'], [1280, 540, 'dark'],
] as const) {
  test('Marketing Studio client navigation, theme and project persistence ' + width + ' ' + theme, async ({ page, baseURL }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width, height });
    await install(page, baseURL, theme);
    const capture = async (view: string) => {
      if (process.env.E2E_EVIDENCE_DIR) {
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator('main.bg-background > div').first()).toHaveCSS('transform', 'none');
        await page.screenshot({
          animations: 'disabled', path: resolve(process.env.E2E_EVIDENCE_DIR, view + '-' + width + '-' + theme + '.png'),
        });
      }
    };
    await page.goto('/marketing-studio/social/calendar');
    await expect(page.getByRole('heading', { name: 'Content calendar' })).toBeVisible();
    await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
    const more = page.getByRole('button', { name: 'More', exact: true });
    const compact = await more.isVisible();
    if (compact) await more.click();
    const entry = page.getByRole('link', { name: 'Marketing Studio', exact: true });
    await expect(entry).toHaveAttribute('href', '/marketing-studio');
    // On tablets, activate a collapsed sidebar once to reveal its labels.
    if (!compact && await page.getByTestId('application-sidebar').getAttribute('data-state') === 'collapsed') {
      await entry.click();
      await expect(page.getByTestId('application-sidebar')).toHaveAttribute('data-state', 'expanded');
    }
    await entry.click();
    await expect(page.getByRole('link', {name: 'Edit listing photos'})).toBeVisible();
    await page.getByRole('link', { name: 'Social Media Studio' }).click();
    await expect(page.getByRole('heading', { name: 'Create a post' })).toBeVisible();
    await expect(page.locator('.ss-photo img[alt*="Margaret"]')).toBeVisible();
    await expectDashboardBackground(page);
    await capture('social');
    const switcher = page.getByRole('navigation', { name: 'Marketing Studio' });
    const print = switcher.getByRole('link', { name: 'Print Studio' });
    await expect(print).toBeInViewport();
    await print.click();
    await expect(print).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.ps-gallery canvas[width]')).toHaveCount(9);
    await expectDashboardBackground(page);
    await capture('print');
    if (!compact) await expect(entry).toHaveAttribute('data-sidebar-active', 'true');
    await page.getByRole('button', { name: /Signature postcard/ }).click();
    await expect(page.getByRole('heading', { name: 'Signature postcard' })).toBeInViewport();
    await page.getByLabel('Project name').fill('Georgetown open house');
    await page.getByRole('button', { name: 'Proof & export' }).click();
    await page.getByRole('checkbox', { name: /bleed/ }).check();
    await expect(page.locator('.ps-heading')).toContainText('Saved on this device');
    await switcher.getByRole('link', { name: 'Social Media Studio' }).click();
    await expect(page.getByRole('heading', { name: 'Create a post' })).toBeVisible();
    await print.click();
    const reopen = page.getByRole('button', { name: 'Open Georgetown open house' });
    await expect(reopen).toBeVisible();
    await page.reload();
    await reopen.click();
    await page.getByRole('button', { name: 'Proof & export' }).click();
    await expect(page.getByRole('checkbox', { name: /bleed/ })).toBeChecked();
    await expectDashboardBackground(page);
    await capture('proof');
    if (width === 1440 && theme === 'dark') {
      for (const format of ['PDF', 'PNG']) {
        const downloading = page.waitForEvent('download');
        await page.getByRole('button', { name: new RegExp('Download ' + format) }).click();
        const file = await downloading;
        expect(await file.failure()).toBeNull();
        if (process.env.E2E_EVIDENCE_DIR)
          await file.saveAs(resolve(process.env.E2E_EVIDENCE_DIR, file.suggestedFilename()));
      }
    }
    await switcher.getByRole('link', { name: 'Social Media Studio' }).click();
    const laptop = height <= 560;
    const reel = (width === 1440 && theme === 'light') || width === 320 || laptop;
    await page.getByRole('button', { name: reel ? 'Create reel' : 'Create from listing' }).click();
    await expect(page.locator('.se-editor')).toHaveClass(reel ? /se-vertical/ : /^se-editor$/);
    await expect(page.locator('.se-art canvas')).toBeVisible();
    if (laptop) {
      await page.getByRole('button', { name: 'Select scene 5' }).click();
      await expect(page.getByRole('heading', { name: 'Scene 5' })).toBeVisible();
      const sizes = await page.evaluate(() => {
        const measure = (selector: string) => {
          const node = document.querySelector(selector)!;
          return [node.clientHeight, node.scrollHeight, node.clientWidth, node.scrollWidth];
        };
        return { scenes: measure('.se-list'), controls: measure('.se-inspector'),
          workspace: measure('main.bg-background'), canvas: measure('.se-art canvas') };
      });
      console.log(width, JSON.stringify(sizes));
      for (const [height, scrollHeight, width, scrollWidth] of [sizes.scenes, sizes.controls, sizes.workspace]) {
        expect(scrollHeight).toBeLessThanOrEqual(height + 1);
        expect(scrollWidth).toBeLessThanOrEqual(width + 1);
      }
      expect(sizes.canvas[0]).toBeGreaterThan(320);
    }
    const editorBackground = await page.locator('.se-main').evaluate(node => {
      const fill = getComputedStyle(node).backgroundColor;
      return fill === 'rgba(0, 0, 0, 0)' ? getComputedStyle(node.closest('.se-shell')!).backgroundColor : fill;
    });
    expect(editorBackground).toBe(await page.locator('main.bg-background').evaluate(el => getComputedStyle(el).backgroundColor));
    await capture(reel ? 'reel' : 'editor');
    if (laptop) {
      await expect(page.locator('.se-scene')).toHaveCount(5);
      for (const scene of await page.locator('.se-scene').all()) await expect(scene).toBeInViewport({ratio: 0.99});
      await expect(page.getByRole('button', { name: 'Arrange scenes' })).toBeInViewport({ratio: 0.99});
      await expect(page.locator('.se-header')).toBeInViewport({ratio: 0.99});
      await expect(page.getByRole('button', { name: 'Add photo or video' })).toBeInViewport({ratio: 0.99});
      await expect(page.getByRole('button', { name: 'Change music' })).toBeInViewport();
      await page.getByRole('button', { name: 'Change music' }).click();
      await expect(page.getByLabel('Soundtrack')).toBeVisible();
      await page.getByRole('button', { name: 'Back to design' }).click();
      const guides = page.getByRole('switch', { name: 'Show safe area' });
      await guides.click();
      await expect(page.locator('.se-guides')).toHaveCount(0);
      await guides.click();
      await expect(page.locator('.se-guides')).toBeVisible();
      const duration = page.getByRole('spinbutton', { name: 'Duration (s)' });
      await duration.fill('4');
      await duration.press('Enter');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByText('Saved to drafts')).toBeVisible();
      await page.reload();
      await page.getByRole('button', { name: 'Select scene 5' }).click();
      await expect(duration).toHaveValue('4');
    }
    await page.locator('.se-header').getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Create a post' })).toBeVisible();
    await expect(compact ? more : entry).toBeVisible();
    expect(errors).toEqual([]);
  });
}
