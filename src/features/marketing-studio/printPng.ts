// Canvas encoders can omit resolution or set a screen density. Keep the image
// stream intact and write one pHYs chunk before the first IDAT. The two values
// are round(300 / 0.0254) pixels per metre, followed by unit 1 and a CRC32.
const printDensity = new Uint8Array([
  0, 0, 0, 9, 112, 72, 89, 115, 0, 0, 46, 35, 0, 0, 46, 35, 1, 120, 165, 63, 118,
]);

export async function tagPrintPng(png: Blob) {
  let offset = 8;
  while (offset + 12 <= png.size) {
    const header = new DataView(await png.slice(offset, offset + 8).arrayBuffer());
    const next = offset + 12 + header.getUint32(0);
    const type = header.getUint32(4);
    if (next > png.size) break;
    const existing = type === 0x70485973; // pHYs
    if (existing || type === 0x49444154) { // IDAT
      return new Blob([png.slice(0, offset), printDensity, png.slice(existing ? next : offset)], {
        type: 'image/png',
      });
    }
    offset = next;
  }
  throw new Error('The browser returned an incomplete PNG. Please retry the export.');
}
