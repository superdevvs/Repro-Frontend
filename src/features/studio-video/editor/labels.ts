/** Human names for the timeline's technical values. */

export const TRANSITION_LABELS: Record<string, string> = {
  cut: 'Cut',
  dissolve: 'Dissolve',
  'dip-black': 'Dip to black',
  'dip-white': 'Dip to white',
  slide: 'Slide over',
  push: 'Push',
  'zoom-through': 'Zoom through',
  'whip-pan': 'Whip pan',
  'light-leak': 'Light leak',
  'speed-ramp': 'Speed ramp',
};

export const TEXT_STYLE_LABELS: Record<string, { name: string; hint: string; sample: string }> = {
  'listing-intro': { name: 'Title card', hint: 'Opening title over a soft scrim', sample: 'Just Listed\n12 Oak Lane\n4 Beds · 3 Baths' },
  'kinetic-rise': { name: 'Word rise', hint: 'Words spring up one by one', sample: 'Light-filled living' },
  'mask-reveal': { name: 'Reveal', hint: 'Rises from a line that draws under it', sample: 'Primary Suite' },
  'serif-fade': { name: 'Serif fade', hint: 'Quiet, wide-tracked luxury title', sample: 'Made for long dinners' },
  'lower-third': { name: 'Lower third', hint: 'Room name with a detail line', sample: 'Chef’s Kitchen\nQuartz · Gas range' },
  'stat-row': { name: 'Stats', hint: 'Numbers count up: use | between stats', sample: '4 Beds | 3 Baths | 2,450 Sq Ft' },
  'address-pin': { name: 'Address pin', hint: 'Pin drops in beside the address', sample: '12 Oak Lane\nBethesda, MD' },
  'price-pop': { name: 'Price', hint: 'Price pops in and counts up', sample: '$1,295,000' },
  typewriter: { name: 'Typewriter', hint: 'Typed in with a caret', sample: 'Hardwood throughout' },
  'brand-outro': { name: 'Agent card', hint: 'Closing card in your brand colours', sample: 'Your agent' },
};

export const TEXT_POSITIONS: { id: string; name: string }[] = [
  { id: 'top', name: 'Top' },
  { id: 'center', name: 'Centre' },
  { id: 'bottom', name: 'Bottom' },
  { id: 'lower-left', name: 'Lower left' },
  { id: 'lower-right', name: 'Lower right' },
];

/** Styles that fill the frame and ignore position. */
export const FULL_FRAME_STYLES = new Set(['listing-intro', 'brand-outro']);

export const EFFECT_CATEGORIES: { id: 'exterior_vfx' | 'interior_vfx' | 'motion' | 'custom'; name: string }[] = [
  { id: 'exterior_vfx', name: 'Exterior' },
  { id: 'interior_vfx', name: 'Interior' },
  { id: 'motion', name: 'Motion' },
  { id: 'custom', name: 'AI Motion' },
];
