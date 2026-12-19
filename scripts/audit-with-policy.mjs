import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { assertRuntimeSource } from './build-glob-review.mjs';

const projectRoot = path.resolve(import.meta.dirname, '..');
const buildOnlyPackages = new Set([
  'braces', 'micromatch', 'fast-glob', 'chokidar', 'tailwindcss', 'lovable-tagger',
  'typescript-eslint', '@typescript-eslint/eslint-plugin', '@typescript-eslint/parser',
  '@typescript-eslint/type-utils', '@typescript-eslint/typescript-estree', '@typescript-eslint/utils',
]);
const sourceExtensions = new Set(['.js', '.jsx', '.ts', '.tsx', '.cjs', '.mjs']);
const ignoredDirectories = new Set(['__tests__', 'dist', 'node_modules']);

const packageJson = JSON.parse(
  readFileSync(path.join(projectRoot, 'package.json'), 'utf8'),
);

const frameworkPackages = Object.keys({
  ...packageJson.dependencies,
  ...packageJson.devDependencies,
}).filter((name) => name.startsWith('@react-router/'));

if (frameworkPackages.length > 0) {
  throw new Error(
    `The dashboard is SPA-only; Router framework packages are not allowed: ${frameworkPackages.join(', ')}`,
  );
}

const sourceFiles = [];
const collectSourceFiles = (directory) => {
  for (const entry of readdirSync(directory)) {
    if (ignoredDirectories.has(entry)) continue;
    const absolutePath = path.join(directory, entry);
    const stats = statSync(absolutePath);
    if (stats.isDirectory()) {
      collectSourceFiles(absolutePath);
    } else if (sourceExtensions.has(path.extname(entry))) {
      sourceFiles.push(absolutePath);
    }
  }
};

collectSourceFiles(path.join(projectRoot, 'src'));
collectSourceFiles(path.join(projectRoot, 'packages'));

for (const file of sourceFiles) {
  assertRuntimeSource(path.relative(projectRoot, file), readFileSync(file, 'utf8'));
}

// The braces advisory was withdrawn upstream on 2026-10-23. Its exception and
// expired review were retired, rather than renewed. Any new advisory fails the
// normal audit below. Keep build-tool imports out of application runtime code.
const buildToolImport = /(?:from\s*|import\s*\(|require\s*\()\s*["'](?:braces|micromatch|fast-glob|chokidar|tailwindcss|lovable-tagger|typescript-eslint|@typescript-eslint\/[^/"']+)(?:\/[^"']*)?["']/;
for (const file of sourceFiles) {
  if (buildToolImport.test(readFileSync(file, 'utf8'))) {
    throw new Error(`Build-only dependency imported by application code: ${file}`);
  }
}

const prohibitedImport = /(?:from\s*|import\s*\(|require\s*\()\s*["'](?:react-router(?:-dom)?\/(?:rsc|dom\/server|server)|@react-router\/)[^"']*["']/;
const prohibitedRscApi = /\b(?:RSCRouter|RSCStaticRouter|createCallServer|getRSCStream|routeRSCServerRequest|unstable_[A-Za-z0-9_]*RSC[A-Za-z0-9_]*)\b/;
const unsafeFiles = sourceFiles.filter((file) => {
  const source = readFileSync(file, 'utf8');
  return prohibitedImport.test(source) || prohibitedRscApi.test(source);
});

if (unsafeFiles.length > 0) {
  throw new Error(
    `Router RSC/server APIs are not allowed in the SPA runtime:\n${unsafeFiles
      .map((file) => `- ${path.relative(projectRoot, file)}`)
      .join('\n')}`,
  );
}

// The picomatch advisory was withdrawn on 2026-11-18. There are no
// advisory exceptions left. Let npm print its full report and fail on any
// finding or registry error, including advisories against build tooling.
const npmCli = process.env.npm_execpath;
if (!npmCli) {
  throw new Error('npm_execpath is unavailable. Run this policy through npm run audit.');
}
execFileSync(process.execPath, [npmCli, 'audit', '--audit-level=info'], {
  cwd: projectRoot,
  stdio: 'inherit',
});
