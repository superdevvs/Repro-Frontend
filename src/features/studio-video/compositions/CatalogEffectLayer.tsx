import { AbsoluteFill } from 'remotion';
import type { ClipCrop } from '../types';
import type { MediaSource } from './ClipLayer';
import {
  CloudShadow, FeaturePin, FinishLight, FloorPlanInset, FocusLayer, KeyHandover, MagazineCover, PaletteOverlay,
  RainGlass, TiltShift, TraceOverlay,
} from './EffectOverlays';
import { EffectCaption, EffectPhotoLayer } from './EffectPhotos';
import { PAIRED_EFFECTS, PairedClipEffect } from './PairedClipEffect';
import { between, effectCamera, holdProgress, pointOrigin, type RenderEffect } from './renderEffects';

interface CatalogEffectProps {
  source: MediaSource;
  references: readonly MediaSource[];
  crop?: ClipCrop | null;
  effect: RenderEffect;
  progress: number;
}

export function CatalogEffectLayer({ source, references, crop, effect, progress }: CatalogEffectProps) {
  const photo = <EffectPhotoLayer media={source} crop={crop} />;
  if (PAIRED_EFFECTS.has(effect.preset)) {
    return <PairedClipEffect source={source} references={references} crop={crop} effect={effect} progress={progress} />;
  }
  const camera = effectCamera(effect, progress);
  if (camera) return <AbsoluteFill style={camera}>{photo}</AbsoluteFill>;

  switch (effect.preset) {
    case 'window-view-focus': return <FocusLayer progress={progress} anchor={effect.anchor}>{photo}</FocusLayer>;
    case 'cloud-shadow-pass': return <>{photo}<CloudShadow progress={progress} /></>;
    case 'rain-on-glass': return <>{photo}<RainGlass progress={progress} anchor={effect.anchor} /><EffectCaption>Illustrative weather</EffectCaption></>;
    case 'finish-light': return <>{photo}<FinishLight progress={progress} anchor={effect.anchor} /></>;
    case 'feature-pin': return <>{photo}{effect.anchor && effect.label ? <FeaturePin anchor={effect.anchor} label={effect.label} progress={progress} /> : null}</>;
    case 'roofline-trace': return <>{photo}{effect.path && effect.path.length >= 2 ? <TraceOverlay progress={progress} points={effect.path} closed={false} /> : null}</>;
    case 'floor-plan-locator': return <>{photo}{effect.anchor ? <FloorPlanInset anchor={effect.anchor} source={references[0]} progress={progress} /> : null}</>;
    case 'palette-swatches': return <>{photo}<PaletteOverlay key={source.src} source={source} progress={progress} /></>;
    case 'freeze-and-resume': return <AbsoluteFill style={{ transformOrigin: pointOrigin(effect.anchor), transform: `scale(${between(1, 1.18, holdProgress(progress))})` }}>{photo}</AbsoluteFill>;
    case 'lot-boundary-overlay': return <>{photo}{effect.path && effect.path.length >= 3 ? <>
      <TraceOverlay progress={progress} points={effect.path} closed />
      <EffectCaption>Illustrative parcel boundary</EffectCaption>
    </> : null}</>;
    case 'magazine-cover-reveal': return <>{photo}<MagazineCover progress={progress} label={effect.label} /></>;
    case 'tilt-shift-miniature': return <><TiltShift progress={progress} anchor={effect.anchor}>{photo}</TiltShift><EffectCaption>Stylized aerial</EffectCaption></>;
    case 'key-handover': return <>{photo}<KeyHandover progress={progress} label={effect.label} /></>;
    default: return photo;
  }
}
