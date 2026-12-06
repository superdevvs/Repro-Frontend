/** Effects that ship a sample (public/studio-video/effects/<slug>.jpg and .mp4). */
const SAMPLES = new Set([
  'sky-lift-reveal', 'blueprint-to-life', 'ground-up-build', 'dawn-time-lapse', 'day-to-dusk', 'snow-melt', 'front-door-welcome',
  'orbit-drop-in', 'evening-fireworks', 'balloon-release', 'puppy-dash', 'lawn-bunny', 'for-sale-drop', 'just-listed-drop',
  'open-house-drop', 'sunlight-sweep', 'lights-on', 'furniture-glide', 'staging-reveal', 'slow-glide', 'gentle-breeze', 'live-tv',
  'running-tap', 'fireplace-glow', 'water-shimmer',
]);

export const hasEffectSample = (slug: string): boolean => SAMPLES.has(slug);
