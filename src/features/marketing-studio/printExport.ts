import { loadLayerFonts } from './layers';
import { tagPrintPng } from './printPng';
import { formats, paper, type Artwork } from './printModel';
import { drawPage, getPhotos } from './printRender';

export async function exportArtwork(
  scope: string,
  art: Artwork,
  name: string,
  kind: 'png' | 'pdf',
  back: boolean,
) {
  const sheet = paper(art);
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
    const format = [sheet.w, sheet.h];
    const orientation = landscape ? 'landscape' : 'portrait';
    const pdf = new jsPDF({ orientation, format, unit: 'in', compress: true });
    for (let i = 0; i < formats[art.format].sides; i++) {
      render(i === 1);
      if (i) pdf.addPage(format, orientation);
      const image = canvas.toDataURL('image/jpeg', 0.97);
      if (!image.startsWith('data:image/jpeg')) throw new Error('This page is too large for the browser.');
      pdf.addImage(image, 'JPEG', 0, 0, sheet.w, sheet.h);
    }
    await pdf.save(filename + '.pdf', { returnPromise: true });
  } finally {
    canvas.width = canvas.height = 0;
  }
}
