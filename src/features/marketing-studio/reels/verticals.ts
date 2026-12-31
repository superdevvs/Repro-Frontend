import loops from './approvedLoops.json';
import plans from './storyboards.json';
import films from './reviewedFilms.json';
import aliases from './filmAliases.json';
import { recipes, samples } from './recipes';
import classics from './classicTours.json';
import type { Recipe, Shot } from './reelModel';
import type { VideoHost } from '@/features/studio-video/types';

export const series: Record<string, string> = {
  Music: 'Music',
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
  previewSrc?: string;
  hoverSrc?: string;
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
// These are the only templates with corresponding continuous-tour worker IDs.
export const continuousCards = [...verticalCards, ...classicCards];

export const beatTour: VerticalCard = {
  key: '9001',
  group: 'Music',
  cover: '/studio-video/beat-tour.jpg?v=hd3',
  previewSrc: '/studio-video/beat-tour.mp4?v=hd3',
  hoverSrc: '/studio-video/beat/intro.mp4',
  tag: '120 BPM',
  propertyCheck: 'Choose a room with character for the opening. Give your standout feature the four-second hold at 12 seconds and finish with a wide exterior.',
  recipe: {
    id: 9001,
    name: 'Beat tour',
    category: series.Music,
    filter: 'Music',
    brief: '19 shots in 26 seconds, cut to a 120 BPM pulse. Two four-second scenes frame a quick tour through the living spaces before the camera heads outside.',
    sound: 'pulse',
    bpm: 120,
    showText: false,
    accent: '#FFB85C',
    shots: [
      { clip: 20, sec: 4, fx: 'cut', demoStill: 1, focus: {
        label: 'Library ottoman', x: 0.59306, y: 0.61328, w: 0.14167, h: 0.06719,
        outline: [0.522222,0.590625,0.536111,0.582812,0.558333,0.58125,0.577778,0.582812,0.597222,0.579688,
          0.616667,0.58125,0.636111,0.58125,0.652778,0.584375,0.661111,0.592187,0.663889,0.635938,
          0.655556,0.642188,0.641667,0.645312,0.605556,0.646875,0.591667,0.645312,0.575,0.646875,
          0.547222,0.64375,0.536111,0.639062,0.522222,0.634375],
      }, room: 'Library', line: 'The opening chapter', motion: 'Hold a wide view as the opening effect moves to the beat.' },
      { clip: 19, sec: 2.5, fx: 'cut', demoStill: 2, room: 'Aerial approach', line: 'From above', motion: 'Descend toward the front entrance and accelerate into the cut.' },
      { clip: 7, sec: 0.5, fx: 'cut', demoStill: 3, room: 'Foyer', line: 'Step inside', motion: 'Push quickly through the entry.' },
      { clip: 20, sec: 1.5, fx: 'cut', demoStill: 4, focus: {
        x: 0.466, y: 0.73, w: 0.445, h: 0.244, label: 'Chair', outline: [
          0.24444,0.61458,0.24815,0.60938,0.26481,0.60833,0.30741,0.61042,0.36111,0.61771,0.39815,0.62292,
          0.46296,0.63021,0.52222,0.63646,0.57963,0.64271,0.61481,0.64896,0.63519,0.65833,0.65556,0.67396,
          0.67963,0.68125,0.68704,0.69271,0.68704,0.70833,0.67963,0.72708,0.67593,0.76563,0.67593,0.78333,
          0.66852,0.80208,0.65926,0.8125,0.63704,0.82396,0.60185,0.83437,0.54259,0.84375,0.49259,0.84896,
          0.42963,0.85104,0.38889,0.84688,0.35,0.8375,0.31852,0.82604,0.30185,0.81042,0.29444,0.79063,
          0.27963,0.77083,0.27778,0.75104,0.28704,0.72396,0.29074,0.70417,0.28704,0.68021,0.27778,0.66042,
          0.25741,0.63958,0.2463,0.62396,
        ],
      }, room: 'Living room', line: 'Room to gather', motion: 'Glide right into the seating area.' },
      { clip: 23, sec: 1, fx: 'cut', demoStill: 5, room: 'Dining room', line: 'Around the table', motion: 'Pan right across the dining table.' },
      { clip: 20, sec: 1, fx: 'cut', demoStill: 6, room: 'Kitchen', line: 'Morning light', motion: 'Ease back along the counter.' },
      { clip: 23, sec: 1, fx: 'cut', demoStill: 7, room: 'Kitchen island', line: 'At the center', motion: 'Track along the island and push in on the last beat.' },
      { clip: 9, sec: 0.5, fx: 'cut', demoStill: 8, focus: {
        x: 0.722, y: 0.611, w: 0.269, h: 0.153, label: 'Chair', outline: [
          0.58704,0.56563,0.59815,0.56354,0.63333,0.55833,0.66852,0.55729,0.67222,0.53646,0.68148,0.53438,
          0.72593,0.5375,0.76852,0.53854,0.81296,0.53542,0.83704,0.53438,0.84444,0.53854,0.84259,0.55833,
          0.85556,0.56354,0.8463,0.58021,0.83704,0.60625,0.83519,0.63854,0.82963,0.64375,0.81852,0.64479,
          0.82407,0.66354,0.81481,0.66458,0.80556,0.64583,0.76852,0.64583,0.78148,0.68646,0.76852,0.6875,
          0.7537,0.64583,0.67037,0.64167,0.65926,0.65625,0.65185,0.65521,0.65556,0.64167,0.63704,0.67708,
          0.62593,0.675,0.64444,0.63958,0.61481,0.63333,0.60185,0.62813,0.59259,0.60625,0.58889,0.58021,
          0.58704,0.56563,0.6,0.56875,0.6,0.59167,0.60556,0.60833,0.62037,0.60208,0.65185,0.59896,
          0.66296,0.56146,0.62963,0.56354,0.6,0.56875,
        ],
      }, room: 'Conservatory', line: 'Sunlit', motion: 'Pull back slightly to reveal the room.' },
      {
        clip: 16, sec: 4, fx: 'cut', demoStill: 9, room: 'Billiards room', line: 'Game on',
        motion: 'Follow the billiard balls out of the break and into the chandelier cut.',
        focus: { x: 0.5, y: 0.646, w: 1, h: 0.196, label: 'Pool table', brettBreak: true, outline: [
          0, 0.56719, 0.13241, 0.54948, 0.84815, 0.54792, 1, 0.56719, 1, 0.62396,
          0.98704, 0.62448, 0.9787, 0.64687, 0.94444, 0.64375, 0.94259, 0.64896, 0.9713, 0.65312,
          0.94074, 0.65052, 0.94259, 0.64375, 0.88241, 0.63854, 0.85648, 0.62969, 0.84722, 0.71094,
          0.84259, 0.71458, 0.83889, 0.71458, 0.83981, 0.72604, 0.86296, 0.72813, 0.87222, 0.73229,
          0.86944, 0.73698, 0.85833, 0.7401, 0.83611, 0.74115, 0.81296, 0.73958, 0.7963, 0.73646,
          0.78981, 0.73073, 0.79444, 0.72604, 0.82037, 0.72292, 0.82222, 0.71302, 0.81111, 0.70833,
          0.77685, 0.68385, 0.76389, 0.68646, 0.73704, 0.68594, 0.71944, 0.68333, 0.71574, 0.67865,
          0.72222, 0.675, 0.74167, 0.67292, 0.74167, 0.66875, 0.64815, 0.6599, 0.57037, 0.65625,
          0.49537, 0.65469, 0.41111, 0.65677, 0.33704, 0.66146, 0.24815, 0.67031, 0.24815, 0.67656,
          0.26574, 0.6776, 0.27222, 0.68073, 0.27037, 0.6849, 0.25463, 0.68802, 0.22685, 0.68854,
          0.2037, 0.71094, 0.19074, 0.71667, 0.19259, 0.72604, 0.21019, 0.72604, 0.2213, 0.72917,
          0.2213, 0.73542, 0.20926, 0.7401, 0.19074, 0.74323, 0.16296, 0.74375, 0.14537, 0.74167,
          0.14074, 0.73698, 0.14444, 0.73177, 0.15463, 0.72865, 0.17222, 0.72708, 0.17222, 0.71719,
          0.16667, 0.71458, 0.15648, 0.63073, 0, 0.62552,
        ] },
      },
      { clip: 5, sec: 0.5, fx: 'cut', demoStill: 10, room: 'Chandelier', line: 'Look up', motion: 'Rotate and pull back from the ceiling detail.' },
      { clip: 20, sec: 1, fx: 'cut', demoStill: 11, room: 'Staircase', line: 'Upstairs', motion: 'Rise along the stairs toward the landing.' },
      { clip: 9, sec: 1, fx: 'cut', demoStill: 12, room: 'Bedroom', line: 'A quiet corner', motion: 'Drift left across the bedroom.' },
      { clip: 18, sec: 1, fx: 'cut', demoStill: 13, room: 'Bath', line: 'Time to unwind', motion: 'Ease forward toward the bath.' },
      { clip: 9, sec: 0.5, fx: 'cut', demoStill: 14, room: 'Windows', line: 'The view', motion: 'Push quickly toward the windows.' },
      { clip: 23, sec: 1, fx: 'cut', demoStill: 15, room: 'Terrace', line: 'Step outside', motion: 'Glide out and tilt down over the terrace.' },
      { clip: 24, sec: 1, fx: 'cut', demoStill: 16, room: 'Pool', line: 'By the water', motion: 'Pan right along the water.' },
      { clip: 16, sec: 1, fx: 'cut', demoStill: 17, room: 'Overhead view', line: 'A new angle', motion: 'Pull up and rotate into the next shot.' },
      { clip: 24, sec: 1, fx: 'cut', demoStill: 18, room: 'Pool at dusk', line: 'As night falls', motion: 'Ease back from the evening reflections.' },
      { clip: 3, sec: 2, fx: 'cut', demoStill: 19, room: 'Exterior at dusk', line: 'One last look', motion: 'Pull back to the full facade and settle on the last beat.' },
    ],
  },
};

export const allVerticalCards = [beatTour, ...continuousCards];
export const verticalById = new Map(allVerticalCards.map((c) => [c.recipe.id, c]));
export const classicHeroes = classicPosters;
export const allRecipes = [...classicCards.map((c) => c.recipe), ...verticalCards.map((c) => c.recipe), beatTour.recipe];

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
