import type { Library } from './printModel';
import { blankBrand } from './printModel';
import { mergePrintChanges } from './printSync';

// Asset bytes stay in IndexedDB. Version snapshots contain scoped references only.
type StoredImage = { bytes: ArrayBuffer; name: string; type: string; lastModified: number };
type Entry = Blob | StoredImage | Library | string;
function access(scope: string, key: string, value?: Entry, base?: Library): Promise<Entry | undefined> {
  return new Promise((resolve, reject) => {
    const connection = indexedDB.open('repro-print', 1);
    connection.onupgradeneeded = () => connection.result.createObjectStore('library');
    connection.onerror = () => reject(connection.error);
    connection.onblocked = () => reject(new Error('Close other tabs to upgrade storage.'));
    connection.onsuccess = () => {
      const db = connection.result;
      const tx = db.transaction('library', value === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('library');
      const address = [scope, key];
      let request: IDBRequest;
      try {
        request = value === undefined || base ? store.get(address) : store.put(value, address);
      } catch (error) {
        // A clone failure can be synchronous, before the transaction has any requests.
        db.close();
        reject(error);
        return;
      }
      if (base) {
        // The read and write must share a transaction. Separate requests let
        // two tabs both observe the old revision before either one commits.
        request.onsuccess = () => {
          try {
            const current = request.result ?? { brand: { ...blankBrand }, projects: [] };
            store.put(mergePrintChanges(base, value as Library, current), address);
          } catch (error) {
            reject(error);
            tx.abort();
          }
        };
      }
      tx.oncomplete = () => {
        db.close();
        resolve(value === undefined ? request.result : undefined);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export async function loadLibrary(scope: string): Promise<Library> {
  return ((await access(scope, 'data')) as Library) ?? { brand: { ...blankBrand }, projects: [] };
}
export const saveLibrary = (scope: string, library: Library, base: Library) =>
  access(scope, 'data', library, base);
async function localImage(scope: string, id: string) {
  const value = await access(scope, id);
  if (value && typeof value === 'object' && !(value instanceof Blob) && 'bytes' in value) {
    return new File([value.bytes], value.name, { type: value.type, lastModified: value.lastModified });
  }
  return value;
}

export async function readImage(scope: string, id: string): Promise<HTMLImageElement> {
  const image = new Image();
  if (id.startsWith('/studio-assets/') && !id.includes('..')) image.src = id;
  else {
    const data = id.startsWith('asset:')
      ? await (await import('./social/studioApi')).studio.asset(id.slice(6))
      : await localImage(scope, id);
    if (!(data instanceof Blob)) throw new Error('Missing local photo. Choose a replacement to continue.');
    image.src = URL.createObjectURL(data);
  }
  try {
    await image.decode();
    return image;
  } finally {
    if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
  }
}
export async function importImage(scope: string, file: File) {
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    !file.size ||
    file.size > 25 * 1024 * 1024
  )
    throw new Error('Choose a JPEG, PNG or WebP up to 25 MB.');
  try {
    const sample = await createImageBitmap(file);
    sample.close();
  } catch {
    throw new Error('Could not read this image. Try a different JPEG, PNG or WebP.');
  }
  const id = crypto.randomUUID();
  try {
    await access(scope, id, file);
  } catch (error) {
    // Some WebKit sessions allow structured data but reject File/Blob transactions.
    if (!(error instanceof DOMException) || !['UnknownError', 'DataCloneError'].includes(error.name)) {
      throw error;
    }
    const { name, type, lastModified } = file;
    await access(scope, id, { bytes: await file.arrayBuffer(), name, type, lastModified });
  }
  return id;
}

export async function sharePrintAssets(
  scope: string,
  art: Library['projects'][number]['art'],
  check: () => AbortSignal,
) {
  const { studio } = await import('./social/studioApi');
  const result = { ...art };
  for (const key of ['hero', 'second', 'logo'] as const) {
    const id = art[key];
    if (!id || id.startsWith('asset:') || id.startsWith('/studio-assets/')) continue;
    // Reuse immutable media when a confirmation is canceled or a save response is lost.
    const stored = await access(scope, 'uploaded:' + id);
    if (typeof stored === 'string') {
      result[key] = stored;
      continue;
    }
    const file = await localImage(scope, id);
    if (!(file instanceof Blob)) throw Error('Replace the missing photo before saving.');
    const asset = await studio.upload(
      file instanceof File ? file : new File([file], key, { type: file.type }),
      check(),
    );
    result[key] = 'asset:' + asset.id;
    await access(scope, 'uploaded:' + id, result[key]);
  }
  return result;
}
