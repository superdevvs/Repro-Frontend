import type { V4Workspace } from '@/components/studio/v4/types';
import { studioVideoService as video } from '@/features/studio-video/studioVideoService';
import { editorTemplateId } from './verticals';

export function sameGeneration(order: V4Workspace, next: V4Workspace) {
  return (
    order.id === next.id &&
    order.operationReceipt?.id === next.operationReceipt?.id &&
    (order.operationReceipt?.attempt ?? 1) === (next.operationReceipt?.attempt ?? 1)
  );
}

type EditorContext = { template: number; listing?: string; project?: string; film?: string };

export async function setTakeNotification(job: V4Workspace, enabled: boolean, context: EditorContext) {
  const operationId = job.operationReceipt?.id;
  if (!operationId || job.version == null) throw Error('Refresh this order to set a notification.');
  // A tour opened from the library can belong to a different template than the editor.
  const tour = job.config.timeline?.continuousReel;
  const template = tour ? editorTemplateId(tour.templateId) : context.template;
  const sameEdit = template === context.template;
  const next = await video.setVideoNotification(job.id, {
    enabled,
    operationId,
    version: job.version,
    template,
    listing: sameEdit ? context.listing || undefined : undefined,
    project: sameEdit ? context.project || undefined : undefined,
    film: sameEdit ? context.film || undefined : undefined,
  });
  if (!sameGeneration(job, next)) {
    throw Error('This generation has changed. Refresh the order before setting an alert.');
  }
  return next;
}
