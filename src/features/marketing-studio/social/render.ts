import { isVideoDesign, totalDuration, type SocialDesign, type RenderOptions } from './editorModel';
import { drawScene, SceneSources } from './renderScene';
import { mixAudio } from './reelAudio';

export function sceneAt(design: SocialDesign, time: number) {
  let start = 0;
  for (const [index, scene] of design.scenes.entries()) {
    if (start + scene.duration > time || index === design.scenes.length - 1) {
      return { index, elapsed: Math.min(scene.duration, Math.max(0, time - start)) };
    }
    start += scene.duration;
  }
  throw Error('Add a scene first.');
}

function stamp(sec: number) {
  const ms = Math.round(sec * 1000);
  return (
    [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':') +
    ',' +
    String(ms % 1000).padStart(3, '0')
  );
}

export function captions(design: SocialDesign) {
  let start = 0;
  const cues: string[] = [];
  for (const scene of design.scenes) {
    const end = start + scene.duration;
    if (scene.caption.trim()) {
      cues.push(
        [
          cues.length + 1,
          stamp(start) + ' --> ' + stamp(end),
          scene.caption.trim().replace(/\n+/g, '\n'),
        ].join('\n'),
      );
    }
    start = end;
  }
  return cues.join('\n\n') + '\n';
}

export async function renderBlob(design: SocialDesign, options: RenderOptions = {}): Promise<Blob> {
  const {
    index = design.cover,
    signal,
    type = isVideoDesign(design) ? 'video/mp4' : 'image/jpeg',
    onProgress,
  } = options;
  signal?.throwIfAborted();
  if (
    !design.scenes[index] ||
    ![design.width, design.height].every((n) => Number.isInteger(n) && n > 0 && n <= 4096)
  ) {
    throw Error('Check your scene and canvas dimensions before export.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = design.width;
  canvas.height = design.height;
  const sources = new SceneSources();
  onProgress?.(0);
  try {
    if (type !== 'video/mp4') {
      await drawScene(canvas, sources, design, index, 0, signal);
      const file = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(Error('Image export failed. Please try again.'))),
          type,
          0.96,
        ),
      );
      signal?.throwIfAborted();
      onProgress?.(1);
      return file;
    }
    const duration = totalDuration(design);
    if (
      !Number.isFinite(duration) ||
      !duration ||
      duration > 180 ||
      design.scenes.some((s) => s.duration <= 0)
    ) {
      throw Error('Adjust the scenes to a total length of up to 180 seconds.');
    }
    const [{ encodeReel }, audio] = await Promise.all([import('./reelEncode'), mixAudio(design, signal)]);
    const frame = (time: number) => {
      const { index, elapsed } = sceneAt(design, time);
      return drawScene(canvas, sources, design, index, elapsed, signal, true);
    };
    const file = await encodeReel({ ...options, canvas, duration, frame, audio });
    signal?.throwIfAborted();
    const header = await file.slice(4, 8).text();
    if (header !== 'ftyp') throw Error('MP4 export could not be verified. Please try again.');
    onProgress?.(1);
    return file;
  } finally {
    sources.close();
    canvas.width = canvas.height = 0;
  }
}
