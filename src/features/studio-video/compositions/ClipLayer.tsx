import type React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, OffthreadVideo, useCurrentFrame } from 'remotion';
import type { ClipCrop } from '../types';
import { resolveSrc } from './resolveSrc';

export interface MediaSource {
  src: string;
  kind: 'image' | 'video';
}

/**
 * Camera moves for stills. Chosen by clip position so neighbours never repeat the same move,
 * kept small (6-9%) so architecture stays straight and nothing feels like a slideshow zoom.
 */
const MOVES = [
  { scale: [1.0, 1.08], x: [0, 0], y: [0, 0] }, // push in
  { scale: [1.09, 1.02], x: [0, 0], y: [0, 0] }, // pull back
  { scale: [1.08, 1.08], x: [2.5, -2.5], y: [0, 0] }, // drift left
  { scale: [1.08, 1.08], x: [-2.5, 2.5], y: [0, 0] }, // drift right
  { scale: [1.03, 1.09], x: [0, 0], y: [1.5, -1] }, // rise
] as const;

export function moveFor(index: number) {
  return MOVES[index % MOVES.length];
}

function Cropped({ crop, children }: { crop?: ClipCrop | null; children: React.ReactNode }) {
  if (!crop || (crop.width >= 0.999 && crop.height >= 0.999)) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <div style={{
        position: 'absolute',
        width: `${100 / crop.width}%`,
        height: `${100 / crop.height}%`,
        left: `${(-crop.x / crop.width) * 100}%`,
        top: `${(-crop.y / crop.height) * 100}%`,
      }}>{children}</div>
    </AbsoluteFill>
  );
}

export const ClipLayer: React.FC<{
  media: MediaSource | undefined;
  index: number;
  frames: number;
  crop?: ClipCrop | null;
}> = ({ media, index, frames, crop }) => {
  const frame = useCurrentFrame();
  if (!media) return <AbsoluteFill style={{ backgroundColor: '#111' }} />;

  const fill = { width: '100%', height: '100%', objectFit: 'cover' } as const;
  if (media.kind === 'video') {
    return <Cropped crop={crop}><OffthreadVideo src={resolveSrc(media.src)} muted style={fill} /></Cropped>;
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
        <Img src={resolveSrc(media.src)} style={fill} />
      </AbsoluteFill>
    </Cropped>
  );
};
