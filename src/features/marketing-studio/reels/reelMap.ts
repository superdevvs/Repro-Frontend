import type { Recipe, Shot } from './reelModel';

export type MapPoint = { x: number; y: number };
export type ReelMap = { shootId: number; fileId: number; reviewed: true; points: MapPoint[] };
export const hasMapOption = (id: number) => id === 1111 || id === 1114;
export const mapNotice =
  'The example map was finished by hand. After generation, use Map route to mark each scene on a simplified floor plan. The marker stays where you place it.';
export const diagramKey = (map: Pick<ReelMap, 'shootId' | 'fileId'>) =>
  'plan:' + map.shootId + ':' + map.fileId;

export function mapMaster(recipe?: Recipe) {
  if (!recipe || !hasMapOption(recipe.id)) return;
  const first = recipe.shots[0]?.source;
  if (first?.kind !== 'generated' || first.duration !== 30) return;
  if (
    recipe.shots.every(
      (shot) =>
        shot?.source?.kind === 'generated' &&
        shot.source.workspace === first.workspace &&
        shot.source.id === first.id &&
        shot.source.duration === 30,
    )
  )
    return first;
}

export function validMap(recipe: Recipe) {
  const map = recipe.floorplan;
  return (
    map === undefined ||
    (!!map &&
      map.reviewed === true &&
      !!mapMaster(recipe) &&
      [map.fileId, map.shootId].every((n) => Number.isSafeInteger(n) && n > 0) &&
      Array.isArray(map.points) &&
      map.points.length === recipe.shots.length &&
      map.points.every((p) => !!p && [p.x, p.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)))
  );
}

// Preserve points on timing edits, duplicates and reorders. A new source needs fresh review.
export function routeAfterEdit(old: Recipe | undefined, next: Recipe): Recipe {
  if (!next.floorplan || next.floorplan !== old?.floorplan || next.shots === old.shots) return next;
  const master = mapMaster(next);
  const previous = mapMaster(old);
  const clear = () => ({ ...next, floorplan: undefined });
  if (!master || !previous || master.id !== previous.id || master.workspace !== previous.workspace)
    return clear();
  const pointFor = (shot: Shot, i: number) => {
    let slot = old.shots.indexOf(shot);
    if (slot === -1 && old.shots.length === next.shots.length) slot = i;
    if (slot === -1) slot = old.shots.findIndex((s) => s.source === shot.source && s.trim === shot.trim);
    return old.floorplan.points[slot];
  };
  const points = next.shots.map(pointFor);
  return points.every(Boolean) ? { ...next, floorplan: { ...next.floorplan, points } } : clear();
}

export function normalizedPoint(
  x: number,
  y: number,
  box: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): MapPoint {
  const unit = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 10000) / 10000;
  return { x: unit((x - box.left) / box.width), y: unit((y - box.top) / box.height) };
}

// The browser preview, cover and MP4 all use the same 540 × 960 composition coordinates.
// Pulse in place. Interpolating between two rooms could draw a route through a wall.
export function drawMap(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  point: MapPoint,
  local: number,
  lowCaption: boolean,
) {
  const ratio = Math.min(158 / image.naturalWidth, 142 / image.naturalHeight);
  const w = image.naturalWidth * ratio,
    h = image.naturalHeight * ratio;
  const x = 32,
    y = lowCaption ? 116 : 720 - h;
  const cx = x + w * point.x,
    cy = y + h * point.y;
  const pulse = (local % 1.5) / 1.5;
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,.3)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.roundRect(x - 9, y - 9, w + 18, h + 18, 12);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.drawImage(image, x, y, w, h);
  ctx.fillStyle = 'rgba(19,104,231,' + 0.48 * (1 - pulse) + ')';
  ctx.beginPath();
  ctx.arc(cx, cy, 6 + 8 * pulse, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = '#1368e7';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 5.5, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
