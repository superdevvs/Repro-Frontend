import { describe, expect, it } from 'vitest';
import { editReel } from './robbieEdits';
import { validRecipe, type Recipe } from './reelModel';
import { routeAfterEdit } from './reelMap';
import { recipes } from './recipes';

const base = recipes[0];
const source = { kind: 'generated', id: 'clip', workspace: 'private', name: 'Tour', duration: 30 } as const;
const tour: Recipe = {
  ...base,
  id: 1111,
  shots: base.shots.map((shot, i) => ({ ...shot, source, trim: i * 5, speed: 1, clipVolume: 1 })),
  floorplan: {
    shootId: 1,
    fileId: 2,
    reviewed: true,
    points: base.shots.map((_, i) => ({ x: i / 4, y: 0.4 })),
  },
};
function apply(text: string, recipe = base, index = 2) {
  const snapshot = structuredClone(recipe);
  const edit = editReel(recipe, index, text);
  if (!edit || 'error' in edit) throw Error('No edit for ' + text);
  expect(recipe).toEqual(snapshot);
  expect(edit.message).toBeTruthy();
  expect(validRecipe(edit.recipe)).toBe(true);
  return edit;
}

describe('direct Robbie edits', () => {
  it('updates literal copy on the selected scene without altering other scenes', () => {
    const edit = apply('Change the caption to Welcome home');
    expect(edit.index).toBe(2);
    expect(edit.recipe.shots[2]).toEqual({ ...base.shots[2], line: 'Welcome home' });
    expect(edit.recipe.shots[1]).toBe(base.shots[1]);
  });
  it('preserves casing, spacing and punctuation in captions, including apparent commands', () => {
    const text = 'Move scene 2, then mute @Home! 🏠\n$572,000';
    const edit = apply('Set the caption on shot 1 to “' + text + '”', { ...tour, showText: false });
    expect(edit.index).toBe(0);
    expect(edit.recipe.shots[0]).toEqual({ ...tour.shots[0], line: text });
    expect(edit.recipe.showText).toBe(true);
    expect(apply('Change the last caption to See you Sunday!').recipe.shots.at(-1).line).toBe(
      'See you Sunday!',
    );
    expect(apply("Scene 2 caption: You're home.").recipe.shots[1].line).toBe("You're home.");
  });
  it.each([
    ['Move captions to the top', { placement: 'top' }],
    ['please move the text to the lower third.', { placement: 'lower' }],
    ['Use a serif font', { font: 'serif' }],
    ['Make the captions bold', { font: 'bold' }],
    ['Set the accent color to #7b23ab', { accent: '#7b23ab' }],
    ['Hide all captions', { showText: false }],
    ['Show text', { showText: true }],
    ['Mute the music', { volume: 0 }],
    ['Set music volume to 35%', { volume: 0.35 }],
  ])('applies %s to the project without rewriting footage', (text, changes) => {
    const { recipe, index } = apply(text, tour);
    expect(index).toBe(2);
    expect(recipe).toEqual({ ...tour, ...changes });
    expect(recipe.shots).toBe(tour.shots);
  });
  it.each([
    ['Make this scene 4 seconds', 2, { sec: 4 }],
    ['Set scene 2 to 5.5s', 1, { sec: 5.5 }],
    ['Make the first shot 1 second', 0, { sec: 1 }],
    ['Set speed to 0.5x', 2, { speed: 0.5 }],
    ['Change the transition on scene 4 to wipe', 3, { fx: 'wipe' }],
    ['Zoom in 10%', 2, { zoom: 1.1 }],
    ['Frame shot 1 to the right', 0, { focalX: 1 }],
    ['Focus on the center', 2, { focalX: 0.5, focalY: 0.5 }],
    ['Remove the caption on scene 2', 1, { line: '' }],
    ['Set zoom to 125% on shot 1', 0, { zoom: 1.25 }],
    ['Mute the clip audio', 2, { clipVolume: 0 }],
    ['Mute scene 1', 0, { clipVolume: 0 }],
    ['Set clip audio to 85%', 2, { clipVolume: 0.85 }],
  ])('applies %s in context', (command, i, patch) => {
    const { recipe, index } = apply(command, tour);
    expect(index).toBe(i);
    expect(recipe.shots[i]).toEqual({ ...tour.shots[i], ...patch });
    expect(recipe.shots[i].source).toBe(source);
    expect(recipe.shots[(i + 1) % 4]).toBe(tour.shots[(i + 1) % 4]);
  });
  it('edits the whole sequence only with an explicit broad scope', () => {
    const { recipe } = apply('Use fade transitions');
    expect(recipe.shots).toEqual(base.shots.map((s) => ({ ...s, fx: 'fade' })));
    expect(apply('Make all scenes 3 seconds').recipe.shots.every((s) => s.sec === 3)).toBe(true);
  });
  it('keeps the original shot identities to move reviewed floor-plan points with footage', () => {
    const { recipe, index } = apply('Move scene 2 to the start', tour);
    expect(index).toBe(0);
    expect(recipe.shots[0]).toBe(tour.shots[1]);
    expect(recipe.floorplan).toBe(tour.floorplan);
    expect(routeAfterEdit(tour, recipe).floorplan.points[0]).toBe(tour.floorplan.points[1]);
    const swapped = apply('Swap shots 1 and 4', tour);
    expect(swapped.recipe.shots[3]).toBe(tour.shots[0]);
    expect(swapped.recipe.shots[0]).toBe(tour.shots[3]);
  });
  it.each([
    'Move scene 0 to the start',
    'Swap  shots 1 and 5',
    'Make scene 11 3 seconds',
    'Make this scene 0 seconds',
    'Make this scene 20s',
    'Set speed to 6x',
    'Zoom in 200%',
    'Set music volume to 120%',
    'Mute clip audio',
    'Change the caption to ' + 'X'.repeat(101),
  ])('rejects invalid requests without mutating the scene for %s', (command) => {
    expect(editReel(base, 0, command)).toMatchObject({ error: expect.any(String) });
  });
  it.each([
    '',
    'Do not mute the music',
    'Replace the sky then use fade transitions',
    'Move captions to the top and change the font',
    'Change the caption to Hello and hide text',
    'Set the music to something warmer',
    'Build a 30-second story at dusk',
    'Use a serif font in scene 2',
  ])('defers unsupported or ambiguous input %s', (command) => {
    expect(editReel(base, 1, command)).toBeUndefined();
  });
});
