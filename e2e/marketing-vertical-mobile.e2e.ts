import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { installStudioFixtures } from './helpers/studio-v4-fixtures';
import fixtures from '../src/components/listing-studio/client/studioFixtures.test-data.json' with { type: 'json' };

test.use({ video: 'off', serviceWorkers: 'block', hasTouch: true, isMobile: true });
async function install(page: Page, baseURL: string | undefined) {
  await page.route(
    (url) => url.origin !== baseURL,
    (route) => route.abort(),
  );
  const state = await installStudioFixtures(page, baseURL, [], 'client');
  await page.route('**/api/listing-studio/client/account', (route) =>
    route.fulfill({ json: { data: fixtures.account } }),
  );
  await page.addInitScript(() => localStorage.setItem('onboarding_complete', 'true'));
  await page.route('**/api/studio/videos/catalog', (route) =>
    route.fulfill({ json: { data: { creation: { enabled: true }, effects: [] } } }),
  );
  await page.route('**/api/studio/videos/timeline/validate', (route) =>
    route.fulfill({ json: { data: route.request().postDataJSON().timeline } }),
  );
  await page.route('**/api/studio/workspaces/*/video-price', (route) =>
    route.fulfill({
      json: {
        data: {
          required: true,
          available: true,
          pricing: { totalPriceCents: 2600 },
          credits: { available: true, availableCents: 6000 },
          card: { available: true },
        },
      },
    }),
  );
  const assets = Array.from({ length: 5 }, (_, i) => ({
    fileId: 101 + i,
    id: 'f' + String(i).repeat(43),
    name: 'Listing ' + i + '.webp',
    mime: 'image/webp',
  }));
  const listing = {
    id: '42',
    shootId: 42,
    address: '8704 Margaret Lane',
    city: 'Georgetown',
    state: 'TX',
    zip: '78626',
    coverId: assets[0].id,
    assetCount: assets.length,
    assets,
  };
  await page.route('**/api/marketing-studio/media**', (route) =>
    route.fulfill({ json: { listings: [listing], hasMore: false } }),
  );
  await page.route('**/api/social-studio/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes('/assets/'))
      return route.fulfill({
        path: resolve('public/studio-assets/hero-after.webp'),
        contentType: 'image/webp',
      });
    if (path.endsWith('/assets'))
      return route.fulfill({
        json: { data: { id: 'private-portrait', name: 'portrait.jpg', mime: 'image/jpeg' } },
      });
    return route.fulfill({ json: { data: path.endsWith('/listings/42') ? listing : [] } });
  });
  return state;
}

for (const width of [390, 1280]) {
  test('Gallery carries a private draft to three directions without ordering at ' + width, async ({page,baseURL}) => {
    await page.setViewportSize({width, height: width === 390 ? 844 : 800});
    await install(page, baseURL);
    const calls: string[] = [];
    page.on('request', req => {
      if (req.method()==='POST' && /robbie|video-price|generate/.test(req.url())) calls.push(req.url());
    });
    const idea = 'Follow a golden retriever through the house to the backyard';
    await page.goto('/marketing-studio/social?format=vertical-videos&listing=42');
    await expect(page.locator('.cine-hero article')).toHaveCount(5,{timeout:30000});
    const folder=process.env.STUDIO_MOBILE_EVIDENCE;
    if (folder) await page.screenshot({path:resolve(folder,width+'-gallery.png'),animations:'disabled'});
    await page.getByLabel('Your Reel idea').fill(idea);
    await page.reload();
    await expect(page.getByLabel('Your Reel idea')).toHaveValue(idea);
    await page.getByLabel('Your Reel idea').press('Enter');
    await expect(page).toHaveURL(/reel\?robbie=1&listing=42$/);
    await expect(page.getByLabel('Direction',{exact:true})).toHaveValue(idea);
    await expect(page.locator('.rd-ideas .rd-idea')).toHaveCount(3);
    await expect(page.getByText('8704 Margaret Lane').first()).toBeVisible();
    await page.locator('.rd-ideas .rd-idea').nth(1).click();
    await expect(page.locator('.rd-ideas .rd-idea').nth(1)).toHaveAttribute('aria-pressed','true');
    await expect(page.getByRole('button',{name:'Build shot plan'})).toBeEnabled();
    if (folder) await page.screenshot({path:resolve(folder,width+'-director.png'),animations:'disabled'});
    await page.getByRole('button',{name:'Back to gallery'}).click();
    await expect(page.getByLabel('Your Reel idea')).toHaveValue(idea);
    expect(calls).toEqual([]);
  });
}

for (const width of [320, 390]) {
  test(
    'Mobile vertical templates, presenter, ordered photos and editing at ' + width,
    async ({ page, baseURL }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const state = await install(page, baseURL);
      const capture = async (name: string) => {
        const folder = process.env.STUDIO_MOBILE_EVIDENCE;
        if (folder)
          await page.screenshot({
            path: resolve(folder, width + '-' + name + '.png'),
            animations: 'disabled',
          });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        for (const dialog of await page.getByRole('dialog').all())
          expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      };
      const button = (name: string) => page.getByRole('button', { name, exact: true });
      await page.goto('/marketing-studio/social?format=vertical-videos');
      await expect(page.locator('.cine-gallery article')).toHaveCount(200, { timeout: 30_000 });
      await expect(page.locator('.cine-hero article')).toHaveCount(5);
      await page.locator('.cine-hero img').evaluateAll((images: HTMLImageElement[]) =>
        Promise.all(images.map((img) => img.decode())));
      await capture('gallery');
      await button('Preview Milo Gets a Vote').tap();
      await expect(button('Use this template')).toBeVisible();
      await button('Back to videos').tap();
      await button('Search and video tools').tap();
      await page.getByLabel('Search video ideas').fill('Pocket Tour');
      await button('Preview The Pocket Tour').tap();
      await capture('preview');
      await button('Play sample preview').tap();
      await expect(page.locator('.rs-frame .rs-play')).toContainText('0:01 /');
      await button('Pause preview').tap();
      await page.getByRole('link', { name: 'Choose presenter' }).tap();
      await expect(button('Female host')).toBeVisible();
      await capture('hosts');
      await button('Male host').tap();
      await page.getByLabel('Wardrobe').selectOption({ label: 'Linen' });
      await capture('settings');
      await button('Change host').tap();
      await button('Female host').tap();
      await page.getByLabel('Wardrobe').selectOption({ label: 'Smart casual' });
      if (width === 390) {
        await button('Use my photo').tap();
        await capture('upload');
        await page
          .getByLabel('Presenter photo')
          .setInputFiles(resolve('public/studio-video/verticals/2.jpg'));
        await expect(button('Choose listing photos')).toBeDisabled();
        await page.getByRole('checkbox').check();
        await capture('portrait');
        await page.getByLabel('Presenter photo').setInputFiles({
          name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('invalid image'),
        });
        await expect(page.getByText(/previous portrait is still selected/)).toBeVisible();
        await expect(page.getByRole('checkbox')).toBeChecked();
        await expect(page.getByRole('img', { name: 'Presenter preview' })).toBeVisible();
      }
      await button('Choose listing photos').tap();
      const listing = page.getByText('8704 Margaret Lane').first();
      await listing.waitFor();
      if (!(await button('Select Listing 0.webp').isVisible())) await listing.tap();
      for (let i = 0; i < 3; i++) await button('Select Listing ' + i + '.webp').tap();
      await capture('media');
      await button('Use selected photos').tap();
      await button('Move photo 1 later').tap();
      const thumbs = page.locator('.rs-box img');
      await expect(thumbs).toHaveCount(3);
      await thumbs.evaluateAll((images) =>
        Promise.all(images.map((img) => (img as HTMLImageElement).decode())),
      );
      await expect(thumbs.first()).toHaveAttribute('alt', 'Listing 1.webp');
      await capture('order');
      if (width === 320) {
        const direction = page.getByLabel('Direction for shot 1');
        await direction.fill('Start above the steps and glide through the doorway.');
        await page.locator('.vh-summary').tap();
        await button('Change host').tap();
        await button('Male host').tap();
        await button('Review scenes').tap();
        await expect(direction).toHaveValue('Start above the steps and glide through the doorway.');
        await page.reload();
        await button('Female host').tap();
        await page.getByLabel('Wardrobe').selectOption('Smart casual');
        await button('Review scenes').tap();
        await expect(direction).toHaveValue('Start above the steps and glide through the doorway.');
        await button('Change photos').tap();
        await expect(button('Filters')).toBeInViewport({ ratio: 0.99 });
        await button('Use selected photos').tap();
        await expect(direction).toHaveValue('Start above the steps and glide through the doorway.');
        await expect(thumbs.first()).toHaveAttribute('alt', 'Listing 1.webp');
        await capture('restored');
      }
      await button('Review video order').tap();
      await expect(page.getByText('Video order · $26.00')).toBeVisible();
      await expect(page.getByRole('region', { name: 'Order presenter' })).toContainText(
        width === 390 ? 'Your portrait' : 'Female host',
      );
      await capture('price');
      expect(state.workspaces.size).toBe(1);
      const clips = [...state.workspaces.values()][0].config.timeline!.variants[0].clips;
      expect(clips.map((c) => c.mediaId)).toEqual(['file:102', 'file:101', 'file:103']);
      for (const c of clips)
        expect(c.effect).toMatchObject({
          presenter:
            width === 390
              ? { mode: 'portrait', assetId: 'private-portrait', consent: true }
              : { mode: 'female', wardrobe: 'Smart casual' },
        });
      await button('Close').tap();
      await expect(button('Order')).toBeInViewport();
      await capture('editor');
      const grip = await button('Drag shot 1').boundingBox();
      const end = await button('Drag shot 2').boundingBox();
      const session = await page.context().newCDPSession(page);
      const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
        session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x, y: grip!.y + 20 }],
        });
      await touch('touchStart', grip!.x + 18);
      await touch('touchMove', grip!.x + 26);
      await touch('touchMove', end!.x + 18);
      await touch('touchEnd', end!.x + 18);
      await session.detach();
      await expect(button('Shot 2')).toHaveAttribute('aria-pressed', 'true');
      await button('Shot 2').tap();
      await button('Captions').tap();
      await page.getByLabel('On-screen text').fill('Welcome home');
      await button('Move earlier').tap();
      await expect(page.getByLabel('On-screen text')).toHaveValue('Welcome home');
      await capture('captions');
      await button('Done').tap();
      await button('Order').tap();
      await button('Duplicate').tap();
      await expect(page.getByText('Shot 2 of 4')).toBeVisible();
      await button('Delete').tap();
      await expect(page.getByText('Shot 2 of 3')).toBeVisible();
      await button('Done').tap();
      await button('Audio').tap();
      await capture('audio');
      await button('Done').tap();
      await button('Review and export').tap();
      await expect(button('Download sample MP4')).toBeVisible();
      await capture('review');
      const download = page.waitForEvent('download', { timeout: 10_000 });
      await page.getByRole('button', { name: /^Cover/ }).tap();
      expect((await download).suggestedFilename()).toMatch(/-cover.jpg$/);
      if (width === 390 && process.env.STUDIO_MOBILE_VERIFY_MP4 === '1') {
        const movie = page.waitForEvent('download', { timeout: 75_000 });
        await button('Download sample MP4').tap();
        const file = await movie;
        expect(file.suggestedFilename()).toMatch(/\.mp4$/);
        const bytes = await readFile(await file.path());
        expect(bytes.subarray(4, 8).toString()).toBe('ftyp');
        expect(bytes.length).toBeGreaterThan(100_000);
      }
      expect(
        state.requests.some((r) => r.path.endsWith('/generate') || r.path.endsWith('/video-checkout')),
      ).toBe(false);
      expect(errors).toEqual([]);
    },
  );
}
