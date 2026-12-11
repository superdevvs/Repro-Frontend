import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, Img, OffthreadVideo, useVideoConfig } from 'remotion';
import type { ClipCrop } from '../types';
import type { MediaSource } from './ClipLayer';
import { resolveSrc } from './resolveSrc';

const fill = { width: '100%', height: '100%', objectFit: 'cover' } as const;

export function Cropped({ crop, children }: { crop?: ClipCrop | null; children: ReactNode }) {
  if (!crop || (crop.width >= 0.999 && crop.height >= 0.999)) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <div style={{
        position: 'absolute', width: `${100 / crop.width}%`, height: `${100 / crop.height}%`,
        left: `${(-crop.x / crop.width) * 100}%`, top: `${(-crop.y / crop.height) * 100}%`,
      }}>{children}</div>
    </AbsoluteFill>
  );
}

export function EffectPhoto({ media }: { media: MediaSource }) {
  const source = resolveSrc(media.src);
  return media.kind === 'video' ? <OffthreadVideo src={source} muted style={fill} /> : <Img src={source} style={fill} />;
}

export function EffectPhotoLayer({ media, crop, style }: { media: MediaSource; crop?: ClipCrop | null; style?: CSSProperties }) {
  return <AbsoluteFill style={{ ...style, overflow: 'hidden' }}><Cropped crop={crop}><EffectPhoto media={media} /></Cropped></AbsoluteFill>;
}

/** Label size tracks the short edge, including portrait renders. */
export function EffectCaption({ children, top, right, opacity }: { children: ReactNode; top?: boolean; right?: boolean; opacity?: number }) {
  const { width, height } = useVideoConfig();
  const unit = Math.min(width, height) / 100;
  return <span style={{
    position: 'absolute', [top ? 'top' : 'bottom']: unit * 4, [right ? 'right' : 'left']: unit * 4,
    borderRadius: unit * 0.7, padding: `${unit * 0.8}px ${unit * 1.5}px`, background: '#111e', color: 'white',
    fontFamily: 'sans-serif', fontWeight: 600, fontSize: unit * 2.1, letterSpacing: '0.02em', opacity,
  }}>{children}</span>;
}
