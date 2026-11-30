import type { MediaFile } from '@/hooks/useShootFiles';
import type { ShootData } from '@/types/shoots';
import { buildMediaStacks, type MediaStack } from './mediaGridStacks';
import { isRawFile } from '@/services/rawPreviewService';
import { isVideoFile } from './mediaViewerFileTypes';

const single = (file: MediaFile): MediaStack => ({ id: file.id, coverFile: file, expectedSize: 1, files: [file] });

export function isOriginalRawPhoto(file: MediaFile): boolean {
  const type = String(file.media_type ?? '').toLowerCase();
  return (!file.workflowStage || file.workflowStage.toLowerCase() === 'todo')
    && !['edited', 'extra', 'reference', 'additional', 'iguide', 'floorplan'].includes(type)
    && !file.source_file_id && !file.reference_only && !file.is_ai_edited && !file.isAiEdited && !file.isExtra;
}

const captureTime = (file: MediaFile) => {
  const captured = file.captured_at?.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');
  return Date.parse(captured ?? '') || Date.parse(file.created_at ?? '') || 0;
};

// Build membership before search, service filtering and thumbnail sorting. Different photographers
// can reuse the same camera sequence. Explicit bracket numbers belong to the booked service.
export function buildRawPhotoStackIndex(files: MediaFile[], shoot: ShootData): Map<string, MediaStack> {
  const sizes = new Map<string, number | null>();
  for (const item of [...(shoot.serviceObjects ?? []), ...(shoot.serviceItems ?? shoot.service_items ?? [])]) {
    const id = item.shoot_service_id ?? item.shootServiceId;
    if (id == null) continue;
    const effective = item.effective_bracket_mode !== undefined ? item.effective_bracket_mode : item.effectiveBracketMode;
    if (effective !== undefined) sizes.set(String(id), Number(effective) > 1 ? Number(effective) : null);
  }
  const fallback = Number(shoot.bracketMode ?? shoot.package?.bracketMode);
  const byFile = new Map<string, MediaStack>();
  const scopes = new Map<string, { files: MediaFile[]; size: number | null; uploader: string; tagged: boolean }>();
  const uploadersWithTags = new Set<string>();
  for (const file of files) {
    const service = String(file.shoot_service_id ?? file.shootServiceId ?? '');
    const tagged = Number(file.bracket_group) > 0;
    const uploader = JSON.stringify([String(file.shoot_id ?? shoot.id), service, String(file.uploaded_by ?? '')]);
    if (tagged) uploadersWithTags.add(uploader);
    const size = service ? sizes.get(service) : fallback > 1 ? fallback : null;
    if ((service && size == null) || !isOriginalRawPhoto(file) || isVideoFile(file)) continue;
    if (!tagged && file.media_type?.toLowerCase() !== 'raw' && !isRawFile(file.filename)) continue;
    const scope = tagged ? JSON.stringify([String(file.shoot_id ?? shoot.id), service, 'tag', file.bracket_group]) : uploader;
    const group = scopes.get(scope) ?? { files: [], size: size ?? null, uploader, tagged };
    group.files.push(file);
    scopes.set(scope, group);
  }
  for (const [scope, group] of scopes) {
    if (!group.size && !group.tagged && uploadersWithTags.has(group.uploader)) continue;
    const sorted = group.files.sort((a, b) => captureTime(a) - captureTime(b)
      || a.filename.localeCompare(b.filename, undefined, { numeric: true }) || Number(a.id) - Number(b.id));
    for (const stack of buildMediaStacks(sorted, {
      shouldStackRawFiles: true, normalizedRawStackSize: group.size ?? (group.tagged ? 7 : null), includeTaggedPhotos: true,
    })) {
      if (stack.files.length < 2) continue;
      const scoped = { ...stack, id: scope + ':' + stack.id };
      for (const file of stack.files) byFile.set(file.id, scoped);
    }
  }
  return byFile;
}

export function visibleMediaStacks(files: MediaFile[], index?: ReadonlyMap<string, MediaStack>): MediaStack[] {
  const visible = new Map<string, MediaStack>();
  const included = new Set(files.map(file => file.id));
  for (const file of files) {
    const stack = index?.get(file.id);
    if (!stack) {
      visible.set(file.id, single(file));
    } else if (!visible.has(stack.id)) {
      visible.set(stack.id, { ...stack, files: stack.files.filter(member => included.has(member.id)), coverFile: file });
    }
  }
  return [...visible.values()];
}
