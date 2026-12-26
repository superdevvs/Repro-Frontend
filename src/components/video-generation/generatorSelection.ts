import type { ImageUrlFields } from '@/utils/imageUrl';

export interface ShootOption {
  id: number;
  address: string;
  status: string;
  photo_count: number;
  thumbnail: string | null;
  created_at: string;
}

export interface MediaFile extends ImageUrlFields {
  id: number;
  filename: string;
  fileType?: string;
  mediaType?: string;
  created_at?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (...values: unknown[]) =>
  values.find((v): v is string => typeof v === 'string' && Boolean(v.trim()));

const integer = (value: unknown) => {
  const n = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value;
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : undefined;
};

// A page may be a bare list or a Laravel resource collection.
function* rows(pages: readonly unknown[]) {
  for (const page of pages) {
    const items = isRecord(page) ? page.data : page;
    if (!Array.isArray(items)) continue;
    for (const row of items) {
      if (!isRecord(row)) continue;
      const id = integer(row.id);
      if (id) yield { id, row };
    }
  }
}

export function parseShoots(pages: readonly unknown[]): ShootOption[] {
  const shoots = new Map<number, ShootOption>();
  for (const { id, row } of rows(pages)) {
    const edited = isRecord(row.media_summary) ? row.media_summary.editedUploaded : undefined;
    const preview = Array.isArray(row.preview_images) ? row.preview_images[0] : undefined;
    const count = [row.photo_count, row.photoCount, row.edited_photo_count, row.raw_photo_count,
      edited, row.files_count].map(integer).find(n => n !== undefined);
    shoots.set(id, {
      id,
      address: text(row.address, row.property_address) || 'Shoot #' + id,
      status: text(row.workflowStatus, row.workflow_status, row.status) || 'pending',
      photo_count: count ?? 0,
      thumbnail: text(row.thumbnail, row.hero_image, row.heroImage, row.cover_image, preview) ?? null,
      created_at: text(row.created_at, row.createdAt) || new Date().toISOString(),
    });
  }
  return Array.from(shoots.values()).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

export function parseImages(pages: readonly unknown[]): MediaFile[] {
  const files = new Map<number, MediaFile>();
  for (const { id, row } of rows(pages)) {
    if (files.has(id)) continue;
    const filename = text(row.filename, row.stored_filename) || 'file-' + id;
    const fileType = text(row.fileType, row.file_type, row.mime_type);
    if (!fileType?.toLowerCase().startsWith('image/') && !/\.(jpe?g|png|webp|tiff?|heic|heif)$/i.test(filename)) continue;
    files.set(id, {
      id, filename, fileType,
      url: text(row.url),
      path: text(row.path),
      thumb_url: text(row.thumb_url, row.thumb, row.thumbnail_url),
      medium_url: text(row.medium_url, row.medium, row.web_url),
      large_url: text(row.large_url, row.large, row.original_url),
      original_url: text(row.original_url, row.original),
      mediaType: text(row.mediaType, row.media_type),
      created_at: text(row.created_at, row.createdAt),
    });
  }
  return Array.from(files.values());
}

export function generatorError(error: unknown, validationFallback?: string) {
  const response = isRecord(error) && isRecord(error.response) ? error.response : undefined;
  const data = isRecord(response?.data) ? response.data : undefined;
  const validation = response?.status === 422;
  const fields = validation && isRecord(data?.errors)
    ? Object.values(data.errors).flat()
    : [];
  const fallback = validation && validationFallback ? validationFallback : isRecord(error) ? error.message : undefined;
  return { validation, message: text(...fields, data?.message, fallback) || 'Please try again.' };
}
