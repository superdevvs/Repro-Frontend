import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const fromBuilder = createRequire(require.resolve('app-builder-lib/package.json'));
const fromRebuild = createRequire(fromBuilder.resolve('@electron/rebuild'));
const fromNodeGyp = createRequire(fromRebuild.resolve('node-gyp/package.json'));
const headers = fromNodeGyp('tar');
const upstream = fromBuilder('tar');

test('node-gyp resolves the header adapter and electron-builder resolves upstream tar', () => {
  assert.equal(fromNodeGyp('tar/package.json').name, '@repro/node-gyp-tar-compat');
  assert.equal(fromBuilder('tar/package.json').name, 'tar');
  assert.equal(fromBuilder('tar/package.json').version, '8.0.5');
});

test('extracts local and streamed headers with the options node-gyp passes', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'repro-header-install-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const archive = path.join(root, 'headers.tar.gz');
  await writeFile(path.join(root, 'include.h'), 'sample header');
  await writeFile(path.join(root, 'skip.txt'), 'ignored');
  await upstream.create({ file: archive, gzip: true, cwd: root, prefix: 'headers' }, ['include.h', 'skip.txt']);

  for (const mode of ['file', 'stream']) {
    const cwd = path.join(root, mode);
    await mkdir(cwd);
    const options = { cwd, strip: 1, filter: name => name.endsWith('.h') };
    if (mode === 'file') await headers.extract({ ...options, file: archive });
    else await pipeline(createReadStream(archive), headers.extract(options));
    assert.equal(await readFile(path.join(cwd, 'include.h'), 'utf8'), 'sample header');
    await assert.rejects(readFile(path.join(cwd, 'skip.txt')), { code: 'ENOENT' });
  }
});

test('propagates archive and source failures through the header pipeline', async t => {
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'repro-header-error-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await assert.rejects(pipeline(Readable.from([Buffer.from('invalid archive')]), headers.extract({ cwd, strict: true })));
  const interrupted = Readable.from((async function* () {
    yield Buffer.alloc(1);
    throw new Error('header download interrupted');
  })());
  await assert.rejects(pipeline(interrupted, headers.extract({ cwd })), /header download interrupted/);
});
