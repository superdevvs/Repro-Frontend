import type { TimelineVariant, VideoFormat } from '../types';

/**
 * Frame plan for one variant. The timeline says clip lengths add up to the video length and
 * every cut sits at the sum of the clips before it. Transitions are centred on their cut: the
 * outgoing clip is extended by half the transition and the incoming one by the other half, so
 * cut points (and therefore beat sync) never move and the total length never shrinks.
 */

export const FPS = 30;

export const DIMENSIONS: Record<VideoFormat, { width: number; height: number }> = {
  landscape: { width: 1920, height: 1080 },
  portrait: { width: 1080, height: 1920 },
};

export interface PlannedClip {
  clipId: string;
  mediaId: string;
  index: number;
  /** Frames this clip owns on the timeline, between its two cuts. */
  ownFrames: number;
  /** Frames its Sequence plays, including the halves of neighbouring transitions. */
  sequenceFrames: number;
  /** Absolute frame where its Sequence starts. */
  startFrame: number;
}

export interface PlannedTransition {
  afterIndex: number;
  type: string;
  frames: number;
}

export interface VideoPlan {
  fps: number;
  totalFrames: number;
  cuts: number[];
  clips: PlannedClip[];
  transitions: PlannedTransition[];
}

export function planVariant(variant: TimelineVariant, fps = FPS): VideoPlan {
  const cuts: number[] = [];
  let seconds = 0;
  for (const clip of variant.clips) {
    seconds += clip.duration;
    cuts.push(Math.round(seconds * fps));
  }
  const own = cuts.map((cut, i) => cut - (i === 0 ? 0 : cuts[i - 1]));

  const byClip = new Map(variant.transitions.map((t) => [t.afterClipId, t]));
  const transitions: PlannedTransition[] = [];
  const left = own.map(() => 0); // frames borrowed before a clip's first cut
  const right = own.map(() => 0); // frames borrowed after a clip's last cut
  variant.clips.slice(0, -1).forEach((clip, i) => {
    const t = byClip.get(clip.id);
    if (!t || t.type === 'cut' || clip.linkedToNext) return;
    // Never longer than either neighbour, so two transitions on one clip can not overlap.
    const frames = Math.min(Math.round(t.duration * fps), own[i], own[i + 1]);
    if (frames < 2) return;
    const before = Math.floor(frames / 2);
    right[i] = frames - before;
    left[i + 1] = before;
    transitions.push({ afterIndex: i, type: t.type, frames });
  });

  const clips: PlannedClip[] = variant.clips.map((clip, i) => ({
    clipId: clip.id,
    mediaId: clip.mediaId,
    index: i,
    ownFrames: own[i],
    sequenceFrames: own[i] + left[i] + right[i],
    startFrame: (i === 0 ? 0 : cuts[i - 1]) - left[i],
  }));

  return { fps, totalFrames: cuts[cuts.length - 1] ?? 0, cuts, clips, transitions };
}

/** Text items as absolute frame windows, clipped to the video. */
export function planText(variant: TimelineVariant, totalFrames: number, fps = FPS) {
  return variant.text
    .map((t) => {
      const from = Math.round(t.start * fps);
      const durationInFrames = Math.min(Math.round(t.duration * fps), totalFrames - from);
      return { ...t, from, durationInFrames };
    })
    .filter((t) => t.from < totalFrames && t.durationInFrames > 0);
}
