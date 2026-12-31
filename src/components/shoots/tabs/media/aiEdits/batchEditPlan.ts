import { currentRecipe, editWorking, sameEditSettings, type EditCatalog, type EditSettings, type EditTool } from '@/services/lightboxAiEdits';

export type BatchSource = { catalog?: EditCatalog; error?: string };
export type PhotoMark = { tool: EditTool; signature: string; settings: EditSettings };

export function sharedSettings(settings: EditSettings): EditSettings {
  const { room_type, style, sky, ratio, snow, decorations, santa, video } = settings;
  return Object.fromEntries(Object.entries({ room_type, style, sky, ratio, snow, decorations, santa, video }).filter(([, value]) => value !== undefined));
}

export function batchEditPlan(ids: string[], sources: Record<string, BatchSource>, tool: EditTool | undefined,
  settings: EditSettings, marks: Record<string, PhotoMark>, destination = sources[ids[0]]?.catalog?.destination) {
  const signatures = new Set<string>();
  const needsPreview = new Set<string>();
  let remaining = Infinity;
  let reason = '';
  const photos = [];
  for (const id of ids) {
    const source = sources[id];
    const catalog = source?.catalog;
    if (!tool || !catalog?.source.signature) {
      reason ||= source?.error || (tool ? 'Checking selected photos…' : 'Choose a preset.');
      continue;
    }
    if (catalog.destination !== destination) {
      reason ||= 'Choose photos with the same edit mode and release status.';
      continue;
    }
    const signature = catalog.source.signature;
    if (signatures.has(signature)) {
      reason ||= 'Two selected photos belong to the same exposure stack. Select one frame from that stack.';
      continue;
    }
    signatures.add(signature);
    const mark = marks[id];
    const options = { ...settings, ...(mark?.tool === tool && mark.signature === signature ? mark.settings : {}) };
    const allowance = catalog.tools.find(entry => entry.id === tool);
    if (allowance?.batch_limit && ids.length > allowance.batch_limit) {
      reason ||= 'Select up to ' + allowance.batch_limit + ' photos per batch.';
    }
    const existing = catalog.jobs.some(job => job.tool === tool && !job.parent_id && job.source_version === catalog.source.version &&
      job.source_signature === signature && currentRecipe(job, allowance, catalog.scene) &&
      sameEditSettings(job.settings, options) && (editWorking(job) || job.has_preview));
    if (!existing) {
      if (!catalog.scene.tools.includes(tool)) reason ||= 'This preset is unavailable for one or more selected photos.';
      else if (!allowance?.enabled && (allowance?.remaining !== 0 || allowance?.quota_exhausted === false)) reason ||= allowance?.reason || 'This preset is unavailable.';
      else if (tool === 'declutter' && !options.regions?.length) reason ||= 'Mark the objects to remove on each selected photo.';
      needsPreview.add(id);
    }
    if (!allowance?.unlimited) remaining = Math.min(remaining, allowance?.remaining ?? 0);
    photos.push({ file_id: Number(id), source_kind: catalog.source.kind, source_signature: signature, source_version: catalog.source.version, settings: options });
  }
  const newPreviews = needsPreview.size;
  const quotaShortfall = !reason && newPreviews > remaining;
  if (quotaShortfall) reason ||= `This selection needs ${newPreviews} new previews. You have ${remaining} remaining.`;
  if (!ids.length) reason = 'Select photos from All media.';
  return { photos, needsPreview, newPreviews, remaining, reason, quotaShortfall };
}
