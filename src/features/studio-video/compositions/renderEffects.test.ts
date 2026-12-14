import { describe, expect, it } from 'vitest';
import { PAIRED_EFFECTS } from './PairedClipEffect';
import { RENDER_EFFECT_PRESETS, REFERENCE_COUNTS, effectCamera, holdProgress, renderEffect, sampleColors } from './renderEffects';

describe('Studio deterministic clip effects', () => {
  it('routes all 31 renderer effects and leaves existing AI effects and custom prompts to the provider', () => {
    expect(new Set(RENDER_EFFECT_PRESETS).size).toBe(31);
    RENDER_EFFECT_PRESETS.forEach((preset) => expect(renderEffect({ preset })?.preset).toBe(preset));
    expect(renderEffect({ preset: 'sky-lift-reveal' })).toBeNull();
    expect(renderEffect({ preset: 'ceiling-fan-start' })).toBeNull();
    expect(renderEffect({ prompt: 'Please move the camera slowly.' })).toBeNull();
  });

  it('declares references for every paired effect plus the floor-plan inset', () => {
    expect(Object.keys(REFERENCE_COUNTS).sort()).toEqual([...PAIRED_EFFECTS, 'floor-plan-locator'].sort());
    expect(REFERENCE_COUNTS['staging-compare']).toBe(1);
    expect(REFERENCE_COUNTS['finish-triptych']).toBe(2);
  });

  it('holds a facade anchor and tracks both user anchors on a directional effect', () => {
    const anchor = { x: 0.2, y: 0.61 };
    const endAnchor = { x: 0.8, y: 0.82 };
    expect(effectCamera({ preset: 'facade-push-in', anchor }, 0)).toEqual({ transform: 'scale(1)', transformOrigin: '20% 61%' });
    expect(effectCamera({ preset: 'facade-push-in', anchor }, 1)).toEqual({ transform: 'scale(1.17)', transformOrigin: '20% 61%' });
    expect(effectCamera({ preset: 'driveway-arrival', anchor, endAnchor }, 0)?.transformOrigin).toBe('20% 61%');
    expect(effectCamera({ preset: 'driveway-arrival', anchor, endAnchor }, 1)?.transformOrigin).toBe('80% 82%');
  });

  it('holds a frame in the middle of the move and finishes at full progress', () => {
    expect(holdProgress(0.4)).toBe(0.45);
    expect(holdProgress(0.64)).toBe(0.45);
    expect(holdProgress(1)).toBe(1);
  });

  it('samples the actual photo colors and skips transparent and near-duplicate pixels', () => {
    const colors = sampleColors([
      24, 48, 100, 255, 24, 48, 100, 255, 24, 48, 100, 255,
      24, 48, 97, 255, 240, 222, 180, 255, 240, 222, 180, 255,
      30, 167, 91, 255, 0, 0, 0, 0,
    ]);
    expect(colors).toEqual(['rgb(24,48,99)', 'rgb(240,222,180)', 'rgb(30,167,91)']);
    expect(sampleColors([0, 0, 0, 0])).toEqual([]);
  });
});
