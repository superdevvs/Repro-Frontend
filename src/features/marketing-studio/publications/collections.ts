import { initialDocument, section, type Publication, type Layout } from './publication';
export const treatments = ['Classic', 'Framed', 'Reverse', 'Gallery', 'Offset', 'Monograph'] as const;
export type Treatment = (typeof treatments)[number];
const chapters = {
  arrival: ['The approach', 'Start at the street and follow the path to the front door.', 'hero-before'],
  entry: ['Step inside', 'Take a moment at the threshold to see how the rooms connect.', 'selected-shoot'],
  living: [
    'Room to gather',
    'Picture a quiet evening here, or a full house on the weekend.',
    'workflow-photo-enhancement',
  ],
  kitchen: [
    'In the kitchen',
    'Follow the route from prep to table. Notice what is within reach.',
    'workflow-video-cleanup',
  ],
  suite: [
    'A quieter corner',
    'Pause in the private rooms and listen for the sounds of the house.',
    'queue-video-cleanup',
  ],
  design: [
    'Closer details',
    'Look at how the materials meet, from the floors to the window frames.',
    'queue-photo-enhancement',
  ],
  outside: ['Beyond the door', 'Come outside for another perspective on the home.', 'workflow-listing-video'],
  time: ['At twilight', 'See how the light changes at the end of the day.', 'workflow-twilight'],
  gathering: [
    'A place at the table',
    'Follow the conversation from the kitchen into the dining space.',
    'queue-photo-enhancement',
  ],
  walk: [
    'Your daily route',
    'Trace the route from the front door to the places you visit most.',
    'queue-twilight',
  ],
  office: [
    'A working day',
    'Where would you take a call, set up a desk or put away projects?',
    'workflow-photo-enhancement',
  ],
  plan: [
    'How it fits together',
    'Consider the everyday routes between shared and private spaces.',
    'hero-before',
  ],
  welcome: [
    'Come in',
    'Explore at your own pace. Keep the questions you want to return to.',
    'queue-twilight',
  ],
  revisit: [
    'A second look',
    'Revisit your favorite space and notice what changed the second time.',
    'queue-video-cleanup',
  ],
  invite: ['Visit in person', 'Get in touch to arrange a private tour.', 'hero-after'],
  questions: [
    'What would you like to see?',
    'Ask for a closer look or arrange your next visit.',
    'selected-shoot',
  ],
} as const;
type Chapter = keyof typeof chapters;
export type Collection = {
  id: string;
  title: string;
  line: string;
  photo: string;
  ink: string;
  style: Treatment;
  trim: Publication['trim'];
  sans: boolean;
  tempo: number;
  order: Chapter[];
};
export const collections: Collection[] = [
  {
    id: 'residence',
    title: 'The residence',
    line: 'Private showing',
    photo: 'hero-after',
    ink: '#123936',
    style: 'Classic',
    trim: 'Letter',
    sans: false,
    tempo: 5,
    order: ['arrival', 'entry', 'living', 'kitchen', 'suite', 'outside', 'invite'],
  },
  {
    id: 'rooms',
    title: 'Light in every room',
    line: 'Interiors',
    photo: 'workflow-photo-enhancement',
    ink: '#543c30',
    style: 'Framed',
    trim: '8 × 8',
    sans: false,
    tempo: 6,
    order: ['entry', 'living', 'kitchen', 'gathering', 'suite', 'design', 'time', 'invite'],
  },
  {
    id: 'walkthrough',
    title: 'Front to back',
    line: 'Whole house tour',
    photo: 'hero-before',
    ink: '#18283e',
    style: 'Reverse',
    trim: 'A4',
    sans: true,
    tempo: 4,
    order: ['arrival', 'entry', 'living', 'gathering', 'kitchen', 'suite', 'outside', 'questions'],
  },
  {
    id: 'table',
    title: 'Dinner at home',
    line: 'An invitation',
    photo: 'workflow-video-cleanup',
    ink: '#8c3d29',
    style: 'Offset',
    trim: 'Letter',
    sans: false,
    tempo: 5,
    order: ['welcome', 'kitchen', 'gathering', 'living', 'time', 'invite'],
  },
  {
    id: 'dusk',
    title: 'The evening tour',
    line: 'After sunset',
    photo: 'workflow-twilight',
    ink: '#172437',
    style: 'Monograph',
    trim: '6 × 9',
    sans: false,
    tempo: 7,
    order: ['time', 'arrival', 'living', 'gathering', 'outside', 'invite'],
  },
  {
    id: 'weekend',
    title: 'An open house',
    line: 'Weekend edition',
    photo: 'selected-shoot',
    ink: '#334533',
    style: 'Gallery',
    trim: 'A4',
    sans: true,
    tempo: 3,
    order: ['welcome', 'living', 'kitchen', 'outside', 'questions'],
  },
  {
    id: 'perspective',
    title: 'A closer look',
    line: 'Design notes',
    photo: 'queue-photo-enhancement',
    ink: '#382735',
    style: 'Framed',
    trim: '6 × 9',
    sans: true,
    tempo: 6,
    order: ['plan', 'design', 'kitchen', 'living', 'revisit', 'invite'],
  },
  {
    id: 'day',
    title: 'From dawn to dusk',
    line: 'A day at home',
    photo: 'queue-twilight',
    ink: '#174350',
    style: 'Gallery',
    trim: '8 × 8',
    sans: false,
    tempo: 4,
    order: ['arrival', 'kitchen', 'office', 'living', 'outside', 'gathering', 'time', 'invite'],
  },
  {
    id: 'first',
    title: 'The first visit',
    line: 'Buyer guide',
    photo: 'workflow-listing-video',
    ink: '#272a2d',
    style: 'Classic',
    trim: 'Letter',
    sans: true,
    tempo: 5,
    order: [
      'walk',
      'arrival',
      'plan',
      'living',
      'kitchen',
      'suite',
      'office',
      'outside',
      'revisit',
      'questions',
    ],
  },
  {
    id: 'quiet',
    title: 'A slower pace',
    line: 'Private spaces',
    photo: 'queue-video-cleanup',
    ink: '#594437',
    style: 'Reverse',
    trim: '8 × 8',
    sans: false,
    tempo: 7,
    order: ['walk', 'living', 'suite', 'outside', 'time', 'invite'],
  },
  {
    id: 'return',
    title: 'The second tour',
    line: 'Buyer notes',
    photo: 'workflow-photo-enhancement',
    ink: '#16484a',
    style: 'Monograph',
    trim: 'A4',
    sans: true,
    tempo: 4,
    order: ['revisit', 'plan', 'design', 'office', 'kitchen', 'suite', 'outside', 'questions'],
  },
  {
    id: 'architecture',
    title: 'Inside the design',
    line: 'Architecture',
    photo: 'hero-before',
    ink: '#5a2935',
    style: 'Offset',
    trim: '6 × 9',
    sans: true,
    tempo: 6,
    order: ['arrival', 'plan', 'design', 'living', 'outside', 'questions'],
  },
];
export function editionFromCollection(
  edition: Publication['edition'],
  motion: boolean,
  contact: string,
  id: string,
) {
  const doc = initialDocument(edition, motion, contact);
  const spec = collections.find((c) => c.id === id);
  if (!spec) return doc;
  const order = [...spec.order];
  // A saddle-stitched book has two covers plus an integral number of folded sheets.
  if (edition === 'book' && order.length % 2) order.splice(-1, 0, 'revisit');
  const sections = [
    section(spec.title, 'cover'),
    ...order.map((key, n) => {
      const [title, body] = chapters[key];
      const layout: Layout =
        n === order.length - 1 ? 'closing' : n % 3 === 0 ? 'feature' : n % 3 === 1 ? 'detail' : 'gallery';
      return { ...section(title, layout), body, notes: 'Show ' + title.toLowerCase() + '. ' + body };
    }),
  ].map((s, n) => ({
    ...s,
    seconds: spec.tempo + (n === 0 || n === order.length ? 2 : n % 2),
    reveal: spec.tempo > 5 ? 0.8 : 0.35,
    push: n % 3 !== 2,
  }));
  return {
    ...doc,
    title: spec.title,
    style: spec.style,
    brand: spec.line,
    font: spec.sans ? ('sans' as const) : ('serif' as const),
    trim: spec.trim,
    ink: spec.ink,
    sections,
  };
}
export function samplePhoto(c: Collection, i: number) {
  return i === 0 ? c.photo : chapters[c.order[Math.min(i - 1, c.order.length - 1)]][2];
}
