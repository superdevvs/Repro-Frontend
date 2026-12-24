import { describe, it, expect } from 'vitest';
import { editionFromCollection, collections } from './collections';
import { pagesFor, inspectPages } from './layout';
import { bindingIssues, isPublication } from './publication';
import { placePhotos } from './placePhotos';

const images = Array.from({ length: 14 }, (_, i) => ({
  id: 'i' + i,
  name: 'Photo ' + i,
  mime: 'image/jpeg',
  listingId: 'L1',
  address: 'Park Lane',
  url: '',
  thumbnail: '',
}));
describe('Print Studio publication collections', () => {
  it.each(collections)(
    'opens $title with editable text, valid binding and print-ready layout geometry',
    (spec) => {
      for (const edition of ['book', 'presentation'] as const) {
        const draft = editionFromCollection(edition, edition === 'presentation', 'Alex Morgan', spec.id);
        const doc = placePhotos(draft, images);
        expect(draft.sections[0].photos).toEqual([]);
        expect(doc.sections.every((s) => s.photos[0] && s.title)).toBe(true);
        expect(isPublication(doc)).toBe(true);
        if (edition === 'book') expect(bindingIssues(doc)).toEqual([]);
        const spreads = pagesFor(doc);
        expect(inspectPages(doc, spreads, {}, edition === 'book').filter((i) => i.blocking)).toEqual([]);
        for (const leaf of spreads.flat()) {
          expect(leaf.layers.length).toBeGreaterThan(0);
          for (const layer of leaf.layers) {
            expect(layer.x + layer.width).toBeLessThanOrEqual(leaf.width + 0.01);
            expect(layer.y + layer.height).toBeLessThanOrEqual(leaf.height + 0.01);
          }
        }
      }
    },
  );
  it('keeps locked sections, assigned crops and property boundaries when filling a design', () => {
    const base = editionFromCollection('presentation', true, 'Alex', 'dusk');
    base.sections[0].locked = true;
    const first = placePhotos(base, images.slice(0, 1));
    expect(first.sections[0]).toBe(base.sections[0]);
    expect(first.sections[1].photos[0].assetId).toBe('i0');
    first.sections[1].photos[0].zoom = 145;
    const next = placePhotos(first, images.slice(1));
    expect(next.sections[1].photos[0].zoom).toBe(145);
    expect(next.sections[2].photos[0].assetId).toBe('i1');
    expect(() => placePhotos(next, [{ ...images[0], listingId: 'other' }])).toThrow('one property');
    expect(placePhotos(next, [images[3]], { index: 1, slot: 0 }).sections[1].photos[0].assetId).toBe('i3');
  });
});
