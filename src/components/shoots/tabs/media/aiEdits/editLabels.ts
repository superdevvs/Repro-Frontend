import { editLabels, sceneWorking, type EditJob, type EditScene } from '@/services/lightboxAiEdits';

export function jobLabel(job: EditJob) {
  if (job.undone_at) return 'Undone';
  if (job.status === 'published') return 'Saved';
  if (job.status === 'ready') return 'Draft ready';
  if (job.status === 'reconciling') return 'Checking provider status';
  if (job.status === 'publishing') return job.phase === 'undoing' ? 'Restoring gallery' : 'Saving edit';
  if (job.status === 'processing') {
    if (job.tool === 'extend-vertically' && ['processing', 'rendering'].includes(job.phase ?? 'processing')) return 'Extending vertically';
    if (job.phase === 'checking-staging') return 'Checking furniture and room layout';
    if (job.tool === 'virtual-staging' && ['processing', 'rendering'].includes(job.phase ?? 'processing')) return 'Staging the room';
    const phases: Record<string, string> = { merging: 'Merging exposures', preparing: 'Preparing photo', downloading: 'Saving result', rendering: 'Creating edit', finalizing: 'Saving result' };
    return phases[job.phase ?? ''] ?? ('Creating ' + editLabels[job.tool].toLowerCase());
  }
  return job.status.charAt(0).toUpperCase() + job.status.slice(1);
}

export function sceneLabel(scene: EditScene) {
  if (scene.scene === 'exterior') return 'Exterior';
  if (scene.scene === 'interior') return 'Interior';
  return sceneWorking(scene) ? 'Detecting scene…' : 'Choose scene';
}
