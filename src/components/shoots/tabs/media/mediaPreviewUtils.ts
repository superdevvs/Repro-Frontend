import { type MediaFile } from '@/hooks/useShootFiles';
import { isPlaceholderImageUrl, normalizeImageUrl } from '@/utils/imageUrl';
import { API_BASE_URL } from '@/config/env';

export type MediaImageSize = 'thumb' | 'grid' | 'web' | 'medium' | 'large' | 'original';

export const buildMediaFilesFingerprint = (files: MediaFile[]) => JSON.stringify(
  files.map((file) => ({
    id: file.id,
    filename: file.filename,
    storedFilename: file.stored_filename,
    revision: file.media_revision,
    galleryPreset: file.gallery_edit_preset,
    sortOrder: file.sort_order,
    capturedAt: file.captured_at,
    createdAt: file.created_at,
    canDelete: file.can_delete,
    canManageVisibility: file.can_manage_visibility,
    canSetHero: file.can_set_hero,
    canDownload: file.can_download,
    curationScope: file.media_curation_scope,
    isHidden: file.is_hidden,
    isCover: file.is_cover,
    shootServiceId: file.shoot_service_id ?? file.shootServiceId,
    url: file.url,
    path: file.path,
    mediaType: file.media_type,
    workflowStage: file.workflowStage,
    thumb: file.thumb,
    medium: file.medium,
    large: file.large,
    original: file.original,
    webUrl: file.web_url,
    thumbnailPath: file.thumbnail_path,
    webPath: file.web_path,
    watermarkedThumbnailPath: file.watermarked_thumbnail_path,
    watermarkedWebPath: file.watermarked_web_path,
    placeholderPath: file.placeholder_path,
    processedAt: file.processed_at,
    isAiEdited: file.is_ai_edited ?? file.isAiEdited,
    aiEditingJobId: file.ai_editing_job_id ?? file.aiEditingJobId,
    aiEditingMetadata: file.ai_editing_metadata ?? file.aiEditingMetadata,
    mediaState: file.media_state,
    mediaError: file.media_error,
  })),
);

const RAW_EXTENSIONS = /\.(nef|cr2|cr3|arw|dng|raf|rw2|orf|pef|srw|3fr|iiq)$/;

const isRawMediaFile = (file: MediaFile): boolean => {
  const name = (file.filename || '').toLowerCase();
  const mime = (file.fileType || '').toLowerCase();
  const mediaType = (file.media_type || '').toLowerCase();

  return (
    mediaType === 'raw' ||
    RAW_EXTENSIONS.test(name) ||
    mime.includes('nef') ||
    mime.includes('dng') ||
    mime.includes('cr2') ||
    mime.includes('cr3') ||
    mime.includes('arw') ||
    mime.includes('raf') ||
    mime.includes('raw')
  );
};

const hasProcessedRawPreview = (file: MediaFile): boolean =>
  Boolean(file.thumbnail_path || file.thumb || file.medium || file.web_path);

const getPreviewImageList = (file: MediaFile): string[] => {
  const raw = Array.isArray(file.previewImages)
    ? file.previewImages
    : Array.isArray(file.preview_images)
      ? file.preview_images
      : [];
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const candidate of raw) {
    const normalized = normalizeImageUrl(String(candidate || '').trim());
    if (!normalized || isPlaceholderImageUrl(normalized) || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    urls.push(normalized);
  }

  return urls;
};

const hasPreviewableImageFile = (file: MediaFile): boolean => {
  const mediaType = (file.media_type || '').toLowerCase();
  if (mediaType === 'floorplan' && (getPreviewImageList(file).length > 0 || hasProcessedRawPreview(file))) {
    return true;
  }

  if ((mediaType === 'raw' || mediaType === 'image') && hasProcessedRawPreview(file)) {
    return true;
  }

  const name = (file.filename || '').toLowerCase();
  if (RAW_EXTENSIONS.test(name)) return false;

  const mime = (file.fileType || '').toLowerCase();
  const rawMime =
    mime.includes('nef') ||
    mime.includes('dng') ||
    mime.includes('cr2') ||
    mime.includes('cr3') ||
    mime.includes('arw') ||
    mime.includes('raf') ||
    mime.includes('raw');
  if (rawMime) return false;

  if (mime.startsWith('image/')) return true;
  return /\.(jpg|jpeg|png|gif|webp|tiff|tif|heic|heif)$/i.test(name);
};

const getStrictResolvedUrls = (
  file: MediaFile,
  keys: Array<keyof MediaFile>,
): string[] => {
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const key of keys) {
    const candidate = file[key];
    if (!candidate) {
      continue;
    }

    const value = String(candidate).trim();
    if (!value || isPlaceholderImageUrl(value)) {
      continue;
    }

    const normalized = normalizeImageUrl(value);
    if (!normalized || seen.has(normalized)) {
      continue;
    }

    seen.add(normalized);
    urls.push(normalized);
  }

  return urls;
};

const getStrictThumbCandidates = (file: MediaFile): string[] =>
  [
    ...getPreviewImageList(file),
    ...getStrictResolvedUrls(file, [
      'thumb_url',
      'thumb',
      'thumbnail_url',
      'thumbnail_path',
      'watermarked_thumbnail_path',
    ]),
  ];

/**
 * The 600px grid rendition (600x400 on a 3:2 frame, Q85, Lanczos + unsharp) —
 * the tuned tile size, and the one every other grid in the product now shares.
 *
 * Tiles render far larger than the 300px thumbnail, so serving the thumbnail
 * left the browser upscaling it and the result looked soft. Falls back to the
 * web/thumbnail chain for files processed before this rendition existed.
 */
const getStrictGridCandidates = (file: MediaFile): string[] =>
  [
    ...getPreviewImageList(file),
    ...getStrictResolvedUrls(file, [
      'grid_url',
      'web_url',
      'web_path',
      'watermarked_web_path',
      'thumb_url',
      'thumb',
      'thumbnail_url',
      'thumbnail_path',
    ]),
  ];

const getStrictPreviewCandidates = (file: MediaFile): string[] =>
  [
    ...getPreviewImageList(file),
    ...getStrictResolvedUrls(file, [
      'web_url',
      'web_path',
      'medium_url',
      'medium',
      'large_url',
      'large',
      'watermarked_web_path',
    ]),
  ];

const getStrictLargePreviewCandidates = (file: MediaFile): string[] =>
  getStrictResolvedUrls(file, [
    'large_url',
    'large',
    'medium_url',
    'medium',
    'web_url',
    'web_path',
    'watermarked_web_path',
  ]);

const getStrictOriginalCandidates = (file: MediaFile): string[] =>
  getStrictResolvedUrls(file, [
    'original_url',
    'original',
    'url',
    'path',
    'large_url',
    'large',
  ]);

const getStrictPlaceholderCandidates = (file: MediaFile): string[] =>
  getStrictResolvedUrls(file, [
    'placeholder_url',
    'placeholder_path',
    'watermarked_placeholder_path',
  ]);

export const isCustomerRestoreRow = (file: MediaFile) => file.is_hidden && file.media_curation_scope === 'customer';

/** Only the server's viewer-scoped signed route can supply a restore-only preview. */
const getCurationPreviewCandidates = (file: MediaFile): string[] => {
  const candidates = [...getStrictPreviewCandidates(file), ...getStrictThumbCandidates(file),
    ...getStrictResolvedUrls(file, ['grid_url', 'url'])];
  const base = API_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : '');
  return Array.from(new Set(candidates)).filter(candidate => {
    try {
      const url = new URL(candidate, base);
      const match = url.pathname.match(/^\/api\/public\/shoot-media\/curation-preview\/(\d+)\/(\d+)\/(\d+)$/);
      return ['http:', 'https:'].includes(url.protocol) && url.origin === new URL(base).origin
        && Boolean(match) && match![2] === String(file.id)
        && (file.shoot_id == null || match![1] === String(file.shoot_id))
        && /^\d+$/.test(url.searchParams.get('expires') || '')
        && /^[a-f0-9]{64}$/.test(url.searchParams.get('signature') || '')
        && url.searchParams.getAll('expires').length === 1 && url.searchParams.getAll('signature').length === 1
        && [...url.searchParams.keys()].every(key => ['expires', 'signature'].includes(key));
    } catch { return false; }
  });
};

export const isPreviewableImage = (file: MediaFile): boolean => hasPreviewableImageFile(file);

export const isImageFile = (file: MediaFile): boolean => hasPreviewableImageFile(file);

export const isVideoFile = (file: MediaFile): boolean => {
  if (file.media_type === 'video') return true;

  const name = (file.filename || '').toLowerCase();
  const mime = (file.fileType || '').toLowerCase();
  if (mime.startsWith('video/')) return true;
  return /\.(mp4|mov|avi|mkv|wmv|webm)$/i.test(name);
};

export const getMediaImageUrl = (
  file: MediaFile,
  size: MediaImageSize = 'medium',
): string => {
  return getMediaImageUrlCandidates(file, size)[0] || '';
};

export const getMediaImageUrlCandidates = (
  file: MediaFile,
  size: MediaImageSize = 'medium',
): string[] => {
  if (isCustomerRestoreRow(file)) return size === 'original' ? [] : getCurationPreviewCandidates(file);
  if (size === 'thumb') {
    return getStrictThumbCandidates(file);
  }

  if (size === 'grid') {
    return [
      ...getStrictGridCandidates(file),
      ...getStrictThumbCandidates(file),
      ...getStrictPlaceholderCandidates(file),
    ];
  }

  if (size === 'web' || size === 'medium' || size === 'large') {
    return [
      ...getStrictPreviewCandidates(file),
      ...getStrictThumbCandidates(file),
      ...getStrictPlaceholderCandidates(file),
    ];
  }

  return getStrictResolvedUrls(file, [
    'original_url',
    'original',
    'url',
    'path',
    'large_url',
    'large',
    'medium_url',
    'medium',
    'web_url',
    'web_path',
    'thumb_url',
    'thumb',
    'thumbnail_url',
    'thumbnail_path',
    'placeholder_url',
    'placeholder_path',
  ]);
};

export const getMediaViewerImageCandidates = (file: MediaFile): string[] => {
  if (isCustomerRestoreRow(file)) return getCurationPreviewCandidates(file);
  const thumbCandidates = getStrictThumbCandidates(file);
  const previewCandidates = getStrictPreviewCandidates(file);
  const originalCandidates = getStrictOriginalCandidates(file);
  const placeholderCandidates = getStrictPlaceholderCandidates(file);
  const explicitOriginalUrl = originalCandidates[0] || normalizeImageUrl(file.original_url || file.original || '');
  const explicitDisplayUrl = normalizeImageUrl(file.url || '');
  const safeDisplayUrlCandidates =
    explicitDisplayUrl &&
    explicitDisplayUrl !== explicitOriginalUrl &&
    !thumbCandidates.includes(explicitDisplayUrl) &&
    !placeholderCandidates.includes(explicitDisplayUrl)
      ? [explicitDisplayUrl]
      : [];
  const preferredCandidates = isRawMediaFile(file)
    ? [
        ...previewCandidates,
        ...safeDisplayUrlCandidates,
        ...getStrictResolvedUrls(file, ['grid_url']),
        ...thumbCandidates,
        ...placeholderCandidates,
      ]
    : [
        ...previewCandidates,
        ...safeDisplayUrlCandidates,
        ...getStrictResolvedUrls(file, ['grid_url']),
        ...thumbCandidates,
        ...placeholderCandidates,
      ];

  return Array.from(new Set(preferredCandidates.filter((url) => Boolean(url) && url !== explicitOriginalUrl)));
};

export const getMediaViewerImageUrl = (file: MediaFile): string => {
  return getMediaViewerImageCandidates(file)[0] || '';
};

/**
 * Formats no mainstream browser can decode. A .tif or .heic original passes the
 * previewable check on its extension, so "Full size" used to point straight at a
 * file Chrome and Firefox render as a broken image - with no way back, because
 * the stage swaps the src on the same element. These fall back to the largest
 * processed rendition instead, which makes the toggle correctly report that no
 * full-size preview exists rather than producing a dead frame.
 */
const BROWSER_UNDECODABLE_ORIGINALS = /\.(tiff?|heic|heif)$/i;

const hasBrowserRenderableOriginal = (file: MediaFile): boolean => {
  const name = (file.filename || '').toLowerCase();
  if (BROWSER_UNDECODABLE_ORIGINALS.test(name)) {
    return false;
  }

  const mime = (file.fileType || '').toLowerCase();
  return !(mime.includes('tiff') || mime.includes('heic') || mime.includes('heif'));
};

export const getMediaFullSizeImageUrl = (file: MediaFile): string => {
  if (file.is_hidden && file.media_curation_scope === 'customer') return '';
  if (isRawMediaFile(file) || !hasBrowserRenderableOriginal(file)) {
    return getStrictLargePreviewCandidates(file)[0] || '';
  }

  return getStrictOriginalCandidates(file)[0] || '';
};

export const getMediaVideoUrlCandidates = (file: MediaFile): string[] => {
  if (isCustomerRestoreRow(file)) return [];
  const candidates = getStrictResolvedUrls(file, [
    'original_url',
    'original',
    'url',
    'path',
    'large_url',
    'large',
  ]);

  return candidates.filter((url) => !isPlaceholderImageUrl(url));
};

export const getMediaVideoPreviewUrl = (file: MediaFile): string => {
  if (isCustomerRestoreRow(file)) return '';
  const shootId = file.shoot_id;
  const fileId = file.id;
  if (!shootId || !fileId) {
    return '';
  }

  return normalizeImageUrl(`/api/shoots/${shootId}/files/${fileId}/preview`);
};

export const getMediaVideoUrl = (file: MediaFile): string => {
  return getMediaVideoUrlCandidates(file)[0] || getMediaVideoPreviewUrl(file);
};

const VIDEO_URL_EXTENSION_REGEX = /\.(mp4|mov|m4v|avi|mkv|wmv|webm|mpg|mpeg|3gp)(?:$|[?#])/i;
const STILL_URL_EXTENSION_REGEX = /\.(jpe?g|png|gif|webp|avif|bmp|svg)(?:$|[?#])/i;

export const getMediaVideoPosterUrl = (file: MediaFile, size: 'thumb' | 'grid'): string => {
  const videoUrl = getMediaVideoUrl(file);
  const previewUrl = getMediaVideoPreviewUrl(file);
  // Older payloads can put the playable original in their thumbnail fields.
  return getMediaImageUrlCandidates(file, size).find(url =>
    url !== previewUrl && !VIDEO_URL_EXTENSION_REGEX.test(url)
    && (url !== videoUrl || STILL_URL_EXTENSION_REGEX.test(url)),
  ) || '';
};

export const getDisplayMediaFilename = (file: Pick<MediaFile, 'filename'>): string => String(file.filename || '').trim();

/**
 * Candidate renditions for a media tile, smallest first: 300w for a low-density
 * phone, 600w for everything else.
 *
 * The 1500px preview is deliberately not offered. A tile occupies ~320 CSS px,
 * so a 2x display asks for ~640w; with a 1600w candidate in the list the browser
 * picked it and pulled a ~400KB image into a thumbnail slot. Capping the list at
 * 600w means that same display takes the largest thing on offer — the tuned
 * 600px grid rendition — which covers the slot at roughly a quarter of the
 * bytes. The full preview is still what the viewer/lightbox loads.
 */
export const getMediaSrcSet = (file: MediaFile): string => {
  if (isCustomerRestoreRow(file)) {
    const preview = getCurationPreviewCandidates(file)[0];
    return preview ? `${preview} 600w` : '';
  }
  const sizes: string[] = [];
  const thumbUrl = getStrictThumbCandidates(file)[0] || '';
  const gridUrl = getStrictGridCandidates(file)[0] || '';

  if (thumbUrl && thumbUrl !== gridUrl) sizes.push(`${thumbUrl} 300w`);
  if (gridUrl) sizes.push(`${gridUrl} 600w`);
  return sizes.join(', ');
};

/**
 * `sizes` hint matching the media grid's responsive columns, so the browser can
 * choose a rendition before layout. Without it a browser assumes 100vw and
 * downloads the largest candidate.
 */
export const MEDIA_GRID_SIZES_ATTR =
  '(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 320px';
