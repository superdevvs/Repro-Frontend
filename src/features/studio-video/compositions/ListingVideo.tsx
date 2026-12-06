import React from 'react';
import { AbsoluteFill, Audio, Img, interpolate, Sequence, useVideoConfig } from 'remotion';
import type { CalculateMetadataFunction } from 'remotion';
import { TransitionSeries } from '@remotion/transitions';
import type { TimelineVariant, VideoFormat } from '../types';
import { ClipLayer, type MediaSource } from './ClipLayer';
import { DIMENSIONS, FPS, planText, planVariant } from './plan';
import { presentationFor, timingFor } from './presentations';
import { resolveSrc } from './resolveSrc';
import { TextItem, type BrandCard } from './textStyles';

export interface ListingVideoProps extends Record<string, unknown> {
  variant: TimelineVariant;
  format: VideoFormat;
  /** mediaId -> playable source: the photo, or the generated clip for that slot. */
  media: Record<string, MediaSource>;
  /** clipId -> generated AI clip; wins over the photo for that slot. */
  clipMedia?: Record<string, MediaSource>;
  musicSrc?: string | null;
  branded: boolean;
  brand?: BrandCard | null;
}

/** Brand-only text styles disappear from the unbranded copy of a "both" render. */
const BRAND_ONLY = new Set(['brand-outro']);

const Watermark: React.FC<{ brand: BrandCard }> = ({ brand }) => {
  const { width, height } = useVideoConfig();
  const unit = Math.min(width, height) / 100;
  if (!brand.logoUrl) return null;
  return (
    <AbsoluteFill style={{ alignItems: 'flex-end', justifyContent: 'flex-start', padding: unit * 3.5, pointerEvents: 'none' }}>
      <Img src={resolveSrc(brand.logoUrl)} style={{ maxWidth: unit * 16, maxHeight: unit * 6, objectFit: 'contain', opacity: 0.85, filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.4))' }} />
    </AbsoluteFill>
  );
};

export const ListingVideo: React.FC<ListingVideoProps> = ({ variant, media, clipMedia, musicSrc, branded, brand }) => {
  const { fps } = useVideoConfig();
  const plan = planVariant(variant, fps);
  const text = planText(variant, plan.totalFrames, fps).filter((t) => branded || !BRAND_ONLY.has(t.style));
  const transitionAfter = new Map(plan.transitions.map((t) => [t.afterIndex, t]));
  const audio = variant.audio;
  const fadeIn = audio?.fadeIn ? Math.round(fps * 0.6) : 0;
  const fadeOut = audio?.fadeOut ? Math.round(fps * 1.5) : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <TransitionSeries>
        {plan.clips.map((clip, i) => {
          const t = transitionAfter.get(i);
          const source = variant.clips[i];
          return (
            <React.Fragment key={clip.clipId}>
              <TransitionSeries.Sequence durationInFrames={clip.sequenceFrames} name={`Clip ${i + 1}`}>
                {/* A generated clip is made from the photo already cut to this frame and crop, so it fills the frame as is. */}
                <ClipLayer media={clipMedia?.[clip.clipId] ?? media[clip.mediaId]} index={i} frames={clip.sequenceFrames} crop={clipMedia?.[clip.clipId] ? null : source.crop} />
              </TransitionSeries.Sequence>
              {t ? <TransitionSeries.Transition presentation={presentationFor(t.type)} timing={timingFor(t.type, t.frames)} /> : null}
            </React.Fragment>
          );
        })}
      </TransitionSeries>

      {branded && brand ? <Watermark brand={brand} /> : null}

      {text.map((t) => (
        <Sequence key={t.id} from={t.from} durationInFrames={t.durationInFrames} name={`Text: ${t.content.slice(0, 24)}`}>
          <TextItem style={t.style} content={t.content} position={t.position} durationInFrames={t.durationInFrames} brand={branded ? brand : null} />
        </Sequence>
      ))}

      {musicSrc && audio ? (
        <Audio
          src={resolveSrc(musicSrc)}
          loop
          volume={(f) => {
            const end = plan.totalFrames;
            const up = fadeIn ? interpolate(f, [0, fadeIn], [0, 1], { extrapolateRight: 'clamp' }) : 1;
            const down = fadeOut ? interpolate(f, [end - fadeOut, end], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
            return audio.volume * up * down;
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};

/** Length and frame size come from the timeline, so one composition serves every video. */
export const calculateListingVideoMetadata: CalculateMetadataFunction<ListingVideoProps> = ({ props }) => {
  const plan = planVariant(props.variant, FPS);
  const { width, height } = DIMENSIONS[props.format];
  return { durationInFrames: Math.max(1, plan.totalFrames), fps: FPS, width, height };
};
