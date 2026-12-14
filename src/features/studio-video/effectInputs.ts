import type { PresetClipEffect, VideoEffectPreset } from './types';

export function needsEffectSetup(preset: VideoEffectPreset): boolean {
  const input = preset.input;
  return Boolean(input && (input.referenceCount || input.anchor === 'required' || input.endAnchor === 'required' || input.pathMinPoints || input.label === 'required'));
}

export function effectInputsReady(preset: VideoEffectPreset, effect: PresetClipEffect): boolean {
  const input = preset.input;
  if (!input) return true;
  const refs = effect.referenceMediaIds ?? [];
  const validRefs = refs.filter(id => typeof id === 'string' && id.trim());
  return (!input.referenceCount || (refs.length === input.referenceCount && new Set(validRefs).size === input.referenceCount))
    && (input.anchor !== 'required' || Boolean(effect.anchor))
    && (input.endAnchor !== 'required' || Boolean(effect.endAnchor))
    && (!input.pathMinPoints || new Set(effect.path?.map(point => `${point.x},${point.y}`)).size >= input.pathMinPoints)
    && (input.label !== 'required' || Boolean(effect.label?.trim()));
}
