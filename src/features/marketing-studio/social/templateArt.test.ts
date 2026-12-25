import { describe, expect, it } from 'vitest';
import { fillSampleScenes, listingIdea, sampleDraftTitle } from './listingTemplate';
import { designFromIdea, ideas, postSizes, samplePhoto } from './templateArt';
import { bindTemplateText, resizeDesign, templateTextFields, verticalSafeArea, type SocialMedia } from './editorModel';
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

  it('keeps all editable story copy inside the same guides shown by the editor', () => {
    const { top, right, bottom, left } = verticalSafeArea;
    const photo: SocialMedia = { id: 'shoot', name: 'Home', kind: 'image', url: '' };
    const stories = ideas.filter((idea) => idea.format === 'story');
    expect(stories).toHaveLength(80);
    for (const original of stories) {
      const draft = listingIdea(original, { address: '5903 West Garden Place', city: 'Georgetown' });
      for (const design of [designFromIdea(original), designFromIdea(draft, [photo])]) {
        expect(design).toMatchObject({ width: 1080, height: 1920 });
        for (const scene of design.scenes) {
          const fields = templateTextFields(scene);
          expect(fields).toHaveLength(3);
          for (const { layer } of fields) {
            expect(layer.x).toBeGreaterThan(left);
            expect(layer.y).toBeGreaterThan(top);
            expect(layer.x + layer.w).toBeLessThan(1 - right);
            expect(layer.y + layer.h).toBeLessThan(1 - bottom);
            expect(layer.size).toBeGreaterThan(0);
          }
          for (const [i, { layer }] of fields.slice(1).entries()) {
            const previous = fields[i].layer;
            expect(previous.y + previous.h).toBeLessThan(layer.y);
          }
          if (scene.art.frame) {
            expect(scene.art.frame.h).toBeGreaterThan(0.5);
            expect(scene.art.frame.y + scene.art.frame.h).toBeLessThan(1);
          }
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

describe('listing artwork', () => {
  const address = '6724 Juniper Way';
  const listing = { address, city: 'Georgetown', state: 'TX' };

  it.each([listing, undefined])('strips catalog facts from every personalized template and title', (property) => {
    const examples = /willow lane|bethesda|morgan|reed & co|555-0184|1,285,000|3,240|3\.5 baths|(?:4|four) bed|jan 16|\d\s?(?:am|pm)\b/i;
    const bad = new Set<string>();
    for (const idea of ideas) {
      const draft = listingIdea(idea, property);
      const copy = [draft.title, ...draft.pages.flatMap((p) => [p.kicker, p.headline, p.detail])];
      for (const text of copy) if (examples.test(text)) bad.add(text);
    }
    expect([...bad]).toEqual([]);
    expect(ideas[0].title).toBe('The Willow Lane Edit');
  });

  it('uses location only when supplied and replaces example specs with the actual address', () => {
    const classic = ideas.find((i) => i.id === 'p02');
    expect(listingIdea(classic, listing).pages[0].detail).toBe(address + ', Georgetown');
    expect(listingIdea(classic, { address }).pages[0].detail).toBe(address);
    expect(listingIdea(classic).pages[0].detail).toBe('Request the listing details');
  });

  it('adapts sample-first pages without overwriting edited, locked or custom fields', () => {
    const idea = ideas[0];
    const { scenes } = designFromIdea(idea);
    expect(sampleDraftTitle(idea.title, scenes, listing)).toContain(address);
    expect(sampleDraftTitle('My own title', scenes, listing)).toBe('My own title');
    const scene = scenes[0];
    const [, headline] = templateTextFields(scene);
    expect(headline.layer.text).toBe('18 Willow Lane');
    const custom = makeLayer('text', { text: '18 Willow Lane' });
    scene.layers = [custom, ...scene.layers.reverse()];
    const [changed] = fillSampleScenes(scenes, listing);
    expect(templateTextFields(changed)[1].layer.text).toBe(address);
    expect(changed.layers[0].text).toBe('18 Willow Lane');
    expect(headline.layer.text).toBe('18 Willow Lane');
    const legacy = { ...scene, art: { ...scene.art, samplePage: undefined } };
    expect(templateTextFields(fillSampleScenes([legacy], listing, idea.title)[0])[1].layer.text).toBe(address);
    expect(fillSampleScenes([legacy], listing, 'Unknown')[0]).toBe(legacy);
    headline.layer.locked = true;
    expect(templateTextFields(fillSampleScenes(scenes, listing)[0])[1].layer.text).toBe('18 Willow Lane');
    headline.layer.locked = false;
    headline.layer.text = 'My own words';
    expect(templateTextFields(fillSampleScenes(scenes, listing)[0])[1].layer.text).toBe('My own words');
  });
});
