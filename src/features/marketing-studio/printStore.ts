import type { Library } from './printModel';
import { blankBrand } from './printModel';

// Assets stay in IndexedDB as Blobs. Version snapshots contain scoped references only.
type Entry = Blob | Library;
function access(scope: string, key: string, value?: Entry): Promise<Entry | undefined> {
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
      const request = value === undefined ? store.get(address) : store.put(value, address);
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
export const saveLibrary = (scope: string, library: Library) => access(scope, 'data', library);
export async function readImage(scope: string, id: string): Promise<HTMLImageElement> {
  const image = new Image();
  if (id.startsWith('/studio-assets/') && !id.includes('..')) image.src = id;
  else {
    const data = await access(scope, id);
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
  const sample = await createImageBitmap(file);
  sample.close();
  const id = crypto.randomUUID();
  await access(scope, id, file);
  return id;
}
