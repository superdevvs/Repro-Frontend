import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Remove once @electron/rebuild ships node-gyp with the tar 8 input API.
// https://github.com/nodejs/node-gyp/pull/3396
const originalHash = 'f0a0017fec48692a8eb8922b6eaff8d12f4a4eb1af4e42f23efa3e8797dff2c3';
const patchedHash = 'b3904a666876007099188090706bd9ae48ce33246c69cf19f33fab2d010407ec';
const sha256 = value => createHash('sha256').update(value).digest('hex');

export function patchNodeGypTar8(root) {
  const builderManifest = path.join(root, 'node_modules/electron-builder/package.json');
  if (!existsSync(builderManifest)) return; // npm ci --omit=dev

  // Resolve from each actual consumer. npm may nest packages inside its tree.
  const appBuilder = createRequire(builderManifest).resolve('app-builder-lib/package.json');
  const rebuild = createRequire(appBuilder).resolve('@electron/rebuild');
  const nodeGyp = createRequire(rebuild).resolve('node-gyp/package.json');
  const tarVersion = createRequire(nodeGyp)('tar/package.json').version;
  const gypVersion = JSON.parse(readFileSync(nodeGyp, 'utf8')).version;
  if (gypVersion !== '12.4.0' || tarVersion !== '8.0.5') {
    throw new Error(`Review the node-gyp tar compatibility patch for node-gyp ${gypVersion} and tar ${tarVersion}.`);
  }

  const installer = path.join(path.dirname(nodeGyp), 'lib/install.js');
  const source = readFileSync(installer, 'utf8');
  const currentHash = sha256(source);
  if (currentHash === patchedHash) return;
  if (currentHash !== originalHash) throw new Error('Unexpected node-gyp header installer source.');

  const patched = source.replace('              tar.extract({', '              (source) => tar.extract({\n                input: source,');
  if (sha256(patched) !== patchedHash) throw new Error('Unexpected node-gyp header installer patch output.');
  const temporary = `${installer}.${process.pid}.tmp`;
  try {
    writeFileSync(temporary, patched, { flag: 'wx' });
    renameSync(temporary, installer);
  } finally {
    rmSync(temporary, { force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  patchNodeGypTar8(fileURLToPath(new URL('../', import.meta.url)));
}
