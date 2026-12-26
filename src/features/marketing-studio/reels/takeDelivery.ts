import { useEffect, useRef } from 'react';
import type { V4Workspace } from '@/components/studio/v4/types';
import type { VideoTimeline } from '@/features/studio-video/types';
import type { Source } from './reelModel';
import { completedMaster, orderSignature, sameContinuousOrder, type Master } from './continuous';

type Delivery = {
  id: string;
  scope: string;
  order: string;
  start: number;
  submitted: boolean;
};

export function confirmedOrder(job: V4Workspace, validated: VideoTimeline) {
  const variants = job.config.timeline?.variants;
  return (
    variants?.length === 1 &&
    variants[0].name === 'Reel takes' &&
    (validated.continuousReel
      ? sameContinuousOrder(validated, job.config.timeline)
      : orderSignature(job.config.timeline) === orderSignature(validated))
  );
}

export function takeSources(job: V4Workspace, ids: string[]): Source[] {
  return ids.map((id, i) => ({
    kind: 'generated',
    id,
    workspace: job.id,
    name: job.name + ' · ' + (i + 1),
    duration: 5,
  }));
}

// Only a checkout started from this exact edit can update it automatically. An older,
// reopened or incomplete order is always available for manual comparison and import.
export function useTakeDelivery(
  scope: string | undefined,
  job: V4Workspace | undefined,
  check: () => AbortSignal,
  onClips: (start: number, clips: Source[], master?: Master) => void,
) {
  const delivery = useRef<Delivery>();
  const clear = () => {
    delivery.current = undefined;
  };
  const reviewed = (draft: V4Workspace, timeline: VideoTimeline, start: number) => {
    delivery.current =
      scope && draft.status === 'draft'
        ? { id: draft.id, scope, order: orderSignature(timeline), start, submitted: false }
        : undefined;
  };
  const submit = () => {
    if (delivery.current) delivery.current.submitted = true;
  };
  const order = delivery.current;
  const eligible = !!order && order.scope === scope && order.id === job?.id;
  useEffect(() => {
    const current = delivery.current;
    if (!current) return;
    if (!eligible || job.status === 'failed' || job.status === 'cancelled') {
      clear();
      return;
    }
    if (!current.submitted || job.status !== 'completed') return;
    // Consume before invoking the editor, including during strict-mode rerenders.
    clear();
    const variants = job.config.timeline?.variants;
    if (variants?.length !== 1 || variants[0].name !== 'Reel takes') return;
    const clips = variants[0].clips;
    if (
      !clips.length ||
      orderSignature(job.config.timeline) !== current.order ||
      new Set(clips.map((c) => c.id)).size !== clips.length ||
      (!job.config.timeline.continuousReel && !clips.every((c) => job.videoFiles?.clips?.[c.id]))
    )
      return;
    try {
      if (check().aborted) return;
    } catch {
      return;
    }
    if (job.config.timeline.continuousReel) {
      const master = completedMaster(job);
      if (master) onClips(0, [master.source], master);
      return;
    }
    onClips(
      current.start,
      takeSources(
        job,
        clips.map((c) => c.id),
      ),
    );
  }, [eligible, job, check, onClips]);
  return { clear, reviewed, submit, eligible };
}
