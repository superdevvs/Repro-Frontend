import { API_BASE_URL } from '@/config/env';

export const SIGNED_MEDIA_PREVIEW_REFRESH = 'shoot-signed-preview-refresh';

/** Only application-issued curation previews can request renewed authorization. */
export function signedMediaPreview(value?: string | null) {
  if (!value || typeof window === 'undefined') return null;
  try {
    const url = new URL(value, window.location.origin);
    const apiOrigin = new URL(API_BASE_URL || window.location.origin, window.location.origin).origin;
    if (url.origin !== window.location.origin && url.origin !== apiOrigin) return null;
    const match = /^\/api\/public\/shoot-media\/curation-preview\/(\d+)\/(\d+)\/(\d+)$/.exec(url.pathname);
    const expires = Number(url.searchParams.get('expires'));
    if (!match || !url.searchParams.get('signature') || !Number.isSafeInteger(expires) || expires <= 0) return null;
    return { url: url.href, shootId: match[1], expiresAt: expires * 1000 };
  } catch {
    return null;
  }
}

export function requestSignedMediaPreviewRefresh(value?: string | null): boolean {
  const preview = signedMediaPreview(value);
  if (!preview) return false;
  window.dispatchEvent(new CustomEvent(SIGNED_MEDIA_PREVIEW_REFRESH, { detail: { url: preview.url } }));
  return true;
}
