import { useEffect, useMemo, useState } from 'react';
import { studioWorkspaceService } from '@/services/studioWorkspaceService';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import type { Recipe } from './reelModel';
import { mapMaster, diagramKey } from './reelMap';

export type Diagram = { shootId: number; fileId: number; url: string };

export function useReelMap(
  recipe: Recipe | undefined,
  editing: boolean,
  check: () => AbortSignal,
  urls: Record<string, string>,
) {
  const source = mapMaster(recipe);
  const enabled = !!source && (editing || !!recipe.floorplan);
  const template = recipe?.id;
  const workspace = enabled ? source.workspace : undefined;
  const clip = enabled ? source.id : undefined;
  const key = workspace && [workspace, clip, template].join(':');
  const [attempt, retry] = useState(0);
  const [state, set] = useState<{ key: string; diagram?: Diagram; error?: string }>();
  useEffect(() => {
    set(undefined);
    if (!key) return;
    const controller = new AbortController();
    let url: string | undefined;
    async function load() {
      try {
        const signal = AbortSignal.any([controller.signal, check()]);
        const job = await studioWorkspaceService.get(workspace);
        signal.throwIfAborted();
        const tour = job.config.timeline?.continuousReel;
        const shootId = job.shootId ?? job.media[0]?.shootId;
        const fileId = Number(/^file:(\d+)$/.exec(tour?.floorplanMediaId ?? '')?.[1]);
        if (
          job.id !== workspace ||
          job.status !== 'completed' ||
          !job.videoFiles?.clips?.[clip] ||
          tour?.templateId !== template ||
          !shootId ||
          !Number.isSafeInteger(fileId) ||
          fileId <= 0 ||
          job.media.some((photo) => photo.shootId !== shootId)
        )
          throw Error('Unavailable');
        const blob = await studioVideoService.reelDiagram(shootId, fileId, signal);
        signal.throwIfAborted();
        url = URL.createObjectURL(blob);
        const image = new Image();
        image.src = url;
        await image.decode();
        signal.throwIfAborted();
        check().throwIfAborted();
        set({ key, diagram: { shootId, fileId, url } });
      } catch (err) {
        if (controller.signal.aborted) return;
        const status = (err as { response?: { status: number } })?.response?.status;
        set({
          key,
          error:
            status === 422
              ? 'This plan does not have enough clear wall lines for a map. You can keep the tour without an inset.'
              : status === 403 || status === 404
                ? 'The selected floor plan is no longer available to this account.'
                : 'Could not open the protected floor plan. Retry or continue without a map.',
        });
      }
    }
    void load();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [key, workspace, clip, template, attempt, check]);
  const current = key && state?.key === key ? state : undefined;
  const expected = recipe?.floorplan && diagramKey(recipe.floorplan);
  const mismatch = !!current?.diagram && !!expected && diagramKey(current.diagram) !== expected;
  const diagram = mismatch ? undefined : current?.diagram;
  const error = mismatch ? 'The saved floor plan no longer matches the generated tour.' : current?.error;
  const playable = useMemo(
    () => (expected && diagram ? { ...urls, [expected]: diagram.url } : urls),
    [urls, expected, diagram],
  );
  return { available: !!source, diagram, error, urls: playable, retry: () => retry((n) => n + 1) };
}
