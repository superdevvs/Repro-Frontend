import { printEditions } from './printEditions';
import type { Layer } from './layers';
export const formats = {
  heritage: {
    title: 'Hawthorne open house',
    kind: 'Flyer',
    size: [8.5, 11],
    sides: 1,
    photo: 'workflow-twilight',
    ink: '#103d34',
  },
  brochure: {
    title: 'Editorial brochure',
    kind: 'Brochure',
    size: [8.5, 11],
    sides: 2,
    photo: 'hero-before',
    ink: '#194a47',
  },
  modern: {
    title: 'Modern house',
    kind: 'Flyer',
    size: [8.5, 11],
    sides: 1,
    photo: 'workflow-photo-enhancement',
    ink: '#172936',
  },
  postcard: {
    title: 'Exclusive residence',
    kind: 'Postcard',
    size: [6, 4],
    sides: 2,
    photo: 'hero-after',
    ink: '#192746',
  },
  signature: {
    title: 'Signature postcard',
    kind: 'Postcard',
    size: [6, 4],
    sides: 2,
    photo: 'workflow-listing-video',
    ink: '#654639',
  },
  editorial: {
    title: 'Modern editorial',
    kind: 'Flyer',
    size: [210 / 25.4, 297 / 25.4],
    sides: 1,
    photo: 'workflow-twilight',
    ink: '#394938',
  },
  poster: {
    title: 'Vierra property',
    kind: 'Poster',
    size: [297 / 25.4, 420 / 25.4],
    sides: 1,
    photo: 'listing-studio/staging-bedroom-v2',
    ink: '#6f4838',
  },
  sign: {
    title: 'Open house',
    kind: 'Yard sign',
    size: [24, 18],
    sides: 1,
    photo: 'hero-before',
    ink: '#113752',
  },
  sale: {
    title: 'Bold for sale',
    kind: 'Sign',
    size: [297 / 25.4, 210 / 25.4],
    sides: 1,
    photo: 'workflow-twilight',
    ink: '#9c3a22',
  },
  card: {
    title: 'Blue skyline',
    kind: 'Business card',
    size: [3.5, 2],
    sides: 2,
    photo: 'hero-after',
    ink: '#0a336e',
  },
  ...printEditions,
} as const;
export type Format = keyof typeof formats;
export const keys = Object.keys(formats) as Format[];
export const photoUrl = (format: Format) => '/studio-assets/' + formats[format].photo + '.webp';
export const dimensions = (format: Format) =>
  format === 'editorial' || format === 'sale'
    ? 'A4'
    : format === 'poster'
      ? 'A3'
      : formats[format].size.join(' × ') + ' in';
function luminance(color: string) {
  const values = [1, 3, 5]
    .map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}

// Text on a brand fill and brand lettering on a page need separate contrast checks.
export function inkText(color: string) {
  const bg = luminance(color) + 0.05;
  if (bg / (luminance('#111111') + 0.05) >= 4.5) return '#111111';
  return 1.05 / bg >= 4.5 ? '#ffffff' : '#000000';
}

export function inkOnPaper(ink: string, paper: string) {
  return (luminance(paper) + 0.05) / (luminance(ink) + 0.05) >= 4.5 ? ink : '#182327';
}

export type Brand = {
  headingFont?: string;
  bodyFont?: string;
  accentFont?: string;
  agent: string;
  firm: string;
  phone: string;
  website: string;
  ink: string;
  logo: string;
};
export const blankBrand: Brand = { agent: '', firm: '', phone: '', website: '', ink: '', logo: '' };
export type Artwork = Brand & {
  layoutVersion?: 2;
  format: Format;
  title: string;
  address: string;
  details: string;
  price: string;
  description: string;
  hero: string;
  second: string;
  backCrop?: { x: number; y: number; zoom: number };
  x: number;
  y: number;
  zoom: number;
  serif: boolean;
  fontScale: number;
  bleed: boolean;
  layers?: Layer[];
  reverseLayers?: Layer[];
  pendingEdits?: string[];
};
export type Project = {
  id: string;
  name: string;
  modified: number;
  archived: boolean;
  art: Artwork;
  history: Artwork[];
  version?: number;
  unsynced?: boolean;
};
export type Library = { brand: Brand; projects: Project[] };
export function createArt(format: Format, brand: Brand): Artwork {
  const spec = formats[format];
  return {
    ...brand,
    layoutVersion: 2,
    format,
    ink: brand.ink || formats[format].ink,
    title:
      'headline' in spec
        ? spec.headline
        : format === 'sign' || format === 'heritage'
          ? 'Open house'
          : format === 'sale'
            ? 'For sale'
            : 'Just listed',
    address: '11700 Old Georgetown Rd',
    details: '4 beds   /   3 baths   /   2,860 sq ft',
    price: '$895,000',
    description: 'Light-filled rooms open onto a private terrace. Call to arrange a tour.',
    hero: photoUrl(format),
    second:
      spec.photo === 'workflow-photo-enhancement'
        ? '/studio-assets/workflow-video-cleanup.webp'
        : '/studio-assets/workflow-photo-enhancement.webp',
    x: 50,
    y: 50,
    zoom: 1,
    serif: 'serif' in spec ? spec.serif : !['modern', 'sale', 'sign'].includes(format),
    fontScale: 1,
    bleed: false,
  };
}
type PrintSource = { id: string; address?: string; listingId?: string };
export function withPrintPhotos(
  art: Artwork,
  property: { id: string; address: string; city: string; assets: { id: string; mime: string }[] } | undefined,
  selection: PrintSource[],
): Artwork {
  // Use an explicit gallery selection before falling back to the listing order.
  const listingId = property?.id || selection.find((i) => i.listingId)?.listingId;
  const chosen = selection.filter((i) => !i.listingId || i.listingId === listingId);
  if (!property && !chosen.length) return art;
  const media = chosen.length ? chosen : property!.assets.filter((i) => i.mime.startsWith('image/'));
  const hero = media[0] ? 'asset:' + media[0].id : '';
  return {
    ...art,
    address: property
      ? [property.address, property.city].filter(Boolean).join(', ')
      : chosen.find((item) => item.address)?.address || '',
    price: '',
    details: '',
    description: '',
    hero,
    second: media[1] ? 'asset:' + media[1].id : hero,
  };
}
// Landscape postcard backs reserve the right column for the address and contact details.
// Place new preset elements over the photo. Never reposition a drawing or an existing layer.
export function placePrintLayer(art: Artwork, back: boolean, layer: Layer): Layer {
  const { kind, size } = formats[art.format];
  if (!back || kind !== 'Postcard' || size[0] <= size[1] || layer.kind === 'path') return layer;
  const w = Math.min(layer.w, 0.30);
  const x = (0.386 - w) / 2;
  const slots = [0.08, 0.30, 0.52, 0.74];
  const y = slots.find((top) => !art.reverseLayers?.some((other) =>
    !other.hidden && other.x < x + w && other.x + other.w > x &&
    other.y < top + layer.h && other.y + other.h > top,
  )) ?? layer.y;
  return { ...layer, x, y, w, ...(layer.text ? { size: 0.035 } : {}) };
}

export function withFormat(art: Artwork, format: Format): Artwork {
  return {
    ...art,
    format,
    title: format === 'sign' ? 'Open house' : format === 'sale' ? 'For sale' : art.title,
  };
}
export function edit(project: Project, patch: Partial<Artwork>, snapshot = true): Project {
  return {
    ...project,
    modified: Date.now(),
    art: { ...project.art, ...patch },
    history: snapshot ? [project.art, ...project.history].slice(0, 12) : project.history,
  };
}
export const paper = (art: Artwork) => {
  const [w, h] = formats[art.format].size;
  const edge = art.bleed ? 0.125 : 0;
  return { w: w + edge * 2, h: h + edge * 2, edge };
};
export { canOpenMarketing } from '@/utils/listingStudio';
