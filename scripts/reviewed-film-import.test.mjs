import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeFilms, previewLength } from './reviewed-film-import.mjs';

const story = { sha256: 'story', home: 'Front porch' };
const clean = { sha256: 'clean', home: 'Clean', clean: true };
const prior = { check: 'Keep the stairs on the left' };

test('the selected film keeps its own presenter and plan through a repair and a Clean release', () => {
  const mica = { ...story, presenter: 'female', plan: prior };
  const first = mergeFilms([], [mica], undefined, {});
  assert.deepEqual(first, [mica]);
  const fixed = mergeFilms(first, [{ sha256: 'fixed', home: 'Mica Ridge', replaces: 'story' }, clean], undefined, {});
  assert.deepEqual(fixed[0], { ...mica, sha256: 'fixed', home: 'Mica Ridge' });
  assert.deepEqual(fixed[1], { ...clean, presenter: 'female', plan: prior });
  assert.throws(() => mergeFilms([], [{ ...story, presenter: 'unrecognized' }], undefined, {}));
});

test('extended previews require matching explicit durations', () => {
  assert.equal(previewLength(44, '44.000000'), 44);
  assert.equal(previewLength(undefined, '30.000001'), 30);
  assert.throws(() => previewLength(undefined, '44.0'));
  assert.throws(() => previewLength(44, '30.0'));
});

test('retains alternate homes, old plans, Clean metadata, and flattens old aliases on replacement', () => {
  const aliases = { first: 'clean' };
  const update = { sha256: 'fixed', home: 'Clean', replaces: 'clean' };
  assert.deepEqual(mergeFilms([story, clean], [update], undefined, aliases),
    [story, { ...clean, sha256: 'fixed' }]);
  assert.deepEqual(aliases, { first: 'fixed', clean: 'fixed' });
  const second = { home: 'Second', sha256: 'second' };
  assert.deepEqual(mergeFilms([story, clean], [second], prior, {}),
    [second, { ...story, plan: prior }, { ...clean, plan: prior }]);
});

test('a new Clean can complete one Story without guessing which of several homes to pair', () => {
  assert.deepEqual(mergeFilms([story], [clean], undefined, {}), [story, clean]);
  assert.throws(() => mergeFilms([story, { ...story, sha256: 'other' }], [clean], undefined, {}));
  assert.throws(() => mergeFilms([story], [{ ...clean, previewSeconds: 44 }], undefined, {}));
  assert.throws(() => mergeFilms([story], [{ ...clean, replaces: 'wrong' }], undefined, {}));
  assert.throws(() => mergeFilms([story], [{ ...clean, replaces: 'story' }], undefined, {}));
});
