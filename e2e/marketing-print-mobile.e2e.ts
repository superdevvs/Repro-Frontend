import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { installStudioFixtures } from './helpers/studio-v4-fixtures';
import fixtures from '../src/components/listing-studio/client/studioFixtures.test-data.json' with { type: 'json' };

test.use({
  video: 'off',
  serviceWorkers: 'block',
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const root = '/marketing-studio/print';
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });

test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', (r) => (new URL(r.request().url()).origin === baseURL ? r.continue() : r.abort()));
  await installStudioFixtures(page, baseURL, [], 'client');
  await page.route('**/api/listing-studio/client/account', (r) =>
    r.fulfill({ json: { data: fixtures.account } }),
  );
  await page.addInitScript(() => localStorage.setItem('onboarding_complete', 'true'));
  const photos = [
    'hero-after',
    'workflow-photo-enhancement',
    'workflow-listing-video',
    'workflow-twilight',
    'hero-before',
  ];
  const listing = {
    id: '42',
    address: '8704 Margaret Lane',
    city: 'Georgetown',
    state: 'TX',
    zip: '78626',
    coverId: '101',
    assetCount: photos.length,
    assets: photos.map((_, i) => ({
      id: String(101 + i),
      mime: 'image/webp',
      name: 'Photo ' + (i + 1) + '.webp',
    })),
  };
  await page.route('**/api/social-studio/**', (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path.includes('/assets/'))
      return r.fulfill({
        path: resolve('public/studio-assets/' + photos[Number(path.split('/').pop()) - 101] + '.webp'),
        contentType: 'image/webp',
      });
    return r.fulfill({
      json: {
        data: path.endsWith('/listings/42')
          ? listing
          : path.endsWith('/listings')
            ? { listings: [listing], hasMore: false }
            : [],
      },
    });
  });
});
async function check(page: Page, name: string) {
  await expect(page.getByRole('alert')).toHaveCount(0);

  if (name === 'print-text' || name === 'print-layers')
    await expect(page.locator('.pe-surface canvas')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(1);
  if (process.env.PRINT_SCREENSHOTS)
    await page.screenshot({
      path: resolve(process.env.PRINT_SCREENSHOTS, name + '.png'),
      animations: 'disabled',
    });
}
test('print home, gallery, flyer editing, export and local recovery', async ({ page }) => {
  await page.goto(root);
  await expect(page.locator('.pd-select canvas')).toHaveAttribute('width', /\d+/);
  await expect(button(page, 'Customize flyer')).toBeVisible();
  await expect(button(page, 'Preview PDF')).toBeInViewport();
  await expect(page.locator('.pd-featured .pd-example')).toHaveCount(3);
  await check(page, 'print-home');
  await button(page, /Flyers US Letter/).tap();
  await button(page, 'Luxury').tap();
  await expect(button(page, /The private showing Flyer|The private showing US/)).toBeVisible();
  await check(page, 'print-flyers');
  await button(page, /The private showing US/).tap();
  await expect(page.locator('.pm-highlight')).toBeVisible();
  await check(page, 'print-editor');
  await button(page, 'Text').tap();
  await page.getByLabel('Property address').fill('42 Orchard Lane');
  await check(page, 'print-text');
  await button(page, 'Done').tap();
  await button(page, 'Undo').tap();
  await expect(page.locator('.pm-edit')).not.toContainText('42 Orchard Lane');
  await button(page, 'Redo').tap();
  await expect(page.locator('.pm-edit')).toContainText('42 Orchard Lane');
  await button(page, 'Layers').tap();
  await check(page, 'print-layers');
  await button(page, 'Done').tap();
  await button(page, 'Export').tap();
  await page.getByLabel('Crop marks for PDF').check();
  await check(page, 'print-export');
  const download = page.waitForEvent('download');
  await button(page, 'PDF').tap();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  await page.reload();
  await expect(page.locator('.pm-edit')).toContainText('42 Orchard Lane');
  await button(page, 'Back to Print Studio').tap();
  await expect(button(page, 'Flyers US Letter')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.pg-grid .pg-tile').first()).toBeVisible();
});

test('desk keeps artwork, proof details and bookmarks available across screens', async ({ page }) => {
  await page.goto(root);
  await expect(page.locator('.pd-select canvas')).toHaveAttribute('width', /\d+/);
  await button(page, 'Save The private showing').tap();
  for (const [width, height] of [[390, 844], [320, 640], [1366, 560], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.pd-select strong')).toHaveText('Sample flyer');
    const text = page.locator('.pd-select strong');
    await expect.poll(() => text.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await expect(button(page, 'Save The private showing')).toHaveAttribute('aria-pressed', 'true');
    await check(page, 'print-desk-' + width);
  }
  await page.reload();
  await button(page, 'Saved').tap();
  await expect(page.locator('.pg-grid .pg-item')).toHaveCount(1);
  await expect(button(page, 'Preview The private showing')).toBeVisible();
});

test('postcard side switch, photo controls, narrow screens and landscape', async ({ page }) => {
  await page.goto(root + '?tab=Postcards&listing=42');
  await button(page, /The weekend tour 6/).tap();
  await button(page, /Back$/).last().tap();
  await expect(page.locator('.pe-surface canvas')).toHaveAttribute('aria-label', 'Postcard back');
  await page.setViewportSize({ width: 320, height: 640 });
  await check(page, 'print-postcard-small');
  await button(page, 'Photos').tap();
  await expect(button(page, 'Choose back photo from library')).toBeVisible();
  await check(page, 'print-photos');
  await page.setViewportSize({ width: 844, height: 390 });
  await button(page, 'Done').tap();
  await check(page, 'print-postcard-wide');
});
for (const [tab, unit] of [
  ['Slides', 'slides'],
  ['Property books', 'pages'],
  ['Motion decks', 'slides'],
]) {
  test('edit and reorder ' + tab, async ({ page }) => {
    await page.goto(root + '?tab=' + encodeURIComponent(tab) + '&listing=42');
    await page.locator('.pg-grid .pg-tile').first().tap();
    await expect(page.locator('.pub-stage svg.pub-art image').first()).toBeVisible();
    await check(page, 'print-' + tab);
    await button(page, /^Section 2 ·/).tap();
    await button(page, 'Text').tap();
    await page.getByRole('textbox', { name: 'Heading', exact: true }).fill('A brighter room');
    await button(page, 'Done').tap();
    await button(page, 'All ' + unit).tap();
    await check(page, 'print-arrange-' + tab);
    await button(page, 'Move later').tap();
    await button(page, 'Done').tap();
    await expect(button(page, /Section 3 · A brighter room/)).toHaveAttribute('aria-pressed', 'true');
    await button(page, 'Undo').tap();
    await expect(button(page, /Section 2 · A brighter room/)).toBeAttached();
    await button(page, 'Project actions and save').tap();
    await expect(button(page, 'Save draft')).toBeVisible();
    await page.setViewportSize({ width: 667, height: 375 });
    const preview = button(page, tab === 'Property books' ? 'Digital edition' : 'Present');
    await expect(preview).toBeInViewport({ ratio: 0.99 });
    await preview.tap();
    await button(page, 'Exit').tap();
    await page.setViewportSize({ width: 390, height: 844 });
    await button(page, 'Done').tap();
    await button(page, 'Export').tap();
    await expect(
      button(page, tab === 'Property books' ? 'Print proof' : 'Editable PowerPoint'),
    ).toBeVisible();
    await check(page, 'print-export-' + tab);
  });
}
test('brand identity and type choices persist on device', async ({ page }) => {
  await page.goto(root + '?tab=Brand+kit');
  await button(page, /Logo and agent details/).tap();
  await page.getByLabel('Brokerage').fill('Reed & Co.');
  await page.getByLabel('Agent name').fill('Morgan Reed');
  await button(page, 'Back to Brand Kit').tap();
  await button(page, 'Use #103d3d').tap();
  await button(page, /Typography/).tap();
  await button(page, 'Accent').tap();
  await button(page, /Font family/).tap();
  await page.getByLabel('Find a font').fill('Verdana');
  await page.getByRole('dialog').getByText('Verdana', { exact: true }).tap();
  await button(page, 'Back to Brand Kit').tap();
  await expect(page.getByText('Saved on this device', { exact: false })).toBeVisible();
  await page.reload();
  await expect(button(page, /Typography.*Verdana/)).toBeVisible();
  await expect(button(page, /Logo and agent details/)).toContainText('Morgan Reed');
  await expect(button(page, 'Use #103d3d')).toHaveAttribute('aria-pressed', 'true');
  await check(page, 'print-brand');
  await button(page, 'Preview brand').first().tap();
  await expect(page.locator('.pb-preview canvas').first()).toHaveAttribute('width', /\d+/);
  await check(page, 'print-preview-brand');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByLabel('Custom brand color').fill('#777777');
  await expect(button(page, 'Use #103d3d')).toBeVisible();
  await button(page, 'Use #f5efe3').tap();
  await button(page, 'Flyer').tap();
  await expect(page.locator('.pb-preview canvas')).toHaveCount(1);
  await check(page, 'brand-flyer');
  await button(page, 'Card').tap();
  await button(page, 'Show card front').tap();
  await expect(page.getByLabel('Business card front')).toBeVisible();
  await button(page, 'Postcard').tap();
  await expect(page.getByLabel('Postcard front')).toBeVisible();
  await check(page, 'brand-postcard');
});

test('direct postcard waits for selected photos and retries a partial restore before saving', async ({ page }) => {
  const ids = ['1', '2', '3'].map((n) => 'f' + n.repeat(43));
  await page.addInitScript((photos) => {
    localStorage.setItem(
      'marketing-studio:media:v1:900042:client',
      JSON.stringify(photos.map((id) => ({ id, shootId: 42 }))),
    );
  }, [ids[2], ids[1]]);
  let attempts = 0;
  await page.route('**/api/marketing-studio/media**', (route) => {
    const assets = ids.map((id, i) => ({
      id,
      fileId: 101 + i,
      mime: 'image/webp',
      name: 'Photo ' + i,
      thumbnail: '/studio-assets/hero-after.webp',
    }));
    if (++attempts === 1) assets.pop();
    return route.fulfill({ json: { listings: [{ id: '42', shootId: 42, assets }], hasMore: false } });
  });
  await page.route('**/api/social-studio/assets/f*', (route) =>
    route.fulfill({ path: resolve('public/studio-assets/hero-after.webp'), contentType: 'image/webp' }),
  );
  await page.goto(root + '?template=postcard&listing=42');
  await expect(page.getByText(/Only 1 of 2 photos reopened/)).toBeVisible();
  await expect(page.locator('.pe-shell')).toHaveCount(0);
  await button(page, 'Retry photos').tap();
  await expect(page.locator('.pe-surface canvas')).toBeVisible();
  const art = await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('repro-print');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const query = db.transaction('library').objectStore('library').get(['900042', 'data']);
      query.onsuccess = () => resolve(query.result.projects[0].art);
      query.onerror = () => reject(query.error);
      db.close();
    };
  }));
  expect(art).toMatchObject({ hero: 'asset:' + ids[2], second: 'asset:' + ids[1] });
});

test('keeps a logo across reload when local storage rejects File objects', async ({ page }) => {
  await page.goto(root + '?tab=Brand+kit');
  await button(page, /Logo and agent details/).tap();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.transaction.db.name === 'repro-print' && value instanceof Blob) {
        throw new DOMException('File storage is unavailable', 'DataCloneError');
      }
      return put.call(this, value, key);
    };
  });
  const upload = page.locator('input[type=file]').first();
  await upload.setInputFiles(resolve('public/images/repro-logo-dark.png'));
  await expect(button(page, 'Remove logo')).toBeVisible();
  await expect(page.getByText('Saved on this device', { exact: false })).toBeVisible();
  await upload.setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('broken') });
  await expect(page.getByText(/Could not read this image/)).toBeVisible();
  await page.reload();
  await button(page, /Logo and agent details/).tap();
  await expect(button(page, 'Remove logo')).toBeVisible();
  await expect(page.getByLabel('Business card back')).toHaveAttribute('width', '1500');
  await check(page, 'restored-logo');
});

test('a failed mobile export stays visible and sharing uses the retried file', async ({ page }) => {
  const shared: { name: string; type: string; digest: string }[] = [];
  await page.exposeFunction('recordPrintShare', (value: (typeof shared)[number]) => shared.push(value));
  await page.addInitScript(() => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    let fail = true;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (fail && this.width > 1700 && type === 'image/jpeg') {
        fail = false;
        callback(null);
        return;
      }
      encode.call(this, callback, type, quality);
    };
    Object.defineProperty(navigator, 'canShare', { value: () => true });
    Object.defineProperty(navigator, 'share', {
      value: async ({ files }: ShareData) => {
        const file = files![0];
        const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
        const digest = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
        const bridge = window as Window & { recordPrintShare?: (data: object) => Promise<void> };
        await bridge.recordPrintShare!({ name: file.name, type: file.type, digest });
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(root + '?template=postcard');
  await button(page, 'Export').tap();
  const pdf = button(page, /^PDF/);
  const share = button(page, 'Share PDF');
  await pdf.tap();
  await expect(page.getByText(/too large for the browser/)).toBeInViewport({ ratio: 1 });
  await expect(share).toHaveCount(0);

  const [download] = await Promise.all([page.waitForEvent('download'), pdf.tap()]);
  await expect(share).toBeInViewport({ ratio: 1 });
  await share.tap();
  await expect.poll(() => shared.length).toBe(1);
  const { createHash } = await import('node:crypto');
  const { readFile } = await import('node:fs/promises');
  expect(shared[0]).toEqual({
    name: download.suggestedFilename(),
    type: 'application/pdf',
    digest: createHash('sha256').update(await readFile(await download.path())).digest('hex'),
  });
  await page.getByLabel('Crop marks for PDF').check();
  await expect(share).toHaveCount(0);
  await button(page, 'Done').tap();
  await button(page, 'Export').tap();
  await expect(share).toHaveCount(0);
});
