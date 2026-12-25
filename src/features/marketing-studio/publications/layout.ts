import { designBook } from './bookDesign';
import { designSlide } from './slideDesign';
import { collections } from './collections';
import { widthOf } from './typography';
export { face, faces } from './typography';
import { trims, addressOf, type Photo, type Publication } from './publication';

export type Dimension = { width: number; height: number };
export type Rect = Dimension & { x: number; y: number };
type Ink = { kind: 'box'; color: string } & Rect;
export type TextLine = {
  kind: 'text';
  field: 'header' | 'title' | 'body' | 'caption' | 'footer';
  value: string;
  size: number;
  color: string;
  serif: boolean;
  italic: boolean;
  bold?: boolean;
  tracking?: number;
  align?: 'left' | 'center' | 'right';
} & Rect;
export type Picture = {
  kind: 'image';
  photo?: Photo;
  slot: number;
  shade?: 'base' | 'veil' | 'side';
  mask?: { shape: 'arch' | 'oval'; matte: string };
} & Rect;
export type Layer = Ink | TextLine | Picture;
export type Leaf = Dimension & {
  index: number;
  number: number;
  layers: Layer[];
  errors: string[];
  placeholder?: Rect;
  placeholderIndex?: number;
  placeholderShade?: Picture['shade'];
};
export type Spread = Leaf[];
function wrap(value: string, maxWidth: number, size: number, serif: boolean) {
  const lines: string[] = [];
  for (const paragraph of value.split('\n')) {
    let row = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const appended = row ? row + ' ' + word : word;
      if (row && widthOf(appended, size, serif) > maxWidth) {
        lines.push(row);
        row = word;
      } else row = appended;
    }
    lines.push(row);
  }
  return lines;
}
export function photoPosition(l: Picture, dim: Dimension, extraZoom = 1): Rect {
  const scale =
    Math.max(l.width / dim.width, l.height / dim.height) * ((l.photo?.zoom ?? 100) / 100) * extraZoom;
  const width = dim.width * scale,
    height = dim.height * scale;
  return {
    width,
    height,
    x: l.x - ((width - l.width) * (l.photo?.x ?? 50)) / 100,
    y: l.y - ((height - l.height) * (l.photo?.y ?? 50)) / 100,
  };
}
export const ppi = (l: Picture, dim: Dimension) => (72 * dim.width) / photoPosition(l, dim).width;
const palette = { paper: '#faf5eb', accent: '#ffdf9f', rust: '#8d482f' };
export function pagesFor(d: Publication): Spread[] {
  return d.sections.map((_, index) => spreadFor(d, index));
}

// A gallery tile needs only one spread. Keep the folio independent of render order.
export function spreadFor(d: Publication, index: number): Spread {
  const s = d.sections[index];
  const book = d.edition === 'book';
  const [width, height] = book ? trims[d.trim] : [960, 540];
  let folio = book && index > 0 ? index * 2 - 1 : index;
  const both = book && index > 0 && index < d.sections.length - 1;
  const cover = book && !both;
  const style = d.style || 'Classic';
  const reverse =
    (both ? index % 2 === 1 : s.layout === 'detail') !== (style === 'Reverse' || style === 'Gallery');
  const dark =
    style === 'Monograph' ||
    (style !== 'Gallery' && (cover || s.layout === 'cover' || s.layout === 'closing'));
  const bg = dark ? d.ink : palette.paper;
  const fg = dark ? palette.paper : d.ink;
  const secondary = dark ? palette.accent : palette.rust;
  const blank = (): Leaf => ({ width, height, index, number: ++folio, layers: [], errors: [] });
  const leaves = both ? [blank(), blank()] : [blank()];
  // Untagged drafts retain their original geometry until a collection is chosen.
  const design = d.designId && collections.find((c) => c.id === d.designId);
  if (design) {
    if (book) designBook(d, index, leaves, design.id);
    else designSlide(d, leaves[0], design.id);
    return leaves;
  }
  const target = leaves[both && !reverse ? 1 : 0];
  const main = leaves[both && reverse ? 1 : 0];
  const paint = (x: number, y: number, w: number, h: number, slot: number) => ({
    kind: 'image' as const,
    x,
    y,
    width: w,
    height: h,
    slot,
    photo: s.photos[slot],
  });
  const ratio =
    style === 'Offset'
      ? 0.38
      : style === 'Monograph'
        ? 0.5
        : style === 'Gallery'
          ? 0.41
          : s.layout === 'gallery'
            ? 0.49
            : s.layout === 'feature'
              ? 0.46
              : 0.435;
  const col = book ? width : width * ratio;
  const left = book || !reverse ? 0 : width - col;
  const margin = col * (style === 'Framed' ? 0.09 : 0.079);
  const tx = left + margin,
    tw = col - margin * 2;
  const ty = cover
      ? height *
        (style === 'Offset' ? 0.61 : style === 'Gallery' ? 0.57 : style === 'Monograph' ? 0.43 : 0.51)
      : 0,
    th = height - ty;
  const labelSize = Math.min(col * 0.037, th * 0.043);
  target.layers.push({ kind: 'box', color: bg, x: 0, y: 0, width, height });
  const border =
    style === 'Framed'
      ? Math.min(width, height) * 0.048
      : style === 'Offset'
        ? Math.min(width, height) * 0.029
        : 0;
  const frame = {
    x: (book || reverse ? 0 : col) + border,
    y: border,
    width: (book ? width : width - col) - 2 * border,
    height: (cover ? ty : height) - 2 * border,
  };
  if (both && (border || !s.photos[0]))
    main.layers.push({ kind: 'box', color: d.ink, x: 0, y: 0, width, height });
  if (s.photos[0]) main.layers.push(paint(frame.x, frame.y, frame.width, frame.height, 0));
  else main.placeholder = frame;
  if (style === 'Offset' || style === 'Monograph')
    target.layers.push({
      kind: 'box',
      color: secondary,
      x: tx,
      y: ty + 0.165 * th,
      width: 0.2 * tw,
      height: 2,
    });
  const details = s.photos.slice(1);
  const photoTop = th * 0.57;
  const photoHeight = th * 0.27;
  const thumbWidth = (tw - 10 * (details.length - 1)) / Math.max(1, details.length);
  details.forEach((_, i) =>
    target.layers.push(paint(tx + i * (thumbWidth + 10), ty + photoTop, thumbWidth, photoHeight, i + 1)),
  );
  const label = (
    field: TextLine['field'],
    value: string,
    y: number,
    maxHeight: number,
    base: number,
    min: number,
    maxWidth = tw,
    x = tx,
  ) => {
    if (!value.trim()) return;
    const serif = field === 'title' && d.font === 'serif';
    // Find the largest fitting size without measuring every half-point on every keystroke.
    const fits = (lines: string[], size: number) =>
      lines.length * size * 1.12 <= maxHeight && lines.every((v) => widthOf(v, size, serif) <= maxWidth);
    const at = (size: number) => wrap(value, maxWidth * 0.98, size, serif);
    let size = base,
      lines = at(base);
    if (!fits(lines, base)) {
      size = min;
      lines = at(min);
      let high = base;
      while (high - size > 0.25) {
        const mid = (size + high) / 2;
        const attempt = at(mid);
        if (fits(attempt, mid)) {
          size = mid;
          lines = attempt;
        } else high = mid;
      }
    }
    if (!fits(lines, size)) {
      target.errors.push('Shorten the ' + field + ' to fit this layout.');
    }
    lines.slice(0, Math.max(1, Math.floor(maxHeight / (size * 1.12) + 1e-8))).forEach((text, n) => {
      const highlight = field === 'title' && n !== 0 && n === lines.length - 1;
      target.layers.push({
        kind: 'text',
        field,
        x,
        y: ty + y + n * size * 1.12,
        width: maxWidth,
        height: size * 1.12,
        size,
        value: text,
        serif,
        italic: highlight,
        color: highlight ? secondary : fg,
      });
    });
  };
  const header = (book && both ? String(index).padStart(2, '0') + '    /    ' : '') + d.brand;
  label('header', header.toUpperCase(), th * 0.058, th * 0.087, labelSize, labelSize * 0.7);
  const body = s.body || (index === 0 ? addressOf(d) : '');
  const compact = details.length > 0;
  const titleTop = compact ? 0.175 : body ? 0.22 : 0.295;
  const titleHeight = compact ? 0.215 : 0.325;
  const baseSize = Math.min(col * 0.17, th * 0.135);
  label('title', s.title, titleTop * th, titleHeight * th, baseSize, baseSize * 0.38);
  const bodyTop = compact ? 0.39 : 0.59;
  label(
    'body',
    body,
    bodyTop * th,
    (compact ? 0.15 : 0.21) * th,
    Math.min(col * 0.054, th * 0.063),
    Math.min(col * 0.033, th * 0.038),
  );
  label('caption', s.caption, th * 0.851, th * 0.051, labelSize, labelSize * 0.68);
  const footer = book && both ? d.listing?.address || d.contact : d.contact;
  const numbered = d.folios && both;
  label(
    'footer',
    footer.toUpperCase(),
    th * 0.924,
    th * 0.059,
    labelSize * 0.92,
    labelSize * 0.65,
    numbered ? tw * 0.83 : tw,
  );
  if (numbered)
    label(
      'footer',
      String(target.number).padStart(2, '0'),
      th * 0.924,
      th * 0.059,
      labelSize,
      labelSize * 0.7,
      tw * 0.12,
      tx + tw * 0.88,
    );
  return leaves;
}
export function inspectPages(
  d: Publication,
  spreads: Spread[],
  sources: Record<string, Dimension | null>,
  proof: boolean,
) {
  const issues: { index: number; reason: string; blocking: boolean; slot?: number }[] = [];
  for (const leaf of spreads.flat()) {
    const { index } = leaf;
    const add = (reason: string, blocking = false, slot?: number) =>
      issues.push({ index, reason, blocking, slot });
    leaf.errors.forEach((e) => add(e, true));
    const s = d.sections[index];
    if (!proof && d.motion && s.clipId && s.clipMode !== 'voice' && !s.photos.length)
      add('Choose a main photo as a poster for this clip.', true);
    if (!s.title.trim() && leaf.layers.some((l) => l.kind === 'box')) add('Add a heading.');
    if (
      !s.photos.length &&
      d.edition === 'book' &&
      (d.designId
        ? !!leaf.placeholder && !leaf.layers.some((l) => l.kind === 'text')
        : leaf.layers.length === 1)
    )
      add('The facing page has no photo.', true);
    for (const layer of leaf.layers) {
      if (layer.kind !== 'image' || !layer.photo) continue;
      const dim = sources[layer.photo.assetId];
      if (dim === null) add('Replace unavailable photo ' + (layer.slot + 1) + '.', true, layer.slot);
      else if (dim && proof && ppi(layer, dim) < 300)
        add(
          'Photo ' +
            (layer.slot + 1) +
            ' is ' +
            Math.floor(ppi(layer, dim)) +
            ' ppi after cropping. Aim for 300 ppi.',
          false,
          layer.slot,
        );
      if (!layer.photo.alt.trim())
        add('Add a description for photo ' + (layer.slot + 1) + '.', false, layer.slot);
    }
  }
  return issues.sort((a, b) => Number(b.blocking) - Number(a.blocking));
}
