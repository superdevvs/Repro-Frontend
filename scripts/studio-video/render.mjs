#!/usr/bin/env node
/**
 * Listing Studio video renderer.
 *   node scripts/studio-video/render.mjs --out video.mp4 [--props props.json] [--public dir]
 *        [--scale 1] [--concurrency N] [--still frame --still-out x.png] [--bundle dir]
 *        [--assets dir --work dir] [--poster frame --poster-out x.jpg]
 * Bundles the compositions (or reuses a prebuilt --bundle), renders ListingVideo with the given
 * props, prints one JSON line with timings. The backend runs this per render job.
 *
 * --assets: files the props reference as `static:<name>`. With a prebuilt bundle they are linked
 * into a per-job copy of it (under --work), so one deployed bundle serves every job.
 */
import { cpSync, linkSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};

const started = Date.now();
/** Symlink where allowed (Linux servers); hard link or copy elsewhere (e.g. Windows without dev mode). */
function link(from, to) {
  try { symlinkSync(from, to, statSync(from).isDirectory() ? 'junction' : 'file'); return; } catch { /* fall through */ }
  try { if (!statSync(from).isDirectory()) { linkSync(from, to); return; } } catch { /* fall through */ }
  cpSync(from, to, { recursive: true });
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

const prebuilt = arg('bundle');
const serveUrl = prebuilt && arg('assets') ? linkedBundle(prebuilt, arg('assets'), arg('work') ?? path.dirname(path.resolve(arg('out')))) : prebuilt || await bundle({
  entryPoint: path.resolve(here, '../../src/features/studio-video/compositions/remotion-entry.ts'),
  publicDir: arg('public') || arg('assets') ? path.resolve(arg('public') || arg('assets')) : undefined,
});
const bundled = Date.now();

const inputProps = arg('props') ? JSON.parse(readFileSync(arg('props'), 'utf8')) : undefined;
const composition = await selectComposition({ serveUrl, id: 'ListingVideo', inputProps });
const scale = Number(arg('scale', '1'));

if (arg('still') !== null) {
  await renderStill({ serveUrl, composition, inputProps, frame: Number(arg('still')), output: arg('still-out'), scale });
} else {
  let last = -1;
  await renderMedia({
    serveUrl, composition, inputProps, scale,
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
    await renderStill({ serveUrl, composition, inputProps, frame, output: arg('poster-out'), imageFormat: 'jpeg', jpegQuality: 88, scale: Math.min(scale, 1) });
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
