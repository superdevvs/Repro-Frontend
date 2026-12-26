import type { Recipe, Shot } from './reelModel';

// Editor IDs only. A generated tour remains clean so that the caption layer
// can be changed without another order. Leave manually supplied footage alone.
const labels = new Map<number, string>([
  [1, 'Virtual staging'],
  [1042, 'Virtual staging'],
  [1125, 'Virtual staging'],
  [1105, 'Illustrative cutaway'],
  [1109, 'Architectural model'],
  [1110, 'Architectural model'],
  [1117, 'Architectural model'],
  [1122, 'Seasonal visualization'],
]);

export function reelDisclosure(recipe: Recipe, shot: Shot) {
  if (recipe.category === 'Robbie remix' || shot.source?.kind !== 'generated' || shot.source.duration !== 30)
    return undefined;
  return labels.get(recipe.id);
}
