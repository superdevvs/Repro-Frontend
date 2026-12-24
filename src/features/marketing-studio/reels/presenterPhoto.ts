import type { Casting } from './PresenterControls';
import { studio } from '../social/studioApi';
export async function checkPortrait(file: File) {
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 10 * 1024 * 1024 ||
    !file.size
  )
    throw Error('Use a JPG, PNG or WebP portrait up to 10 MB.');
  const image = await createImageBitmap(file).catch(() => {
    throw Error('That photo cannot be opened. Choose another portrait.');
  });
  try {
    if (Math.min(image.width, image.height) < 256 || image.width * image.height > 24000000)
      throw Error('Select a clear photo at least 256 px on each side, up to 24 megapixels.');
  } finally {
    image.close();
  }
}
export async function resolveHost(cast: Casting, signal: AbortSignal) {
  const { file, host } = cast;
  if (host?.mode !== 'portrait') return host;
  if (!file || !host.consent) throw Error('Add a portrait and confirm permission to use it.');
  if (host.assetId) return host;
  await checkPortrait(file);
  signal.throwIfAborted();
  const asset = await studio.upload(file, signal);
  signal.throwIfAborted();
  return { ...host, assetId: asset.id };
}
