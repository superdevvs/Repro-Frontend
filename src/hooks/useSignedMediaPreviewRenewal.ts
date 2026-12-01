import { useEffect, useMemo } from 'react';
import type { MediaFile } from './useShootFiles';
import { SIGNED_MEDIA_PREVIEW_REFRESH, signedMediaPreview } from '@/utils/signedMediaPreview';

const RENEW_BEFORE_MS = 60_000;
const RETRY_COOLDOWN_MS = 60_000;
const MAX_TIMER_MS = 2_147_483_647;

const previewUrls = (file: MediaFile) => [file.url, file.thumb, file.thumb_url, file.thumbnail_url, file.grid_url,
  file.medium, file.medium_url, file.large, file.large_url, file.web_url, file.placeholder_url,
  file.watermarked_web_path, file.watermarked_thumbnail_path, file.watermarked_placeholder_path];

/** Renew short-lived previews without changing the signed route's access rules. */
export function useSignedMediaPreviewRenewal(files: MediaFile[] | undefined, shootId: string | number | null | undefined,
  scope: string, enabled: boolean, refresh: () => Promise<unknown>) {
  const previews = useMemo(() => new Map((files ?? []).flatMap(file => previewUrls(file).flatMap(value => {
    const preview = signedMediaPreview(value);
    return preview && preview.shootId === String(shootId) ? [[preview.url, preview.expiresAt] as const] : [];
  }))), [files, shootId]);
  // A changed account must not inherit the previous account's retry history.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const attempts = useMemo(() => ({ lastAt: -Infinity, inFlight: null as Promise<unknown> | null, timed: new Set<string>() }), [scope]);

  useEffect(() => {
    if (!enabled || previews.size === 0) return;
    let active = true;
    const renew = () => {
      if (!active || attempts.inFlight || Date.now() - attempts.lastAt < RETRY_COOLDOWN_MS) return false;
      attempts.lastAt = Date.now();
      // React Query also coalesces simultaneous observers through cancelRefetch:false.
      const pending = Promise.resolve().then(() => active ? refresh() : undefined).catch(() => undefined);
      attempts.inFlight = pending;
      void pending.finally(() => { if (attempts.inFlight === pending) attempts.inFlight = null; });
      return true;
    };
    const earliest = Math.min(...previews.values());
    const generation = [...previews.keys()].sort().join('|');
    const onFocus = () => { if (Date.now() >= earliest - RENEW_BEFORE_MS) renew(); };
    const onVisibility = () => { if (document.visibilityState === 'visible') onFocus(); };
    const onFailure = (event: Event) => {
      const url = (event as CustomEvent<{ url?: string }>).detail?.url;
      if (url && previews.has(url)) renew();
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const scheduledRenewal = () => {
      if (!active) return;
      // An image-error refresh must not consume the scheduled expiry recovery.
      if (attempts.inFlight) {
        void attempts.inFlight.finally(() => { if (active) scheduledRenewal(); });
        return;
      }
      const cooldown = attempts.lastAt + RETRY_COOLDOWN_MS - Date.now();
      if (cooldown > 0) {
        timer = setTimeout(scheduledRenewal, cooldown);
        return;
      }
      if (renew()) attempts.timed.add(generation);
    };
    if (!attempts.timed.has(generation)) {
      timer = setTimeout(scheduledRenewal, Math.min(MAX_TIMER_MS, Math.max(0, earliest - Date.now() - RENEW_BEFORE_MS)));
    }
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener(SIGNED_MEDIA_PREVIEW_REFRESH, onFailure);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener(SIGNED_MEDIA_PREVIEW_REFRESH, onFailure);
    };
  }, [attempts, enabled, previews, refresh]);
}
