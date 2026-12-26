import plans from './storyboards.json';
import { recipes } from './recipes';
import type { Recipe, Shot } from './reelModel';
import type { VideoHost } from '@/features/studio-video/types';

export const series: Record<string, string> = {
  House: 'Whole house tours',
  Hosts: 'Characters',
  Wild: 'Wild houseguests',
  Cinema: 'Movie trailers',
  Myth: 'Mythology & fantasy',
  Time: 'Time travel',
  Stories: 'Stories',
  Drone: 'Drone flights',
  Camera: 'Camera tricks',
  Architecture: 'Architecture',
  Direction: 'Transitions & sweeps',
  Details: 'Design details',
  Local: 'Neighborhoods',
  Showings: 'Open houses',
  Classics: 'Classics',
};
const appearances = new Set(['Hosts', 'Wild', 'Myth', 'Time', 'Cinema']);
const previews: Record<string, number> = {
  day: 19,
  facade: 7,
  frontPorch: 7,
  foyer: 7,
  living: 20,
  livingRoom: 20,
  kitchen: 20,
  dining: 23,
  terraceTable: 23,
  stairs: 20,
  bedroom: 22,
  bath: 18,
  rear: 16,
  aerial: 16,
  office: 23,
  guestBed: 20,
  garden: 9,
  yard: 9,
  deck: 23,
  patio: 23,
  dusk: 3,
  pool: 24,
  window: 9,
  fireplace: 5,
  terrace: 16,
  sink: 18,
  ocean: 24,
  river: 24,
  flowers: 9,
};
const motion: Record<string, string> = {
  'Push in': 'Slow steady forward dolly',
  'Pan right': 'Smooth pan right',
  'Pan left': 'Smooth pan left',
  'Pull back': 'Ease back to reveal the room',
  'Tilt up': 'Steady upward tilt',
  'Tilt down': 'Steady downward tilt',
  None: 'Locked camera, steady shot',
};
export type VerticalCard = {
  key: string;
  group: string;
  cover: string;
  tag: string;
  recipe: Recipe;
  host?: string;
  propertyCheck?: string;
};
export function defaultHost(id: number): VideoHost | undefined {
  const source = plans.find((o) => o.id + 1000 === id);
  if (!source || !appearances.has(source.group)) return;
  if (source.id === 1 || source.id === 2) return { mode: source.id === 1 ? 'male' : 'female' };
  return { mode: 'character', character: source.id };
}
export function presenterMotion(
  original: string,
  host: VideoHost | undefined,
  recipe: Recipe,
  index: number,
) {
  const base = defaultHost(recipe.id);
  if (!base || host?.mode === base.mode) return original;
  if (!host)
    return (
      'Glide slowly across the ' +
      (recipe.shots[index].room || 'property') +
      '. Show the full space and preserve the original architecture and lighting.'
    );
  // Keep the shot's intent for the two human-led tours. Never ask a real host to perform an animal's actions.
  if (base.mode === 'male' || base.mode === 'female')
    return original
      .replace(/\bher (?=counting|eavesdropping|pull out)/gi, 'the presenter ')
      .replace(/\b(his|her)\b/gi, 'the presenter’s')
      .replace(/\b(him|he|she)\b/gi, 'the presenter');
  const asset = recipe.shots[index].room || 'property';
  return index === 0
    ? 'The presenter welcomes viewers to the ' + asset + '. Ease in slowly.'
    : index === recipe.shots.length - 1
      ? 'The presenter invites the viewer to visit. Pull back to show the ' + asset + '.'
      : 'The presenter gestures toward the ' +
        asset +
        ' and steps aside for an unobstructed view. Glide slowly.';
}
const fx: Shot['fx'][] = ['cut', 'push', 'wipe', 'fade', 'snap', 'cut'];
const classicPosters = [7, 22, 3, 16, 20, 24, 10, 6, 17, 23, 19, 0];
export const verticalCards: VerticalCard[] = plans
  .map((plan): VerticalCard => {
    const id = 1000 + plan.id;
    const n = plan.beats.length;
    const shots = plan.beats.map((beat, i): Shot => {
      const room = beat.asset.replace(/([A-Z])/g, ' $1').toLowerCase();
      const camera = plan.group === 'Drone' ? 'Stabilized drone flight' : motion[beat.motion];
      // Story Reels follow their dialogue. Older templates divide time evenly.
      const timed = 'sec' in beat && typeof beat.sec === 'number';
      const sec = timed
        ? beat.sec
        : (Math.round((100 * plan.seconds * (i + 1)) / n) - Math.round((100 * plan.seconds * i) / n)) / 100;
      return {
        clip: plan.group === 'Drone' ? (i % 2 === 0 ? 16 : 19) : (previews[beat.asset] ?? 20),
        sec,
        room,
        line: beat.caption,
        fx: i && !timed ? fx[(plan.id + i) % fx.length] : 'cut',
        motion:
          camera +
          '. ' +
          beat.shot +
          '. Keep the original layout, materials and perspective. No titles or watermarks.',
      };
    });
    const recipe: Recipe = {
      id,
      name: plan.title,
      category: series[plan.group],
      filter: plan.tag,
      brief: plan.description,
      shots,
      accent: ['#F7E8BE', '#FAFAFA', '#CEF4EF'][plan.id % 3],
      bpm: 96,
      sound: 'off',
    };
    return {
      key: String(id),
      recipe,
      group: plan.group,
      tag: plan.tag,
      propertyCheck: plan.check,
      cover: '/studio-video/verticals/' + plan.cover,
      host: appearances.has(plan.group) ? plan.tag : undefined,
    };
  })
  .sort((a, b) => Object.keys(series).indexOf(a.group) - Object.keys(series).indexOf(b.group));
export const verticalById = new Map(verticalCards.map((c) => [c.recipe.id, c]));
export const classicHeroes = classicPosters;
export const allRecipes = [...recipes, ...verticalCards.map((c) => c.recipe)];
