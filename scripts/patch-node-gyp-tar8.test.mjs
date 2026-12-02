import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { patchNodeGypTar8 } from './patch-node-gyp-tar8.mjs';

function temporaryRoot(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'repro-node-gyp-tar-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('a production install without desktop build tooling requires no patch', t => {
  patchNodeGypTar8(temporaryRoot(t));
});

test('patches the nested header installer once and rejects changed source or versions', t => {
  const root = temporaryRoot(t);
  const rebuild = 'node_modules/@electron/rebuild';
  const nodeGyp = `${rebuild}/node_modules/node-gyp`;
  const write = (relativePath, content) => {
    const filename = path.join(root, relativePath);
    mkdirSync(path.dirname(filename), { recursive: true });
    writeFileSync(filename, content);
    return filename;
  };
  write('node_modules/electron-builder/package.json', '{}');
  write('node_modules/app-builder-lib/package.json', '{}');
  write(`${rebuild}/package.json`, '{"exports":"./index.cjs"}');
  write(`${rebuild}/index.cjs`, '');
  write(`${nodeGyp}/package.json`, '{"version":"12.4.0"}');
  write(`${nodeGyp}/node_modules/tar/package.json`, '{"version":"8.0.5"}');

  const require = createRequire(import.meta.url);
  const realBuilder = createRequire(require.resolve('app-builder-lib/package.json'));
  const realRebuild = createRequire(realBuilder.resolve('@electron/rebuild'));
  const realGyp = path.dirname(realRebuild.resolve('node-gyp/package.json'));
  const installed = readFileSync(path.join(realGyp, 'lib/install.js'), 'utf8');
  const patchedCall = '              (source) => tar.extract({\n                input: source,';
  const original = installed.replace(patchedCall, '              tar.extract({');
  const installer = write(`${nodeGyp}/lib/install.js`, original);

  patchNodeGypTar8(root);
  const patched = readFileSync(installer, 'utf8');
  assert.ok(patched.includes(patchedCall));
  patchNodeGypTar8(root);
  assert.equal(readFileSync(installer, 'utf8'), patched);

  writeFileSync(installer, 'unexpected source');
  assert.throws(() => patchNodeGypTar8(root), /Unexpected node-gyp header installer source/);
  assert.equal(readFileSync(installer, 'utf8'), 'unexpected source');

  write(`${nodeGyp}/package.json`, '{"version":"13.0.0"}');
  assert.throws(() => patchNodeGypTar8(root), /Review the node-gyp tar compatibility patch/);
});
