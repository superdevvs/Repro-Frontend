import { createContext, useContext, useEffect } from 'react';
import type { EditJob } from '@/services/lightboxAiEdits';

export type ActivityJob = Pick<EditJob, 'id' | 'status'>;
export type ReportJobs = (path: string, jobs: ActivityJob[], replace?: boolean) => void;
export const EditActivityContext = createContext<{
  running: boolean;
  reportJobs: ReportJobs;
  beginTask: () => () => void;
} | null>(null);

export const useEditActivity = () => useContext(EditActivityContext);

/** Follow a live request or scene analysis for the lifetime of its existing observer. */
export function useEditTask(running: boolean) {
  const beginTask = useEditActivity()?.beginTask;
  useEffect(() => {
    if (running) return beginTask?.();
  }, [running, beginTask]);
}
