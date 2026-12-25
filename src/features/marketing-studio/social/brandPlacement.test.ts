import { describe, expect, it } from 'vitest';
import { makeLayer, type Layer } from '../layers';
import { brandContactLayer } from './brandPlacement';
import {
  createDesign,
  isVertical,
  resizeDesign,
  templateTextFields,
  verticalSafeArea,
} from './editorModel';
import { designFromIdea, ideas, postSizes } from './templateArt';

const contacts = ['Morgan Reed', 'Reed & Co.', '202-555-0177', 'agent@example.org'];
function overlaps(a: Layer, b: Layer) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

describe('Social Brand Kit contacts', () => {
  it('fits all four contacts around every catalog page and all supported post sizes', () => {
    const failures: string[] = [];
    for (const idea of ideas) {
      const base = designFromIdea(idea);
      const designs = idea.format === 'post'
        ? postSizes.map((size) => resizeDesign(base, size.width, size.height))
        : [base];
      for (const d of designs) {
        for (const [index, scene] of d.scenes.entries()) {
          const safe = isVertical(d.format) ? verticalSafeArea : { top: 0, bottom: 0, left: 0, right: 0 };
          for (const text of contacts) {
            const layer = brandContactLayer(d, scene, text, '#103d34');
            if (
              !layer ||
              layer.x < safe.left - 1e-6 ||
              layer.y < safe.top - 1e-6 ||
              layer.x + layer.w > 1 - safe.right + 1e-6 ||
              layer.y + layer.h > 1 - safe.bottom + 1e-6 ||
              scene.layers.some((l) => (l.kind === 'text' || l.kind === 'badge') && overlaps(l, layer))
            ) {
              failures.push([idea.id, d.width, index, text].join(' '));
              break;
            }
            scene.layers.push(layer);
          }
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('retains editable template fields and provides readable brand contrast after reload', () => {
    const d = designFromIdea(ideas[0]);
    const scene = d.scenes[0];
    const original = templateTextFields(scene);
    for (const fill of ['#ffffff', '#103d34']) {
      const layer = brandContactLayer(d, scene, '  Morgan Reed  ', fill);
      expect(layer).toMatchObject({
        text: 'Morgan Reed', fill, color: fill === '#ffffff' ? '#111111' : '#ffffff', kind: 'badge',
      });
      expect(layer.locked).toBeFalsy();
      scene.layers.push(layer);
    }
    const fields = templateTextFields(JSON.parse(JSON.stringify(scene)));
    expect(fields.slice(0, 3)).toEqual(original);
    expect(fields.slice(3).map((f) => f.label)).toEqual(['Text 1', 'Text 2']);
  });

  it('accounts for locked and rotated type and never overwrites a full canvas', () => {
    const d = createDesign('story');
    const scene = d.scenes[0];
    const block = makeLayer('text', { x: 0, y: 0, w: 1, h: 1, locked: true });
    scene.layers = [block];
    expect(brandContactLayer(d, scene, 'Agent', '')).toBeUndefined();
    block.hidden = true;
    expect(brandContactLayer(d, scene, 'Agent', '')?.fill).toBe('#103d34');
    scene.layers = [makeLayer('text', { x: -0.5, y: 0.25, w: 2, h: 0.5, angle: 90 })];
    expect(brandContactLayer(d, scene, 'Agent', '')).toBeUndefined();
    scene.layers = Array.from({ length: 60 }, () => makeLayer('rectangle'));
    expect(brandContactLayer(d, scene, 'Agent', '')).toBeUndefined();
  });

  it('keeps long contact details intact and inside the safe area', () => {
    const d = createDesign('story');
    const text = 'hello@alexandramichaelsrealestate.example';
    const layer = brandContactLayer(d, d.scenes[0], text, '#123456');
    expect(layer.text).toBe(text);
    expect(layer.x).toBeCloseTo(verticalSafeArea.left);
    expect(layer.x + layer.w).toBeCloseTo(1 - verticalSafeArea.right);
  });

  it('keeps space for preset titles, eyebrows, and vertical captions', () => {
    const d = createDesign('reel', [], { headline: 'Welcome', eyebrow: 'Visit', caption: 'Contact us' });
    const layer = brandContactLayer(d, d.scenes[0], 'Morgan Reed', '');
    expect(layer.y).toBeGreaterThan(0.18);
    expect(layer.y + layer.h).toBeLessThan(0.29);
  });
});
