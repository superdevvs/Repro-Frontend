import type { StudioCatalog } from '@/types/listingStudioClient';

type Dimensions = { width?: number | null; height?: number | null };

export async function prepareStudioPhoto(blob: Blob, name: string, dimensions: Dimensions, limits: StudioCatalog['uploadConstraints'], signal: AbortSignal) {
  if (!(blob instanceof Blob) || !blob.size) throw new Error('The original photo could not be opened.');
  const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  let mime: string;
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) mime = 'image/jpeg';
  else if (bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71) mime = 'image/png';
  else if (String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8)) === 'WEBP') mime = 'image/webp';
  else throw new Error('This image format is unavailable for Studio orders.');
  if (!limits.mimeTypes.includes(mime)) throw new Error('This image format is unavailable for Studio orders.');
  let image = blob;
  let size: string | undefined;
  let pixels = (dimensions.width || 0) * (dimensions.height || 0);
  if (blob.size > limits.maxFileBytes || pixels > limits.maxPixels || !pixels) {
    signal.throwIfAborted();
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    try {
      pixels = bitmap.width * bitmap.height;
      if (blob.size > limits.maxFileBytes || pixels > limits.maxPixels) {
        if (!limits.mimeTypes.includes('image/jpeg')) throw new Error('This photo exceeds the Studio upload limit.');
        const context = canvas.getContext('2d');
        if (!context) throw new Error('This photo could not be resized for Studio.');
        let scale = Math.min(1, Math.sqrt(limits.maxPixels / pixels));
        do {
          signal.throwIfAborted();
          canvas.width = Math.max(1, Math.floor(bitmap.width * scale));
          canvas.height = Math.max(1, Math.floor(bitmap.height * scale));
          context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          image = await new Promise<Blob>((resolve, reject) => canvas.toBlob(result =>
            result ? resolve(result) : reject(new Error('This photo could not be resized for Studio.')), 'image/jpeg', .9));
          scale *= .8;
        } while (image.size > limits.maxFileBytes && (canvas.width > 1 || canvas.height > 1));
        if (image.size > limits.maxFileBytes) throw new Error('This photo exceeds the Studio upload limit.');
        mime = 'image/jpeg'; size = canvas.width + ' × ' + canvas.height;
      }
    } finally { bitmap.close(); canvas.width = canvas.height = 0; }
  }
  signal.throwIfAborted();
  return { file: new File([image], name.replace(/\.[^.]+$/, '') + '.' + (mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1]), { type: mime }), size };
}
