import type { CSSProperties } from 'react';
import { AbsoluteFill } from 'remotion';
import type { ClipCrop, EffectPoint } from '../types';
import type { MediaSource } from './ClipLayer';
import { EffectCaption, EffectPhotoLayer } from './EffectPhotos';
import { between, center, ease, phase, type RenderEffect } from './renderEffects';

export interface PairedEffectProps {
  source: MediaSource;
  references: readonly MediaSource[];
  crop?: ClipCrop | null;
  effect: RenderEffect;
  progress: number;
}

export const PAIRED_EFFECTS = new Set<RenderEffect['preset']>([
  'drone-to-curb-match', 'finish-triptych', 'architectural-match-cut', 'foreground-wipe', 'doorway-cut', 'whip-cut',
  'dual-angle-split', 'shutter-burst', 'staging-compare', 'renovation-concept-reveal', 'paper-cutout',
]);

function matchTransform(point: EffectPoint, target: EffectPoint, magnification: number): CSSProperties {
  const offset = (from: number, to: number) => Math.min(0, Math.max(1 - magnification, to - from * magnification));
  return { transformOrigin: '0 0', transform: `translate(${offset(point.x, target.x) * 100}%, ${offset(point.y, target.y) * 100}%) scale(${magnification})` };
}

function MatchCut({ source, references, crop, effect, progress }: PairedEffectProps) {
  const outgoing = effect.anchor ?? center;
  const incoming = effect.endAnchor ?? center;
  const match = { x: (outgoing.x + incoming.x) / 2, y: (outgoing.y + incoming.y) / 2 };
  const aerial = effect.preset === 'drone-to-curb-match';
  const outgoingScale = between(1, aerial ? 1.22 : 1.16, ease(phase(progress, 0, 0.53)));
  const incomingScale = between(aerial ? 1.25 : 1.2, 1, ease(phase(progress, 0.47, 1)));
  const reveal = aerial ? ease(phase(progress, 0.43, 0.57)) : Number(progress >= 0.52);
  return <>
    {reveal < 1 ? <EffectPhotoLayer media={source} crop={crop} style={matchTransform(outgoing, match, outgoingScale)} /> : null}
    {reveal > 0 ? <EffectPhotoLayer media={references[0]} style={{ ...matchTransform(incoming, match, incomingScale), opacity: reveal }} /> : null}
  </>;
}

function ForegroundWipe({ source, references, crop, effect, progress }: PairedEffectProps) {
  const start = effect.anchor ?? { x: 0.48, y: 0 };
  const end = effect.endAnchor ?? { x: 0.48, y: 1 };
  const dy = end.y - start.y;
  const slope = Math.abs(dy) > 0.05 ? Math.max(-1, Math.min(1, (end.x - start.x) / dy)) : 0;
  const offset = between(-1.5, 1.5, ease(phase(progress, 0.12, 0.86)));
  const top = 100 * (start.x - slope * start.y + offset);
  const bottom = 100 * (start.x + slope * (1 - start.y) + offset);
  return <>
    <EffectPhotoLayer media={source} crop={crop} />
    <EffectPhotoLayer media={references[0]} style={{ clipPath: `polygon(0 0, ${top}% 0, ${bottom}% 100%, 0 100%)` }} />
  </>;
}

function DoorwayCut({ source, references, crop, effect, progress }: PairedEffectProps) {
  const through = ease(phase(progress, 0.08, 0.54));
  const room = ease(phase(progress, 0.46, 0.72));
  const door = effect.anchor ?? center;
  return <>
    <EffectPhotoLayer media={source} crop={crop} style={matchTransform(door, center, between(1, 1.34, through))} />
    {room > 0 ? <EffectPhotoLayer media={references[0]} style={{
      opacity: room, transform: `scale(${between(1.12, 1, ease(phase(progress, 0.5, 1)))})`,
      clipPath: `inset(${(1 - room) * 16}% ${(1 - room) * 26}%)`,
    }} /> : null}
  </>;
}

function WhipCut({ source, references, crop, progress }: PairedEffectProps) {
  const entering = progress >= 0.5;
  const velocity = entering ? 1 - ease(phase(progress, 0.5, 0.77)) : ease(phase(progress, 0.23, 0.5));
  return <EffectPhotoLayer media={entering ? references[0] : source} crop={entering ? null : crop} style={{
    transform: `translateX(${(entering ? 1 : -1) * velocity * 14}%) scale(${1 + velocity * 0.35})`,
    filter: `blur(${velocity * 22}px)`,
  }} />;
}

function DualAngle({ source, references, crop, progress }: PairedEffectProps) {
  const split = ease(phase(progress, 0.1, 0.42));
  return <>
    <AbsoluteFill style={{ right: `${split * 50}%`, width: 'auto', overflow: 'hidden' }}><EffectPhotoLayer media={source} crop={crop} /></AbsoluteFill>
    <AbsoluteFill style={{ left: `${100 - split * 50}%`, width: 'auto', overflow: 'hidden', borderLeft: '3px solid #fff' }}>
      <EffectPhotoLayer media={references[0]} />
    </AbsoluteFill>
  </>;
}

function Burst({ source, references, crop, progress }: PairedEffectProps) {
  const index = progress < 0.21 ? 0 : progress < 0.41 ? 1 : 2;
  const flash = Math.max(0, 1 - 65 * Math.min(Math.abs(progress - 0.21), Math.abs(progress - 0.41)));
  return <>
    <EffectPhotoLayer media={[source, ...references][index]} crop={index === 0 ? crop : null} />
    <AbsoluteFill style={{ backgroundColor: 'white', opacity: flash * 0.65 }} />
  </>;
}

function Compare({ source, references, crop, progress }: PairedEffectProps) {
  const reveal = ease(phase(progress, 0.13, 0.82));
  return <>
    <EffectPhotoLayer media={source} crop={crop} />
    <EffectPhotoLayer media={references[0]} crop={crop} style={{ clipPath: `inset(0 ${(1 - reveal) * 100}% 0 0)` }} />
    <AbsoluteFill style={{ left: `${reveal * 100}%`, right: 'auto', width: 3, backgroundColor: 'white', opacity: reveal > 0 && reveal < 1 ? 1 : 0 }} />
    {reveal < 0.83 ? <EffectCaption right>Original photo</EffectCaption> : null}
    {reveal > 0.13 ? <EffectCaption>Virtually staged</EffectCaption> : null}
  </>;
}

function Concept({ source, references, crop, progress }: PairedEffectProps) {
  const reveal = ease(phase(progress, 0.27, 0.64));
  return <>
    <EffectPhotoLayer media={source} crop={crop} />
    {reveal > 0 ? <EffectPhotoLayer media={references[0]} style={{ opacity: reveal }} /> : null}
    {reveal < 0.22 ? <EffectCaption>Existing condition</EffectCaption> : null}
    {reveal >= 0.22 ? <EffectCaption>Renovation concept</EffectCaption> : null}
  </>;
}

function Triptych({ source, references, crop, progress }: PairedEffectProps) {
  return <AbsoluteFill style={{ display: 'flex', flexDirection: 'row', gap: '0.7%', backgroundColor: '#f2eee7', padding: '1.35%' }}>
    {[source, ...references].map((photo, i) => {
      const rise = ease(phase(progress, i * 0.13, 0.35 + i * 0.13));
      return <div key={i} style={{ position: 'relative', flex: 1, overflow: 'hidden', opacity: rise, transform: `translateY(${(1 - rise) * (i === 1 ? -12 : 12)}%)` }}>
        <EffectPhotoLayer media={photo} crop={i === 0 ? crop : null} />
      </div>;
    })}
  </AbsoluteFill>;
}

const cutouts = [
  { inset: '21% 41% 14% 5%', angle: -8, shape: 'polygon(0 5%, 100% 0, 97% 100%, 4% 96%)' },
  { inset: '39% 5% 12% 46%', angle: 9, shape: 'polygon(6% 0, 100% 3%, 95% 97%, 0 100%)' },
  { inset: '10% 12% 48% 38%', angle: 3, shape: 'polygon(1% 3%, 95% 0, 100% 95%, 5% 100%)' },
];

function PaperCutout({ source, references, crop, progress }: PairedEffectProps) {
  return <AbsoluteFill style={{ background: 'linear-gradient(150deg,#f5efe5,#dbd0c0)' }}>
    {[source, ...references].map((photo, i) => {
      const t = ease(phase(progress, i * 0.09, 0.48 + i * 0.09));
      const piece = cutouts[i];
      return <div key={i} style={{
        position: 'absolute', inset: piece.inset, opacity: t,
        transform: `translateY(${(1 - t) * 24}%) rotate(${piece.angle + (1 - t) * 8}deg)`,
        filter: 'drop-shadow(0 4px 5px #2f241d80)',
      }}>
        <AbsoluteFill style={{ clipPath: piece.shape, backgroundColor: '#fffaf0' }}>
          <AbsoluteFill style={{ inset: '3%', width: 'auto', height: 'auto' }}>
            <EffectPhotoLayer media={photo} crop={i === 0 ? crop : null} />
          </AbsoluteFill>
        </AbsoluteFill>
      </div>;
    })}
  </AbsoluteFill>;
}

export function PairedClipEffect(props: PairedEffectProps) {
  switch (props.effect.preset) {
    case 'drone-to-curb-match':
    case 'architectural-match-cut': return <MatchCut {...props} />;
    case 'foreground-wipe': return <ForegroundWipe {...props} />;
    case 'doorway-cut': return <DoorwayCut {...props} />;
    case 'whip-cut': return <WhipCut {...props} />;
    case 'dual-angle-split': return <DualAngle {...props} />;
    case 'shutter-burst': return <Burst {...props} />;
    case 'staging-compare': return <Compare {...props} />;
    case 'renovation-concept-reveal': return <Concept {...props} />;
    case 'finish-triptych': return <Triptych {...props} />;
    case 'paper-cutout': return <PaperCutout {...props} />;
    default: return <EffectPhotoLayer media={props.source} crop={props.crop} />;
  }
}
