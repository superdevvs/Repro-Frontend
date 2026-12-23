import type { EditTool } from '@/services/lightboxAiEdits';
import type { MediaFile } from '@/hooks/useShootFiles';

export const galleryEditSections = [
  { id: 'virtualStaging', preset: 'virtual-staging', label: 'Virtual Staging' },
  { id: 'greenGrass', preset: 'green-grass', label: 'Green Grass' },
  { id: 'twilight', preset: 'twilight', label: 'Twilight' },
  { id: 'goldenHour', preset: 'golden-hour', label: 'Golden Hour' },
  { id: 'extendVertically', preset: 'extend-vertically', label: 'Extend Vertically' },
  { id: 'skyReplacement', preset: 'sky-replacement', label: 'Sky Replacement' },
  { id: 'declutter', preset: 'declutter', label: 'Declutter' },
  { id: 'holiday', preset: 'holiday', label: 'Christmas weather' },
] as const satisfies ReadonlyArray<{ id: string; preset: EditTool; label: string }>;

export type GalleryEditTab = typeof galleryEditSections[number]['id'];
export type GalleryEditGroup = { id: GalleryEditTab; label: string; files: MediaFile[] };

export function sectionForPreset(preset?: string | null) {
  return galleryEditSections.find(section => section.preset === preset);
}

/** Staff uploads used delivery types for these treatments before lightbox presets existed. */
const uploadedTreatments = new Map<string, GalleryEditTab>([
  ['virtual_staging', 'virtualStaging'], ['green_grass', 'greenGrass'], ['twilight', 'twilight'],
]);

export function groupEditedPhotos(files: MediaFile[], isVideo: (file: MediaFile) => boolean) {
  const otherFiles: MediaFile[] = [];
  const groups = new Map<GalleryEditTab, MediaFile[]>();
  for (const file of files) {
    const type = (file.media_type ?? '').toLowerCase();
    const photo = !file.isExtra && !['floorplan', 'iguide', 'extra', 'reference'].includes(type) && !isVideo(file);
    const preset = file.reference_only ? undefined : file.gallery_edit_preset;
    const tab = photo && (sectionForPreset(preset)?.id ?? uploadedTreatments.get(type));
    if (!tab) {
      otherFiles.push(file);
      continue;
    }
    const group = groups.get(tab);
    if (group) group.push(file);
    else groups.set(tab, [file]);
  }
  const sections: GalleryEditGroup[] = galleryEditSections.flatMap(({ id, label }) => {
    const members = groups.get(id);
    return members ? [{ id, label, files: members }] : [];
  });
  return { otherFiles, sections };
}
