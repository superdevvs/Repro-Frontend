import type { Picture } from './layout';

// Offsets are relative to the visible crop, independent of photo pan or motion.
export const gradientStops: Record<NonNullable<Picture['shade']>, [number, number][]> = {
  base: [
    [0, 0.08],
    [0.32, 0.04],
    [0.68, 0.63],
    [1, 0.91],
  ],
  side: [
    [0, 0.92],
    [0.4, 0.67],
    [0.82, 0.04],
    [1, 0.02],
  ],
  veil: [
    [0, 0.46],
    [0.52, 0.6],
    [1, 0.62],
  ],
};

export function maskPath({ x, y, width: w, height: h, mask }: Picture) {
  const r = w / 2,
    ry = mask?.shape === 'oval' ? h / 2 : Math.min(r, h);
  const arc = 'A ' + r + ' ' + ry + ' 0 0 1 ';
  const upper = 'M ' + x + ' ' + (y + ry) + ' ' + arc + (x + w) + ' ' + (y + ry);
  return (
    upper +
    (mask?.shape === 'oval' ? ' ' + arc + x + ' ' + (y + ry) + ' Z' : ' V ' + (y + h) + ' H ' + x + ' Z')
  );
}

// Print and presentation output keep cropped photographs as separate images.
// The matte belongs only to each masked image, never to the text or the page.
export function paintPhoto(ctx: CanvasRenderingContext2D, l: Picture, draw: () => void) {
  const { x, y, width, height, mask, shade } = l;
  ctx.save();
  if (mask) {
    ctx.fillStyle = mask.matte;
    ctx.fillRect(x, y, width, height);
    ctx.clip(new Path2D(maskPath(l)));
  } else {
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();
  }
  draw();
  if (shade) {
    const g = ctx.createLinearGradient(
      x,
      y,
      shade === 'side' ? x + width : x,
      shade === 'side' ? y : y + height,
    );
    for (const [stop, alpha] of gradientStops[shade]) g.addColorStop(stop, 'rgba(10,20,27,' + alpha + ')');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, width, height);
  }
  ctx.restore();
}
