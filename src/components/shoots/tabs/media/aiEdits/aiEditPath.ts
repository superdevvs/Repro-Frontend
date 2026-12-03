import type { MediaViewerModel } from '../MediaViewerActions';
import { isRawFile } from '@/services/rawPreviewService';
import { isOriginalRawPhoto } from '../rawPhotoStacks';

export function aiEditPath(model: MediaViewerModel, authenticated: boolean, canEditRaw: boolean, file = model.currentFile) {
  const shootId = model.shoot?.id ?? file.shoot_id;
  const type = file.media_type?.toLowerCase();
  const current = file.id === model.currentFile.id;
  if (!authenticated || !model.isOpen || !shootId || (current ? model.isVid : model.isVideoFile(file)) ||
      (!(current ? model.isImg : model.isImageFile(file)) && !isRawFile(file.filename)) || file.is_hidden ||
      file.is_client_hidden || file.uses_watermark || file.reference_only || file.can_interact === false || ['floorplan', 'iguide', 'reference', 'extra', 'additional'].includes(type ?? '')) return null;
  const raw = canEditRaw && model.sourceTab !== 'edited' && isOriginalRawPhoto(file) && (model.sourceTab === 'uploaded' || type === 'raw' || isRawFile(file.filename));
  const delivered = model.sourceTab !== 'uploaded' && (model.sourceTab === 'edited' || type === 'edited' || ['completed', 'verified', 'delivered'].includes(file.workflowStage?.toLowerCase() ?? ''));
  return raw || delivered ? '/shoots/' + encodeURIComponent(shootId) + '/files/' + encodeURIComponent(file.id) + '/ai-edits' : null;
}
