import type React from 'react';
import { AbsoluteFill, Easing, interpolate } from 'remotion';
import { linearTiming } from '@remotion/transitions';
import type { TransitionPresentation, TransitionPresentationComponentProps, TransitionTiming } from '@remotion/transitions';

/**
 * Transition library. Each type is one presentation that knows how to draw the exiting and
 * entering scene for a given progress (0..1). Easing lives in the timing so every transition
 * accelerates out of the first shot and settles into the next instead of moving linearly.
 */

type Props = { kind: string };
type Comp = React.FC<TransitionPresentationComponentProps<Props>>;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const Dissolve: Comp = ({ children, presentationDirection, presentationProgress }) => (
  <AbsoluteFill style={{ opacity: presentationDirection === 'entering' ? presentationProgress : 1 }}>{children}</AbsoluteFill>
);

/** Dip to a colour: the first half fades the old shot to the colour, the second half fades the new one in. */
const Dip: Comp = ({ children, presentationDirection, presentationProgress, passedProps }) => {
  const colour = passedProps.kind === 'dip-white' ? '#fbfaf7' : '#050505';
  const exiting = presentationDirection === 'exiting';
  const sceneOpacity = exiting
    ? interpolate(presentationProgress, [0, 0.5], [1, 0], clamp)
    : interpolate(presentationProgress, [0.5, 1], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ backgroundColor: exiting ? colour : 'transparent' }}>
      <AbsoluteFill style={{ opacity: sceneOpacity }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Slide: the new shot slides over a held, slightly darkened old shot. */
const Slide: Comp = ({ children, presentationDirection, presentationProgress }) => {
  if (presentationDirection === 'exiting') {
    return (
      <AbsoluteFill style={{ scale: String(interpolate(presentationProgress, [0, 1], [1, 0.96])) }}>
        {children}
        <AbsoluteFill style={{ backgroundColor: 'black', opacity: interpolate(presentationProgress, [0, 1], [0, 0.35]) }} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ translate: `${interpolate(presentationProgress, [0, 1], [100, 0])}% 0`, boxShadow: '-24px 0 48px rgba(0,0,0,0.35)' }}>
      {children}
    </AbsoluteFill>
  );
};

/** Push: both shots travel together, like a camera dolly sideways. */
const Push: Comp = ({ children, presentationDirection, presentationProgress }) => {
  const x = presentationDirection === 'exiting'
    ? interpolate(presentationProgress, [0, 1], [0, -100])
    : interpolate(presentationProgress, [0, 1], [100, 0]);
  return <AbsoluteFill style={{ translate: `${x}% 0` }}>{children}</AbsoluteFill>;
};

/** Zoom-through: fly into the old shot and land in the new one. */
const ZoomThrough: Comp = ({ children, presentationDirection, presentationProgress }) => {
  if (presentationDirection === 'exiting') {
    return (
      <AbsoluteFill style={{
        scale: String(interpolate(presentationProgress, [0, 1], [1, 1.7])),
        opacity: interpolate(presentationProgress, [0.35, 0.75], [1, 0], clamp),
        filter: `blur(${interpolate(presentationProgress, [0.2, 0.8], [0, 14], clamp)}px)`,
      }}>{children}</AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{
      scale: String(interpolate(presentationProgress, [0, 1], [0.82, 1])),
      opacity: interpolate(presentationProgress, [0.3, 0.7], [0, 1], clamp),
      filter: `blur(${interpolate(presentationProgress, [0.3, 1], [10, 0], clamp)}px)`,
    }}>{children}</AbsoluteFill>
  );
};

/** Whip pan: both shots travel as one fast pan with motion blur peaking at the cut. */
const WhipPan: Comp = ({ children, presentationDirection, presentationProgress }) => {
  const blur = interpolate(presentationProgress, [0, 0.5, 1], [0, 36, 0]);
  const x = presentationDirection === 'exiting'
    ? interpolate(presentationProgress, [0, 1], [0, -100])
    : interpolate(presentationProgress, [0, 1], [100, 0]);
  return (
    <AbsoluteFill style={{ translate: `${x}% 0`, filter: `blur(${blur}px)` }}>{children}</AbsoluteFill>
  );
};

/** Light leak: a warm film flare washes over a dissolve. */
const LightLeak: Comp = ({ children, presentationDirection, presentationProgress }) => {
  const flare = interpolate(presentationProgress, [0, 0.5, 1], [0, 0.85, 0]);
  if (presentationDirection === 'exiting') return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: interpolate(presentationProgress, [0.25, 0.75], [0, 1], clamp) }}>{children}</AbsoluteFill>
      <AbsoluteFill style={{
        opacity: flare,
        mixBlendMode: 'screen',
        background: `radial-gradient(ellipse 70% 90% at ${interpolate(presentationProgress, [0, 1], [10, 80])}% 40%, rgba(255,186,110,0.95), rgba(255,120,60,0.55) 40%, rgba(255,80,40,0) 75%)`,
      }} />
    </AbsoluteFill>
  );
};

/** Speed ramp: the old shot surges forward, the new one decelerates into place. */
const SpeedRamp: Comp = ({ children, presentationDirection, presentationProgress }) => {
  if (presentationDirection === 'exiting') {
    return (
      <AbsoluteFill style={{
        scale: String(interpolate(presentationProgress, [0, 1], [1, 1.25], { easing: Easing.in(Easing.cubic) })),
        filter: `blur(${interpolate(presentationProgress, [0.3, 1], [0, 8], clamp)}px)`,
      }}>{children}</AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{
      opacity: interpolate(presentationProgress, [0.4, 0.6], [0, 1], clamp),
      scale: String(interpolate(presentationProgress, [0.4, 1], [1.2, 1], { ...clamp, easing: Easing.out(Easing.cubic) })),
      filter: `blur(${interpolate(presentationProgress, [0.4, 1], [8, 0], clamp)}px)`,
    }}>{children}</AbsoluteFill>
  );
};

const COMPONENTS: Record<string, Comp> = {
  dissolve: Dissolve,
  'dip-black': Dip,
  'dip-white': Dip,
  slide: Slide,
  push: Push,
  'zoom-through': ZoomThrough,
  'whip-pan': WhipPan,
  'light-leak': LightLeak,
  'speed-ramp': SpeedRamp,
};

/** Easing per transition: soft for dissolves, snappy for movement. */
const EASING: Record<string, (t: number) => number> = {
  dissolve: Easing.bezier(0.33, 0, 0.2, 1),
  'dip-black': Easing.inOut(Easing.sin),
  'dip-white': Easing.inOut(Easing.sin),
  slide: Easing.bezier(0.16, 1, 0.3, 1),
  push: Easing.bezier(0.7, 0, 0.2, 1),
  'zoom-through': Easing.bezier(0.6, 0, 0.25, 1),
  'whip-pan': Easing.bezier(0.8, 0, 0.2, 1),
  'light-leak': Easing.inOut(Easing.quad),
  'speed-ramp': Easing.linear,
};

export const TRANSITION_TYPES = Object.keys(COMPONENTS);

export function presentationFor(type: string): TransitionPresentation<Props> {
  const kind = COMPONENTS[type] ? type : 'dissolve';
  return { component: COMPONENTS[kind], props: { kind } };
}

export function timingFor(type: string, frames: number): TransitionTiming {
  return linearTiming({ durationInFrames: frames, easing: EASING[type] ?? EASING.dissolve });
}
