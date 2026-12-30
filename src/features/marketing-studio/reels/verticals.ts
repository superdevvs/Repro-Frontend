import loops from './approvedLoops.json';
import plans from './storyboards.json';
import films from './reviewedFilms.json';
import aliases from './filmAliases.json';
import { recipes, samples } from './recipes';
import classics from './classicTours.json';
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
  presenter?: 'male' | 'female';
  propertyCheck?: string;
};
export function defaultHost(id: number, film?: string | null): VideoHost | undefined {
  const source = plans.find((o) => o.id + 1000 === id);
  if (!source || !appearances.has(source.group)) return;
  if (source.id === 1 || source.id === 2)
    return { mode: filmCard(id, film)?.presenter ?? (source.id === 1 ? 'male' : 'female') };
  return { mode: 'character', character: source.id };
}
export function presenterMotion(
  original: string,
  host: VideoHost | undefined,
  recipe: Recipe,
  index: number,
) {
  const base = defaultHost(recipe.id, recipe.film);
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
type Plan = Pick<
  (typeof plans)[number],
  'id' | 'group' | 'tag' | 'seconds' | 'title' | 'description' | 'beats' | 'check' | 'cover'
>;
type ReviewedFilm = {
  loop?: true;
  clean?: boolean;
  presenter?: string;
  previewSeconds?: number;
  home: string;
  sha256: string;
  plan?: Pick<Plan, 'description' | 'beats' | 'check'> & Partial<Pick<Plan, 'title' | 'cover'>>;
};
// The editor keeps draft, bookmark and deep link IDs 0–11. Private previews
// and generated orders share the same permanent 1001–1200 catalog IDs.
const orderIds = new Map(classics.map(({id, orderId}) => [id, orderId]));
const savedIds = new Map(classics.map(({id, orderId}) => [orderId, id]));
export const orderTemplateId = (id: number) => orderIds.get(id) ?? id;
export const editorTemplateId = (id: number) => savedIds.get(id) ?? id;
const reviewed: Partial<Record<number, ReviewedFilm[]>> = films;
export const previewFilms = (id: number) => reviewed[orderTemplateId(id)] ?? [];

// A Story/Clean pair shares a recording. Different houses and older tours do not.
export function captionPairStart(clips: ReviewedFilm[], index: number) {
  const first = clips[index]?.clean ? index - 1 : index;
  const story = clips[first], clean = clips[first + 1];
  return story && !story.clean && clean?.clean && story.loop === clean.loop &&
    (story.previewSeconds ?? 30) === (clean.previewSeconds ?? 30) ? first : -1;
}

// These two example films have a hand-finished route overlay. The generated tour
// follows the same path with captions that work on the full-frame camera view.
const guidedRoutes: Record<number, { brief: string; check: string; captions: Record<number, string> }> = {
  1111: {
    brief: 'Find the kitchen before the camera does, then race upstairs for the view.',
    check: 'Follow each doorway on one route. Follow the actual stair rail from foot to landing. Let the upstairs view open only at the last step.',
    captions: { 0: 'Can you find the kitchen first?', 3: 'Race you upstairs.', 5: 'You win the view.' },
  },
  1114: {
    brief: 'A trip around the pool house starts and ends at the water. Can you find the second way out?',
    check: 'Confirm that the lounge and bedroom open onto different parts of the same pool. Keep the water on one bearing and give each doorway a distinctive frame edge.',
    captions: { 0: 'Can you find the other way out?', 1: 'Let’s try the living room first.' },
  },
};

function asCard(plan: Plan): VerticalCard {
  const id = 1000 + plan.id;
  const route = guidedRoutes[id];
  const n = plan.beats.length;
  const shots = plan.beats.map((beat, i): Shot => {
    const room = beat.asset.replace(/([A-Z])/g, ' $1').toLowerCase();
    const camera =
      (plan.group === 'Drone' ? 'Stabilized drone. ' : '') + (motion[beat.motion] ?? beat.motion);
    // Story Reels follow their dialogue. Older templates divide time evenly.
    const timed = 'sec' in beat && typeof beat.sec === 'number';
    const sec = timed
      ? beat.sec
      : (Math.round((100 * plan.seconds * (i + 1)) / n) - Math.round((100 * plan.seconds * i) / n)) / 100;
    return {
      clip: plan.group === 'Drone' ? (i % 2 === 0 ? 16 : 19) : (previews[beat.asset] ?? 20),
      sec,
      room,
      line: route?.captions[i] ?? beat.caption,
      fx: i && !timed ? fx[(plan.id + i) % fx.length] : 'cut',
      motion: camera + '. ' + beat.shot.replace(/[.]+$/, '') + '.',
    };
  });
  const recipe: Recipe = {
    id,
    name: plan.title,
    category: series[plan.group],
    filter: plan.tag,
    brief: route?.brief ?? plan.description,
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
    propertyCheck: route?.check ?? plan.check,
    cover: '/studio-video/verticals/' + plan.cover,
    host: appearances.has(plan.group) ? plan.tag : undefined,
  };
}

type ApprovedLoop = {
  title: string;
  fit: string;
  story: string;
  clean: string;
  guide: string;
  brief: string;
  beats: [number, string, string, string][];
  cues?: [number, number, number, number, string?][];
};
export const approvedLoop = (id: number) => (loops as unknown as Partial<Record<number, ApprovedLoop>>)[id];

function loopCard(card: VerticalCard, loop: ApprovedLoop, clean = false): VerticalCard {
  return {
    ...card,
    propertyCheck: loop.guide,
    recipe: {
      ...card.recipe,
      loop: true, showText: !clean, placement: 'top', brief: loop.brief,
      shots: loop.beats.map(([sec, room, line, motion]) => ({
        sec, room, line, motion, fx: 'cut', clip: previews[room] ?? 20,
      })),
    },
  };
}

export function filmCard(id: number, hash?: string | null) {
  const cards = earlierCards.get(id);
  return (hash && (cards?.get(hash) ?? cards?.get((aliases as Record<string, string>)[hash]))) || verticalById.get(id);
}

const loopPreviews = new Map<number, ReviewedFilm[]>();
for (const [key, entry] of Object.entries(loops)) {
  const id = Number(key);
  loopPreviews.set(id, [
    { sha256: entry.story, home: entry.title, loop: true },
    { sha256: entry.clean, home: 'Clean loop', loop: true, clean: true },
    ...previewFilms(id),
  ]);
}
export const templateClips = (id: number) => loopPreviews.get(id) ?? previewFilms(id);
export const previewTag = (card: VerticalCard) =>
  filmCard(card.recipe.id, templateClips(card.recipe.id)[0]?.sha256)?.tag ?? card.tag;

export const verticalCards: VerticalCard[] = plans
  .map((plan) => {
    const card = asCard(plan);
    const loop = approvedLoop(card.recipe.id);
    return loop ? loopCard(card, loop) : card;
  })
  .sort((a, b) => Object.keys(series).indexOf(a.group) - Object.keys(series).indexOf(b.group));
// Previously saved short projects use IDs 0–11. Keep those IDs in links, templates,
// favorites and recovery, while giving the worker a contiguous, collision-free catalog.
export const classicCards: VerticalCard[] = classics.map((tour) => {
  const base = recipes[tour.id];
  const name = 'title' in tour && typeof tour.title === 'string' ? tour.title : base.name;
  const poster = '/studio-video/effects/' + samples[classicPosters[tour.id]] + '.jpg';
  const card = asCard({
    id: tour.orderId - 1000, title: base.name, description: tour.description,
    check: tour.check, tag: base.category, group: 'Classics', cover: '', seconds: 30, beats: tour.beats,
  });
  return {
    ...card,
    key: String(base.id),
    cover: poster,
    recipe: { ...base, name, brief: tour.description, sound: 'off', shots: card.recipe.shots },
  };
});
export const allVerticalCards = [...verticalCards, ...classicCards];
export const verticalById = new Map(allVerticalCards.map((c) => [c.recipe.id, c]));
export const classicHeroes = classicPosters;
export const allRecipes = [...classicCards.map((c) => c.recipe), ...verticalCards.map((c) => c.recipe)];

// A previously selected film must keep the script and caption choice it shipped with.
const earlierCards = new Map(allVerticalCards.map((card) => {
  const id = card.recipe.id;
  const plan = plans.find((item) => item.id + 1000 === id);
  const loop = approvedLoop(id);
  const variants = new Map<string, VerticalCard>();
  for (const film of templateClips(id)) {
    let base = card;
    if (!film.loop && plan && (loop || film.plan)) {
      base = asCard({ ...plan, ...film.plan });
    } else if (!plan && film.plan) {
      const { description, check, beats, title, cover } = film.plan;
      const name = title ?? card.recipe.name;
      const variant = asCard({
        id: orderTemplateId(id) - 1000, title: name, description, check, beats,
        group: card.group, tag: card.tag, cover: cover ?? '', seconds: 30,
      });
      base = {
        ...card, propertyCheck: check, cover: cover ? variant.cover : card.cover,
        recipe: { ...card.recipe, name, brief: description, shots: variant.recipe.shots },
      };
    }
    if ((id === 1001 || id === 1002) && (film.presenter === 'female' || film.presenter === 'male')) {
      const tag = film.presenter === 'female' ? 'Female presenter' : 'Male presenter';
      base = { ...base, presenter: film.presenter, tag, host: tag, recipe: { ...base.recipe, filter: tag } };
    }
    variants.set(film.sha256, {
      ...base,
      recipe: { ...base.recipe, film: film.sha256, ...(film.clean && { showText: false }) },
    });
  }
  return [id, variants] as const;
}));

/** Earlier saves predate film IDs. Match their own shots before falling back to a default. */
export function recipeCard(recipe: Recipe) {
  const exact = filmCard(recipe.id, recipe.film);
  if (exact?.recipe.film && !!exact.recipe.loop === !!recipe.loop) return exact;
  const candidates = [...(earlierCards.get(recipe.id)?.values() ?? [])]
    .filter(({ recipe: source, presenter }) => !!source.loop === !!recipe.loop && !presenter);
  const matches = candidates.filter(({ recipe: source }) =>
    source.shots.length === recipe.shots.length &&
    source.shots.every((shot, i) => shot.motion === recipe.shots[i].motion || shot.line === recipe.shots[i].line));
  const options = matches.length ? matches : candidates.filter(({ recipe: source }) => source.brief === recipe.brief);
  return options.find(({recipe: source}) => (source.showText === false) === (recipe.showText === false))
    ?? options[0] ?? candidates[0] ?? verticalById.get(recipe.id);
}
