#!/usr/bin/env node
/**
 * Builds the Listing Studio video compositions into a static Remotion bundle.
 *   node scripts/studio-video/bundle.mjs [--out dist-studio-video]
 * The backend renderer points render.mjs --bundle at this folder, so the server renders exactly
 * the compositions the editor previews. Prints one JSON line: { ok, out, ms }.
 */
import path from 'node:path';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';

const here = path.dirname(fileURLToPath(import.meta.url));
const i = process.argv.indexOf('--out');
const out = path.resolve(i > 0 ? process.argv[i + 1] : path.resolve(here, '../../dist-studio-video'));
const started = Date.now();
rmSync(out, { recursive: true, force: true });
await bundle({
  entryPoint: path.resolve(here, '../../src/features/studio-video/compositions/remotion-entry.ts'),
  outDir: out,
});
console.log(JSON.stringify({ ok: true, out, ms: Date.now() - started }));
