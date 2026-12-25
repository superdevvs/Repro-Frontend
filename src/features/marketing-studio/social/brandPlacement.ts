import { makeLayer, type Layer } from '../layers';
import { inkText } from '../printModel';
import { isVertical, verticalSafeArea, type SocialDesign, type SocialScene } from './editorModel';

// The canvas rotates in pixels. Rotating ratios would give wrong bounds on a non-square page.
function bounds(layer: Layer, width: number, height: number) {
  const angle = (layer.angle * Math.PI) / 180;
  const c = Math.abs(Math.cos(angle));
  const s = Math.abs(Math.sin(angle));
  const cx = (layer.x + layer.w / 2) * width;
  const cy = (layer.y + layer.h / 2) * height;
  const dx = (layer.w * width * c + layer.h * height * s) / 2;
  const dy = (layer.w * width * s + layer.h * height * c) / 2;
  return { left: cx - dx, right: cx + dx, top: cy - dy, bottom: cy + dy };
}

export function brandContactLayer(design: SocialDesign, scene: SocialScene, value: string, ink: string) {
  const text = value.trim().slice(0, 450);
  const layers = scene.layers ?? [];
  if (!text || layers.length >= 60) return;
  const { width, height, format } = design;
  const vertical = isVertical(format);
  const inset = vertical ? verticalSafeArea : { top: 0.05, right: 0.05, bottom: 0.05, left: 0.05 };
  const unit = Math.min(width, height);
  const gap = 0.014 * unit;
  const left = inset.left * width;
  const right = width * (1 - inset.right);
  const top = inset.top * height;
  const bottom = height * (1 - inset.bottom);
  const size = 0.035 * unit;
  const w = Math.min(right - left, Math.max(unit * 0.23, Array.from(text).length * size * 0.72));
  const h = 0.066 * unit;
  const fill = /^#[0-9a-f]{6}$/i.test(ink) ? ink : '#103d34';
  const visible = layers.filter((l) => !l.hidden && l.opacity > 0 && (l.kind === 'text' || l.kind === 'badge'));
  const taken = visible.map((l) => bounds(l, width, height));

  // renderScene also paints page numbers, captions and preset titles outside the layer stack.
  if (scene.eyebrow || (format === 'carousel' && !scene.art)) {
    taken.push({ left, right, top: 0, bottom: height * (vertical ? 0.18 : 0.1) });
  }
  if (scene.headline || scene.subtitle || scene.caption) {
    const mode = scene.template ?? design.template;
    const start = { blank: 0.25, editorial: 0.69, minimal: 0.46, classic: vertical ? 0.29 : 0.35 }[mode];
    taken.push({
      left,
      right,
      top: start * height,
      bottom: mode === 'blank' && !scene.caption ? height * 0.78 : height,
    });
  }

  // Prefer the outer edges and keep successive contact labels close to each other.
  const prior = visible.find((l) => l.kind === 'badge' && l.fill === fill);
  const xs = [left, ...taken.map((b) => b.right + gap), right - w, ...taken.map((b) => b.left - gap - w)];
  const ys = [bottom - h, top, ...taken.flatMap((b) => [b.top - gap - h, b.bottom + gap])];
  const cost = (y: number) =>
    Math.min(y - top, bottom - h - y) + (prior ? Math.abs(y - prior.y * height) * 0.5 : 0);
  ys.sort((a, b) => cost(a) - cost(b));
  for (const y of ys) {
    if (y < top || y > bottom - h) continue;
    for (const x of xs) {
      if (x < left || x > Math.max(left, right - w)) continue;
      const blocked = taken.some((box) =>
        x < box.right + gap && x > box.left - gap - w && y < box.bottom + gap && y > box.top - gap - h,
      );
      if (blocked) continue;
      return makeLayer('badge', {
        text,
        fill,
        color: inkText(fill),
        size: size / width,
        x: x / width,
        y: y / height,
        w: w / width,
        h: h / height,
      });
    }
  }
}
