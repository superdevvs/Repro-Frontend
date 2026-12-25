import { describe, expect, it } from 'vitest';
import { designFromIdea, ideas, postSizes, samplePhoto } from './templateArt';
import { bindTemplateText, resizeDesign, templateTextFields, type SocialMedia } from './editorModel';
import { fontFamily, googleFamilies, makeLayer } from '../layers';

describe('Social templates', () => {
  it('has original, complete artwork with separately editable type on every page', () => {
    expect(ideas).toHaveLength(232);
    expect(new Set(ideas.map((i) => i.id)).size).toBe(ideas.length);
    for (const idea of ideas) {
      const design = designFromIdea(idea);
      expect(design.scenes.length).toBe(idea.pages.length);
      for (const [i, scene] of design.scenes.entries()) {
        expect(samplePhoto(scene.art?.sample)?.url).toBeTruthy();
        if (scene.art?.second) expect(samplePhoto(scene.art.second)?.url).toBeTruthy();
        expect(scene.layers.filter((l) => l.kind === 'text').map((l) => l.text)).toContain(
          idea.pages[i].headline,
        );
        for (const layer of scene.layers) {
          expect(layer.x + layer.w).toBeLessThanOrEqual(1.0001);
          expect(layer.y + layer.h).toBeLessThanOrEqual(1.0001);
        }
      }
    }
    expect(samplePhoto('../../unknown')).toBeUndefined();
  });

  it('keeps template text tied to its layer through restacking, deletion and legacy reloads', () => {
    for (const idea of ideas) {
      const design = designFromIdea(idea);
      for (const [i, scene] of design.scenes.entries()) {
        const stacked = { ...scene, layers: [...scene.layers].reverse() };
        const expected = [
          ['Label', idea.pages[i].kicker.toUpperCase()],
          ['Headline', idea.pages[i].headline],
          ['Details', idea.pages[i].detail],
        ];
        const legacy = bindTemplateText({ ...stacked, art: { ...stacked.art, textLayerIds: undefined } });
        for (const page of [stacked, legacy]) {
          const fields = templateTextFields(page);
          expect(fields.map(({ label, layer }) => [label, layer.text])).toEqual(expected);
          const remaining = page.layers.filter((layer) => layer.id !== fields[1].layer.id);
          const after = templateTextFields({ ...page, layers: [makeLayer('text'), ...remaining] });
          expect(after.map(({ label }) => label)).toEqual(['Label', 'Details', 'Text 1']);
          expect(after[1].layer.text).toBe(idea.pages[i].detail);
        }
      }
    }
  });

  it('uses the chosen shoot images in order, without mixed sample media', () => {
    const m = (id: string): SocialMedia => ({ id, kind: 'image', name: id, url: '' });
    const d = designFromIdea(
      ideas.find((i) => i.format === 'carousel' && i.pages.length >= 3),
      [m('a'), m('b')],
    );
    expect(d.scenes.slice(0, 3).map((s) => s.media?.id)).toEqual(['a', 'b', 'a']);
    expect(d.scenes.every((s) => !s.art.sample && !s.art.second)).toBe(true);
  });

  it('keeps the artwork centered and circles round when resizing a post and back', () => {
    const d = designFromIdea(ideas[0]);
    d.scenes[0].layers.push(makeLayer('ellipse', { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }));
    const next = resizeDesign(d, 1360, 1080);
    const circle = next.scenes[0].layers.at(-1);
    expect(circle.w * 1360).toBeCloseTo(circle.h * 1080);
    expect(circle.x + circle.w / 2).toBeCloseTo(0.5);
    expect(resizeDesign(next, 1080, 1080).scenes[0].layers.at(-1).w).toBeCloseTo(0.2);
    expect(designFromIdea(ideas[0], [], postSizes[1])).toMatchObject({ width: 1360, height: 1080 });
    expect(d.width).toBe(1080);
  });

  it('accepts catalog or local fonts and falls back on unknown names', () => {
    expect(googleFamilies.length).toBe(1961);
    expect(fontFamily('Playfair Display')).toBe('Playfair Display');
    expect(fontFamily('No such typeface')).toBe('Inter');
  });
});
