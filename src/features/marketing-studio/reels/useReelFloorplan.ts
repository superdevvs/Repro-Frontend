import { useEffect, useState } from 'react';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import type { ReelFloorplan } from './continuous';

// A plan establishes room adjacency. It is never offered as editable footage.
export function useReelFloorplan(shootId?: number) {
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    shootId: number;
    plans: ReelFloorplan[];
    selected?: ReelFloorplan;
    error?: boolean;
  }>();
  useEffect(() => {
    setResult(undefined);
    if (!shootId) return;
    const controller = new AbortController();
    studioVideoService
      .reelFloorplans(shootId, controller.signal)
      .then((plans) => {
        if (!controller.signal.aborted)
          setResult({ shootId, plans: plans.map((plan) => ({ ...plan, shootId })) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ shootId, plans: [], error: true });
      });
    return () => controller.abort();
  }, [shootId, retry]);
  const current = shootId && result?.shootId === shootId ? result : undefined;
  return {
    shootId,
    current,
    retry: () => setRetry((count) => count + 1),
    choose: (id: string) => {
      if (current) setResult({ ...current, selected: current.plans.find((p) => String(p.fileId) === id) });
    },
  };
}
