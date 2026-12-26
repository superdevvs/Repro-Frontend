import { previewFilms, verticalById } from './verticals';

const root = '/studio-video/reel-showcase/';

// Preview assets stay on the authenticated Studio route. Never commit media URLs or signed credentials.
export function approvedShowcase(id: number, index = 0) {
  return previewFilms(id)[index];
}

type Story = {
  cover: string;
  worksWith: string;
  frames?: string[];
};

const stories: Partial<Record<number, Story>> = {
  1003: {
    cover: 'milo',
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
    worksWith: 'A kitchen, a stairway and a sunny breakfast spot',
  },
  1015: {
    cover: 'golden',
    worksWith: 'Late sunlight through the windows and a spot for two',
  },
  1016: {
    cover: 'mirror',
    worksWith: 'A pool visible from the living room, kitchen and bedroom',
  },
  1047: {
    cover: 'architect',
    worksWith: 'Architectural details, a dining table and a view out back',
  },
};

export function storyboard(id: number) {
  const story = stories[id];
  return story && { ...story, hook: verticalById.get(id)?.recipe.shots[0].line };
}

export function storyboardFrame(id: number, index: number) {
  const story = stories[id];
  if (story) return root + (story.frames?.[index] ?? story.cover) + '.webp';
}

export function showcasePoster(id: number): string | undefined {
  return storyboardFrame(id, 0);
}

export function showcaseTitle(id: number): string | undefined {
  return stories[id] ? verticalById.get(id)?.recipe.name : undefined;
}
