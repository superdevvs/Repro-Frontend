import { inkOnPaper } from '../printModel';
import type { Leaf, Picture, TextLine } from './layout';
import type { Publication } from './publication';
import { widthOf } from './typography';

type TypeOptions = {
  min?: number;
  serif?: boolean;
  italic?: boolean;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'center' | 'bottom';
  tracking?: number;
  leading?: number;
  balance?: boolean;
};

// All coordinates and type values are points at the finished trim size.
// Keep the text live in SVG, PDF and PowerPoint, including after a brand change.
export function composer(leaf: Leaf, d: Publication) {
  const paper = '#faf6ed';
  const accent = '#f2d49d';
  const ink = inkOnPaper(d.ink, accent);
  const section = d.sections[leaf.index];
  function box(x: number, y: number, width: number, height: number, color: string) {
    leaf.layers.push({ kind: 'box', x, y, width, height, color });
  }
  function image(
    slot: number,
    x: number,
    y: number,
    width: number,
    height: number,
    shade?: Picture['shade'],
    mask?: Picture['mask'],
  ) {
    const photo = section.photos[slot];
    if (photo) leaf.layers.push({ kind: 'image', x, y, width, height, slot, photo, shade, mask });
    else if (slot === 0) {
      leaf.placeholder = { x, y, width, height };
      leaf.placeholderIndex = leaf.layers.length;
      if (shade) leaf.placeholderShade = shade;
    }
  }
  function text(
    field: TextLine['field'],
    value: string,
    x: number,
    y: number,
    width: number,
    height: number,
    base: number,
    color: string,
    opts: TypeOptions = {},
  ) {
    if (!value.trim()) return;
    const {
      serif = field === 'title' && d.font === 'serif',
      italic = false,
      align = 'left',
      valign = 'top',
      leading = 1.13,
      min = Math.min(base, field === 'title' ? 16 : 9),
      balance = field === 'title',
    } = opts;
    const bold = !serif && !!opts.bold;
    const measure = (s: string, size: number) =>
      widthOf(s, size, serif, bold, italic) +
      (Math.max(0, Array.from(s).length - 1) * (opts.tracking || 0) * size) / base;
    const at = (size: number) => {
      const rows: string[] = [];
      for (const block of value.trim().split('\n')) {
        let line = '';
        const words = block.trim().split(/\s+/);
        const start = rows.length;
        for (const word of words) {
          const joined = line ? line + ' ' + word : word;
          if (line && measure(joined, size) > width * 0.993) {
            rows.push(line);
            line = word;
          } else line = joined;
        }
        rows.push(line);
        // On two-line headlines find the most even break that still fits the full measure.
        if (balance && rows.length === start + 2 && words.length > 2 && words.length < 20) {
          let best = Infinity;
          for (let i = 1; i < words.length; i++) {
            const a = words.slice(0, i).join(' '),
              b = words.slice(i).join(' ');
            const wa = measure(a, size),
              wb = measure(b, size);
            if (Math.max(wa, wb) <= width * 0.993 && Math.abs(wa - wb) < best) {
              best = Math.abs(wa - wb);
              rows[start] = a;
              rows[start + 1] = b;
            }
          }
        }
      }
      return {
        rows,
        fits: rows.length * size * leading <= height + 0.001 && rows.every((t) => measure(t, size) <= width),
      };
    };
    let size = base,
      result = at(size);
    if (!result.fits) {
      let high = size;
      size = Math.min(base, min);
      result = at(size);
      if (!result.fits) leaf.errors.push('Shorten the ' + field + ' to fit this layout.');
      else
        while (high - size > 0.25) {
          const mid = (size + high) / 2;
          const test = at(mid);
          if (test.fits) {
            size = mid;
            result = test;
          } else high = mid;
        }
    }
    const step = size * leading;
    const dy =
      Math.max(0, height - step * result.rows.length) *
      (valign === 'bottom' ? 1 : valign === 'center' ? 0.5 : 0);
    const tracking = ((opts.tracking || 0) * size) / base;
    result.rows.slice(0, Math.max(1, Math.floor(height / step + 1e-5))).forEach((line, i) => {
      leaf.layers.push({
        kind: 'text',
        field,
        value: line,
        x,
        y: y + dy + i * step,
        width,
        height: step,
        size,
        serif,
        italic,
        bold,
        color,
        align,
        tracking,
      });
    });
  }
  return { box, image, text, ink, paper, accent };
}
