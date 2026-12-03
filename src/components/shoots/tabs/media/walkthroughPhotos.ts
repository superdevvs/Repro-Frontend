import type { MediaFile } from '@/hooks/useShootFiles';
import { isRawFile } from '@/services/rawPreviewService';
import { canReorderMediaFile } from './mediaPresentationPermissions';
import { isImageFile, isVideoFile } from './mediaViewerFileTypes';

const PHOTO_TYPES = new Set(['', 'edited', 'image', 'drone']);
const EDITED_STAGES = new Set(['completed', 'verified']);
const UNAVAILABLE_STATES = new Set(['invalid', 'offline', 'missing']);

export function getWalkthroughPhotos(files: MediaFile[], role?: string): MediaFile[] {
  return files.filter(file => {
    const id = Number(file.id);
    const scan = file.scan_status ?? file.scanStatus;
    return Number.isSafeInteger(id) && id > 0
      && PHOTO_TYPES.has(String(file.media_type ?? '').trim().toLowerCase())
      && EDITED_STAGES.has(String(file.workflowStage ?? '').trim().toLowerCase())
      && [null, undefined, 'clean'].includes(scan)
      && !file.is_hidden && !file.is_client_hidden && !file.isExtra && !file.reference_only && !file.media_error
      && !UNAVAILABLE_STATES.has(String(file.media_state ?? '').toLowerCase())
      && !isRawFile(file.filename) && !isVideoFile(file) && isImageFile(file)
      && canReorderMediaFile(file, role);
  });
}
