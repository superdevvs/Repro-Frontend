import { useEffect, useMemo } from 'react';
import { isVideoDesign, type SocialDesign } from './editorModel';

// OpenDesign is keyed by account and design. Keep only the verified MP4 of
// the current saved revision, in memory, for the next review in this workspace.
// A cover download or the JPEG in Review is never a video rendition.
export function useVideoDownload(
  design: SocialDesign | undefined,
  savedVersion: number | undefined,
  current: () => boolean,
) {
  const download = useMemo(() => {
    if (!design || !savedVersion || !isVideoDesign(design) || design.pendingEdits?.length) return;
    if (design.scenes.some((s) => s.media && !s.media.url?.startsWith('blob:'))) return;
    // Include hydrated media URLs, scene order, timing, overlays and audio.
    // This also guards against a nested object changing in place during render.
    const snapshot = JSON.stringify(design);
    const unchanged = () => JSON.stringify(design) === snapshot;
    let file: Blob | undefined;
    let expiresAt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clear = () => {
      file = undefined;
      clearTimeout(timer);
      timer = undefined;
    };
    return {
      clear,
      remember(blob: Blob) {
        clear();
        if (blob.type !== 'video/mp4' || !blob.size || blob.size > 30_000_000 || !current() || !unchanged()) return;
        file = blob;
        const ttl = 5 * 60_000;
        expiresAt = Date.now() + ttl;
        timer = setTimeout(clear, ttl);
      },
      expiry() {
        return file && Date.now() < expiresAt && unchanged() ? expiresAt : undefined;
      },
      take() {
        const result = file;
        clear();
        return result && Date.now() < expiresAt && current() && unchanged() ? result : undefined;
      },
    };
  }, [design, savedVersion, current]);

  useEffect(() => download?.clear, [download]);
  return download;
}
