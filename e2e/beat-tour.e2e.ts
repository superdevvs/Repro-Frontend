import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { installStudioFixtures } from './helpers/studio-v4-fixtures';

test.use({ serviceWorkers: 'block', video: 'off' });

for (const width of [390, 1366]) {
  test('Beat tour keeps music and photo edits at ' + width, async ({ page, baseURL }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.route(url => url.origin !== baseURL, route => route.abort());
    const { requests } = await installStudioFixtures(page, baseURL, [], 'superadmin');
    const phone = { ready: false, presence_verification: 'provider', blockers: [] };
    await page.route('**/api/voice/browser/config', route => route.fulfill({json: {...phone, data: phone}}));
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.addInitScript(() => localStorage.setItem('onboarding_complete', 'true'));
    const photos = Array.from({length: 3}, (_, i) => ({
      fileId: 100 + i, name: 'Room ' + i, id: 'f' + String(i).repeat(43), mime: 'image/jpeg',
    }));
    const listing = {id: '42', shootId: 42, address: '42 Test Lane', assets: photos, assetCount: 3, coverId: photos[0].id};
    await page.route('**/api/social-studio/**', route => {
      const path = new URL(route.request().url()).pathname;
      // The two forward-facing chairs are recognizable to the on-device detector.
      if (path.includes('/assets/')) return route.fulfill({path: resolve('public/studio-video/beat/8.jpg'), contentType: 'image/jpeg'});
      return route.fulfill({json: {data: path.endsWith('/listings/42') ? listing : []}});
    });
    const capture = async (name: string) => {
      const folder = process.env.STUDIO_MOBILE_EVIDENCE;
      if (folder) await page.screenshot({path: resolve(folder, width + '-' + name + '.png')});
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    };
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.goto('/marketing-studio/social?format=vertical-videos&preview=9001&listing=42');
    const movie = page.getByLabel('Beat tour demo');
    await expect(movie).toHaveAttribute('src', '/studio-video/beat-tour.mp4?v=hd3', { timeout: 45000 });
    await movie.evaluate((v: HTMLVideoElement) => { v.muted = true; return v.play(); });
    await expect.poll(async () => movie.evaluate((v: HTMLVideoElement) => Math.round(v.duration)), {timeout: 45000}).toBe(26);
    await expect.poll(async () => movie.evaluate((v: HTMLVideoElement) => v.currentTime), {timeout: 30000}).toBeGreaterThan(0.3);
    expect(await movie.evaluate((v: HTMLVideoElement) => [v.videoWidth, v.videoHeight])).toEqual([1080, 1920]);
    const cover = await movie.evaluate(async (v: HTMLVideoElement) => {
      const poster = new Image();
      poster.src = v.poster;
      await poster.decode();
      return [poster.naturalWidth, poster.naturalHeight];
    });
    expect(cover).toEqual([1080, 1920]);
    await capture('beat-gallery');
    const stills = /\/studio-video\/beat\/\d+\.jpg(?:\?.*)?$/;
    if (width === 1366) await page.route(stills, route => route.abort());
    await page.getByRole('link', { name: 'Open editor', exact: true }).click();
    await expect(page).toHaveURL(/reel\?template=9001&listing=42/);
    await expect(page.locator('.rs-stage')).toBeVisible({timeout: 90000});
    if (width === 390) await button('Audio').click();
    await expect(page.getByLabel('Soundtrack')).toHaveValue('manor');
    await capture('beat-music');
    if (width === 1366) {
      // Even if all full-resolution stills stall, the real demo must start
      // and have visible content. Never accept an opaque black canvas.
      await button('Preview tour').click();
      await expect.poll(() => page.locator('.rs-film-frame canvas').evaluate((canvas: HTMLCanvasElement) => {
        const ctx = canvas.getContext('2d');
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let bright = 0;
        for (let i = 0; i < pixels.length; i += 400) if (pixels[i] > 55) bright++;
        return bright;
      }), { timeout: 30000 }).toBeGreaterThan(400);
      await expect.poll(() => page.getByLabel('Scrub reel').inputValue().then(Number), { timeout: 30000 })
        .toBeGreaterThan(0.5);
      await capture('beat-no-network');
      await button('Pause tour').click();
      await page.unroute(stills);
    }
    const scrub = async (time: number) => {
      const slider = page.getByLabel(width === 390 ? 'Scrub video' : 'Scrub reel');
      await slider.evaluate((el: HTMLInputElement, t) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(t));
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, time);
      await expect(slider).toHaveValue(String(time));
    };
    await scrub(15);
    // Match the pixels on the stage to the original 8-ball close-up.
    const stage = page.locator('.rs-film-frame canvas');
    expect(await stage.evaluate((c: HTMLCanvasElement) => [c.width, c.height])).toEqual([1080, 1920]);
    const reference = await page.evaluate(async () => {
      const clip = document.createElement('video');
      clip.muted = true;
      clip.src = '/studio-video/beat/brett-break.mp4?v=hd3';
      await new Promise<void>((resolve, reject) => {
        clip.onerror = () => reject(new Error('Brett break missing'));
        clip.onloadedmetadata = () => { clip.currentTime = 3.001; };
        clip.onseeked = () => resolve();
      });
      const ref = document.createElement('canvas');
      ref.width = clip.videoWidth;
      ref.height = clip.videoHeight;
      const ctx = ref.getContext('2d', { alpha: false });
      ctx.drawImage(clip, 0, 0);
      const data = ctx.getImageData(0, 0, ref.width, ref.height).data;
      return Array.from({ length: 1024 }, (_, i) => data[Math.floor(i * (ref.width * ref.height / 1024)) * 4 + i % 3]);
    });
    const difference = () => stage.evaluate((canvas: HTMLCanvasElement, pixels) => {
      const ctx = canvas.getContext('2d');
      const actual = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels.reduce((sum, v, i) => sum + Math.abs(v - actual[Math.floor(i * (canvas.width * canvas.height / 1024)) * 4 + i % 3]), 0) / pixels.length;
    }, reference);
    await expect.poll(difference).toBeLessThan(6);
    await capture('brett-balls');
    await scrub(0);
    await page.getByLabel('Soundtrack').selectOption('lofi');
    await button('Generate AI music').click();
    const score = await page.locator('.rs-generate small').innerText();
    expect(score).toContain('Score ');
    await button('Choose photos or video').click();
    await page.locator('.rs-samples button').first().click();
    await page.locator('.rs-samples button').nth(1).click();
    await page.getByRole('button', {name: /Use selected photos/}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0, {timeout: 60000});
    await button('Shots').click();
    await expect(button('Change subject')).toBeVisible({ timeout: 30000 });
    await button('Change subject').click();
    await button('Trace outline').click();
    const photo = button('Select subject area');
    await expect(photo.locator('img')).toBeVisible();
    await expect.poll(async () => (await photo.boundingBox())?.height || 0).toBeGreaterThan(100);
    const frame = await photo.boundingBox();
    for (const [x, y] of [[0.67, 0.54], [0.84, 0.54], [0.83, 0.66], [0.61, 0.64]]) {
      await photo.click({ position: { x: frame.width * x, y: frame.height * y } });
    }
    await capture('beat-outline');
    await button('Apply subject').click();
    await expect(button('Change subject')).toBeVisible();
    await page.reload();
    if (width === 390) await button('Audio').click();
    await expect(page.locator('.rs-generate small')).toHaveText(score, {timeout: 30000});
    await expect(page.getByLabel('AI style')).toHaveValue('lofi');
    await capture('beat-generated');
    await scrub(15);
    await expect.poll(difference).toBeGreaterThan(15);
    await capture('replacement-no-balls');
    await scrub(0);
    await button('Preview tour').click();
    if (width === 390) {
      const clock = page.getByRole('slider', {name: 'Scrub video'});
      await expect.poll(async () => Number(await clock.inputValue()), { timeout: 15000 }).toBeGreaterThan(1);
    } else {
      await expect(page.locator('.rs-play[aria-label="Pause"]')).toBeVisible({ timeout: 15000 });
    }
    await capture('beat-preview');
    await expect(page.locator('.rs-film-frame canvas')).toBeVisible();
    expect(errors).toEqual([]);
    expect(requests.some(r => r.method === 'POST' && r.path.includes('/generate'))).toBe(false);
  });
}
