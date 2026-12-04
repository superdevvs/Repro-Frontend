#!/usr/bin/env node
/**
 * Listing Studio video renderer.
 *   node scripts/studio-video/render.mjs --out video.mp4 [--props props.json] [--public dir]
 *        [--scale 1] [--concurrency N] [--still frame --still-out x.png] [--bundle dir]
 * Bundles the compositions (or reuses --bundle), renders ListingVideo with the given props,
 * prints one JSON line with timings. The backend runs this per render job.
 */
import { readFileSync } from 'node:fs';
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
const serveUrl = arg('bundle') || await bundle({
  entryPoint: path.resolve(here, '../../src/features/studio-video/compositions/remotion-entry.ts'),
  publicDir: arg('public') ? path.resolve(arg('public')) : undefined,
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
}

console.log(JSON.stringify({
  ok: true,
  frames: composition.durationInFrames,
  width: Math.round(composition.width * scale),
  height: Math.round(composition.height * scale),
  bundleMs: bundled - started,
  renderMs: Date.now() - bundled,
}));
