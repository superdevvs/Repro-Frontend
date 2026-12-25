import { loadLayerFonts } from './layers';
import { tagPrintPng } from './printPng';
import { formats, paper, type Artwork } from './printModel';
import { drawPage, getPhotos, loadPrintFonts } from './printRender';

export async function exportArtwork(
  scope: string,
  art: Artwork,
  name: string,
  kind: 'png' | 'pdf',
  back: boolean,
  marks = false,
) {
  const sheet = paper(art);
  await loadPrintFonts(art);
  if (kind === 'pdf' || !back) await loadLayerFonts(art.layers);
  if (kind === 'pdf' ? formats[art.format].sides === 2 : back) await loadLayerFonts(art.reverseLayers);
  const images = await getPhotos(scope, art, kind === 'pdf' ? 'both' : back ? 'back' : 'front');
  const canvas = document.createElement('canvas');
  const filename =
    name
      .trim()
      .replace(/[^\p{L}\p{N} _-]/gu, '')
      .slice(0, 90) || 'Print Studio';
  const render = (side: boolean) => {
    const result = drawPage(canvas, art, images, side, 300);
    if (result.warnings.length) throw new Error(result.warnings[0]);
  };
  const encode = (type: 'image/jpeg' | 'image/png') =>
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob?.type === type && blob.size) resolve(blob);
          else reject(new Error('This page is too large for the browser.'));
        },
        type,
        0.97,
      );
    });
  try {
    if (kind === 'png') {
      render(back);
      const png = await tagPrintPng(await encode('image/png'));
      return new File([png], filename + (back ? ' - back' : ' - front') + '.png', { type: png.type });
    }
    const { jsPDF } = await import('jspdf');
    const landscape = sheet.w > sheet.h;
    const margin = marks ? 0.2 : 0;
    const format = [sheet.w + 2 * margin, sheet.h + 2 * margin];
    const orientation = landscape ? 'landscape' : 'portrait';
    const pdf = new jsPDF({ orientation, format, unit: 'in', compress: true });
    for (let i = 0; i < formats[art.format].sides; i++) {
      render(i === 1);
      if (i) pdf.addPage(format, orientation);
      // Let the browser encode asynchronously and avoid a second, base64 copy of the sheet.
      const jpeg = await encode('image/jpeg');
      const image = new Uint8Array(await jpeg.arrayBuffer());
      pdf.addImage(image, 'JPEG', margin, margin, sheet.w, sheet.h);
      if (marks) {
        // Trim marks align with the finished sheet and stay entirely outside the bleed.
        pdf.setLineWidth(0.25 / 72);
        for (const x of [margin + sheet.edge, margin + sheet.w - sheet.edge]) {
          pdf.line(x, 0, x, margin - 0.04);
          pdf.line(x, format[1] - margin + 0.04, x, format[1]);
        }
        for (const y of [margin + sheet.edge, margin + sheet.h - sheet.edge]) {
          pdf.line(0, y, margin - 0.04, y);
          pdf.line(format[0] - margin + 0.04, y, format[0], y);
        }
      }
    }
    return new File([pdf.output('blob')], filename + '.pdf', { type: 'application/pdf' });
  } finally {
    canvas.width = canvas.height = 0;
  }
}
