import type { EditTool } from '@/services/lightboxAiEdits';
import type { StudioService } from '@/types/listingStudioClient';

const photos = '/studio-assets/property-desk/listing/';
const vertical = '/studio-video/verticals/';
const samples = '/studio-assets/listing-studio/';

export const categories = ['Explore', 'Exterior', 'Interior', 'Lighting', 'Framing', 'Saved'] as const;
export type Category = typeof categories[number] | 'Seasonal';
export type ListingPreset = EditTool | 'holiday-image' | 'holiday-video';

export type ListingIdea = {
  id: string;
  tool: EditTool;
  title: string;
  cue: string;
  description: string;
  category: Exclude<Category, 'Explore' | 'Saved'>;
  before?: string;
  after: string;
  split: number;
  bend: number;
  height: number;
  mobile: number;
};

export const uploadServices: Partial<Record<EditTool, StudioService>> = {
  'virtual-staging': 'staging',
  twilight: 'twilight',
  'green-grass': 'grass',
  declutter: 'decluttering',
  holiday: 'holiday',
};

// The first of each tool keeps its existing bookmark key. The two portrait examples
// shade the area outside the original crop so the visible pixels stay registered.
export const listingIdeas: ListingIdea[] = [
  {
    id: 'twilight', tool: 'twilight', title: 'Twilight', cue: 'Day to dusk', category: 'Exterior',
    description: 'Bring out the windows and turn daylight into dusk.',
    before: vertical + '186.jpg', after: vertical + '183.jpg', split: 38, bend: 10.5, height: 1.14, mobile: 1.18,
  },
  {
    id: 'virtual-staging', tool: 'virtual-staging', title: 'Virtual staging', cue: 'Living room', category: 'Interior',
    description: 'Furnish an empty room in a style you choose.',
    before: photos + 'sofa-before.webp', after: vertical + '182.jpg', split: 41, bend: -11.5, height: 1.4, mobile: 1.53,
  },
  {
    id: 'sky-replacement', tool: 'sky-replacement', title: 'Sky replacement', cue: 'Clear blue', category: 'Exterior',
    description: 'Replace an overcast sky with a clear one.',
    before: photos + 'cottage-before.webp', after: vertical + '160.jpg', split: 43, bend: 13.2, height: 1.04, mobile: 1.1,
  },
  {
    id: 'golden-hour', tool: 'golden-hour', title: 'Golden hour', cue: 'Outdoor light', category: 'Lighting',
    description: 'Warm up a scene with soft late afternoon light.',
    before: photos + 'table-before.webp', after: vertical + '181.jpg', split: 37, bend: -12, height: 1.32, mobile: 1.24,
  },
  {
    id: 'declutter', tool: 'declutter', title: 'Declutter', cue: 'Kitchen', category: 'Interior',
    description: 'Remove distracting items from a room.',
    before: photos + 'kitchen-before.webp', after: samples + 'declutter-kitchen-v2.webp', split: 46, bend: 10.5, height: .95, mobile: .98,
  },
  {
    id: 'green-grass', tool: 'green-grass', title: 'Green grass', cue: 'Lawn care', category: 'Exterior',
    description: 'Refresh a dry lawn within its existing borders.',
    before: photos + 'lawn-before.webp', after: samples + 'grass-farmhouse-v2.webp', split: 43.5, bend: -12.5, height: .8, mobile: 1.03,
  },
  {
    id: 'extend-vertically', tool: 'extend-vertically', title: 'Extend vertically', cue: 'Portrait crop', category: 'Framing',
    description: 'Extend a landscape photo for a portrait layout.',
    after: vertical + '163.jpg', split: 36.2, bend: 8, height: 1.16, mobile: 1.22,
  },
  {
    id: 'sunlight', tool: 'golden-hour', title: 'Warm sunlight', cue: 'Window seat', category: 'Lighting',
    description: 'Bring warm, golden light to the window seat.',
    before: photos + 'window-before.webp', after: vertical + '177.jpg', split: 40, bend: 11.8, height: .78, mobile: 1.15,
  },
  {
    id: 'holiday', tool: 'holiday', title: 'Winter scene', cue: 'Snow & lights', category: 'Seasonal',
    description: 'Add snow and Christmas weather to an exterior photo during the holiday season.',
    before: photos + 'holiday-before.webp', after: '/images/lightbox-edits/holiday.webp', split: 44, bend: -11.6, height: 1.02, mobile: 1.14,
  },
  {
    id: 'bedroom', tool: 'virtual-staging', title: 'Virtual staging', cue: 'Bedroom', category: 'Interior',
    description: 'Stage a bedroom with furniture.',
    before: photos + 'bedroom-before.webp', after: samples + 'staging-bedroom-v2.webp', split: 37, bend: 9, height: 1.18, mobile: 1.25,
  },
  {
    id: 'evening', tool: 'twilight', title: 'Twilight', cue: 'Evening light', category: 'Exterior',
    description: 'Turn bright daylight into evening light.',
    before: photos + 'twilight-before.webp', after: photos + 'twilight-after.webp', split: 40.6, bend: -10.8, height: 1.04, mobile: 1.18,
  },
  {
    id: 'courtyard', tool: 'extend-vertically', title: 'Extend vertically', cue: 'Story format', category: 'Framing',
    description: 'Give a wide courtyard photo more space for a vertical story.',
    after: vertical + '166.jpg', split: 40.5, bend: -6, height: 1.19, mobile: 1.18,
  },
];
