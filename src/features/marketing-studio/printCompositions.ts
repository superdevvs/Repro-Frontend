import { inkOnPaper, inkText, type Artwork } from './printModel';
import type { PrintEdition } from './printEditions';

type Paint = {
  photo: (x: number, y: number, w: number, h: number) => void;
  rect: (x: number, y: number, w: number, h: number, color: string) => void;
  line: (
    value: string,
    x: number,
    y: number,
    size: number,
    max: number,
    color?: string,
    style?: string,
    center?: boolean,
  ) => void;
  paragraph: (x: number, y: number, w: number, rows: number, size: number) => void;
  footer: () => void;
  headline: string;
  contrast: string;
  edge: number;
  h: number;
};
export function composeEdition(
  key: PrintEdition,
  art: Artwork,
  { photo, rect, line, paragraph, footer, headline, contrast, edge: e, h }: Paint,
) {
  const { address, details, price, ink, agent, firm } = art;
  const title = art.title.toUpperCase();
  const scale = art.fontScale,
    paper = '#fbf8f0',
    black = '#182327',
    sans = '400 Arial';
  const lettering = inkOnPaper(ink, paper);
  const onWhite = inkOnPaper(ink, '#ffffff');
  const label = (x: number, y: number, max: number, color = lettering, center = false) =>
    line(title, x, y, 29, max, color, '700 Arial', center);
  const name = (x: number, y: number, max: number, color = black, center = false, size = 78) =>
    line(address, x, y, size * scale, max, color, headline, center);
  const cost = (x: number, y: number, max: number, color = lettering, center = false) =>
    line(price, x, y, 40, max, color, headline, center);
  const bleed = 1000 + 2 * e;
  const field = (color: string) => rect(-e, -e, bleed, h + 2 * e, color);
  const full = () => photo(-e, -e, bleed, h + 2 * e);
  const facts = (y: number) => line(details, 500, y, 31, 884, black, sans, true);
  const desc = (y: number) => paragraph(64, y, 872, 3, 26);
  const credit = [agent, firm].filter(Boolean).join('  ·  ');
  switch (key) {
    case 'folio':
      field(paper);
      label(62, 81, 530);
      cost(936 - 264, 81, 264);
      rect(62, 134, 876, 2, ink);
      name(62, 216, 876, lettering);
      photo(62, 304, 876, 576);
      facts(946);
      desc(1024);
      break;
    case 'sunrise':
      photo(-e, -e, bleed, 676 + e);
      rect(-e, 643, bleed, 107, ink);
      label(60, 697, 530, contrast);
      cost(681, 697, 259, contrast);
      name(61, 838, 875);
      line(details, 63, 920, 29, 874, onWhite);
      desc(1009);
      break;
    case 'evening':
      field(ink);
      name(500, 114, 886, contrast, true, 88);
      photo(-e, 222, bleed, 634);
      label(500, 919, 844, contrast, true);
      line([details, price].filter(Boolean).join('     /     '), 500, 1012, 33, 884, contrast, sans, true);
      rect(60, 1100, 880, 2, contrast);
      break;
    case 'frame':
      field(paper);
      rect(44, 43, 912, 710, ink);
      photo(59, 58, 882, 680);
      label(500, 815, 810, lettering, true);
      name(500, 895, 862, lettering, true);
      facts(986);
      cost(500, 1064, 570, lettering, true);
      break;
    case 'terrace':
      rect(-e, -e, 395 + e, 730 + e, ink);
      photo(395, -e, 605 + e, 730 + e);
      label(52, 244, 293, contrast);
      rect(52, 344, 76, 4, contrast);
      cost(52, 443, 286, contrast);
      name(61, 827, 877);
      line(details, 64, 913, 31, 876, onWhite, sans);
      desc(1000);
      break;
    case 'monochrome':
      field(ink);
      label(63, 88, 540, contrast);
      cost(684, 88, 254, contrast);
      photo(63, 175, 874, 643);
      name(63, 924, 874, contrast);
      line(details, 63, 1031, 32, 874, contrast, sans);
      break;
    case 'square':
      field(paper);
      label(500, 70, 850, lettering, true);
      photo(168, 145, 664, 664);
      name(500, 899, 850, lettering, true);
      facts(987);
      cost(500, 1065, 510, lettering, true);
      break;
    case 'margin':
      field(ink);
      photo(-e, -e, 843 + e, 839 + e);
      rect(76, 774, 924 + e, 298, paper);
      label(125, 834, 510);
      cost(661, 834, 275);
      name(125, 921, 801, lettering);
      line(details, 125, 1008, 29, 800, black, sans);
      break;
    case 'corner':
      photo(-e, -e, bleed, 872 + e);
      rect(-e, 668, 842 + e, 254, ink);
      label(63, 737, 727, contrast);
      name(63, 827, 727, contrast);
      line(details, 61, 1032, 31, 533, black, sans);
      cost(656, 1032, 280, onWhite);
      break;
    case 'ribbon':
      full();
      rect(-e, 416, bleed, 189, ink);
      label(56, 471, 480, contrast);
      cost(682, 471, 262, contrast);
      name(56, 551, 882, contrast);
      return;
    case 'border':
      field(paper);
      photo(40, 40, 920, 402);
      label(500, 496, 828, lettering, true);
      name(500, 575, 876, lettering, true, 67);
      return;
    case 'note':
      field(ink);
      photo(42, 42, 478, h - 84);
      label(568, 149, 373, contrast);
      name(568, 277, 373, contrast, false, 46);
      cost(568, 367, 376, contrast);
      line(credit, 568, 540, 24, 379, contrast);
      return;
    case 'dusk':
      photo(-e, -e, bleed, 492 + e);
      rect(-e, 492, bleed, h - 492 + e, ink);
      name(46, 581, 598, contrast, false, 56);
      label(690, 546, 269, contrast);
      cost(690, 608, 269, contrast);
      return;
    case 'reveal':
      field(paper);
      name(500, 85, 878, lettering, true, 68);
      photo(-e, 163, bleed, h - 163 + e);
      rect(45, 512, 422, 97, ink);
      label(256, 560, 366, contrast, true);
      return;
    case 'update':
      field(ink);
      photo(-e, -e, 578 + e, h + 2 * e);
      label(630, 180, 316, contrast);
      line(price, 630, 285, 65 * scale, 316, contrast, headline);
      rect(630, 366, 315, 3, contrast);
      name(630, 458, 319, contrast, false, 39);
      return;
    case 'opening':
      full();
      rect(189, 169, 622, 328, paper);
      label(500, 239, 532, lettering, true);
      name(500, 332, 529, lettering, true, 59);
      cost(500, 423, 503, lettering, true);
      return;
    case 'weekend':
      field(paper);
      photo(44, 44, 912, 373);
      name(47, 496, 905, black, false, 62);
      rect(47, 551, 906, 2, ink);
      label(47, 600, 590);
      cost(690, 600, 261);
      return;
    case 'invitation':
      field(ink);
      photo(476, 45, 479, h - 90);
      label(55, 169, 361, contrast);
      name(55, 289, 357, contrast, false, 51);
      cost(55, 382, 355, contrast);
      line(credit, 55, 515, 26, 358, contrast);
      return;
    case 'estate':
      full();
      rect(-e, -e, bleed, 124 + e, ink);
      label(51, 62, 532, contrast);
      cost(676, 62, 266, contrast);
      rect(-e, 520, bleed, h - 520 + e, ink);
      name(500, 595, 880, contrast, true, 67);
      return;
  }
  footer();
}

export type PressText = (
  value: string,
  x: number,
  y: number,
  max: number,
  size: number,
  color: string,
  face: 'heading' | 'label' | 'display' | 'italic' | 'bold' | 'body',
  align?: 'left' | 'center' | 'right',
  tracking?: number,
  wrap?: boolean,
) => void;
type PressPaint = Pick<Paint, 'rect' | 'edge' | 'h' | 'paragraph'> & {
  text: PressText;
  paragraphLines: (width: number, size: number) => string[];
  shade: (x: number, y: number, w: number, h: number, reverse?: boolean) => void;
  photo: (x: number, y: number, w: number, h: number, source?: 'hero' | 'second') => void;
  arch: Paint['photo'];
  logo?: Paint['photo'];
};

// All measurements are relative to trim width. Only photography and solid fills
// cross the trim edge. Keep type clear of both the trim guide and image crops.
export function composePress(art: Artwork, back: boolean, paint: PressPaint) {
  const { photo, rect, text, shade, arch, paragraph, paragraphLines, logo, edge: e, h } = paint;
  const { format, address, agent, firm, title, price, details, phone, website, ink, fontScale: k } = art;
  const paper = '#f8f5ec',
    white = '#ffffff',
    gilt = '#debd83',
    rule = '#c8c2b3';
  const onPaper = inkOnPaper(ink, paper),
    onInk = inkText(ink);
  const bleed = 1000 + 2 * e;
  const field = (color: string) => rect(-e, -e, bleed, h + 2 * e, color);
  const full = () => photo(-e, -e, bleed, h + 2 * e);
  const frame = (x: number, y: number, w: number, height: number, color: string) => {
    rect(x, y, w, 2, color);
    rect(x, y + height - 2, w, 2, color);
    rect(x, y, 2, height, color);
    rect(x + w - 2, y, 2, height, color);
  };
  const credit = [agent, firm].filter(Boolean).join('  ·  ');
  const contact = [phone, website].filter(Boolean).join('   /   ');
  const facts = [details, price].filter(Boolean).join('    ·    ');
  const listed = !!facts.trim();
  const copy = !!art.description.trim();
  const display = art.serif ? 'display' : 'label';
  const label = (y: number, color: string, x = 500, max = 870) =>
    text(title.toUpperCase(), x, y, max, 27, color, 'label', 'center', 5);
  const addressAt = (y: number, color: string, size = 66, max = 880) =>
    text(address, 500, y, max, size * k, color, 'heading', 'center', -1);
  const specs = (y: number, color: string) => text(facts, 500, y, 870, 34, color, 'body', 'center', 1);
  const smallTitle = (y: number, color: string) =>
    text(title.toUpperCase(), 58, y, 570, 26, color, 'label', 'left', 4);
  const amount = (y: number, color: string) => text(price, 942, y, 290, 41, color, 'display', 'right');
  // Preserve free-form copy. Only well-formed, slash-separated listing facts
  // become individual columns. Losing a unit or a qualifier changes its meaning.
  const highlights = (y: number) => {
    const unit = /^([\d,.]+)\s+(beds?|bedrooms?|baths?|bathrooms?|sq\.? ft\.?|sq m|acres?|garages?)$/i;
    const cells = details.split(/\s+\/\s+/).map((v) => v.trim().match(unit));
    if (cells.length < 2 || cells.length > 4 || cells.some((v) => !v)) {
      text(details, 58, y, price ? 566 : 884, 33, onPaper, 'body');
      amount(y, onPaper);
      return;
    }

    const width = (price ? 574 : 884) / cells.length;
    cells.forEach((v, i) => {
      if (!v) return;
      const x = 58 + width * i;
      if (i > 0) rect(x, y - 38, 2, 76, rule);
      text(v[1], x + width / 2, y - 15, width - 19, 43, onPaper, 'display', 'center');
      text(v[2].toUpperCase(), x + width / 2, y + 28, width - 19, 21, onPaper, 'label', 'center', 2);
    });
    if (price) {
      rect(632, y - 38, 2, 76, rule);
      text(price, 789, y, 282, 44, onPaper, 'display', 'center');
    }
  };
  const copyRows = copy ? Math.max(2, paragraphLines(884, 30).length) : 0;
  const copySpace = Math.min(6, copyRows) * 42;
  const describe = (y: number) => paragraph(58, y, 884, 6, 30);
  const footer = (color: string, lineColor: string, inset = 58) => {
    if (!credit && !contact && !logo) return;
    const y = h - 146;
    rect(inset, y, 1000 - inset * 2, 2, lineColor);
    const left = logo ? inset + 125 : inset;
    logo?.(inset, y + 15, 100, 70);
    const upper = agent || firm;
    text(upper, left, y + (agent && firm ? 35 : 51), 552 - left, 33, color, 'bold');
    if (agent && firm) text(firm.toUpperCase(), left, y + 74, 552 - left, 21, color, 'body', 'left', 2);
    text(
      phone || website,
      1000 - inset,
      y + (phone && website ? 35 : 51),
      428 - inset,
      30,
      color,
      'body',
      'right',
    );
    if (phone && website) text(website, 1000 - inset, y + 74, 428 - inset, 25, color, 'body', 'right');
  };
  field(paper);
  if (format === 'card') {
    if (back) {
      field(ink);
      frame(29, 29, 942, h - 58, onInk);
      logo?.(365, 64, 270, 137);
      const y = logo ? 281 : 233;
      text((firm || agent).toUpperCase(), 500, y, 828, 72 * k, onInk, 'heading', 'center', 4);
      if (website) {
        rect(447, y + 74, 106, 2, onInk);
        text(website, 500, y + 145, 764, 37, onInk, 'body', 'center', 1);
      }
    } else {
      photo(630, -e, 370 + e, h + 2 * e);
      rect(608, -e, 10, h + 2 * e, ink);
      text(firm.toUpperCase(), 63, 88, 487, 29, onPaper, 'label', 'left', 3);
      text(agent, 63, 224, 487, 67 * k, onPaper, 'heading', 'left', -1, true);
      rect(63, 330, 479, 2, ink);
      text(phone, 63, 397, 487, 42, onPaper, 'bold');
      text(website, 63, 471, 487, 34, onPaper, 'body');
    }
    return;
  }
  if (back) {
    if (format === 'brochure') {
      const depth = copy ? 665 : listed ? 820 : 902;
      photo(-e, -e, bleed, depth + e, 'second');
      rect(52, depth - 31, 896, 33, paper);
      addressAt(depth + 56, onPaper);
      if (listed) specs(depth + 145, onPaper);
      if (copy) {
        rect(58, depth + 208, 90, 3, ink);
        paragraph(58, depth + 268, 884, 5, 27);
      }
      footer(onPaper, ink);
    } else {
      // This area is also used for the back-side layers in placePrintLayer.
      photo(-e, -e, 386 + e, h + 2 * e, 'second');
      rect(386, -e, 9, h + 2 * e, ink);
      text(title.toUpperCase(), 441, copy || listed ? 75 : 125, 505, 25, onPaper, 'label', 'left', 3);
      text(
        address,
        441,
        copy || listed ? 171 : 264,
        505,
        copy || listed ? 52 * k : 71 * k,
        onPaper,
        'heading',
        'left',
        -0.5,
        true,
      );
      text(facts, 441, 270, 505, 25, onPaper, 'body');
      if (copy) paragraph(441, listed ? 330 : 273, 505, listed ? 5 : 6, 23);
      if (credit || contact) rect(441, 501, 505, 2, ink);
      text(credit, 441, 549, 505, 28, onPaper, 'bold');
      text(contact, 441, 598, 505, 26, onPaper, 'body');
    }
    return;
  }
  switch (format) {
    case 'sign':
      field(ink);
      frame(24, 24, 952, h - 48, onInk);
      text(title.toUpperCase(), 500, 157, 858, 130 * k, onInk, 'label', 'center', 2);
      rect(67, 262, 866, 3, onInk);
      addressAt(details ? 337 : 371, onInk, 62, 844);
      text(details, 500, 426, 837, 39, onInk, 'body', 'center', 1);
      text(phone || website, 500, 537, 843, 96, onInk, 'bold', 'center', 2);
      text(credit.toUpperCase(), 500, 645, 846, 28, onInk, 'body', 'center', 3);
      return;
    case 'sale':
      rect(-e, -e, bleed, 249 + e, ink);
      text(title.toUpperCase(), 500, 116, 884, 158 * k, onInk, 'label', 'center', 4);
      text(address, 55, details ? 329 : 374, 886, 63, onPaper, 'heading');
      text(details, 55, 415, 887, 38, onPaper, 'body');
      rect(55, 467, 890, 4, ink);
      text(phone || website, 55, 540, 888, 79, onPaper, 'bold');
      text(credit.toUpperCase(), 55, 628, 888, 30, onPaper, 'body', 'left', 2);
      return;
    case 'heritage': {
      const bottom = (listed ? 816 : 957) - copySpace;
      photo(-e, -e, bleed, bottom + e);
      shade(-e, -e, bleed, 425 + e, true);
      text(title, 500, 125, 865, 115, white, 'italic', 'center');
      rect(62, bottom - 40, 876, 42, paper);
      addressAt(bottom + 56, onPaper, 74);
      rect(58, bottom + 124, 884, 2, ink);
      if (listed) {
        highlights(bottom + 203);
      }
      if (copy) describe(bottom + (listed ? 302 : 194));
      footer(onPaper, ink);
      return;
    }
    case 'brochure':
      full();
      shade(-e, -e, bleed, 324 + e, true);
      shade(-e, h - 704, bleed, 704 + e);
      label(84, white);
      rect(451, 141, 98, 3, gilt);
      text(address, 500, listed ? 823 : 906, 884, 95 * k, white, 'heading', 'center', -1, true);
      specs(1047, white);
      footer(white, gilt);
      return;
    case 'modern': {
      field(ink);
      text(title.toUpperCase(), 53, 133, 890, 135, onInk, 'label', 'left', -3);
      const bottom = listed ? 863 : 960;
      photo(54, 258, 892, bottom - 258);
      text(address, 54, bottom + 92, 892, 68 * k, onInk, 'heading', 'left', -1);
      text(details, 54, 1065, price ? 580 : 892, 34, onInk, 'body');
      amount(1065, onInk);
      footer(onInk, onInk);
      return;
    }
    case 'editorial': {
      const end = (details ? 1099 : 1199) - copySpace;
      smallTitle(79, onPaper);
      amount(79, onPaper);
      rect(58, 139, 884, 3, ink);
      text(address, 58, 287, 884, 102 * k, onPaper, 'heading', 'left', -1, true);
      photo(58, 449, 884, end - 449);
      text(details, 58, end + 67, 884, 35, onPaper, 'bold');
      if (copy) describe(end + (details ? 152 : 70));
      footer(onPaper, ink);
      return;
    }
    case 'poster':
      full();
      shade(-e, -e, bleed, 618 + e, true);
      text(title.toUpperCase(), 500, 177, 870, 131, white, display, 'center', 3);
      rect(51, h - 495, 898, 446, paper);
      frame(66, h - 480, 868, 416, ink);
      addressAt(h - (listed ? 377 : 330), onPaper, 65, 788);
      text(facts, 500, h - 283, 795, 32, onPaper, 'body', 'center');
      rect(103, h - 218, 794, 2, rule);
      logo?.(104, h - 195, 99, 95);
      text(credit, logo ? 559 : 500, h - 166, logo ? 645 : 790, 34, onPaper, 'bold', 'center');
      text(contact, logo ? 559 : 500, h - 114, logo ? 645 : 790, 29, onPaper, 'body', 'center');
      return;
    case 'folio': {
      label(79, onPaper);
      rect(58, 137, 884, 2, ink);
      addressAt(222, onPaper, 74);
      const end = (listed ? 963 : 1068) - copySpace;
      photo(58, 308, 884, end - 308);
      if (listed) highlights(end + 77);
      if (copy) describe(end + (listed ? 160 : 70));
      footer(onPaper, ink);
      return;
    }
    case 'sunrise': {
      rect(-e, -e, bleed, 279 + e, ink);
      text(title, 500, 118, 875, 123, onInk, 'italic', 'center');
      const end = (listed ? 864 : 961) - copySpace;
      photo(59, 231, 882, end - 231);
      text(address, 58, end + 85, 884, 66 * k, onPaper, 'heading', 'left', -1);
      if (listed) {
        text(details, 58, end + 167, price ? 565 : 884, 32, onPaper, 'body');
        amount(end + 167, onPaper);
      }
      if (copy) describe(end + (listed ? 242 : 174));
      footer(onPaper, ink);
      return;
    }
    case 'evening':
      full();
      shade(-e, 439, bleed, h - 439 + e);
      label(764, white);
      rect(432, 810, 136, 2, gilt);
      addressAt(listed ? 911 : 950, white, 74);
      specs(1020, white);
      footer(white, gilt);
      return;
    case 'frame':
      field(ink);
      arch(134, 62, 732, 743);
      label(883, onInk);
      addressAt(976, onInk, 68);
      specs(1070, onInk);
      footer(onInk, onInk);
      return;
    case 'terrace': {
      const end = (listed ? 783 : 884) - copySpace;
      photo(-e, -e, bleed, end + e);
      rect(-e, end - 69, 800 + e, 137, ink);
      text(title.toUpperCase(), 55, end, 691, 63, onInk, 'label', 'left', 1);
      text(address, 56, end + 158, 888, 65 * k, onPaper, 'heading', 'left', -1);
      text(details, 58, end + 245, price ? 570 : 884, 33, onPaper, 'body');
      amount(end + 245, onPaper);
      if (copy) describe(end + (listed ? 319 : 247));
      footer(onPaper, ink);
      return;
    }
    case 'monochrome':
      field(ink);
      smallTitle(89, onInk);
      amount(89, onInk);
      text(address, 54, 292, 892, 108 * k, onInk, 'heading', 'left', -4, true);
      photo(-e, 468, bleed, details ? 525 : 626);
      text(details, 54, 1070, 892, 35, onInk, 'body', 'left', 1);
      footer(onInk, onInk);
      return;
    case 'square':
      text(title, 500, 128, 880, 121, onPaper, 'italic', 'center');
      photo(156, 257, 688, 688);
      addressAt(listed ? 1009 : 1043, onPaper, 62);
      specs(1093, onPaper);
      footer(onPaper, ink);
      return;
    case 'margin':
      field(ink);
      photo(-e, -e, 906 + e, 930 + e);
      rect(85, listed ? 732 : 822, 915 + e, listed ? 355 : 265, paper);
      text(title.toUpperCase(), 136, listed ? 801 : 897, 499, 26, onPaper, 'label', 'left', 4);
      amount(801, onPaper);
      text(address, 136, listed ? 909 : 993, 806, 66 * k, onPaper, 'heading', 'left', -1);
      text(details, 136, 1015, 805, 34, onPaper, 'body');
      footer(onInk, onInk);
      return;
    case 'corner':
      full();
      rect(-e, 681, 939 + e, h - 681 + e, ink);
      text(title.toUpperCase(), 56, 766, 800, 29, onInk, 'label', 'left', 4);
      text(address, 56, 920, 816, 82 * k, onInk, 'heading', 'left', -2, true);
      text(facts, 56, 1088, 810, 33, onInk, 'body');
      footer(onInk, onInk, 103);
      return;
  }

  // Postcards are paired with the same editable reverse. Use the front for
  // the invitation and reserve the reverse for a full description and contact.
  switch (format) {
    case 'postcard':
      full();
      shade(-e, 128, bleed, h - 128 + e);
      text(title, 57, price ? 391 : 464, 883, 82, white, 'italic');
      text(address, 58, price ? 489 : 573, 884, 62 * k, white, 'heading', 'left', -1);
      text(price, 58, 582, 861, 40, white, 'body', 'left', 1);
      return;
    case 'signature':
      field(ink);
      arch(552, 50, 395, h - 100);
      text(title, 63, 141, 435, 84, onInk, 'italic');
      rect(65, 229, 90, 2, onInk);
      text(address, 63, 337, 439, 52 * k, onInk, 'heading', 'left', -0.5, true);
      text(price, 64, 463, 429, 40, onInk, 'display');
      text(agent.toUpperCase(), 64, 569, 421, 25, onInk, 'body', 'left', 3);
      return;
    case 'ribbon':
      full();
      rect(-e, 403, bleed, 204, ink);
      if (price) {
        smallTitle(458, onInk);
        amount(458, onInk);
      } else label(457, onInk);
      addressAt(535, onInk, 61);
      return;
    case 'border':
      frame(22, 22, 956, h - 44, ink);
      photo(42, 42, 916, 335);
      text(title, 500, 457, 831, 78, onPaper, 'italic', 'center');
      addressAt(561, onPaper, 58, 838);
      return;
    case 'note':
      field(ink);
      photo(424, -e, 576 + e, h + 2 * e);
      text(title.toUpperCase(), 49, 121, 326, 42, onInk, 'label', 'left', 2);
      rect(49, 195, 317, 2, onInk);
      text(address, 49, 312, 322, 46 * k, onInk, 'heading', 'left', -1, true);
      text(price, 49, 427, 315, 41, onInk, 'body');
      text(credit, 49, 574, 320, 23, onInk, 'body');
      return;
    case 'dusk':
      full();
      shade(-e, -e, bleed, 350 + e, true);
      text(title.toUpperCase(), 500, 100, 880, 63, white, 'display', 'center', 5);
      rect(-e, 499, bleed, h - 499 + e, ink);
      addressAt(582, onInk, 59);
      return;
    case 'reveal':
      field(ink);
      text(title.toUpperCase(), 500, 123, 871, 106, onInk, 'label', 'center', 1);
      photo(52, 210, 896, 282);
      addressAt(575, onInk, 55);
      return;
    case 'update':
      photo(-e, -e, bleed, 433 + e);
      rect(-e, 397, bleed, h - 397 + e, ink);
      if (price) {
        text(title.toUpperCase(), 51, 474, 441, 29, onInk, 'label', 'left', 3);
        text(price, 947, 472, 426, 76, onInk, 'bold', 'right', -1);
      } else label(470, onInk);
      text(address, 52, 577, 895, 55 * k, onInk, 'heading', 'left', -1);
      return;
    case 'opening':
      full();
      rect(88, 287, 824, 322, paper);
      frame(102, 301, 796, 294, ink);
      text(title, 500, price ? 372 : 394, 708, 68, onPaper, 'italic', 'center');
      addressAt(price ? 458 : 506, onPaper, 51, 709);
      text(price, 500, 537, 708, 34, onPaper, 'body', 'center', 1);
      return;
    case 'weekend':
      smallTitle(83, onPaper);
      amount(83, onPaper);
      photo(-e, 153, bleed, 340);
      text(address, 54, 575, 891, 66 * k, onPaper, 'heading', 'left', -2);
      return;
    case 'invitation':
      full();
      rect(46, 47, 441, h - 94, paper);
      text(title.toUpperCase(), 266, 155, 360, 26, onPaper, 'label', 'center', 3);
      rect(208, 219, 116, 2, ink);
      text(address, 266, 328, 353, 49 * k, onPaper, 'heading', 'center', -1, true);
      text(price, 266, 448, 345, 37, onPaper, 'italic', 'center');
      text(credit, 266, 535, 352, 24, onPaper, 'body', 'center');
      return;
    case 'estate':
      full();
      shade(-e, -e, bleed, h + e, true);
      frame(27, 27, 946, h - 54, white);
      label(106, white);
      addressAt(208, white, 65, 812);
      text(price, 500, 299, 803, 37, white, 'display', 'center', 1);
      return;
  }
}
