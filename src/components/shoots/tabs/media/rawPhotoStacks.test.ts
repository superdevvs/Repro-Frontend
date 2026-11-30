import { describe, expect, it } from 'vitest';
import type { MediaFile } from '@/hooks/useShootFiles';
import type { ShootData } from '@/types/shoots';
import { buildRawPhotoStackIndex, visibleMediaStacks } from './rawPhotoStacks';

const shoot = { id: '1', bracketMode: 5, serviceItems: [
  { shoot_service_id: '11', effective_bracket_mode: 3 },
  { shoot_service_id: '12', effective_bracket_mode: 5 },
  { shoot_service_id: '13', effective_bracket_mode: null },
] } as ShootData;
const exposure = (id: number, service: number, extra: Partial<MediaFile> = {}): MediaFile => ({
  id: String(id), filename: 'DSC' + id + '.jpg', media_type: 'raw', shoot_service_id: service,
  uploaded_by: 8, workflowStage: 'todo', ...extra,
});

describe('raw photo stack membership', () => {
  it('honors per-service 3x and 5x chunks when services reuse a group number and tags cover original JPEGs', () => {
    const files = Array.from({ length: 15 }, (_, i) => exposure(i + 1, i < 6 ? 11 : i < 13 ? 12 : 13, {
      bracket_group: 1, media_type: 'photo', uploaded_by: i % 2 ? 4 : 8,
    }));
    const index = buildRawPhotoStackIndex(files, shoot);
    expect(visibleMediaStacks(files, index).map(s => s.files.map(f => +f.id))).toEqual([
      [1, 2, 3], [4, 5, 6], [7, 8, 9, 10, 11], [12, 13], [14], [15],
    ]);
  });
  it('separates untagged exposures by uploader, filters derivatives and preserves full membership during search', () => {
    const files = [exposure(1, 11), exposure(2, 11, { uploaded_by: 9 }), exposure(3, 11), exposure(4, 11),
      exposure(5, 11, { media_type: 'photo' }), exposure(6, 11, { source_file_id: 5 })];
    const index = buildRawPhotoStackIndex(files, shoot);
    expect(index.get('3')?.files.map(f => f.id)).toEqual(['1', '3', '4']);
    expect(['2', '5', '6'].map(id => index.has(id))).toEqual([false, false, false]);
    const [filtered] = visibleMediaStacks([files[3], files[2]], index);
    expect(filtered.coverFile.id).toBe('4');
    expect(filtered.files.map(f => f.id)).toEqual(['3', '4']);
  });
});
