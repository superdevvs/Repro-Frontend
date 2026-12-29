import type { V4Media } from '@/components/studio/v4/types';
import type { VideoHost } from '@/features/studio-video/types';
import type { Recipe, Shot } from './reelModel';
import { similarPhotos, type PhotoQuality } from './photoQuality';
import { matchesRoom, matchPhotos, namesRequestedRoom, photoRoom } from './takePhotos';
import { presenterMotion, verticalById } from './verticals';

type Scores = ReadonlyMap<string, PhotoQuality>;

// Let the loop matcher reserve each room and link the return. Rank only the
// eligible angles, keeping spare views available for exact room references.
function loopPhotos(shots: Shot[], pool: V4Media[], quality: Scores, previous: V4Media[], variation: number) {
  const prior = [...new Set(previous.map((p) => p.id))];
  const rank = (photo: V4Media) => {
    const slot = prior.indexOf(photo.id);
    if (slot < 0) return quality.get(photo.id)?.score ?? 0.4;
    // Prefer unused alternatives, then change which previously used photo leads.
    const offset = Math.max(0, variation - 1) % Math.max(1, prior.length - 1);
    return ((slot + offset) % prior.length) - prior.length;
  };
  const choices = [...new Map(pool.map((p) => [p.id, p])).values()].sort((a, b) => rank(b) - rank(a));
  const distinct: V4Media[] = [];
  while (distinct.length < shots.length - 1 && choices.length) {
    const next = choices.findIndex(
      (photo) => !distinct.some((used) => similarPhotos(quality.get(used.id), quality.get(photo.id))),
    );
    if (next < 0) break;
    distinct.push(...choices.splice(next, 1));
  }
  return matchPhotos(shots, [...distinct, ...choices], true, true);
}

// Assign explicit references before room labels, then fill the open beats. A
// numbered filename is never evidence that the picture shows a specific room.
export function suggestPhotos(
  shots: Shot[],
  pool: V4Media[],
  quality: Scores,
  previous: V4Media[] = [],
  variation = 0,
  loop = false,
): V4Media[] {
  if (!pool.length || new Set(pool.map((p) => p.shootId || 'upload')).size !== 1) return [];
  if (loop) return loopPhotos(shots, pool, quality, previous, variation);
  const counts = new Map<string, number>();
  const rooms = new Set<string>();
  const route: V4Media[] = [];
  const open: number[] = [];
  const candidates = pool.map((photo) => ({
    photo,
    room: photoRoom(photo.name),
    stats: quality.get(photo.id),
  }));
  const pick = (i: number, choices: typeof candidates) => {
    let best = -Infinity;
    let selected: (typeof candidates)[number];
    for (const item of choices) {
      const { photo, room, stats } = item;
      const duplicate = route.some((p) => similarPhotos(quality.get(p.id), stats));
      const repeated = counts.get(photo.id) || 0;
      const score =
        (stats?.score ?? 0.4) -
        repeated * 4 -
        (route[i - 1]?.id === photo.id ? 2 : 0) -
        (duplicate ? 1.1 : 0) -
        (rooms.has(room) ? 0.18 : 0) -
        (previous[i]?.id === photo.id ? 1 : 0) +
        (previous.length && !previous.some((p) => p.id === photo.id) ? 0.12 : 0);
      if (score > best) {
        best = score;
        selected = item;
      }
    }
    const { photo, room } = selected;
    route[i] = photo;
    counts.set(photo.id, (counts.get(photo.id) ?? 0) + 1);
    if (room) rooms.add(room);
  };
  // Reserve exact labels before general room aliases. A terrace scene must
  // not take the only deck angle before the later deck scene gets a chance.
  for (const priority of ['file', 'specific', 'room']) {
    shots.forEach((shot, i) => {
      if (route[i]) return;
      const options = candidates.filter(({ photo }) =>
        priority === 'file' ? !!shot.room && shot.room === photo.name.slice(0, 60)
          : priority === 'specific' ? namesRequestedRoom(shot, photo) && matchesRoom(shot, photo)
            : matchesRoom(shot, photo),
      );
      if (options.length) pick(i, options);
      else if (priority === 'room') open.push(i);
    });
  }
  // Vary which beat gets first choice, so repeated attempts don't just
  // toggle between two permutations. Keep the strongest opening on pass one.
  const offset = open.length ? variation % open.length : 0;
  for (const i of [...open.slice(offset), ...open.slice(0, offset)]) pick(i, candidates);

  if (open.length > 1 && route.every((p, i) => p.id === previous[i]?.id)) {
    // Only swap open slots. A fully constrained route keeps its required
    // photos and gets a new visual treatment instead.
    const first = open[offset];
    const other = open.find((i) => route[i].id !== route[first].id);
    if (other !== undefined) [route[first], route[other]] = [route[other], route[first]];
  }
  return route;
}

const moves = [
  ['Wide reveal', 'Ease back from the focal point until the full composition is visible.'],
  ['Detail', 'Push in gently, letting the nearest texture come into focus.'],
  ['Depth', 'Track a little to the right to separate foreground from background.'],
  ['Light', 'Pan left slowly along the transition from shadow to light.'],
  ['Perspective', 'Rise slightly from a low angle to eye level, keeping verticals straight.'],
  ['Approach', 'Glide forward on the strongest line in the frame, then slow to a stop.'],
  ['Side reveal', 'Slide left in a shallow arc, keeping the center in focus.'],
  ['Closing view', 'Drift back slowly and settle into a steady wide frame.'],
] as const;

// Re-direct the visual beat, never shuffle a story's dialogue or retime
// the approved template. Keep character actions and spatial instructions.
export function directScene(
  recipe: Recipe,
  i: number,
  photo: V4Media | undefined,
  variation: number,
  host?: VideoHost,
) {
  const shot = recipe.shots[i];
  const authored = presenterMotion(
    shot.motion ||
      'Move slowly toward the focal point. Keep the structure, dimensions and furnishings unchanged.',
    host,
    recipe,
    i,
  );
  if (!photo) return { label: shot.room, prompt: authored };
  const room = photoRoom(photo.name);
  const match = matchesRoom(shot, photo);
  const canonical = verticalById.get(recipe.id)?.recipe.shots[i]?.motion;
  const sunset = recipe.id === 1015 && !host && recipe.category !== 'Robbie remix' &&
    !shot.source && authored === canonical;
  if (!variation && (!sunset || match)) return { label: shot.room, prompt: authored };
  const last = i === recipe.shots.length - 1;
  if (sunset && !match) {
    const moveIndex =
      i === 0 ? [0, 5, 2][variation % 3] : last ? [7, 3, 0][variation % 3] : 1 + ((i - 1 + variation) % 6);
    const [name, camera] = moves[moveIndex];
    const label = name + (room ? ' · ' + room : '');
    const story = [
      'Open wide on the last light of day.',
      'Catch a thin line of gold on a visible edge.',
      'Follow the changing light across a surface.',
      'Linger on a small detail in the warm light.',
      'Let long shadows draw the eye into the frame.',
      'Follow the light toward the far side of the view.',
      'Build toward the brightest edge in the photo.',
      'Hold the final glow for a quiet moment together.',
    ];
    const alternate = [
      'Find the first glint of amber at the edge of the frame.',
      'Let a warm reflection come into focus.',
      'Trace a line where light turns to shade.',
      'Pause on the last patch of sunlight.',
      'Start in shade and reveal a warmer plane.',
      'Look past the foreground to the farthest lit surface.',
      'Let the shadows lengthen toward the lens.',
      'End with a still frame as the daylight softens.',
    ];
    const scene = (variation % 2 ? alternate : story)[i] ?? 'Follow the last of the evening light.';
    return { label, prompt: scene + ' ' + camera + ' Keep the original layout and objects.' };
  }

  // The first sentence often carries the route itself (e.g. descend, turn left,
  // dolly zoom). Vary emphasis and pacing without replacing the camera path.
  const [emphasis, cue] = recipe.loop && last
    ? ['Return', 'Return to the exact opening angle and framing.']
    : i === 0
      ? [
          ['Opening detail', 'Keep the opening subject sharp from the first frame.'],
          ['Slow start', 'Let the opening read before gathering speed.'],
          ['Depth', 'Separate the first subject from its background.'],
        ][variation % 3]
      : last
        ? [
            ['Final view', 'Settle gently into the final composition.'],
            ['Payoff', 'Give the final detail a beat to register.'],
            ['Soft landing', 'Slow smoothly toward the final frame.'],
          ][variation % 3]
        : [
            ['Continuity', 'Keep a shared landmark visible between views.'],
            ['Detail', 'Resolve the fine texture on the main subject.'],
            ['Depth', 'Keep natural parallax between near and distant edges.'],
            ['Light', 'Preserve detail from highlights into shadow.'],
            ['Perspective', 'Keep the horizon steady and verticals straight.'],
            ['Pacing', 'Carry the incoming momentum smoothly into this beat.'],
            ['Framing', 'Keep the view ahead clear of foreground obstructions.'],
          ][(i + variation) % 7];
  const prompt = [cue, emphasis + '.', '']
    .map((prefix) => (prefix ? prefix + ' ' : '') + authored)
    .find((text) => text.length <= 300);
  return { label: [emphasis, shot.room].filter(Boolean).join(' · '), prompt: prompt ?? authored };
}
