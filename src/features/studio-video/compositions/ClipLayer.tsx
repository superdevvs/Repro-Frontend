import type React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { moveFor } from '../stillCamera';
import type { ClipCrop, ClipEffect } from '../types';
import { CatalogEffectLayer } from './CatalogEffectLayer';
import { Cropped, EffectPhoto } from './EffectPhotos';
import { REFERENCE_COUNTS, renderEffect } from './renderEffects';

export interface MediaSource {
  src: string;
  kind: 'image' | 'video';
}

export const ClipLayer: React.FC<{
  media: MediaSource | undefined;
  index: number;
  frames: number;
  crop?: ClipCrop | null;
  effect?: ClipEffect | null;
  references?: (MediaSource | undefined)[];
}> = ({ media, index, frames, crop, effect, references = [] }) => {
  const frame = useCurrentFrame();
  if (!media) return <AbsoluteFill style={{ backgroundColor: '#111' }} />;

  if (media.kind === 'video') {
    return <Cropped crop={crop}><EffectPhoto media={media} /></Cropped>;
  }

  const rendererEffect = renderEffect(effect);
  if (rendererEffect) {
    const required = REFERENCE_COUNTS[rendererEffect.preset] ?? 0;
    const sources = references.slice(0, required).filter((reference): reference is MediaSource => Boolean(reference));
    if (sources.length === required) {
      const progress = interpolate(frame, [0, Math.max(1, frames - 1)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
      return <CatalogEffectLayer source={media} crop={crop} effect={rendererEffect} references={sources} progress={progress} />;
    }
  }

  const move = moveFor(index);
  const t = interpolate(frame, [0, Math.max(1, frames - 1)], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.37, 0, 0.63, 1),
  });
  return (
    <Cropped crop={crop}>
      <AbsoluteFill style={{
        scale: String(interpolate(t, [0, 1], [...move.scale])),
        translate: `${interpolate(t, [0, 1], [...move.x])}% ${interpolate(t, [0, 1], [...move.y])}%`,
      }}>
        <EffectPhoto media={media} />
      </AbsoluteFill>
    </Cropped>
  );
};
