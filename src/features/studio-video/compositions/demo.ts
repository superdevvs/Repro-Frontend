import type { TimelineVariant } from '../types';
import type { ListingVideoProps } from './ListingVideo';

/**
 * A ~31 s listing walkthrough that exercises every transition and text style once.
 * Used as Studio default props, by the render proof and by snapshot checks.
 */
const clip = (id: string, mediaId: string, duration: number, linkedToNext = false) =>
  ({ id, mediaId, duration, crop: null, effect: null, linkedToNext });

export const DEMO_VARIANT: TimelineVariant = {
  name: 'Video 1',
  clips: [
    clip('c1', 'front', 4),
    clip('c2', 'living', 3),
    clip('c3', 'family', 3),
    clip('c4', 'dining', 3),
    clip('c5', 'kitchen', 3),
    clip('c6', 'stairs', 2.5),
    clip('c7', 'bedroom', 3),
    clip('c8', 'bath', 2.5),
    clip('c9', 'pool', 3),
    clip('c10', 'front', 4.5),
  ],
  transitions: [
    { afterClipId: 'c1', type: 'dip-black', duration: 0.8 },
    { afterClipId: 'c2', type: 'push', duration: 0.6 },
    { afterClipId: 'c3', type: 'dissolve', duration: 0.7 },
    { afterClipId: 'c4', type: 'whip-pan', duration: 0.5 },
    { afterClipId: 'c5', type: 'slide', duration: 0.7 },
    { afterClipId: 'c6', type: 'zoom-through', duration: 0.7 },
    { afterClipId: 'c7', type: 'light-leak', duration: 1 },
    { afterClipId: 'c8', type: 'speed-ramp', duration: 0.6 },
    { afterClipId: 'c9', type: 'dip-white', duration: 0.8 },
  ],
  text: [
    { id: 't1', content: 'Just Listed\nThe Linden House\n4 Beds · Twilight Views', start: 0.3, duration: 3.4, style: 'listing-intro', position: 'center' },
    { id: 't2', content: 'Open-plan living, flooded with light', start: 4.4, duration: 2.4, style: 'kinetic-rise', position: 'bottom' },
    { id: 't3', content: 'Family Room', start: 7.3, duration: 2.2, style: 'mask-reveal', position: 'lower-left' },
    { id: 't4', content: 'Made for long dinners', start: 10.2, duration: 2.4, style: 'serif-fade', position: 'bottom' },
    { id: 't5', content: 'Chef’s Kitchen\nQuartz · Gas range · Walk-in pantry', start: 13.2, duration: 2.6, style: 'lower-third', position: 'lower-left' },
    { id: 't6', content: 'Hardwood throughout', start: 16.2, duration: 2, style: 'typewriter', position: 'top' },
    { id: 't7', content: '4 Beds | 3 Baths | 2,450 Sq Ft', start: 18.7, duration: 2.6, style: 'stat-row', position: 'bottom' },
    { id: 't8', content: '1428 Linden Avenue\nBethesda, MD', start: 23.2, duration: 2.6, style: 'address-pin', position: 'lower-left' },
    { id: 't9', content: '$1,295,000', start: 26.6, duration: 1.9, style: 'price-pop', position: 'center' },
    { id: 't10', content: 'Your Agent', start: 28.6, duration: 2.9, style: 'brand-outro', position: 'center' },
  ],
  audio: null,
};

export const DEMO_PROPS: ListingVideoProps = {
  variant: DEMO_VARIANT,
  format: 'landscape',
  media: Object.fromEntries(
    ['front', 'living', 'family', 'dining', 'kitchen', 'stairs', 'bedroom', 'bath', 'pool']
      .map((id) => [id, { src: `static:${id}.jpg`, kind: 'image' as const }]),
  ),
  musicSrc: null,
  branded: true,
  brand: {
    name: 'Linden & Co. Realty',
    agentName: 'Jordan Avery',
    phone: '(301) 555-0142',
    email: 'jordan@lindenco.example',
    website: 'lindenco.example',
    logoUrl: null,
    primary: '#1d2b3a',
    accent: '#d9b26f',
  },
};
