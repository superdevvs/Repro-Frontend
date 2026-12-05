#!/usr/bin/env node
/**
 * Listing Studio video renderer.
 *   node scripts/studio-video/render.mjs --out video.mp4 [--props props.json] [--public dir]
 *        [--scale 1] [--concurrency N] [--still frame --still-out x.png] [--bundle dir]
 *        [--assets dir --work dir] [--poster frame --poster-out x.jpg] [--browser path]
 * Bundles the compositions (or reuses a prebuilt --bundle), renders ListingVideo with the given
 * props, prints one JSON line with timings. The backend runs this per render job.
 *
 * --assets: files the props reference as `static:<name>`. With a prebuilt bundle they are linked
 * into a per-job copy of it (under --work), so one deployed bundle serves every job.
 *
 * --browser: Chrome Headless Shell to use. Defaults to a `chrome` link next to this script, which
 * the frontend deploy places in each release (scripts/studio-video/prepare-release.sh); without
 * either, Remotion looks for or downloads its own copy.
 */
import { cpSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};

const started = Date.now();
/**
 * Hard link (copy if that fails, e.g. across filesystems); folders are rebuilt, not linked.
 * Never symlinks: Remotion's file server answers 404 for files reached through a symlink.
 */
function link(from, to) {
  if (statSync(from).isDirectory()) {
    mkdirSync(to, { recursive: true });
    for (const name of readdirSync(from)) link(path.join(from, name), path.join(to, name));
    return;
  }
  try { linkSync(from, to); } catch { cpSync(from, to); }
}

/** A per-job view of the prebuilt bundle whose public/ folder is the job's assets. */
function linkedBundle(base, assets, work) {
  const dir = path.join(path.resolve(work), 'bundle');
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(base)) {
    if (name !== 'public') link(path.join(path.resolve(base), name), path.join(dir, name));
  }
  const pub = path.join(dir, 'public');
  mkdirSync(pub, { recursive: true });
  for (const name of readdirSync(assets)) link(path.join(path.resolve(assets), name), path.join(pub, name));
  return dir;
}

const sibling = path.join(here, 'chrome');
const browserExecutable = arg('browser') ?? (existsSync(sibling) ? realpathSync(sibling) : null);
// Resolved once, so a deploy that switches the release link mid-render can't mix two bundles.
const prebuilt = arg('bundle') ? realpathSync(arg('bundle')) : null;
// The bundler is only needed without a prebuilt bundle; the server runtime ships the renderer alone.
const bundle = async (options) => (await import('@remotion/bundler')).bundle(options);
const serveUrl = prebuilt && arg('assets') ? linkedBundle(prebuilt, arg('assets'), arg('work') ?? path.dirname(path.resolve(arg('out')))) : prebuilt || await bundle({
  entryPoint: path.resolve(here, '../../src/features/studio-video/compositions/remotion-entry.ts'),
  publicDir: arg('public') || arg('assets') ? path.resolve(arg('public') || arg('assets')) : undefined,
});
const bundled = Date.now();

const inputProps = arg('props') ? JSON.parse(readFileSync(arg('props'), 'utf8')) : undefined;
const composition = await selectComposition({ serveUrl, id: 'ListingVideo', inputProps, browserExecutable });
const scale = Number(arg('scale', '1'));

if (arg('still') !== null) {
  await renderStill({ serveUrl, composition, inputProps, frame: Number(arg('still')), output: arg('still-out'), scale, browserExecutable });
} else {
  let last = -1;
  await renderMedia({
    serveUrl, composition, inputProps, scale, browserExecutable,
    codec: 'h264', crf: 18, pixelFormat: 'yuv420p', x264Preset: 'medium',
    concurrency: arg('concurrency') ? Number(arg('concurrency')) : null,
    outputLocation: arg('out'),
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== last) { last = pct; process.stderr.write(`progress ${pct}%\n`); }
    },
  });
  if (arg('poster-out')) {
    const frame = Math.min(composition.durationInFrames - 1, Number(arg('poster', '45')));
    await renderStill({ serveUrl, composition, inputProps, frame, output: arg('poster-out'), imageFormat: 'jpeg', jpegQuality: 88, scale: Math.min(scale, 1), browserExecutable });
  }
}

console.log(JSON.stringify({
  ok: true,
  frames: composition.durationInFrames,
  width: Math.round(composition.width * scale),
  height: Math.round(composition.height * scale),
  bundleMs: bundled - started,
  renderMs: Date.now() - bundled,
}));
