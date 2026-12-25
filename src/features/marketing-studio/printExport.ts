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
  try {
    if (kind === 'png') {
      render(back);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('This page is too large for the browser.'))),
          'image/png',
        ),
      );
      const url = URL.createObjectURL(await tagPrintPng(blob));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename + (back ? ' - back' : ' - front') + '.png';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return;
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
      const image = canvas.toDataURL('image/jpeg', 0.97);
      if (!image.startsWith('data:image/jpeg')) throw new Error('This page is too large for the browser.');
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
    await pdf.save(filename + '.pdf', { returnPromise: true });
  } finally {
    canvas.width = canvas.height = 0;
  }
}
