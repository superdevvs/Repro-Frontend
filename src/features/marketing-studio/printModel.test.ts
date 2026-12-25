import { makeLayer } from './layers';
import { describe, it, expect } from 'vitest';
import {
  blankBrand,
  canOpenMarketing,
  createArt,
  edit,
  formats,
  inkOnPaper,
  inkText,
  keys,
  paper,
  placePrintLayer,
  withFormat,
  withPrintPhotos,
} from './printModel';
describe('Print Studio', () => {
  it('starts new postcard back layers on the photo without covering the address or prior badge', () => {
    const card = createArt('postcard', blankBrand);
    const badge = makeLayer('badge');
    const first = placePrintLayer(card, true, badge);
    const next = placePrintLayer({ ...card, reverseLayers: [first] }, true, makeLayer('text'));
    expect(first.x + first.w).toBeLessThan(0.386);
    expect(next.y).toBeGreaterThan(first.y + first.h);
    expect(placePrintLayer(card, false, badge)).toBe(badge);
    const drawing = makeLayer('path');
    expect(placePrintLayer(card, true, drawing)).toBe(drawing);
  });

  it('prioritizes selected photos over listing order and ignores other properties', () => {
    const draft = createArt('ribbon', blankBrand);
    const property = {
      id: 'B',
      address: 'New address',
      city: 'Bethesda',
      assets: [{ id: 'cover', mime: 'image/webp' }],
    };
    const art = withPrintPhotos(draft, property, [
      { id: 'old', listingId: 'A' },
      { id: 'picked', listingId: 'B' },
      { id: 'upload' },
    ]);
    expect(art).toMatchObject({
      address: 'New address, Bethesda',
      price: '',
      hero: 'asset:picked',
      second: 'asset:upload',
    });
    expect(withPrintPhotos(draft, property, []).hero).toBe('asset:cover');
    expect(draft.hero).toContain('/studio-assets/');
  });
  it('keeps the source intact when producing a matching kit', () => {
    const art = createArt('brochure', { ...blankBrand, agent: 'Kim' });
    const copy = withFormat(art, 'sign');
    expect(copy).toMatchObject({ agent: 'Kim', address: art.address, title: 'Open house' });
    expect(art.title).toBe('Just listed');
  });
  it.each(keys)('adds bleed on every edge of %s', (key) => {
    const art = createArt(key, blankBrand);
    expect(paper(art).w).toEqual(formats[key].size[0]);
    expect(paper({ ...art, bleed: true }).h).toBeCloseTo(formats[key].size[1] + 0.25);
    expect(paper({ ...art, bleed: true }).w).toBeCloseTo(formats[key].size[0] + 0.25);
  });
  it('selects light or dark lettering for brand contrast', () => {
    expect(inkText('#ffffff')).toBe('#111111');
    expect(inkText('#777777')).toBe('#000000');
    expect(inkText('#757575')).toBe('#ffffff');
    expect(inkOnPaper('#103d3d', '#fbf8f0')).toBe('#103d3d');
    expect(inkOnPaper('#757575', '#ffffff')).toBe('#757575');
    expect(inkOnPaper('#757575', '#fbf8f0')).toBe('#182327');
    expect(inkText('#162846')).toBe('#ffffff');
  });
  it('limits undo history without mutating the last draft', () => {
    const art = createArt('card', blankBrand);
    let p = edit({ id: 'a', name: 'A', modified: 1, art, history: [], archived: false }, { agent: 'Amy' });
    for (let i = 0; i < 24; i++) p = edit(p, { agent: String(i) });
    expect(p.history).toHaveLength(12);
    expect(p.history[0].agent).toBe('22');
    expect(art.agent).toBe('');
  });
  it('matches the existing Marketing Studio audience', () => {
    expect(canOpenMarketing('client')).toBe(true);
    expect(canOpenMarketing('client', true)).toBe(false);
    expect(canOpenMarketing('client', false, false)).toBe(false);
    for (const role of ['admin', 'superadmin', 'editing_manager', 'salesRep', 'sales_rep', 'sales-rep', 'rep', 'representative']) {
      expect(canOpenMarketing(role)).toBe(true);
      expect(canOpenMarketing(role, true)).toBe(false);
      expect(canOpenMarketing(role, false, false)).toBe(false);
    }
    for (const role of ['photographer', 'editor', 'unknown']) {
      expect(canOpenMarketing(role)).toBe(false);
    }
  });
});
