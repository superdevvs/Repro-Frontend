import { useMemo } from 'react';
import { Player } from '@remotion/player';
import { LIBRARY_PHOTOS } from '@/components/studio/v4/videoLibrarySamples';
import { ListingVideo, type ListingVideoProps } from '../compositions/ListingVideo';
import { DIMENSIONS, FPS, planVariant } from '../compositions/plan';
import type { PresetClipEffect, VideoEffectPreset } from '../types';
import { planVideoStyle, type VideoStylePhoto } from '../videoStylePlanner';
import type { VideoStyle } from '../videoStyles';

const exampleMedia = {
  front: LIBRARY_PHOTOS.front,
  exterior: LIBRARY_PHOTOS.exterior,
  living: LIBRARY_PHOTOS.interior,
  kitchen: LIBRARY_PHOTOS.kitchen,
  detail: LIBRARY_PHOTOS.detail,
  dusk: LIBRARY_PHOTOS.dusk,
  plan: '/images/delivery-spotlight/floorplan.webp',
  staged: LIBRARY_PHOTOS.staged,
};

const examplePhotos: VideoStylePhoto[] = [
  { mediaId: 'front', scene: 'exterior', isFront: true, room: 'front exterior', tags: ['shopfront', 'before'] },
  { mediaId: 'exterior', scene: 'exterior', room: 'backyard', tags: ['outdoor', 'land', 'neighborhood'] },
  { mediaId: 'living', scene: 'interior', room: 'living', tags: ['feature', 'showroom'], level: '1', unit: 'A' },
  { mediaId: 'kitchen', scene: 'interior', room: 'kitchen', tags: ['in-progress'], level: '1', unit: 'A' },
  { mediaId: 'detail', scene: 'interior', room: 'living', tags: ['detail'], level: '2', unit: 'B' },
  { mediaId: 'dusk', scene: 'exterior', room: 'rear exterior', tags: ['twilight', 'view', 'completed'] },
  { mediaId: 'plan', scene: 'unknown', tags: ['floor-plan'] },
];

function effectExample(effect: VideoEffectPreset): PresetClipEffect {
  const input = effect.input;
  const refs = effect.slug === 'floor-plan-locator' ? ['plan']
    : ['staging-compare', 'renovation-concept-reveal'].includes(effect.slug) ? ['staged'] : ['kitchen', 'detail'];
  return {
    preset: effect.slug,
    ...(input?.referenceCount ? { referenceMediaIds: refs.slice(0, input.referenceCount) } : {}),
    ...(input?.anchor ? { anchor: { x: .55, y: .48 } } : {}),
    ...(input?.endAnchor ? { endAnchor: { x: .44, y: .5 } } : {}),
    ...(input?.pathMinPoints ? { path: [{ x: .26, y: .58 }, { x: .5, y: .34 }, { x: .75, y: .58 }] } : {}),
    ...(input?.label ? { label: effect.slug === 'feature-pin' ? 'Feature detail' : 'Sample property' } : {}),
  };
}

export default function VideoLibraryDemo({ effect, style, poster }: { effect?: VideoEffectPreset; style?: VideoStyle; poster: string }) {
  const props = useMemo<ListingVideoProps>(() => {
    const media: ListingVideoProps['media'] = Object.fromEntries(Object.entries({ ...exampleMedia, source: poster }).map(([id, src]) => [id, { src, kind: 'image' as const }]));
    if (style) {
      const { timeline } = planVideoStyle(style, examplePhotos, {
        fields: {
          address: 'Sample property', propertyFacts: 'Open living spaces', listingDetails: 'New to market',
          openHouse: 'Saturday · 1–3 PM', price: 'Sample asking price', launch: 'Launching soon',
          soldDetails: 'Sale confirmed', callToAction: 'Explore the property',
        },
      });
      return { variant: timeline.variants[0], format: timeline.format, media, branded: false, musicSrc: null };
    }
    return {
      format: 'landscape', media, branded: false, musicSrc: null,
      variant: { name: 'Sample effect', clips: [{ id: 'sample', mediaId: 'source', duration: 4, effect: effect ? effectExample(effect) : null }], transitions: [], text: [], audio: null },
    };
  }, [effect, poster, style]);

  const { width, height } = DIMENSIONS[props.format];
  const frames = planVariant(props.variant, FPS).totalFrames;
  if (frames < 1) return <img className="v4-video-preset-poster" src={poster} alt="" />;
  const previewWidth = props.format === 'portrait' ? 'min(100%, 26dvh)' : '100%';
  return <div className="v4-video-preset-player">
    <Player component={ListingVideo} inputProps={props} durationInFrames={frames} fps={FPS}
      compositionWidth={width} compositionHeight={height} controls loop acknowledgeRemotionLicense
      style={{ width: previewWidth, marginInline: 'auto', aspectRatio: `${width} / ${height}` }} />
  </div>;
}
