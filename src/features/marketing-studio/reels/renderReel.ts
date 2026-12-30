import { createMotion } from './motion';
import { mix } from './sound';
import { duration, type Recipe } from './reelModel';

export async function exportReel(
  recipe: Recipe,
  urls: Record<string, string>,
  signal: AbortSignal,
  progress: (n: number) => void,
  cover?: number,
  bitrate = 8_000_000,
) {
  const canvas = document.createElement('canvas');
  const stage = createMotion(canvas, urls, 2);
  const sample = recipe.shots.every((s) => !s.source);
  const frame = async (t: number) => {
    signal.throwIfAborted();
    if (!(await stage.ready(recipe, t)))
      throw Error('A video could not be decoded. Check your footage and retry.');
    stage.draw(recipe, t, false);
    if (sample) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(0,0,0,.7)';
      ctx.fillRect(170, 863, 200, 42);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'white';
      ctx.font = '600 18px Arial';
      ctx.fillText('SAMPLE VIDEO', 270, 890);
    }
  };
  try {
    if (!sample && recipe.shots.some((s) => !s.source))
      throw Error('Replace the remaining sample videos before exporting.');
    if (cover != null) {
      await frame(cover);
      return await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (file) => (file ? resolve(file) : reject(Error('Could not export the cover.'))),
          'image/jpeg',
          0.98,
        ),
      );
    }
    const [{ encodeReel }, audio] = await Promise.all([import('../social/reelEncode'), mix(recipe, urls)]);
    const file = await encodeReel({
      canvas,
      frame,
      audio,
      signal,
      onProgress: progress,
      duration: duration(recipe),
      bitrate,
    });
    if ((await file.slice(4, 8).text()) !== 'ftyp') throw Error('The MP4 could not be verified.');
    return file;
  } finally {
    stage.dispose();
    canvas.width = canvas.height = 0;
  }
}
