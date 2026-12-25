import { describe, expect, it } from 'vitest';
import { collections, editionFromCollection } from './collections';
import { inspectPages, pagesFor, type TextLine, type Leaf } from './layout';
import { photo, trims, type Publication } from './publication';

const brand = 'Morgan & Reed';
const contact = 'Alex Taylor · 202 555 0148 · example.com';
const listing = {
  id: 'l1',
  address: '401 Elm Street',
  city: 'Alexandria',
  state: 'VA',
  zip: '22314',
};

const lines = (page: Leaf) => page.layers.filter((l): l is TextLine => l.kind === 'text');

describe('Property book editions', () => {
  it.each(collections)('keeps $title printable through every trim and all three photo slots', ({ id }) => {
    const d = editionFromCollection('book', false, contact, id);
    d.listing = listing;
    d.brand = brand;
    d.sections.forEach((s, index) => {
      s.photos = [0, 1, 2].map((slot) => photo(index + '-' + slot));
      s.caption = 'From the property tour';
      s.notes = 'PRIVATE';
    });
    for (const trim of Object.keys(trims) as Publication['trim'][]) {
      d.trim = trim;
      const pages = pagesFor(d);
      expect(inspectPages(d, pages, {}, true).filter((i) => i.blocking)).toEqual([]);
      expect(JSON.stringify(pages)).not.toContain('PRIVATE');
      pages.forEach((pair, index) => {
        const images = pair.flatMap((page) => page.layers).filter((l) => l.kind === 'image');
        expect(images.map((l) => l.slot).sort()).toEqual([0, 1, 2]);
        for (const l of images) expect(l.photo).toBe(d.sections[index].photos[l.slot]);
        const left = (index % 2 === 1) !== (d.style === 'Reverse' || d.style === 'Gallery');
        const page = pair[pair.length === 1 || left ? 0 : 1];
        const text = lines(page);
        const copy = text.map((l) => l.value).join(' ');
        expect(copy).toContain(d.sections[index].title);
        expect(copy).toContain(brand.toUpperCase());
        expect(copy).toContain(d.sections[index].caption);
        expect(copy).toContain(d.sections[index].body || listing.address);
        if (pair.length === 1) expect(copy).toContain(contact);
        text.forEach((a, i) => {
          for (const b of text.slice(i + 1)) {
            const intersectX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
            const intersectY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
            expect(Math.min(intersectX, intersectY)).toBeLessThan(0.01);
          }
        });
        for (const leaf of pair) {
          const inside = leaf.layers.every(
            (l) =>
              l.x >= 0 &&
              l.y >= 0 &&
              l.width > 0 &&
              l.height > 0 &&
              l.x + l.width <= leaf.width + 0.01 &&
              l.y + l.height <= leaf.height + 0.01,
          );
          expect(inside).toBe(true);
        }
      });
    }
  });

  it('gives every front cover its own photographic composition, independent of the title', () => {
    const frames = collections.map(({ id }) => {
      const d = editionFromCollection('book', false, contact, id);
      d.trim = 'Letter';
      d.sections[0].title = 'New title';
      d.sections[0].photos = [photo('cover')];
      const [page] = pagesFor(d)[0];
      const frame = page.layers.find((l) => l.kind === 'image')!;
      return [frame.x, frame.y, frame.width, frame.height, frame.shade, frame.mask?.shape].join('/');
    });
    expect(new Set(frames).size).toBe(collections.length);
  });

  it('keeps missing photo targets visible and prevents an empty facing page from printing', () => {
    const d = editionFromCollection('book', false, '', 'rooms');
    const pages = pagesFor(d);
    expect(pages.every((pair) => pair.filter((l) => l.placeholder).length === 1)).toBe(true);
    expect(inspectPages(d, pages, {}, true).some((i) => i.index === 1 && i.blocking)).toBe(true);
  });

  it('retains chapter details with folios disabled and flags oversized edits', () => {
    const d = editionFromCollection('book', false, contact, 'return');
    d.folios = false;
    d.sections[2].title = 'X'.repeat(180);
    const pages = pagesFor(d);
    const body = pages[2].flatMap(lines);
    expect(
      body
        .filter((l) => l.field === 'footer')
        .map((l) => l.value)
        .join(' '),
    ).toBe(contact.toUpperCase());
    expect(pages[2].flatMap((page) => page.errors).join()).toContain('title');
  });
});
