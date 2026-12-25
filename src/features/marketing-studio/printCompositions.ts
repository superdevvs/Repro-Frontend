import { inkOnPaper, type Artwork } from './printModel';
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
