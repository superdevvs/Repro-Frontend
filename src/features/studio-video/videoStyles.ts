import type { VideoFormat } from './types';

export const VIDEO_STYLE_FIELDS = {
  address: 'Property address',
  propertyFacts: 'Verified property features',
  listingDetails: 'Listing announcement',
  openHouse: 'Open house date and time',
  price: 'Verified asking price',
  launch: 'Launch date or announcement',
  soldDetails: 'Confirmed sale details',
  callToAction: 'Call to action',
} as const;

export type VideoStyleField = keyof typeof VIDEO_STYLE_FIELDS;
export type VideoStyleCategory = 'tour' | 'property' | 'social' | 'campaign';

export const VIDEO_STYLE_PHOTO_TAGS = {
  feature: 'Feature',
  detail: 'Detail',
  twilight: 'Twilight',
  'floor-plan': 'Floor plan',
  view: 'View from the unit',
  land: 'Parcel',
  outdoor: 'Outdoor living',
  before: 'Before construction',
  'in-progress': 'Construction in progress',
  completed: 'Completed construction',
  shopfront: 'Shopfront',
  showroom: 'Showroom',
  neighborhood: 'Neighborhood',
} as const;

export type VideoStylePhotoTag = keyof typeof VIDEO_STYLE_PHOTO_TAGS;

export type VideoStyleRequirement =
  | { kind: 'field'; field: VideoStyleField; label: string }
  | { kind: 'tag'; tag: VideoStylePhotoTag; label: string; minPhotos?: number }
  | { kind: 'level' | 'unit'; minGroups: number; label: string }
  | { kind: 'soundtrack' | 'narration' | 'capture-date'; label: string };

export type VideoStyleShotRole =
  | 'front' | 'exterior' | 'interior' | 'living' | 'kitchen' | 'bedroom' | 'aerial' | VideoStylePhotoTag;

type VideoStyleText = {
  style: string;
  position: string;
  label?: string;
  fields?: readonly VideoStyleField[];
  requires?: VideoStyleField;
};

export type VideoStyleRecipe = {
  shots: readonly { role: VideoStyleShotRole; count: number }[];
  fill?: 'any' | 'interior' | 'exterior';
  maxPhotos: number;
  seconds: number;
  transition: 'cut' | 'dissolve' | 'dip-black' | 'dip-white' | 'push' | 'slide';
  intro?: VideoStyleText;
  outro?: VideoStyleText;
  captions?: 'rooms' | 'stage';
  closingShot?: VideoStyleShotRole;
  look?: 'bright-airy' | 'luxury-editorial';
  groupBy?: 'level' | 'unit';
  finishOnOpening?: boolean;
};

export interface VideoStyle {
  slug: string;
  name: string;
  description: string;
  category: VideoStyleCategory;
  format: VideoFormat;
  minPhotos: number;
  requirements?: readonly VideoStyleRequirement[];
  optionalFields?: readonly VideoStyleField[];
  recipe: VideoStyleRecipe;
}

const shot = (role: VideoStyleShotRole, count = 1) => ({ role, count });
const field = (key: VideoStyleField): VideoStyleRequirement => ({ kind: 'field', field: key, label: VIDEO_STYLE_FIELDS[key] });
const tagged = (tag: VideoStylePhotoTag, label: string, minPhotos = 1): VideoStyleRequirement => ({ kind: 'tag', tag, label, minPhotos });
const address = { style: 'address-pin', position: 'lower-left', fields: ['address'] } as const;
const contact = { style: 'lower-third', position: 'bottom', fields: ['callToAction'] } as const;
const tour = [shot('front'), shot('living'), shot('kitchen'), shot('bedroom'), shot('outdoor')];

export const VIDEO_STYLES: readonly VideoStyle[] = [
  {
    slug: 'clean-listing-tour', name: 'Clean Listing Tour', category: 'tour', format: 'landscape', minPhotos: 4,
    description: 'Walk from the front approach through the main rooms, then end outdoors.',
    optionalFields: ['address'],
    recipe: { shots: tour, fill: 'any', maxPhotos: 9, seconds: 36, transition: 'dissolve', intro: address },
  },
  {
    slug: 'room-chapters', name: 'Room Chapters', category: 'tour', format: 'landscape', minPhotos: 4,
    description: 'Organize the tour into clearly titled rooms and outdoor spaces.',
    optionalFields: ['address'],
    recipe: {
      shots: [shot('front'), shot('living', 2), shot('kitchen', 2), shot('bedroom', 2), shot('outdoor', 2)],
      fill: 'any', maxPhotos: 11, seconds: 43, transition: 'cut', intro: address, captions: 'rooms',
    },
  },
  {
    slug: 'luxury-editorial', name: 'Luxury Editorial', category: 'tour', format: 'landscape', minPhotos: 4,
    description: 'Hold on hero rooms and architectural details with a quiet editorial pace.',
    optionalFields: ['address'],
    recipe: {
      shots: [shot('front'), shot('feature'), shot('detail', 2), shot('living'), shot('detail', 2), shot('outdoor')],
      fill: 'any', maxPhotos: 9, seconds: 50, transition: 'dissolve', look: 'luxury-editorial',
      intro: { style: 'serif-fade', position: 'center', fields: ['address'] },
    },
  },
  {
    slug: 'bright-and-airy', name: 'Bright & Airy', category: 'tour', format: 'landscape', minPhotos: 3,
    description: 'Lead with living spaces and the kitchen, then move out to the garden.',
    optionalFields: ['address'],
    recipe: {
      shots: [shot('living', 2), shot('kitchen', 2), shot('bedroom'), shot('outdoor')], fill: 'any',
      maxPhotos: 8, seconds: 28, transition: 'dip-white', look: 'bright-airy', intro: { ...address, position: 'bottom' },
    },
  },
  {
    slug: 'architecture-study', name: 'Architecture Study', category: 'tour', format: 'landscape', minPhotos: 4,
    description: 'Start with the facade and follow the property’s materials and details.',
    optionalFields: ['address'],
    recipe: {
      shots: [shot('front'), shot('exterior'), shot('detail', 4), shot('interior', 2)],
      fill: 'any', maxPhotos: 10, seconds: 35, transition: 'cut',
      intro: { style: 'serif-fade', position: 'lower-left', fields: ['address'] },
    },
  },
  {
    slug: 'twilight-showcase', name: 'Twilight Showcase', category: 'tour', format: 'landscape', minPhotos: 3,
    description: 'Open on a real twilight view, move through the interiors and return to the evening facade.',
    requirements: [tagged('twilight', 'Tag a twilight photo')], optionalFields: ['address'],
    recipe: {
      shots: [shot('twilight'), shot('interior', 4), shot('outdoor')], fill: 'any',
      maxPhotos: 7, seconds: 28, transition: 'dip-black', intro: address, finishOnOpening: true,
    },
  },
  {
    slug: 'floor-plan-tour', name: 'Floor-Plan Tour', category: 'tour', format: 'landscape', minPhotos: 4,
    description: 'Show a supplied floor plan, then highlight the locations of mapped rooms.',
    requirements: [tagged('floor-plan', 'Tag a floor plan')], optionalFields: ['address'],
    recipe: {
      shots: [shot('front'), shot('floor-plan'), shot('living', 2), shot('kitchen'), shot('bedroom', 2), shot('outdoor')],
      fill: 'interior', maxPhotos: 10, seconds: 40, transition: 'cut', intro: address, captions: 'rooms',
    },
  },
  {
    slug: 'townhome-by-floor', name: 'Townhome by Floor', category: 'property', format: 'landscape', minPhotos: 4,
    description: 'Group actual room photos by the labelled floor they belong to.',
    requirements: [{ kind: 'level', minGroups: 2, label: 'Label photos from at least two floors' }], optionalFields: ['address'],
    recipe: {
      shots: [shot('front')], groupBy: 'level', maxPhotos: 11, seconds: 44, transition: 'dissolve', intro: address,
    },
  },
  {
    slug: 'condo-and-view', name: 'Condo and View', category: 'property', format: 'landscape', minPhotos: 3,
    description: 'Go from the building to the living space and finish on the actual view.',
    requirements: [tagged('view', 'Tag a view from the unit')], optionalFields: ['address'],
    recipe: {
      shots: [shot('front'), shot('living'), shot('kitchen'), shot('bedroom'), shot('view')], closingShot: 'view',
      fill: 'interior', maxPhotos: 7, seconds: 28, transition: 'dissolve', intro: address,
    },
  },
  {
    slug: 'outdoor-living', name: 'Outdoor Living', category: 'property', format: 'landscape', minPhotos: 3,
    description: 'Show the patio, deck, yard or pool before a wider exterior closer.',
    requirements: [tagged('outdoor', 'Select at least one patio, deck, yard or other outdoor-living photo')],
    optionalFields: ['address'],
    recipe: {
      shots: [shot('outdoor', 5), shot('exterior', 2)], fill: 'exterior',
      maxPhotos: 7, seconds: 25, transition: 'dissolve', intro: address,
    },
  },
  {
    slug: 'land-and-lot', name: 'Land and Lot', category: 'property', format: 'landscape', minPhotos: 3,
    description: 'Lead with the parcel or aerial, then show the access and surrounding terrain.',
    requirements: [tagged('land', 'Tag a photo of the actual parcel')], optionalFields: ['address', 'propertyFacts'],
    recipe: {
      shots: [shot('aerial'), shot('land', 5), shot('front'), shot('exterior', 2)],
      fill: 'exterior', maxPhotos: 8, seconds: 30, transition: 'dissolve',
      intro: { style: 'address-pin', position: 'lower-left', fields: ['address', 'propertyFacts'] },
    },
  },
  {
    slug: 'multi-unit-showcase', name: 'Multi-Unit Showcase', category: 'property', format: 'landscape', minPhotos: 4,
    description: 'Introduce the building, then present each labelled unit in its own chapter.',
    requirements: [{ kind: 'unit', minGroups: 2, label: 'Label photos from at least two units' }], optionalFields: ['address'],
    recipe: {
      shots: [shot('front')], groupBy: 'unit', maxPhotos: 12, seconds: 48, transition: 'cut', intro: address,
    },
  },
  {
    slug: 'construction-progress', name: 'Construction Progress', category: 'property', format: 'landscape', minPhotos: 3,
    description: 'Arrange supplied before, in-progress and completed photos in build order.',
    requirements: [
      tagged('before', 'Tag a before photo'), tagged('in-progress', 'Tag an in-progress photo'), tagged('completed', 'Tag a completed photo'),
      { kind: 'capture-date', label: 'Enter a capture date for each progress photo' },
    ], optionalFields: ['address'],
    recipe: {
      shots: [shot('before', 3), shot('in-progress', 4), shot('completed', 4)],
      maxPhotos: 11, seconds: 38, transition: 'dissolve', intro: address, captions: 'stage',
    },
  },
  {
    slug: 'shopfront-to-showroom', name: 'Shopfront to Showroom', category: 'property', format: 'landscape', minPhotos: 3,
    description: 'Move from the shopfront through the showroom and finish on an interior detail.',
    requirements: [tagged('shopfront', 'Tag a shopfront photo'), tagged('showroom', 'Tag a showroom photo')],
    optionalFields: ['address', 'callToAction'],
    recipe: {
      shots: [shot('shopfront', 2), shot('showroom', 4), shot('detail', 2)],
      maxPhotos: 8, seconds: 30, transition: 'push', intro: address, outro: contact,
    },
  },
  {
    slug: '15-second-feature-hook', name: '15-Second Feature Hook', category: 'social', format: 'portrait', minPhotos: 3,
    description: 'Lead with the strongest selected feature in a 15-second vertical cut.',
    optionalFields: ['callToAction'],
    recipe: {
      shots: [shot('feature'), shot('living'), shot('kitchen'), shot('outdoor'), shot('front')],
      fill: 'any', maxPhotos: 5, seconds: 15, transition: 'cut', outro: contact,
    },
  },
  {
    slug: 'beat-cut-reel', name: 'Beat-Cut Reel', category: 'social', format: 'portrait', minPhotos: 4,
    description: 'Cut real property photos to a selected track with a known beat grid.',
    requirements: [{ kind: 'soundtrack', label: 'Choose a soundtrack with a known BPM' }], optionalFields: ['callToAction'],
    recipe: {
      shots: [shot('feature'), shot('front'), shot('interior', 3), shot('outdoor'), shot('detail')],
      fill: 'any', maxPhotos: 8, seconds: 17, transition: 'cut', outro: contact,
    },
  },
  {
    slug: 'sound-off-story', name: 'Sound-Off Story', category: 'social', format: 'portrait', minPhotos: 3,
    description: 'Show a short visual story with on-screen scene labels and no soundtrack.',
    optionalFields: ['address', 'callToAction'],
    recipe: {
      shots: [shot('feature'), ...tour], fill: 'any', maxPhotos: 6, seconds: 22,
      transition: 'slide', intro: address, outro: contact, captions: 'rooms',
    },
  },
  {
    slug: 'seamless-loop', name: 'Seamless Loop', category: 'social', format: 'portrait', minPhotos: 3,
    description: 'Bookend the reel on the same photo for a replay-friendly finish.',
    recipe: {
      shots: [shot('feature'), shot('front'), shot('interior', 2)], fill: 'any',
      maxPhotos: 4, seconds: 12, transition: 'cut', finishOnOpening: true,
    },
  },
  {
    slug: 'one-room-feature', name: 'One-Room Feature', category: 'social', format: 'portrait', minPhotos: 2,
    description: 'Cut between the wide view and details from one deliberately selected room.',
    requirements: [tagged('feature', 'Tag at least two photos from the same room as features', 2)],
    optionalFields: ['propertyFacts'],
    recipe: {
      shots: [shot('feature', 4)], maxPhotos: 4, seconds: 15, transition: 'dissolve',
      intro: { style: 'mask-reveal', position: 'bottom', fields: ['propertyFacts'] }, finishOnOpening: true,
    },
  },
  {
    slug: 'three-photo-quick-cut', name: 'Three-Photo Quick Cut', category: 'social', format: 'portrait', minPhotos: 3,
    description: 'Use three strong property photos for a direct, fast preview.',
    optionalFields: ['address'],
    recipe: { shots: [shot('front'), shot('feature'), shot('interior')], fill: 'any', maxPhotos: 3, seconds: 9, transition: 'cut', intro: address },
  },
  {
    slug: 'motion-hero', name: 'Motion Hero', category: 'social', format: 'portrait', minPhotos: 3,
    description: 'Open with one optional effect on an eligible photo, then show the property.',
    optionalFields: ['callToAction'],
    recipe: {
      shots: [shot('feature'), shot('front'), shot('living'), shot('kitchen'), shot('outdoor')],
      fill: 'any', maxPhotos: 6, seconds: 24, transition: 'push', outro: contact,
    },
  },
  {
    slug: 'just-listed-bulletin', name: 'Just Listed Bulletin', category: 'campaign', format: 'portrait', minPhotos: 3,
    description: 'Announce the new listing with its actual address and selected features.',
    requirements: [field('address'), field('listingDetails')], optionalFields: ['propertyFacts', 'callToAction'],
    recipe: {
      shots: [shot('front'), shot('feature'), shot('kitchen'), shot('living'), shot('outdoor')],
      fill: 'any', maxPhotos: 5, seconds: 18, transition: 'cut', outro: contact,
      intro: { style: 'listing-intro', position: 'center', label: 'Just Listed', fields: ['address', 'listingDetails', 'propertyFacts'], requires: 'listingDetails' },
    },
  },
  {
    slug: 'open-house-invite', name: 'Open House Invite', category: 'campaign', format: 'portrait', minPhotos: 3,
    description: 'Give the real open-house date and time space to read at both ends.',
    requirements: [field('address'), field('openHouse')], optionalFields: ['callToAction'],
    recipe: {
      shots: [shot('front'), shot('living'), shot('kitchen'), shot('outdoor')], fill: 'any',
      maxPhotos: 4, seconds: 17, transition: 'dissolve',
      intro: { style: 'listing-intro', position: 'center', fields: ['address', 'openHouse'], label: 'Open House', requires: 'openHouse' },
      outro: { ...contact, fields: ['openHouse', 'callToAction'] }, finishOnOpening: true,
    },
  },
  {
    slug: 'price-update', name: 'Price Update', category: 'campaign', format: 'portrait', minPhotos: 3,
    description: 'Put the verified asking price over the hero image and follow with top features.',
    requirements: [field('price')], optionalFields: ['address', 'callToAction'],
    recipe: {
      shots: [shot('front'), shot('feature'), shot('interior', 2)], fill: 'any',
      maxPhotos: 4, seconds: 14, transition: 'cut', outro: { ...contact, fields: ['address', 'callToAction'] },
      intro: { style: 'price-pop', position: 'bottom', fields: ['price'], requires: 'price' },
    },
  },
  {
    slug: 'coming-soon', name: 'Coming Soon', category: 'campaign', format: 'portrait', minPhotos: 3,
    description: 'Tease a few details and close with the confirmed launch information.',
    requirements: [field('launch')], optionalFields: ['callToAction'],
    recipe: {
      shots: [shot('detail', 2), shot('feature'), shot('front')], fill: 'any',
      maxPhotos: 4, seconds: 11, transition: 'dip-black',
      outro: { style: 'listing-intro', position: 'center', fields: ['launch', 'callToAction'], label: 'Coming Soon', requires: 'launch' },
    },
  },
  {
    slug: 'sold-story', name: 'Sold Story', category: 'campaign', format: 'portrait', minPhotos: 3,
    description: 'Recap the listing’s best shots and close on the confirmed sale details.',
    requirements: [field('soldDetails')], optionalFields: ['address', 'callToAction'],
    recipe: {
      shots: [shot('front'), shot('feature'), shot('living'), shot('outdoor')], fill: 'any',
      maxPhotos: 5, seconds: 17, transition: 'dissolve', intro: address,
      outro: { style: 'listing-intro', position: 'center', label: 'Sold', fields: ['soldDetails', 'callToAction'], requires: 'soldDetails' },
    },
  },
  {
    slug: 'neighborhood-and-home', name: 'Neighborhood and Home', category: 'campaign', format: 'landscape', minPhotos: 4,
    description: 'Start with supplied neighborhood photos before moving through the home.',
    requirements: [tagged('neighborhood', 'Tag a real neighborhood photo')], optionalFields: ['address', 'callToAction'],
    recipe: {
      shots: [shot('neighborhood', 3), ...tour], fill: 'any',
      maxPhotos: 9, seconds: 34, transition: 'dissolve', intro: address, outro: contact,
    },
  },
  {
    slug: 'agent-narrated-tour', name: 'Agent-Narrated Tour', category: 'campaign', format: 'landscape', minPhotos: 4,
    description: 'Build a slower walkthrough around a narration recording supplied for this workspace.',
    requirements: [{ kind: 'narration', label: 'Upload an agent narration recording' }], optionalFields: ['address', 'callToAction'],
    recipe: {
      shots: tour, fill: 'any', maxPhotos: 9, seconds: 42, transition: 'dissolve', intro: { ...address, position: 'top' }, outro: { ...contact, position: 'top' },
    },
  },
];

export function findVideoStyle(slug: string): VideoStyle | undefined {
  return VIDEO_STYLES.find((style) => style.slug === slug);
}
