import type { ClipEffect, EffectPoint, PresetClipEffect } from '../types';

/** These effects are assembled from the original photos in the editor and the final render. */
export const RENDER_EFFECT_PRESETS = [
  'facade-push-in', 'room-reveal-pullback', 'kitchen-island-slider', 'double-height-tilt', 'window-view-focus', 'overhead-drift',
  'driveway-arrival', 'drone-to-curb-match', 'cloud-shadow-pass', 'rain-on-glass', 'finish-light', 'pattern-study',
  'feature-pin', 'roofline-trace', 'floor-plan-locator', 'finish-triptych', 'palette-swatches', 'architectural-match-cut',
  'foreground-wipe', 'doorway-cut', 'whip-cut', 'dual-angle-split', 'freeze-and-resume', 'shutter-burst', 'staging-compare',
  'renovation-concept-reveal', 'lot-boundary-overlay', 'magazine-cover-reveal', 'tilt-shift-miniature', 'paper-cutout', 'key-handover',
] as const;

export type RenderEffectSlug = (typeof RENDER_EFFECT_PRESETS)[number];
export type RenderEffect = PresetClipEffect & { preset: RenderEffectSlug };

const renderEffects = new Set<string>(RENDER_EFFECT_PRESETS);

export function renderEffect(effect?: ClipEffect | null): RenderEffect | null {
  if (!effect || !('preset' in effect) || !renderEffects.has(effect.preset)) return null;
  return effect as RenderEffect;
}

export const REFERENCE_COUNTS: Partial<Record<RenderEffectSlug, number>> = {
  'drone-to-curb-match': 1,
  'floor-plan-locator': 1,
  'finish-triptych': 2,
  'architectural-match-cut': 1,
  'foreground-wipe': 1,
  'doorway-cut': 1,
  'whip-cut': 1,
  'dual-angle-split': 1,
  'shutter-burst': 2,
  'staging-compare': 1,
  'renovation-concept-reveal': 1,
  'paper-cutout': 2,
};

export const clampUnit = (value: number) => Math.max(0, Math.min(1, value));
export const between = (from: number, to: number, progress: number) => from + (to - from) * clampUnit(progress);
export const ease = (progress: number) => {
  const t = clampUnit(progress);
  return t * t * (3 - 2 * t);
};
export const phase = (progress: number, from: number, to: number) => clampUnit((progress - from) / (to - from));

export const center: EffectPoint = { x: 0.5, y: 0.5 };
export function pointOrigin(point = center) {
  return `${clampUnit(point.x) * 100}% ${clampUnit(point.y) * 100}%`;
}

type CameraPath = { from: EffectPoint; to?: EffectPoint; startScale: number; endScale: number };
const cameraPaths: Partial<Record<RenderEffectSlug, CameraPath>> = {
  'facade-push-in': { from: { x: 0.5, y: 0.58 }, startScale: 1, endScale: 1.17 },
  'room-reveal-pullback': { from: center, startScale: 1.26, endScale: 1 },
  'kitchen-island-slider': { from: { x: 0.14, y: 0.65 }, to: { x: 0.86, y: 0.65 }, startScale: 1.2, endScale: 1.2 },
  'double-height-tilt': { from: { x: 0.5, y: 0.95 }, to: { x: 0.5, y: 0.05 }, startScale: 1.24, endScale: 1.24 },
  'overhead-drift': { from: { x: 0.3, y: 0.64 }, to: { x: 0.7, y: 0.36 }, startScale: 1.12, endScale: 1.2 },
  'driveway-arrival': { from: { x: 0.72, y: 0.88 }, to: { x: 0.5, y: 0.44 }, startScale: 1.08, endScale: 1.31 },
  'pattern-study': { from: { x: 0.2, y: 0.75 }, to: { x: 0.8, y: 0.25 }, startScale: 1.38, endScale: 1.38 },
};

/** Scaling around a point inside the photo keeps every visible pixel inside the original crop. */
export function effectCamera(effect: RenderEffect, progress: number) {
  const path = cameraPaths[effect.preset];
  if (!path) return null;
  const t = ease(progress);
  const from = effect.anchor ?? path.from;
  const to = effect.endAnchor ?? path.to ?? from;
  const origin = { x: between(from.x, to.x, t), y: between(from.y, to.y, t) };
  return { transform: `scale(${between(path.startScale, path.endScale, t)})`, transformOrigin: pointOrigin(origin) };
}

export function holdProgress(progress: number): number {
  return between(0, 0.45, phase(progress, 0, 0.33)) + between(0, 0.55, phase(progress, 0.64, 1));
}

/** Three well-separated colors sampled from rendered property imagery, with a transparent fallback. */
export function sampleColors(pixels: ArrayLike<number>): string[] {
  const bins = new Map<number, { count: number; red: number; green: number; blue: number }>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 200) continue;
    const red = pixels[i];
    const green = pixels[i + 1];
    const blue = pixels[i + 2];
    const bin = (red >> 5) * 64 + (green >> 5) * 8 + (blue >> 5);
    const total = bins.get(bin) ?? { count: 0, red: 0, green: 0, blue: 0 };
    total.count += 1;
    total.red += red;
    total.green += green;
    total.blue += blue;
    bins.set(bin, total);
  }
  const colors: number[][] = [];
  for (const { count, red, green, blue } of [...bins.values()].sort((a, b) => b.count - a.count)) {
    const color = [red, green, blue].map((channel) => Math.round(channel / count));
    if (colors.every((previous) => Math.hypot(...color.map((channel, i) => channel - previous[i])) >= 36)) colors.push(color);
    if (colors.length === 3) break;
  }
  return colors.map((color) => `rgb(${color.join(',')})`);
}
