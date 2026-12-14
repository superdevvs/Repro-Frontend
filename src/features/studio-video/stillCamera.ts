import type { ClipCrop } from './types';

/** Small movements preserve the source framing and keep straight lines straight. */
const MOVES = [
  { scale: [1.0, 1.08], x: [0, 0], y: [0, 0] }, // push in
  { scale: [1.09, 1.02], x: [0, 0], y: [0, 0] }, // pull back
  { scale: [1.08, 1.08], x: [2.5, -2.5], y: [0, 0] }, // drift left
  { scale: [1.08, 1.08], x: [-2.5, 2.5], y: [0, 0] }, // drift right
  { scale: [1.03, 1.09], x: [0, 0], y: [1.5, -1] }, // rise
] as const;

export function moveFor(index: number) {
  return MOVES[index % MOVES.length];
}

/** Match the unanimated opening of the first photo to the rendered closing of its duplicate. */
export function matchLoopOpeningCrop(lastIndex: number): ClipCrop {
  const last = moveFor(lastIndex);
  const size = 1 / last.scale[1];
  const margin = (1 - size) / 2;
  return {
    x: margin - size * last.x[1] / 100,
    y: margin - size * last.y[1] / 100,
    width: size,
    height: size,
  };
}
