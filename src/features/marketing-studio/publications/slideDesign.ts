import { composer } from './composition';
import type { Leaf, Picture } from './layout';
import { addressOf, type Publication } from './publication';

export function designSlide(d: Publication, leaf: Leaf, id: string) {
  const { box, image, text, ink, paper, accent } = composer(leaf, d);
  const section = d.sections[leaf.index];
  const { layout, title, caption, photos } = section;
  const body = section.body || (leaf.index === 0 ? addressOf(d) : '');
  const header = d.brand.toUpperCase();
  const folio = String(leaf.number).padStart(2, '0') + ' / ' + String(d.sections.length).padStart(2, '0');
  const white = '#ffffff',
    brass = '#af905e',
    ochre = '#f6c55a';
  const frame = (x: number, y: number, w: number, h: number, color: string, t = 1.5) => {
    box(x, y, w, t, color);
    box(x, y + h - t, w, t, color);
    box(x, y, t, h, color);
    box(x + w - t, y, t, h, color);
  };
  const brand = (
    x: number,
    y: number,
    w: number,
    color: string,
    align: 'left' | 'center' | 'right' = 'left',
  ) =>
    text('header', header, x, y, w, 29, 15.5, color, {
      tracking: 3.2,
      align,
      bold: true,
      valign: 'center',
      min: 9,
    });
  const heading = (
    x: number,
    y: number,
    w: number,
    h: number,
    size: number,
    color: string,
    align: 'left' | 'center' | 'right' = 'left',
    caps = false,
  ) =>
    text('title', caps ? title.toUpperCase() : title, x, y, w, h, size, color, {
      align,
      leading: 1.04,
      bold: d.font === 'sans',
      valign: 'center',
      tracking: d.font === 'sans' ? -1.3 : 0,
      min: 18,
    });
  const copy = (
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    align: 'left' | 'center' | 'right' = 'left',
    size = 23,
  ) =>
    text('body', body, x, y, w, h, size, color, {
      align,
      valign: 'center',
      min: 13,
      leading: 1.23,
      balance: true,
    });
  // Keep disclosure and caption separate from the headline and each other.
  const credits = (
    x: number,
    y: number,
    w: number,
    color: string,
    align: 'left' | 'center' | 'right' = 'left',
  ) => {
    const both = !!(caption && d.contact);
    const end = w > 610 && both;
    const options = { align, valign: 'center' as const, min: 9 };
    if (caption)
      text('caption', caption, x, y, end ? w * 0.43 : w, both && !end ? 22 : 44, 15, color, {
        ...options,
        align: end ? 'left' : align,
      });
    if (d.contact)
      text(
        'footer',
        d.contact,
        end ? x + w * 0.46 : x,
        y + (both && !end ? 22 : 0),
        end ? w * 0.54 : w,
        both && !end ? 22 : 44,
        15,
        color,
        { ...options, align: end ? 'right' : align },
      );
  };

  // Recompose the same space as a diptych or triptych when the user adds details.
  function photoset(x: number, y: number, w: number, h: number, gap = 10, shade?: Picture['shade']) {
    if (photos.length < 2) {
      image(0, x, y, w, h, shade);
      return;
    }
    const first = Math.round((w - gap) * (w > h * 1.8 ? 0.59 : 0.64));
    image(0, x, y, first, h, shade);
    const n = photos.length - 1;
    const step = (h + gap) / n;
    for (let i = 0; i < n; i++)
      image(i + 1, x + first + gap, y + step * i, w - first - gap, step - gap, shade);
  }

  if (layout === 'cover') {
    switch (id) {
      case 'residence': {
        box(0, 0, 960, 540, ink);
        photoset(0, 0, 960, 540, 3, 'base');
        frame(20, 20, 920, 500, accent, 1.6);
        const y = body ? 271 : 311;
        brand(226, y, 508, accent, 'center');
        box(121, y + 14, 92, 1, accent);
        box(747, y + 14, 92, 1, accent);
        heading(51, y + 28, 858, 111, 104, white, 'center');
        copy(60, 412, 840, 47, paper, 'center', 22);
        credits(56, 464, 848, paper, 'center');
        break;
      }
      case 'rooms': {
        box(0, 0, 960, 540, paper);
        box(34, 34, 245, 1.4, brass);
        box(681, 34, 245, 1.4, brass);
        brand(285, 19, 390, ink, 'center');
        heading(26, 47, 908, 95, 90, ink, 'center');
        const bottom = !!(caption || d.contact || body);
        photoset(34, 158, 892, bottom ? 291 : 348, 9);
        if (body) copy(34, 453, 892, 34, ink, 'center', 20);
        credits(34, body ? 486 : 468, 892, ink, 'center');
        break;
      }
      case 'walkthrough': {
        box(0, 0, 960, 540, ink);
        photoset(0, 0, 960, 322, 6);
        box(0, 322, 960, 8, ochre);
        box(36, 30, 354, 50, ink);
        brand(52, 40, 322, white);
        heading(34, 331, 892, body ? 105 : 130, 122, white, 'left', true);
        if (body) copy(39, 436, 878, 39, accent, 'left', 21);
        credits(39, 478, 882, paper);
        break;
      }
      case 'table': {
        box(0, 0, 960, 540, ink);
        if (photos.length < 2) image(0, 459, 31, 467, 509, undefined, { shape: 'arch', matte: ink });
        else photoset(461, 29, 470, 480);
        frame(24, 25, 408, 490, accent, 1.3);
        brand(43, 58, 370, paper, 'center');
        box(180, 108, 96, 2, accent);
        heading(44, 123, 368, 218, 90, paper, 'center');
        copy(55, 342, 346, 82, accent, 'center', 21);
        credits(46, 447, 364, paper, 'center');
        break;
      }
      case 'dusk': {
        box(0, 0, 960, 540, ink);
        photoset(0, 0, 960, 540, 3, 'veil');
        brand(110, 59, 740, accent, 'center');
        box(478, 102, 2, 55, accent);
        heading(47, 169, 866, 142, 112, white, 'center');
        copy(54, 317, 852, 63, paper, 'center', 24);
        box(478, 394, 2, 49, accent);
        credits(62, 458, 836, paper, 'center');
        break;
      }
      case 'weekend': {
        box(0, 0, 960, 540, '#e8ecdc');
        photoset(430, 0, 530, 540, 5);
        box(32, 33, 446, 474, ink);
        brand(64, 59, 372, accent);
        box(65, 104, 374, 1, accent);
        heading(60, 111, 389, 211, 97, white, 'left', true);
        copy(65, 331, 375, 87, paper, 'left', 22);
        credits(65, 438, 375, paper);
        break;
      }
      case 'perspective': {
        box(0, 0, 960, 540, '#eadee2');
        if (photos.length < 2) image(0, 450, 33, 474, 474, undefined, { shape: 'oval', matte: '#eadee2' });
        else photoset(452, 34, 474, 472);
        brand(44, 48, 375, ink);
        heading(40, 103, 394, 211, 95, ink);
        copy(46, 316, 360, 92, ink);
        box(46, 438, 346, 1.5, ink);
        credits(46, 450, 361, ink);
        break;
      }
      case 'day': {
        box(0, 0, 960, 540, paper);
        photoset(0, 0, 960, 540, 6);
        const top = body ? 285 : 326;
        box(77, top, 806, 505 - top, ink);
        box(77, top, 806, 4, accent);
        brand(107, top + 15, 746, accent, 'center');
        heading(98, top + 45, 764, 80, 76, paper, 'center');
        copy(106, 412, 748, 40, paper, 'center', 20);
        credits(107, 454, 746, paper, 'center');
        break;
      }
      case 'first': {
        box(0, 0, 960, 540, ink);
        photoset(0, 0, 960, 540, 4, 'side');
        box(0, 45, 384, 49, ochre);
        brand(45, 54, 318, '#17232b');
        heading(41, 119, 436, 212, 99, white);
        copy(46, 340, 394, 85, paper);
        credits(46, 455, 398, paper);
        break;
      }
      case 'quiet': {
        box(0, 0, 960, 540, '#e9dfd1');
        photoset(34, 32, 518, 476, 8);
        box(457, 79, 468, 381, paper);
        brand(482, 108, 418, ink, 'center');
        box(651, 156, 80, 1.75, brass);
        heading(480, 172, 422, 127, 74, ink, 'center');
        copy(494, 304, 394, 69, ink, 'center', 20);
        credits(484, 390, 414, ink, 'center');
        break;
      }
      case 'return': {
        box(0, 0, 960, 540, ink);
        brand(44, 28, 870, paper);
        heading(38, 57, 885, 111, 102, accent);
        photoset(44, 185, 872, body ? 227 : 268);
        copy(44, 416, 872, 41, paper, 'left', 21);
        credits(44, 460, 872, paper);
        break;
      }
      default: {
        box(0, 0, 960, 540, paper);
        photoset(325, 0, 635, 540, 4);
        box(0, 0, 342, 13, ink);
        brand(32, 37, 280, ink);
        box(0, 116, 502, 223, ink);
        heading(32, 127, 441, 201, 91, paper, 'left', true);
        copy(31, 353, 274, 98, ink, 'left', 20);
        credits(31, 465, 276, ink);
      }
    }
    return;
  }

  // Rooms and detail pages alternate photographic scale, rather than repeating the cover.
  const night = d.style === 'Monograph' || (layout === 'detail' && d.style !== 'Gallery');
  const bg = night ? ink : paper,
    fg = night ? paper : ink;
  const rule = night ? accent : ink;
  const chapter = (x: number, w: number) => {
    brand(x, 31, w - 93, fg);
    text('footer', folio, x + w - 86, 31, 86, 29, 16, fg, {
      valign: 'center',
      align: 'right',
      tracking: 1.6,
    });
    box(x, 75, w, 1.3, rule);
  };
  if (layout === 'closing') {
    box(0, 0, 960, 540, ink);
    photoset(0, 0, 960, 238, 4);
    brand(63, 252, 834, accent, 'center');
    heading(51, 288, 858, 84, 73, paper, 'center');
    copy(90, 376, 780, 58, paper, 'center', 23);
    box(425, 451, 110, 1.4, accent);
    credits(58, 464, 844, paper, 'center');
  } else if (layout === 'feature' && ['dusk', 'first', 'residence'].includes(id) && photos.length <= 1) {
    // A cinematic opener for the tour, with live text clear of the image focal point.
    box(0, 0, 960, 540, ink);
    image(0, 0, 0, 960, 540, 'side');
    brand(45, 45, 375, accent);
    box(45, 97, 92, 2, accent);
    heading(43, 118, 392, 172, 76, white);
    copy(45, 303, 379, 123, paper, 'left', 24);
    credits(45, 456, 386, paper);
  } else if (layout === 'detail' && ['walkthrough', 'architecture', 'weekend'].includes(id)) {
    box(0, 0, 960, 540, paper);
    photoset(0, 0, 565, 540, 7);
    box(478, 38, 447, 464, ink);
    brand(515, 67, 368, accent);
    box(515, 112, 374, 1.5, accent);
    heading(512, 132, 382, 138, 68, white);
    copy(515, 283, 371, 128, paper, 'left', 23);
    credits(515, 437, 371, paper);
  } else if (layout === 'gallery') {
    box(0, 0, 960, 540, bg);
    chapter(36, 888);
    photoset(36, 95, 888, 268);
    heading(36, 375, 405, 82, 57, fg);
    copy(468, 378, 456, 76, fg, 'left', 21);
    box(36, 471, 888, 1.3, rule);
    credits(36, 477, 888, fg);
  } else if (layout === 'detail') {
    box(0, 0, 960, 540, bg);
    chapter(45, 870);
    heading(43, 109, 407, 164, 72, fg);
    copy(45, 285, 391, 130, fg, 'left', 25);
    credits(45, 451, 408, fg);
    if (id === 'table' && photos.length < 2)
      image(0, 488, 102, 427, 404, undefined, { shape: 'arch', matte: bg });
    else photoset(488, 102, 427, 404, 7);
  } else {
    box(0, 0, 960, 540, bg);
    const reverse = d.style === 'Reverse' || d.style === 'Gallery';
    const inset = d.style === 'Framed' || d.style === 'Offset' ? 24 : 0;
    const x = reverse ? 42 : 594;
    photoset((reverse ? 408 : 0) + inset, inset, 552 - 2 * inset, 540 - 2 * inset, 7);
    chapter(x, 324);
    heading(x, 101, 328, 178, 67, fg);
    copy(x, 293, 324, 130, fg, 'left', 23);
    credits(x, 452, 325, fg);
  }
}
