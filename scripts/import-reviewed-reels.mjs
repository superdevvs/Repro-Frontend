// Usage: node scripts/import-reviewed-reels.mjs <gallery/live.json> <private release directory>
// Ingest reviewed demo exports only. A partial gallery updates just its ready entries.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const base = fileURLToPath(new URL('../', import.meta.url));
const source = join(base, 'src/features/marketing-studio/reels');
const ledger = join(source, 'reviewedFilms.json');
const catalog = join(source, 'storyboards.json');
const [manifest, destination] = process.argv.slice(2);
assert(manifest && destination, 'Pass a live.json file and a staging directory outside the repository');
const root = dirname(realpathSync(manifest));
const inside = (dir, file) => {
  const path = relative(dir, file);
  return !path.startsWith('..') && !isAbsolute(path);
};
const to = resolve(destination);
assert(!inside(base, to) && !inside(root, to), 'Private previews must be staged outside the app and gallery');
mkdirSync(to, { recursive: true });
assert(!inside(base, realpathSync(to)) && !inside(root, realpathSync(to)));
const read = (file) => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const boards = read(catalog);
const releases = existsSync(ledger) ? read(ledger) : {};
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const checked = (value, max) => {
  assert(
    typeof value === 'string' && value.trim().length && value.trim().length <= max,
    'Invalid metadata ' + value,
  );
  return value.trim();
};
const plan = (entry, id) => {
  const { description, check, beats } = entry;
  assert([6, 8].includes(beats.length), 'Unexpected beat count for ' + id);
  assert(Math.abs(beats.reduce((n, b) => n + b.sec, 0) - 30) < 0.001, 'Expected 30 seconds for ' + id);
  return {
    description: checked(description, 2000),
    check: checked(check, 1200),
    beats: beats.map(({ shot, caption, asset, motion, sec }) => {
      assert(typeof sec === 'number' && sec >= 1.5 && sec <= 15);
      return {
        shot: checked(shot, 252),
        caption: checked(caption, 100),
        asset: checked(asset, 45),
        motion: checked(motion, 40),
        sec,
      };
    }),
  };
};
const seen = new Set();
let exported = 0;
for (const t of read(manifest).templates) {
  if (!t.films?.length || (t.status && t.status !== 'ready')) continue;
  assert(Number.isInteger(t.id) && !seen.has(t.id), 'Duplicate or invalid id ' + t.id);
  seen.add(t.id);
  const board = boards.find((b) => b.id === t.id - 1000);
  assert(
    board && board.group === t.group && t.seconds === 30,
    'Unknown template or changed category ' + t.id,
  );
  Object.assign(board, { title: checked(t.title, 120), seconds: 30, ...plan(t, t.id) });
  if (t.id === 1005) board.tag = 'Gus the crocodile';
  const films = [];
  for (const f of t.films) {
    const path = realpathSync(resolve(root, f.src));
    assert(inside(root, path) && /\.mp4$/i.test(path), 'Use a local approved MP4 from this gallery');
    const { streams } = JSON.parse(
      execFileSync(
        'ffprobe',
        [
          '-v',
          'error',
          '-show_entries',
          'stream=codec_type,codec_name,duration,width,height',
          '-of',
          'json',
          path,
        ],
        { encoding: 'utf8' },
      ),
    );
    const video = streams.find((s) => s.codec_type === 'video');
    assert(
      video &&
        video.codec_name === 'h264' &&
        Math.abs(Number(video.duration) - 30) < 0.1 &&
        video.width >= 720 &&
        video.width * 16 === video.height * 9,
      'Invalid vertical preview for ' + t.id,
    );
    const bytes = readFileSync(path);
    const sha256 = digest(bytes);
    const dir = join(to, String(t.id));
    mkdirSync(dir, { recursive: true });
    const target = join(dir, sha256 + '.mp4');
    assert(inside(realpathSync(to), realpathSync(dir)));
    if (!existsSync(target)) writeFileSync(target, bytes, { flag: 'wx' });
    assert.equal(digest(readFileSync(target)), sha256, 'Preview mismatch');
    assert(!films.some((item) => item.sha256 === sha256), 'Duplicate preview for ' + t.id);
    films.push({ home: checked(f.home, 100), sha256, ...(f.plan ? { plan: plan(f.plan, t.id) } : {}) });
    exported++;
  }
  releases[t.id] = films;
}
assert(seen.size, 'No reviewed films found');
assert.equal(new Set(boards.map((b) => b.id)).size, boards.length);
writeFileSync(catalog, '[\n' + boards.map((b) => '  ' + JSON.stringify(b)).join(',\n') + '\n]\n');
writeFileSync(ledger, JSON.stringify(releases, null, 2) + '\n');
// An incremental release can stage just a subset in a fresh directory.
const bundle = Object.fromEntries(
  Object.entries(releases).flatMap(([id, films]) => {
    const installed = films.filter((f) => existsSync(join(to, id, f.sha256 + '.mp4')));
    return installed.length
      ? [
          [
            id,
            installed.map(({ home, sha256 }) => ({
              home,
              sha256,
              bytes: statSync(join(to, id, sha256 + '.mp4')).size,
            })),
          ],
        ]
      : [];
  }),
);
writeFileSync(join(to, 'manifest.json'), JSON.stringify(bundle, null, 2) + '\n');
console.log(
  'Staged',
  exported,
  'films from',
  seen.size,
  'stories. Reviewed stories in Studio:',
  Object.keys(releases).length,
);
