import type { TextLine } from './layout';
export const faces = { serif: 'PubMarcellus, Georgia, serif', sans: 'PubJost, Arial, sans-serif' };
export const face = (l: TextLine) =>
  l.serif ? faces.serif : l.bold ? 'PubJostSemi, Arial, sans-serif' : faces.sans;
let measure: CanvasRenderingContext2D | null;
export function widthOf(text: string, size: number, serif: boolean, bold = false, italic = false) {
  if (typeof document === 'undefined' || typeof CanvasRenderingContext2D === 'undefined')
    return text.length * size * 0.52;
  measure ??= document.createElement('canvas').getContext('2d');
  if (!measure) return text.length * size * 0.52;
  measure.font =
    (italic ? 'italic ' : '') +
    size +
    'px ' +
    (serif ? faces.serif : bold ? 'PubJostSemi, Arial, sans-serif' : faces.sans);
  return measure.measureText(text).width;
}

export const publicationFonts = ['18px PubMarcellus', '16px PubJost', '18px PubJostSemi'];
export const textAnchorX = (l: TextLine) =>
  l.x + l.width * (l.align === 'center' ? 0.5 : l.align === 'right' ? 1 : 0);
