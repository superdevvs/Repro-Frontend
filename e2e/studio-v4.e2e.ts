import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fixtureMedia, fixturePhotos, installStudioFixtures, workspaceFixture, type StudioFixtures } from './helpers/studio-v4-fixtures';

const walkthroughLibrary = fixturePhotos(52);
const shootEntry = '/ai-editing?d=command-center&rec=shoot%3A42&media=images&preset=listing-ready';
const mutations = (state: StudioFixtures) => state.requests.filter(r => r.path.startsWith('/studio/workspaces') && !r.path.startsWith('/studio/workspaces/sources/') && r.method !== 'GET');
const generationRequests = (state: StudioFixtures) => state.requests.filter(r => /\/(generate|prepare|revisions)$/.test(r.path));

async function noPageOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
}

async function captureThemes(page: Page, testInfo: TestInfo, name: string) {
  await expect.poll(() => page.locator('.v4-home, .v4-editor').first().evaluate(element => {
    for (let current: Element | null = element; current; current = current.parentElement) {
      if (Number(getComputedStyle(current).opacity) < 0.999) return false;
    }
    return true;
  })).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`${name}-light.png`), animations: 'disabled' });
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.screenshot({ path: testInfo.outputPath(`${name}-dark.png`), animations: 'disabled' });
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
}

test.describe('V4 Studio with isolated HTTP fixtures', () => {
  test('authorizes and hydrates a shoot/preset link without creating or generating anything', async ({ page, baseURL }) => {
    const state = await installStudioFixtures(page, baseURL);
    await page.goto(shootEntry);
    const picker = page.getByRole('dialog', { name: '8704 Margaret Lane' });
    await picker.getByRole('button', { name: 'Select all' }).click();
    await picker.getByRole('button', { name: 'Use 12 photos' }).click();
    await expect(page.getByRole('button', { name: 'View 12 selected files' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Editing preset' })).toHaveText(/Listing ready/);
    await expect(page.getByText('8704 Margaret Lane', { exact: true })).toBeVisible();
    const resolveIndex = state.requests.findIndex(r => r.path === '/studio/workspaces/sources/resolve');
    const mediaIndex = state.requests.findIndex(r => r.path === '/studio/workspaces/sources/shoots/42/media');
    expect(resolveIndex).toBeGreaterThanOrEqual(0);
    expect(mediaIndex).toBeGreaterThan(resolveIndex);
    expect(state.requests[resolveIndex].body).toMatchObject({ recordType: 'shoot', recordId: '42' });
    expect(mutations(state)).toEqual([]);
    expect(state.unexpectedStudioRequests).toEqual([]);
  });

  test('does not load shoot media when the server denies the deep link', async ({ page, baseURL }) => {
    const state = await installStudioFixtures(page, baseURL);
    state.denyShoot = true;
    await page.goto(shootEntry);
    await expect(page.getByRole('alert')).toContainText(/not authorized|access|unavailable/i);
    await expect(page.getByRole('button', { name: 'View 12 selected files' })).toHaveCount(0);
    expect(state.requests.some(r => r.path === '/studio/workspaces/sources/shoots/42/media')).toBe(false);
    expect(mutations(state)).toEqual([]);
  });

  test('explains the walkthrough workspace limit before accepting 300 of 301 photos', async ({ page, baseURL }) => {
    const state = await installStudioFixtures(page, baseURL);
    state.availableMedia = fixturePhotos(301);
    await page.goto('/ai-editing?section=video');
    await page.getByRole('button', { name: /Select shoot/ }).click();
    await page.getByRole('button', { name: 'Browse photos' }).click();
    const picker = page.getByRole('dialog', { name: '8704 Margaret Lane' });
    await picker.getByRole('button', { name: 'Select all', exact: true }).click();
    await expect(picker.getByRole('alert')).toContainText('300 source photos. Remove 1 to continue.');
    await expect(picker.getByRole('button', { name: 'Use 301 photos' })).toBeDisabled();
    await picker.getByRole('button', { name: 'Remove Image 01.jpg', exact: true }).click();
    await expect(picker.getByRole('alert')).toHaveCount(0);
    await expect(picker.getByRole('button', { name: 'Use 300 photos' })).toBeEnabled();
    expect(mutations(state)).toEqual([]);
    expect(state.unexpectedStudioRequests).toEqual([]);
  });

  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    test(`selects an exact two-photo scope and opens a draft at ${viewport.width}px`, async ({ page, baseURL }, testInfo) => {
      await page.setViewportSize(viewport);
      const state = await installStudioFixtures(page, baseURL);
      await page.goto('/ai-editing');
      await expect(page.getByRole('textbox', { name: 'Describe your edit' })).toBeVisible();
      await noPageOverflow(page);
      await expect(page.getByRole('button', { name: 'Continue to editor' })).toBeInViewport();
      const sourceSelector = page.getByRole('button', { name: /Select shoot/ });
      expect(await sourceSelector.locator('p').first().evaluate(label => label.scrollWidth <= label.clientWidth)).toBe(true);
      await captureThemes(page, testInfo, `home-${viewport.width}`);
      await sourceSelector.click();
      await page.getByRole('dialog', { name: 'Add media' }).getByRole('button', { name: 'Browse photos' }).click();
      const picker = page.getByRole('dialog', { name: '8704 Margaret Lane' });
      await expect(picker.getByRole('img', { name: 'Image 01.jpg', exact: true })).toBeVisible();
      await expect.poll(() => picker.getByRole('img', { name: 'Image 01.jpg', exact: true }).evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(1);
      await picker.getByRole('button', { name: /Image 01.jpg/ }).click();
      await picker.getByRole('button', { name: /Image 03.jpg/ }).click();
      await expect(picker.getByRole('button', { name: 'Use 2 photos' })).toBeEnabled();
      await noPageOverflow(page);
      await picker.getByRole('button', { name: 'Use 2 photos' }).click();
      await expect(page.getByRole('button', { name: 'View 2 selected files' })).toBeVisible();
      await page.getByRole('textbox', { name: 'Describe your edit' }).fill('Keep a natural look and preserve the windows.');
      await page.getByRole('button', { name: 'Continue to editor' }).click();
      await expect(page).toHaveURL(/workspace=ws-created-1/);
      await expect(page.getByRole('button', { name: 'Generate 2 photos', exact: true })).toBeVisible();
      await expect(page.getByRole('img', { name: 'Image 01.jpg original', exact: true })).toBeVisible();
      await expect.poll(() => page.getByRole('img', { name: 'Image 01.jpg original', exact: true }).evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(1);
      const creation = mutations(state).find(r => r.method === 'POST' && r.path === '/studio/workspaces');
      expect(creation?.body).toMatchObject({ presetId: 'listing-ready', config: { prompt: 'Keep a natural look and preserve the windows.' } });
      expect((creation?.body?.media as { id: string }[]).map(m => m.id)).toEqual(['file:101', 'file:103']);
      expect(generationRequests(state)).toEqual([]);
      await noPageOverflow(page);
      await expect(page.getByRole('button', { name: 'Generate 2 photos', exact: true })).toBeInViewport();
      await captureThemes(page, testInfo, `workspace-${viewport.width}`);
      expect(state.unexpectedStudioRequests).toEqual([]);
    });

    test(`adds photos to an existing custom batch without restoring excluded photos at ${viewport.width}px`, async ({ page, baseURL }, testInfo) => {
      await page.setViewportSize(viewport);
      const project = workspaceFixture();
      const state = await installStudioFixtures(page, baseURL, [project]);
      await page.goto(`/ai-editing?section=image&workspace=${project.id}`);
      const openPhotoSelection = async () => {
        if (viewport.width < 768) await page.getByRole('button', { name: 'Edit settings', exact: true }).click();
        await page.getByRole('button', { name: 'Choose photos', exact: true }).click();
      };
      await openPhotoSelection();
      const scope = page.getByRole('dialog', { name: 'Apply this recipe to photos' });
      await scope.getByRole('button', { name: /Image 02.jpg/ }).click();
      await expect(scope.getByRole('button', { name: 'Use 2 photos' })).toBeEnabled();
      await scope.getByRole('button', { name: 'Add photos' }).click();
      await page.getByRole('button', { name: 'Browse photos' }).click();
      await page.getByRole('button', { name: 'Select all', exact: true }).click();
      await page.getByRole('button', { name: 'Use 12 photos', exact: true }).click();
      await expect.poll(() => state.workspaces.get(project.id)?.media.length).toBe(12);
      await page.reload();
      await openPhotoSelection();
      await expect(scope.getByRole('button', { name: /Image 02.jpg/ })).toHaveAttribute('aria-pressed', 'false');
      await expect(scope.getByText('Image 01.jpg', { exact: true })).toBeInViewport();
      const lastPhoto = scope.getByText('Image 12.jpg', { exact: true });
      await lastPhoto.scrollIntoViewIfNeeded();
      await expect(lastPhoto).toBeInViewport();
      await expect(scope.getByRole('button', { name: 'Use 11 photos' })).toBeInViewport();
      await expect(scope.getByRole('button', { name: 'Add photos' })).toBeInViewport();
      await noPageOverflow(page);
      const lastThumbnail = scope.getByRole('button', { name: /Image 12.jpg/ }).locator('img');
      await expect(lastThumbnail).toHaveAttribute('data-preview-state', 'ready');
      await lastThumbnail.evaluate(image => (image as HTMLImageElement).decode());
      await page.screenshot({ path: testInfo.outputPath(`batch-selection-${viewport.width}.png`), animations: 'disabled' });
      expect(generationRequests(state)).toEqual([]);
      expect(state.unexpectedStudioRequests).toEqual([]);
    });

    test(`creates a full 52-photo walkthrough from the picker at ${viewport.width}px`, async ({ page, baseURL }) => {
      await page.setViewportSize(viewport);
      const state = await installStudioFixtures(page, baseURL);
      state.availableMedia = walkthroughLibrary;
      await page.goto('/ai-editing?section=video');
      await page.getByRole('button', { name: /Select shoot/ }).click();
      await page.getByRole('button', { name: 'Browse photos' }).click();
      await page.getByRole('button', { name: 'Select all', exact: true }).click();
      await page.getByRole('button', { name: 'Use 52 photos', exact: true }).click();
      await page.getByRole('button', { name: 'Continue to editor' }).click();
      await expect(page.getByRole('button', { name: 'Choose 52 scenes', exact: true })).toBeInViewport();
      const project = state.workspaces.get('ws-created-1')!;
      expect(project.presetId).toBe('walkthrough');
      expect(project.media).toHaveLength(52);
      expect(project.config.frames.map(frame => frame.mediaId)).toEqual(walkthroughLibrary.map(item => item.id));
      expect(project.config.duration).toBe(260);
      await noPageOverflow(page);
      expect(generationRequests(state)).toEqual([]);
      expect(state.unexpectedStudioRequests).toEqual([]);
    });

    test(`expands a six-scene walkthrough to all 52 photos and restores the saved order at ${viewport.width}px`, async ({ page, baseURL }, testInfo) => {
      await page.setViewportSize(viewport);
      const media = walkthroughLibrary;
      const reel = workspaceFixture({ presetId: 'walkthrough', name: 'Georgetown walkthrough', media, capabilities: { video: { maxFrames: 300 } } });
      reel.config = { ...reel.config, ratio: '9:16', duration: 30, frames: media.slice(0, 6).map(m => ({ mediaId: m.id, method: 'extend', duration: 5 })) };
      const state = await installStudioFixtures(page, baseURL, [reel]);
      await page.goto(`/ai-editing?section=video&workspace=${reel.id}`);
      await page.getByRole('button', { name: 'Choose 6 scenes', exact: true }).click();
      const choices = page.locator('.v4-scene-choice');
      await expect(choices).toHaveCount(52);
      await expect(page.locator('.v4-scene-choice[aria-pressed="true"]')).toHaveCount(6);

      // Selecting all and reloading must preserve the chosen order at the start of the story.
      await choices.nth(7).click();
      await choices.nth(6).click();
      await expect(page.getByRole('button', { name: 'Use 8 scenes', exact: true })).toBeEnabled();
      await expect(page.locator('.v4-editor-inspector')).toContainText('40 seconds');
      for (const index of [8, 9, 10, 11]) await choices.nth(index).click();
      await expect(choices.nth(12)).toBeEnabled();
      await expect(page.locator('.v4-editor-inspector')).toContainText('60 seconds');
      await page.getByRole('button', { name: 'Select all scenes', exact: true }).click();
      await expect(page.locator('.v4-scene-choice[aria-pressed="true"]')).toHaveCount(52);
      await expect(page.locator('.v4-editor-inspector')).toContainText('260 seconds');
      const useScenes = page.getByRole('button', { name: 'Use 52 scenes', exact: true });
      await expect(useScenes).toBeInViewport();
      await noPageOverflow(page);
      await page.screenshot({ path: testInfo.outputPath(`walkthrough-52-scenes-${viewport.width}.png`), animations: 'disabled' });
      await useScenes.click();
      await expect(page.locator('.v4-prep-card')).toHaveCount(52);
      expect(generationRequests(state)).toEqual([]);
      await page.getByRole('button', { name: 'Prepare 52 frames', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Preparing frames', exact: true })).toBeDisabled();

      const saved = state.workspaces.get(reel.id)!;
      const ordered = [...media.slice(0, 6), media[7], media[6], ...media.slice(8)];
      expect(saved.config.duration).toBe(260);
      expect(saved.config.frames.map(frame => frame.mediaId)).toEqual(ordered.map(item => item.id));
      saved.status = 'ready';
      saved.progress = 100;
      saved.preparedFrames = saved.config.frames.map(frame => ({ mediaId: frame.mediaId, method: frame.method, url: '/studio-assets/hero-after.webp', status: 'completed', version: 1 }));
      await page.reload();
      await expect(page.locator('.v4-prepared-card .v4-card-caption strong')).toHaveText(ordered.map((item, i) => `${String(i + 1).padStart(2, '0')} ${item.name}`));
      await expect(page.getByRole('button', { name: 'Use 52 frames', exact: true })).toBeDisabled();
      await expect(page.locator('.v4-editor-inspector')).toContainText('260 seconds');
      await noPageOverflow(page);
      expect(generationRequests(state).map(r => r.path)).toEqual([`/studio/workspaces/${reel.id}/prepare`]);
      expect(state.unexpectedStudioRequests).toEqual([]);
    });
  }

  test('keeps edits after save/submit errors and recovers a polling error without submitting twice', async ({ page, baseURL }) => {
    const draft = workspaceFixture();
    const state = await installStudioFixtures(page, baseURL, [draft]);
    await page.goto(`/ai-editing?workspace=${draft.id}`);
    const generate = page.getByRole('button', { name: 'Generate 3 photos', exact: true });
    await expect(generate).toBeVisible();
    expect(generationRequests(state)).toEqual([]);
    await page.getByRole('button', { name: 'Additional direction' }).click();
    const direction = page.getByPlaceholder('Describe anything specific to this property…');
    await direction.fill('Preserve the original window proportions.');
    state.failures.update = 1;
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Fixture update unavailable');
    await expect(direction).toHaveValue('Preserve the original window proportions.');
    expect(generationRequests(state)).toEqual([]);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => state.workspaces.get(draft.id)?.config.prompt).toBe('Preserve the original window proportions.');
    state.failures.generate = 1;
    await generate.click();
    await expect(page.getByRole('alert')).toContainText('Fixture generate unavailable');
    await expect(generate).toBeEnabled();
    expect(state.workspaces.get(draft.id)?.version).toBe(3);
    state.failures.poll = 10;
    await generate.click();
    await expect(page.getByRole('button', { name: 'Editing photos', exact: true })).toBeDisabled();
    await expect(page.getByRole('alert')).toContainText('Fixture poll unavailable', { timeout: 15000 });
    expect(generationRequests(state)).toHaveLength(2);
    expect(state.requests.filter(r => r.method === 'PATCH').map(r => r.body?.version)).toEqual([1, 1, 2, 3]);
    expect(state.workspaces.get(draft.id)?.version).toBe(5);
    state.failures.poll = 0;
    const running = state.workspaces.get(draft.id)!;
    running.status = 'completed'; running.progress = 100;
    running.outputs = running.media.map(m => ({ id: `out-${m.id}`, mediaId: m.id, url: m.url, kind: 'image', version: 1, status: 'completed' }));
    await page.getByRole('button', { name: 'Refresh progress', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Photo review', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Gallery', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Gallery review', exact: true })).toBeVisible();
    expect(generationRequests(state)).toHaveLength(2);
    expect(state.unexpectedStudioRequests).toEqual([]);
  });

  test('resumes history and retries one-photo feedback without changing the other outputs', async ({ page, baseURL }) => {
    const saved = workspaceFixture({ status: 'completed', progress: 100,
      outputs: fixtureMedia.slice(0, 3).map(m => ({ id: `out-${m.id}`, mediaId: m.id, url: m.url, kind: 'image', version: 2, status: 'completed' })),
    });
    const state = await installStudioFixtures(page, baseURL, [saved]);
    await page.goto('/ai-editing');
    await page.getByRole('button', { name: 'Editing history' }).click();
    await expect(page.getByRole('heading', { name: 'Your editing history' })).toBeVisible();
    await page.getByRole('button', { name: /Georgetown listing photos/ }).click();
    await expect(page).toHaveURL(/workspace=ws-fixture-1/);
    await expect(page.getByRole('button', { name: 'Open Image 01.jpg' })).toBeVisible();
    expect(mutations(state)).toEqual([]);
    await page.getByRole('button', { name: 'Refine selected', exact: true }).click();
    const feedback = page.getByRole('dialog', { name: 'Refine Image 01.jpg' });
    await feedback.getByRole('textbox', { name: 'Describe the change' }).fill('Neutralize the ceiling warm cast. Keep the lights and texture.');
    state.failures.revise = 1;
    await feedback.getByRole('button', { name: 'Generate revision' }).click();
    await expect(feedback.getByRole('alert')).toContainText('Fixture revise unavailable');
    await expect(feedback.getByRole('textbox')).toHaveValue('Neutralize the ceiling warm cast. Keep the lights and texture.');
    await feedback.getByRole('button', { name: 'Generate revision' }).click();
    await expect(feedback).toBeHidden();
    const revisions = generationRequests(state);
    expect(revisions).toHaveLength(2);
    expect(revisions[1].body).toMatchObject({ mediaId: 'file:101', prompt: 'Neutralize the ceiling warm cast. Keep the lights and texture.' });
    expect(state.workspaces.get(saved.id)?.outputs).toEqual(saved.outputs);
    expect(state.unexpectedStudioRequests).toEqual([]);
  });

  test('downloads the reviewed older photo version through the authorized attachment endpoint', async ({ page, baseURL }) => {
    const photo = fixtureMedia[0];
    const saved = workspaceFixture({ status: 'completed', progress: 100, media: [photo],
      outputs: [1, 2].map(version => ({ id: `output-photo-101-v${version}`, mediaId: photo.id,
        url: photo.url, kind: 'image', version, status: 'completed' })),
    });
    saved.config.frames = [{ mediaId: photo.id, method: 'fit', duration: 5 }];
    const state = await installStudioFixtures(page, baseURL, [saved]);
    await page.goto(`/ai-editing?workspace=${saved.id}`);
    await page.getByRole('button', { name: 'Version 1', exact: true }).click();
    await page.getByRole('button', { name: 'Use this photo', exact: true }).click();
    await page.getByRole('button', { name: 'Finish review', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Your photos are ready' })).toBeVisible();
    await expect(page.locator('.v4-download-row')).toContainText('Version 1');
    expect(state.workspaces.get(saved.id)?.config.reviewedOutputIds).toEqual(['output-photo-101-v1']);

    const receivedDownloads: string[] = [];
    page.on('download', download => receivedDownloads.push(download.suggestedFilename()));
    state.failures.download = 1;
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Fixture download unavailable');
    expect(receivedDownloads).toEqual([]);
    const downloadEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const download = await downloadEvent;
    expect(await download.failure()).toBeNull();
    expect(download.suggestedFilename()).toBe('Image 01-v1.webp');
    const downloaded = await readFile((await download.path())!);
    expect(downloaded.length).toBeGreaterThan(1000);
    expect(downloaded.subarray(0, 4).toString()).toBe('RIFF');
    expect(downloaded.subarray(8, 12).toString()).toBe('WEBP');
    expect(state.requests.filter(request => request.path.endsWith('/download')).map(request => request.path)).toEqual([
      `/studio/workspaces/${saved.id}/outputs/output-photo-101-v1/download`,
      `/studio/workspaces/${saved.id}/outputs/output-photo-101-v1/download`,
    ]);
    expect(generationRequests(state)).toEqual([]);
    expect(state.unexpectedStudioRequests).toEqual([]);
  });

  test('mobile reel prepares and reviews all six frames before a 30-second seamless generation', async ({ page, baseURL }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const reel = workspaceFixture({ presetId: 'walkthrough', name: 'Georgetown walkthrough', media: fixtureMedia.slice(0, 6) });
    reel.config = { ...reel.config, ratio: '9:16', duration: 30, frames: reel.media.map(m => ({ mediaId: m.id, method: 'extend', duration: 5 })) };
    const state = await installStudioFixtures(page, baseURL, [reel]);
    await page.goto(`/ai-editing?workspace=${reel.id}`);
    await page.getByRole('button', { name: 'Choose 6 scenes', exact: true }).click();
    await page.getByRole('button', { name: 'Use 6 scenes', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Extend & crop frames', exact: true })).toBeVisible();
    expect(generationRequests(state)).toEqual([]);
    await noPageOverflow(page);
    await expect(page.getByRole('button', { name: 'Prepare 6 frames', exact: true })).toBeInViewport();
    await captureThemes(page, testInfo, 'reel-framing-390');
    await page.getByRole('button', { name: 'Prepare 6 frames', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Preparing frames', exact: true })).toBeDisabled();
    expect(generationRequests(state).map(r => r.path)).toEqual([`/studio/workspaces/${reel.id}/prepare`]);
    const preparing = state.workspaces.get(reel.id)!;
    preparing.status = 'ready'; preparing.progress = 100;
    preparing.preparedFrames = preparing.config.frames.map(f => ({ mediaId: f.mediaId, method: f.method, url: '/studio-assets/hero-after.webp', status: 'completed', version: 1 }));
    await page.getByRole('button', { name: 'Refresh progress', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Use 6 frames', exact: true })).toBeDisabled();
    for (let i = 0; i < 6; i += 1) await page.getByRole('button', { name: 'Use frame', exact: true }).first().click();
    await page.getByRole('button', { name: 'Use 6 frames', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Generate 30s reel', exact: true })).toBeEnabled();
    await noPageOverflow(page);
    await page.getByRole('button', { name: 'Generate 30s reel', exact: true }).click();
    await expect.poll(() => generationRequests(state).length).toBe(2);
    expect(state.workspaces.get(reel.id)?.config).toMatchObject({ duration: 30, ratio: '9:16', transition: 'none', text: { style: 'none' } });
    expect(generationRequests(state)[1].path).toBe(`/studio/workspaces/${reel.id}/generate`);
    expect(state.unexpectedStudioRequests).toEqual([]);
  });
});
