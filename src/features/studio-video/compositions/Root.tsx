import type React from 'react';
import { Composition } from 'remotion';
import { DEMO_PROPS } from './demo';
import { calculateListingVideoMetadata, ListingVideo, type ListingVideoProps } from './ListingVideo';
import { DIMENSIONS, FPS } from './plan';

/** Composition registry for the server renderer and Remotion Studio. Not part of the app bundle. */
export const StudioVideoRoot: React.FC = () => (
  <Composition
    id="ListingVideo"
    component={ListingVideo}
    defaultProps={DEMO_PROPS}
    calculateMetadata={calculateListingVideoMetadata}
    durationInFrames={FPS * 30}
    fps={FPS}
    width={DIMENSIONS.landscape.width}
    height={DIMENSIONS.landscape.height}
  />
);
