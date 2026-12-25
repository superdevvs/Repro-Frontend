import { composer } from './composition';
import type { Leaf, Picture, Spread, TextLine } from './layout';
import { addressOf, type Publication } from './publication';

type Align = 'left' | 'right' | 'center';
type Options = NonNullable<Parameters<ReturnType<typeof composer>['text']>[8]>;

// Book geometry is a percentage of the trim. Type and fine rules scale with
// the short edge, so a square edition doesn't inherit a tall title block.
function page(d: Publication, leaf: Leaf) {
  const c = composer(leaf, d);
  const x = leaf.width / 100,
    y = leaf.height / 100;
  const box = (l: number, t: number, w: number, h: number, color: string) =>
    c.box(l * x, t * y, w * x, h * y, color);
  const rule = (l: number, t: number, w: number, color: string, weight = 0.16) =>
    c.box(l * x, t * y, w * x, weight * x, color);
  const type = (
    key: TextLine['field'],
    value: string,
    l: number,
    t: number,
    w: number,
    h: number,
    size: number,
    color: string,
    options: Options = {},
  ) =>
    c.text(key, value, l * x, t * y, w * x, h * y, size * x, color, {
      min: key === 'title' ? x * 3.6 : 8,
      valign: 'center',
      ...options,
    });
  const brand = (l: number, t: number, w: number, color: string, align: Align = 'left') =>
    type('header', d.brand.toUpperCase(), l, t, w, 5, 2.5, color, {
      align,
      tracking: d.brand.length <= 24 ? x * 0.43 : 0,
    });
  // A diptych or triptych uses the assigned photos in the same order as
  // the slot editor and reader. Never sample an unrelated shot to fill a grid.
  const photos = (
    slot: number,
    count: number,
    l: number,
    t: number,
    w: number,
    h: number,
    mask?: Picture['mask'],
  ) => {
    if (count < 1) return;
    const gap = x * 0.8;
    const width = w * x,
      height = h * y;
    if (count === 1) {
      c.image(slot, l * x, t * y, width, height, undefined, mask);
      return;
    }
    const lead = (width - gap) * (count === 3 ? 0.62 : 0.5);
    const side = count === 3 ? (height - gap) / 2 : height;
    c.image(slot, l * x, t * y, lead, height);
    c.image(slot + 1, l * x + lead + gap, t * y, width - lead - gap, side);
    if (count === 3) c.image(slot + 2, l * x + lead + gap, t * y + side + gap, width - lead - gap, side);
  };
  return { ...c, box, rule, type, brand, photos };
}

function jacket(d: Publication, leaf: Leaf, id: string) {
  const { ink, paper, accent, box, type, photos, rule, brand, image: hero } = page(d, leaf);
  const s = d.sections[leaf.index];
  const back = leaf.index > 0;
  const body = s.body || (!back ? addressOf(d) : '');
  const hasDetails = !!(body || s.caption || d.contact);
  const image = (l: number, t: number, w: number, h: number, mask?: Picture['mask']) =>
    photos(0, Math.max(s.photos.length, 1), l, t, w, h, mask);
  const title = (
    l: number,
    t: number,
    w: number,
    h: number,
    size: number,
    color: string,
    align: Align = 'left',
  ) =>
    type('title', s.title, l, t, w, h, size, color, {
      align,
      bold: ['walkthrough', 'weekend', 'architecture'].includes(id),
      balance: true,
      leading: 1.04,
    });
  // Keep the optional address, caption and contact independent. When only
  // one is filled, give it the whole colophon instead of reserving blank rows.
  const details = (l: number, t: number, w: number, h: number, color: string, align: Align = 'center') => {
    const fields = [
      { key: 'body', value: body, size: back ? 3.6 : 3.15 },
      { key: 'caption', value: s.caption, size: 2.5 },
      { key: 'footer', value: d.contact, size: 2.45 },
    ] as const;
    const rows = fields.filter((f) => f.value.trim());
    let y = t;
    const total = rows.reduce((sum, f) => sum + f.size, 0);
    for (const f of rows) {
      const height = (h * f.size) / total;
      type(f.key, f.value, l, y, w, height, f.size, color, { align, leading: 1.18 });
      y += height;
    }
  };

  if (back) {
    const dark = d.style !== 'Gallery' && d.style !== 'Framed';
    const fg = dark ? paper : ink,
      bg = dark ? ink : paper;
    const centered = d.style === 'Classic' || d.style === 'Framed';
    const align = centered ? 'center' : d.style === 'Reverse' ? 'right' : 'left';
    box(0, 0, 100, 100, bg);
    if (centered) {
      brand(8, 6, 84, fg, align);
      rule(43, 14, 14, dark ? accent : fg);
      image(15, 19, 70, 34);
    } else {
      image(0, 0, 100, 44);
      rule(0, 44, 100, dark ? accent : fg, 0.56);
      brand(8, 50, 84, fg, align);
    }
    title(8, 57, 84, 15, 9, fg, align);
    details(8, 74, 84, 19, fg, align);
    return;
  }

  // Full-bleed editions use a photographic scrim only when a single
  // shot fills the page. An empty frame or multiple crops get a solid mat.
  switch (id) {
    case 'residence':
      box(0, 0, 100, 100, ink);
      box(3, 2.3, 94, 95.4, accent);
      box(3.18, 2.45, 93.64, 95.1, ink);
      image(5, 4, 90, hasDetails ? 56 : 61);
      brand(9, hasDetails ? 63 : 68, 82, accent, 'center');
      title(8, hasDetails ? 69 : 74, 84, hasDetails ? 13 : 16, 11.5, paper, 'center');
      rule(43, hasDetails ? 83.5 : 92, 14, accent);
      details(8, 85, 84, 10, paper);
      break;
    case 'rooms':
      box(0, 0, 100, 100, paper);
      brand(6, 4, 88, ink);
      rule(6, 11, 88, ink);
      title(6, 12, 88, 19, 10.8, ink);
      image(6, 33, 88, hasDetails ? 49 : 61);
      details(6, 84, 88, 11, ink, 'left');
      break;
    case 'walkthrough':
      box(0, 0, 100, 100, ink);
      box(5, 0, 1.6, 24, accent);
      brand(10, 4, 84, accent);
      title(10, 10, 84, 16, 13.8, paper);
      image(0, 27, 100, hasDetails ? 56 : 73);
      details(7, 85, 86, 11, paper, 'left');
      break;
    case 'table':
      box(0, 0, 100, 100, ink);
      brand(9, 5, 82, accent, 'center');
      rule(41, 12, 18, accent);
      title(11, 14, 78, 19, 12.5, paper, 'center');
      image(8, 36, 84, hasDetails ? 46 : 57, { shape: 'arch', matte: ink });
      details(9, 84, 82, 11, paper);
      break;
    case 'dusk':
      box(0, 0, 100, 100, ink);
      if (s.photos.length === 1) {
        hero(0, 0, 0, leaf.width, leaf.height, 'base');
        const badge = Math.min(86, Math.max(31, d.brand.length * 2.25 + 6));
        if (d.brand.trim()) box(7, hasDetails ? 61 : 68, badge, 6, ink);
        brand(9, hasDetails ? 61.5 : 68.5, badge - 4, accent);
      } else {
        image(0, 0, 100, hasDetails ? 57 : 65);
        rule(0, hasDetails ? 57 : 65, 100, accent, 0.65);
        brand(8, hasDetails ? 60 : 69, 84, accent);
      }
      title(8, hasDetails ? 68 : 75, 84, hasDetails ? 15 : 19, 12, paper);
      details(8, 84, 84, 12, paper, 'left');
      break;
    case 'weekend':
      box(0, 0, 100, 100, paper);
      box(0, 0, 100, 13, ink);
      brand(7, 4, 86, paper, 'center');
      image(0, 13, 100, hasDetails ? 47 : 54);
      title(6, hasDetails ? 62 : 69, 88, 18, 13, ink, 'center');
      rule(6, hasDetails ? 81 : 90, 88, ink, 0.28);
      details(6, 83, 88, 12, ink);
      break;
    case 'perspective':
      box(0, 0, 100, 100, ink);
      box(0, 0, 14, 100, paper);
      brand(19, 5, 74, accent);
      image(7, 13, 93, hasDetails ? 48 : 57);
      title(19, hasDetails ? 63 : 72, 74, 20, 14, paper);
      details(19, 84, 74, 12, paper, 'left');
      break;
    case 'day':
      box(0, 0, 100, 100, paper);
      if (s.photos.length === 1) {
        hero(0, 0, 0, leaf.width, leaf.height, 'veil');
        brand(8, hasDetails ? 21 : 26, 84, accent, 'center');
        rule(37, hasDetails ? 30 : 35, 26, accent);
        title(8, hasDetails ? 33 : 38, 84, 26, 12.5, paper, 'center');
        rule(37, hasDetails ? 62 : 67, 26, accent);
        details(8, 66, 84, 20, paper);
      } else {
        brand(6, 4, 88, ink, 'center');
        image(0, 12, 100, hasDetails ? 43 : 53);
        box(0, hasDetails ? 55 : 65, 100, hasDetails ? 45 : 35, ink);
        title(6, hasDetails ? 58 : 68, 88, 24, 11.8, paper, 'center');
        details(6, 83, 88, 12, accent);
      }
      break;
    case 'first':
      box(0, 0, 100, 100, ink);
      image(0, 0, 100, 49);
      box(0, 49, 100, 51, paper);
      box(0, 49, 68, 12, ink);
      brand(7, 52.5, 56, accent);
      title(7, hasDetails ? 63 : 65, 86, hasDetails ? 18 : 26, 15, ink);
      details(7, 83, 86, 12, ink, 'left');
      break;
    case 'quiet':
      box(0, 0, 100, 100, paper);
      brand(10, 5, 80, ink, 'center');
      title(9, 11, 82, 15, 10, ink, 'center');
      image(12, 28, 76, hasDetails ? 53 : 63, { shape: 'oval', matte: paper });
      rule(44, hasDetails ? 83 : 94, 12, ink);
      details(9, 85, 82, 11, ink);
      break;
    case 'return':
      box(0, 0, 100, 100, ink);
      brand(7, 5, 86, accent, 'right');
      rule(7, 12, 86, accent);
      title(7, 14, 86, 22, 14, paper, 'right');
      image(0, 38, 93, hasDetails ? 44 : 62);
      details(7, 84, 86, 12, paper, 'right');
      break;
    case 'architecture':
    default:
      box(0, 0, 100, 100, paper);
      box(0, 0, 81, 37, ink);
      brand(6, 4, 69, accent);
      title(6, 10, 69, 24, 12.5, paper);
      image(0, 37, 100, hasDetails ? 45 : 63);
      details(6, 84, 88, 12, ink, 'left');
      break;
  }
}

function plate(d: Publication, leaf: Leaf) {
  const { ink, paper, box, photos } = page(d, leaf);
  const s = d.sections[leaf.index];
  box(0, 0, 100, 100, d.style === 'Monograph' || d.style === 'Offset' ? ink : paper);
  if (d.style === 'Offset') {
    photos(0, 1, leaf.number % 2 ? 0 : 8, 7, 92, 86);
  } else if (d.style === 'Framed' || s.layout === 'detail') {
    photos(0, 1, 6, 6, 88, 88);
  } else if (d.style === 'Gallery' && s.layout === 'gallery') {
    photos(0, 1, 0, 10, 100, 80);
  } else {
    photos(0, 1, 0, 0, 100, 100);
  }
}

function chapter(d: Publication, leaf: Leaf) {
  const { ink, paper, accent, box, type, photos, rule, brand } = page(d, leaf);
  const s = d.sections[leaf.index];
  const dark =
    d.style === 'Monograph' ||
    (d.style !== 'Gallery' &&
      (s.layout === 'closing' || s.layout === 'cover' || (d.style === 'Reverse' && s.layout === 'feature')));
  const fg = dark ? paper : ink,
    key = dark ? accent : ink;
  const detailCount = s.photos.length - 1;
  const hasDetails = detailCount > 0;
  const number = String(leaf.index).padStart(2, '0');
  box(0, 0, 100, 100, dark ? ink : paper);

  const heading = (top: number, height: number, align: Align) =>
    type('title', s.title, 9, top, 82, height, 10.5, fg, {
      align,
      balance: true,
      leading: 1.06,
      valign: 'bottom',
    });
  const body = (top: number, height: number, align: Align) =>
    type('body', s.body, 9, top, 82, height, 3.65, fg, { align, leading: 1.34, valign: 'top' });

  if (s.layout === 'gallery') {
    brand(9, 6, 68, fg);
    type('header', number, 78, 6, 13, 5, 3.1, key, { align: 'right' });
    rule(9, 13, 82, key);
    if (hasDetails) photos(1, detailCount, 9, 16, 82, 24);
    heading(hasDetails ? 43 : 19, hasDetails ? 15 : 29, 'left');
    body(hasDetails ? 61 : 52, hasDetails ? 17 : 26, 'left');
  } else if (s.layout === 'feature') {
    brand(9, 6, 82, fg);
    rule(9, 13, 82, key);
    type('header', number, 9, 15, 82, hasDetails ? 10 : 18, 15, key, { serif: d.font === 'serif' });
    heading(hasDetails ? 26 : 35, hasDetails ? 14 : 18, 'left');
    body(hasDetails ? 43 : 56, hasDetails ? 14 : 22, 'left');
    if (hasDetails) photos(1, detailCount, 9, 59, 82, 20);
  } else {
    brand(9, 6, 82, fg, 'center');
    type('header', number, 41, 14, 18, 6, 4, key, { align: 'center' });
    rule(30, 17, 10, key);
    rule(60, 17, 10, key);
    if (hasDetails) photos(1, detailCount, 9, 23, 82, 21);
    heading(hasDetails ? 46 : 26, hasDetails ? 14 : 22, 'center');
    body(hasDetails ? 63 : 53, hasDetails ? 16 : 26, 'center');
  }

  type('caption', s.caption, 9, 81, 82, 6.5, 2.75, fg);
  rule(9, 89.5, 82, key);
  const address = d.listing?.address || d.contact;
  const leftFolio = d.folios && leaf.number % 2 === 0;
  type('footer', address.toUpperCase(), leftFolio ? 21 : 9, 91, d.folios ? 70 : 82, 5, 2.4, fg, {
    align: leftFolio ? 'right' : 'left',
  });
  if (d.folios)
    type('footer', String(leaf.number).padStart(2, '0'), leftFolio ? 9 : 81, 91, 10, 5, 2.6, key, {
      align: leftFolio ? 'left' : 'right',
    });
}

export function designBook(d: Publication, index: number, leaves: Spread, id: string): void {
  if (leaves.length === 1) {
    jacket(d, leaves[0], id);
    return;
  }
  // Keep chapter headings on the same physical pages as earlier editions,
  // including the reversed pair in Gallery and Reverse treatments.
  const textOnLeft = (index % 2 === 1) !== (d.style === 'Reverse' || d.style === 'Gallery');
  chapter(d, leaves[textOnLeft ? 0 : 1]);
  plate(d, leaves[textOnLeft ? 1 : 0]);
}
