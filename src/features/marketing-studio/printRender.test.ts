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

function mockPaint() {
  return {
    fillStyle: '',
    scale: vi.fn(),
    translate: vi.fn(),
    rect: vi.fn(),
    fillRect: vi.fn(),
    save: vi.fn(),
    beginPath: vi.fn(),
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    clip: vi.fn(),
    drawImage: vi.fn(),
    restore: vi.fn(),
    measureText: (s: string) => ({ width: s.length * 12 }),
    fillText: vi.fn(),
  };
}

describe('Brand lettering on print proofs and exports', () => {
  it.each(keys)('never paints pale ink as text in %s', (format) => {
    const ctx = mockPaint();
    const lettering: string[] = [];
    ctx.fillText.mockImplementation(() => lettering.push(ctx.fillStyle));
    const canvas = Object.assign(document.createElement('canvas'), { getContext: () => ctx });
    const image = new Image(3000, 2000);
    const images = { hero: image, second: image, logo: image };
    const draft = { ...art(format), agent: 'Alex', phone: '555', ink: '#f5efe3' };
    for (let side = 0; side < formats[format].sides; side++) {
      for (const dpi of [90, 300]) drawPage(canvas, draft, images, side === 1, dpi);
    }
    expect(lettering.length).toBeGreaterThan(0);
    expect(lettering).not.toContain(draft.ink);
  });

  it.each(['folio', 'heritage'] as const)('retains brand fills and readable %s lettering', (format) => {
    const ctx = mockPaint();
    const canvas = Object.assign(document.createElement('canvas'), { getContext: () => ctx });
    const fills: string[] = [];
    const lettering = new Map<string, string>();
    ctx.fillRect.mockImplementation(() => fills.push(ctx.fillStyle));
    ctx.fillText.mockImplementation((text: string) => lettering.set(text, ctx.fillStyle));
    for (const ink of ['#103d3d', '#ebcfa0', '#c5d5c9', '#f5efe3']) {
      const draft = { ...art(format), ink };
      drawPage(canvas, draft, { hero: new Image(3000, 2000) });
      expect(fills).toContain(ink);
      const expected = ink === '#103d3d' ? ink : '#182327';
      expect(lettering.get(draft.address)).toBe(expected);
      expect(lettering.get(draft.price)).toBe(expected);
    }
  });
});

describe('Print Studio trim and bleed', () => {
  it.each(keys)('keeps %s tap targets aligned through zoom, trim and export on every side', (format) => {
    const ctx = mockPaint();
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

describe('Editable print layouts', () => {
  it.each(keys)('keeps essential text visible for a fresh %s shoot without price or details', (format) => {
    const ctx = mockPaint();
    const canvas = Object.assign(document.createElement('canvas'), { getContext: () => ctx });
    const image = new Image(3000, 2000);
    const artwork = {
      ...art(format),
      agent: 'Morgan Reed',
      firm: 'Reed & Co.',
      phone: '202 555 0135',
      address: '4082 Cedar Ridge Parkway, West Bethesda',
      fontScale: 1.18,
      price: '',
      details: '',
      description: '',
    };
    expect(artwork.layoutVersion).toBe(2);
    for (let i = 0; i < formats[format].sides; i++) {
      ctx.fillText.mockClear();
      const targets: PrintHit[] = [];
      const proof = drawPage(
        canvas,
        artwork,
        { hero: image, second: image, logo: image },
        i === 1,
        300,
        false,
        targets,
      );
      expect(proof.warnings).toEqual([]);
      const text = ctx.fillText.mock.calls.map(([v]) => v).join(' ');
      if (format === 'card') expect(text).toContain(i === 1 ? artwork.firm.toUpperCase() : artwork.agent);
      else {
        expect(text).toContain(artwork.address);
        expect(targets.filter((t) => t.address)).toHaveLength(1);
        // Adding maxWidth here can make an entire line disappear in WebKit.
        expect(ctx.fillText.mock.calls.every((args) => args.length === 3)).toBe(true);
      }
      expect(text).not.toContain('$895,000');
      expect(text).not.toContain('beds');
    }
  });
  it('keeps an earlier proof aligned with its custom layers when reopened', () => {
    const ctx = mockPaint();
    const canvas = Object.assign(document.createElement('canvas'), { getContext: () => ctx });
    const image = new Image(3000, 2000);
    const draft = art('frame');
    drawPage(canvas, { ...draft, layoutVersion: undefined }, { hero: image });
    expect(ctx.rect).toHaveBeenCalledWith(59, 58, 882, 680);
    expect(ctx.arc).not.toHaveBeenCalled();
    drawPage(canvas, draft, { hero: image });
    expect(ctx.arc).toHaveBeenCalledOnce();
  });
  it('reflows copy around the image and preserves unstructured listing details verbatim', () => {
    const ctx = mockPaint();
    const canvas = Object.assign(document.createElement('canvas'), { getContext: () => ctx });
    const image = new Image(3000, 2000);
    const draft = { ...art('heritage'), details: '5 acres overlooking the lake / 2 guest cottages' };
    drawPage(canvas, draft, { hero: image });
    const shortHeight = ctx.rect.mock.calls.at(-1)![3];
    expect(ctx.fillText.mock.calls.some(([s]) => s === draft.details)).toBe(true);
    const long = { ...draft, description: 'More property information. '.repeat(8) };
    drawPage(canvas, long, { hero: image });
    expect(ctx.rect.mock.calls.at(-1)![3]).toBeLessThan(shortHeight);
    drawPage(canvas, { ...draft, description: '' }, { hero: image });
    expect(ctx.rect.mock.calls.at(-1)![3]).toBeGreaterThan(shortHeight);
  });
});
