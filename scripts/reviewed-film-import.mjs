import assert from 'node:assert/strict';

export function previewLength(declared = 30, measured) {
  assert(Number.isInteger(declared) && declared > 0 && declared <= 300, 'Invalid preview length');
  assert(Math.abs(Number(measured) - declared) < 0.1, 'Preview length differs from the declared edit');
  return declared;
}

// An import may include only one home or just one repaired member of a Story/Clean pair.
// Keep older routes available to the editor even if this batch changes the main plan.
export function mergeFilms(previous, incoming, prior, aliases) {
  const retained = previous.map((film) => ({ ...film, ...(!film.plan && prior && { plan: prior }) }));
  const additions = [];
  const modified = new Set();
  for (const { replaces, clean, presenter, ...film } of incoming) {
    assert(clean === undefined || typeof clean === 'boolean', 'Clean must be a boolean');
    assert(presenter === undefined || ['male', 'female'].includes(presenter), 'Invalid human presenter');
    if (presenter) film.presenter = presenter;
    const index = previous.findIndex((item) => item.sha256 === (replaces ?? film.sha256));
    assert(replaces === undefined || index >= 0, 'Replacement does not belong to this template');
    assert(!aliases[film.sha256], 'Cannot restore a superseded film as a new variant');
    if (index < 0) {
      additions.push({ ...film, ...(clean && { clean: true }) });
      continue;
    }
    assert(!modified.has(index), 'A film can only be replaced once');
    modified.add(index);
    const old = previous[index];
    assert(clean === undefined || !!old.clean === clean, 'Cannot change the edition of a replacement');
    retained[index] = {
      ...film,
      ...(old.clean && { clean: true }),
      ...(!presenter && old.presenter && { presenter: old.presenter }),
      ...(!film.plan && old.plan && { plan: old.plan }),
    };
    if (old.sha256 !== film.sha256) {
      for (const key of Object.keys(aliases)) {
        if (aliases[key] === old.sha256) aliases[key] = film.sha256;
      }
      aliases[old.sha256] = film.sha256;
    }
  }
  // A newly supplied Clean cut may complete a previously unpaired Story.
  if (additions[0]?.clean) {
    assert(retained.length === 1 && !retained[0].clean, 'Ambiguous Clean edition');
    retained.push(additions.shift());
  }
  const result = [...additions, ...retained];
  assert.equal(new Set(result.map((film) => film.sha256)).size, result.length, 'Duplicate film');
  for (const [i, film] of result.entries()) {
    if (!film.clean) continue;
    const story = result[i - 1];
    assert(story && !story.clean, 'Clean must follow Story');
    assert.equal(story.previewSeconds ?? 30, film.previewSeconds ?? 30, 'Story and Clean lengths must match');
    if (!film.plan && story.plan) film.plan = story.plan;
    if (!film.presenter && story.presenter) film.presenter = story.presenter;
    assert.equal(film.presenter, story.presenter, 'Story and Clean need the same presenter');
    assert.deepEqual(film.plan, story.plan, 'Story and Clean need the same shot plan');
  }
  return result;
}
