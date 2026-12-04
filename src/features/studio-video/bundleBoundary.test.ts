import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Remotion is large; it must only load with the lazily imported video editor and compositions. */
const SRC = join(__dirname, '..', '..');
const ALLOWED = [join('features', 'studio-video', 'editor') + sep, join('features', 'studio-video', 'compositions') + sep];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('studio video bundle boundary', () => {
  it('imports Remotion only from the editor and compositions folders', () => {
    const offenders = sources(SRC)
      .filter((file) => /from ['"](@remotion|remotion)/.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file))
      .filter((file) => !ALLOWED.some((prefix) => file.startsWith(prefix)));
    expect(offenders).toEqual([]);
  });

  it('never imports the editor statically', () => {
    const offenders = sources(SRC)
      .filter((file) => !relative(SRC, file).startsWith(ALLOWED[0]))
      .filter((file) => /^import[^;]*studio-video\/editor\//m.test(readFileSync(file, 'utf8')))
      .map((file) => relative(SRC, file));
    expect(offenders).toEqual([]);
  });
});
