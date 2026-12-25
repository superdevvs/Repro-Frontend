import { verticalById } from './verticals';

const root = '/studio-video/reel-showcase/';

// Only publish approved demo exports here. Keep project and customer asset URLs out of this manifest.
type Release = { video: `${string}.mp4`; poster: `${string}.webp` };
const released: Partial<Record<number, Release>> = {};

export function approvedShowcase(id: number) {
  const item = released[id];
  if (item) return { video: root + item.video, poster: root + item.poster };
}

type Story = {
  cover: string;
  hook: string;
  worksWith: string;
  frames?: string[];
};

const stories: Partial<Record<number, Story>> = {
  1003: {
    cover: 'milo',
    hook: 'We let our dog pick the house.',
    worksWith: 'A front entrance, connected rooms and a private yard',
    frames: [
      'milo',
      'milo',
      'milo-foyer',
      'milo-living',
      'milo-dining',
      'milo-kitchen',
      'milo-deck',
      'milo-yard',
    ],
  },
  1014: {
    cover: 'frozen',
    hook: 'If you could keep one Sunday forever…',
    worksWith: 'A kitchen, a stairway and a sunny breakfast spot',
  },
  1015: {
    cover: 'golden',
    hook: 'We almost passed on this place.',
    worksWith: 'Late sunlight through the windows and a spot for two',
  },
  1016: {
    cover: 'mirror',
    hook: 'How many rooms can see the pool?',
    worksWith: 'A pool visible from the living room, kitchen and bedroom',
  },
  1047: {
    cover: 'architect',
    hook: 'She left her favorite spot off the plans.',
    worksWith: 'Architectural details, a dining table and a view out back',
  },
};

export function storyboard(id: number) {
  return stories[id];
}

export function storyboardFrame(id: number, index: number) {
  const story = stories[id];
  if (story) return root + (story.frames?.[index] ?? story.cover) + '.webp';
}

export function showcasePoster(id: number): string | undefined {
  return approvedShowcase(id)?.poster ?? storyboardFrame(id, 0);
}

export function showcaseTitle(id: number): string | undefined {
  return stories[id] ? verticalById.get(id)?.recipe.name : undefined;
}
