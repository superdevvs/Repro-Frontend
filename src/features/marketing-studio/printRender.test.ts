import { beforeEach, describe, expect, it, vi } from 'vitest';
import { blankBrand, createArt, keys, formats, type Format } from './printModel';
import { drawPage, getPhotos, type PrintHit } from './printRender';
import { readImage } from './printStore';

vi.mock('./printStore', () => ({ readImage: vi.fn() }));

const art = (format: Format) => ({
  ...createArt(format, blankBrand),
  hero: 'front-photo',
  second: 'back-photo',
  logo: 'brand-mark',
});

describe('Print Studio image selection', () => {
  beforeEach(() => {
    vi.mocked(readImage)
      .mockReset()
      .mockImplementation(async (_, id) => {
        if (id === 'missing') throw new Error('Missing local photo.');
        return new Image(640, 480);
      });
  });

  it.each(['sign', 'sale'] as const)('does not load stale photos or logos for %s', async (format) => {
    await getPhotos('A', { ...art(format), hero: 'missing', second: 'missing', logo: 'missing' });
    expect(readImage).not.toHaveBeenCalled();
  });

  it.each(['postcard', 'signature'] as const)(
    'loads only the requested %s side and validates both for PDF',
    async (format) => {
      const draft = { ...art(format), logo: 'missing' };
      const back = await getPhotos('A', { ...draft, hero: 'missing' }, 'back');
      expect(back.second).toBeDefined();
      expect(back.hero).toBeUndefined();
      const front = await getPhotos('A', { ...draft, second: 'missing' }, 'front');
      expect(front.hero).toBeDefined();
      expect(front.second).toBeUndefined();
      expect(readImage).toHaveBeenCalledTimes(2);
      await expect(getPhotos('A', { ...draft, hero: 'missing' })).rejects.toThrow('Missing local photo');
      await expect(getPhotos('A', { ...draft, second: 'missing' })).rejects.toThrow('Missing local photo');
      await expect(getPhotos('A', { ...draft, second: 'missing' }, 'back')).rejects.toThrow(
        'Missing local photo',
      );
    },
  );

  it('only requires a card logo on the back and a card photo on the front', async () => {
    const draft = art('card');
    await getPhotos('A', { ...draft, logo: 'missing' }, 'front');
    await getPhotos('A', { ...draft, hero: 'missing' }, 'back');
    expect(vi.mocked(readImage).mock.calls).toEqual([
      ['A', 'front-photo'],
      ['A', 'brand-mark'],
    ]);
    await expect(getPhotos('A', { ...draft, logo: 'missing' }, 'back')).rejects.toThrow(
      'Missing local photo',
    );
    await expect(getPhotos('A', { ...art('modern'), logo: 'missing' })).rejects.toThrow(
      'Missing local photo',
    );
  });
});

describe('Print Studio trim and bleed', () => {
  it.each(keys)('keeps %s tap targets aligned through zoom, trim and export on every side', (format) => {
    const ctx = {
      scale: vi.fn(),
      translate: vi.fn(),
      rect: vi.fn(),
      fillRect: vi.fn(),
      save: vi.fn(),
      beginPath: vi.fn(),
      clip: vi.fn(),
      drawImage: vi.fn(),
      restore: vi.fn(),
      measureText: (s: string) => ({ width: s.length * 12 }),
      fillText: vi.fn(),
    };
    const canvas = Object.assign(document.createElement('canvas'), { getContext: () => ctx });
    const photo = new Image(3000, 2000);
    for (const bleed of [false, true]) {
      for (let i = 0; i < formats[format].sides; i++) {
        const artwork = { ...art(format), bleed, agent: 'Morgan Reed', phone: '202 555 0135' };
        const paint = (dpi: number) => {
          const targets: PrintHit[] = [];
          drawPage(
            canvas,
            artwork,
            { hero: photo, second: photo, logo: photo },
            i === 1,
            dpi,
            false,
            targets,
          );
          return targets;
        };
        const targets = paint(72);
        expect(targets.length).toBeGreaterThan(0);
        expect(paint(300)).toEqual(targets);
        for (const target of targets) {
          expect(target.width).toBeGreaterThan(0);
          expect(target.height).toBeGreaterThan(0);
          expect(target.x + target.width / 2).toBeGreaterThan(0);
          expect(target.x + target.width / 2).toBeLessThan(1);
          expect(target.y + target.height / 2).toBeGreaterThan(0);
          expect(target.y + target.height / 2).toBeLessThan(1);
        }
      }
    }
  });
  it.each(['postcard', 'signature'] as const)(
    'covers the full height of the %s back with or without bleed',
    (format) => {
      const ctx = {
        scale: vi.fn(),
        translate: vi.fn(),
        rect: vi.fn(),
        fillRect: vi.fn(),
        save: vi.fn(),
        beginPath: vi.fn(),
        clip: vi.fn(),
        drawImage: vi.fn(),
        restore: vi.fn(),
        measureText: () => ({ width: 40 }),
        fillText: vi.fn(),
      };
      const canvas = Object.assign(document.createElement('canvas'), { getContext: () => ctx });
      for (const bleed of [false, true]) {
        const draft = { ...art(format), bleed };
        drawPage(canvas, draft, { second: new Image(640, 480) }, true, 300);
        expect([canvas.width, canvas.height]).toEqual(bleed ? [1875, 1275] : [1800, 1200]);
        const [, top, , height] = ctx.rect.mock.calls.at(-1);
        const [, offset] = ctx.translate.mock.calls.at(-1);
        const [, scale] = ctx.scale.mock.calls.at(-1);
        expect((top + offset) * scale).toBeCloseTo(0);
        expect((top + offset + height) * scale).toBeCloseTo(canvas.height);
      }
      expect(() => drawPage(canvas, art(format), { hero: new Image(640, 480) }, true, 300)).toThrow(
        'Missing local photo',
      );
    },
  );
});
