import { describe, expect, it } from 'vitest';
import { collections, editionFromCollection, samplePhoto } from './collections';
import { inspectPages, pagesFor, spreadFor } from './layout';
import { placePhotos } from './placePhotos';
import { initialDocument, isPublication, photo } from './publication';

const photos = Array.from({ length: 20 }, (_, n) => ({
  id: 'asset' + n,
  name: 'Image ' + n,
  mime: 'image/jpeg',
  listingId: '5',
  address: '205 Old Maple Grove Lane',
  city: 'Bethesda',
  state: 'MD',
  zip: '20814',
  thumbnail: '',
  url: '',
}));

describe('Editorial slide designs', () => {
  it.each(collections)('keeps $title editable with one, two and three shots and a custom title', ({ id }) => {
    const d = placePhotos(
      editionFromCollection('presentation', true, 'Reed Agency · 202 555 0148', id),
      photos,
    );
    d.sections[0].title = 'West of the park';
    d.brand = 'Reed & Co.';
    expect(isPublication(JSON.parse(JSON.stringify(d)))).toBe(true);
    expect(d.designId).toBe(id);
    for (const count of [1, 2, 3]) {
      for (const s of d.sections) {
        s.caption = 'Book your tour';
        s.notes = 'Private notes stay private';
        s.photos = photos.slice(0, count).map((v) => photo(v.id));
      }
      const pages = pagesFor(d);
      expect(inspectPages(d, pages, {}, false).filter((v) => v.blocking)).toEqual([]);
      expect(pages).toEqual(pagesFor({ ...d, motion: false }));
      expect(JSON.stringify(pages)).not.toContain('Private notes');
      pages.forEach(([leaf], i) => {
        expect(leaf).toEqual(spreadFor(d, i)[0]);
        const copy = leaf.layers
          .filter((l) => l.kind === 'text')
          .map((t) => t.value)
          .join(' ')
          .toLowerCase();
        expect(copy).toContain('reed & co.');
        expect(copy).toContain('book your tour');
        expect(copy).toContain(d.contact.toLowerCase());
        expect(copy).toContain(d.sections[i].title.toLowerCase());
        if (i === 0) expect(copy).toContain('205 old maple grove lane');
        expect(leaf.layers.filter((l) => l.kind === 'image').map((l) => l.slot)).toEqual(
          Array.from({ length: count }, (_, j) => j),
        );
        expect(
          leaf.layers.every(
            (l) =>
              l.x >= 0 &&
              l.y >= 0 &&
              l.width > 0 &&
              l.height > 0 &&
              l.x + l.width <= 960.001 &&
              l.y + l.height <= 540.001,
          ),
        ).toBe(true);
      });
    }
  });

  it('preserves a distinct cover composition for each design independent of colors and copy', () => {
    const geometries = collections.map(({ id }) => {
      const d = editionFromCollection('presentation', false, '', id);
      d.sections[0].photos = [photo('lead')];
      const p = spreadFor(d, 0)[0].layers.find((l) => l.kind === 'image')!;
      return [p.x, p.y, p.width, p.height, p.mask?.shape, p.shade].join('/');
    });
    expect(new Set(geometries).size).toBe(collections.length);
  });
  it('fills primary photos before extra panels and does not inject sample assets into exported work', () => {
    const d = editionFromCollection('presentation', false, '', 'return');
    const n = d.sections.length;
    const exact = placePhotos(d, photos.slice(0, n));
    expect(exact.sections.every((s) => s.photos.length === 1)).toBe(true);
    const filled = placePhotos(d, photos);
    expect(filled.sections[0].photos.map((p) => p.assetId)).toEqual([
      'asset0',
      'asset' + n,
      'asset' + (n + 1),
    ]);
    expect(filled.sections.filter((s) => s.layout === 'gallery').every((s) => s.photos.length === 3)).toBe(
      true,
    );
    expect(JSON.stringify(filled)).not.toContain('studio-assets');
    expect(placePhotos(exact, photos.slice(n))).toBe(exact);
    expect(d.sections.every((s) => !s.photos.length)).toBe(true);
    const locked = d.sections[0];
    locked.locked = true;
    expect(placePhotos(d, photos).sections[0]).toBe(locked);
  });
  it('warns before overflowing and removes a missing-photo frame after replacement', () => {
    const d = editionFromCollection('presentation', false, '', 'table');
    const first = spreadFor(d, 0)[0];
    expect(first.placeholder).toBeDefined();
    d.sections[0].photos = [photo('lead')];
    d.sections[0].title = 'x'.repeat(180);
    const pages = pagesFor(d);
    expect(pages[0][0].placeholder).toBeUndefined();
    expect(inspectPages(d, pages, {}, false)).toContainEqual(
      expect.objectContaining({ blocking: true, index: 0, reason: expect.stringContaining('title') }),
    );
  });
  it('keeps saved and unrecognized layouts independent of editable title', () => {
    const old = initialDocument('presentation');
    old.title = 'The residence';
    old.sections[0].title = old.title;
    expect(pagesFor(old)).toEqual(pagesFor({ ...old, designId: 'unsupported' }));
    expect(isPublication({ ...old, designId: 2 })).toBe(false);
    const spec = collections.find((c) => c.id === 'residence')!;
    const book = editionFromCollection('book', false, '', spec.id);
    expect(samplePhoto(spec, book.sections.length - 1, true)).toBe('hero-after');
    expect(samplePhoto(spec, book.sections.length - 2, true)).not.toBe('hero-after');
  });
});
