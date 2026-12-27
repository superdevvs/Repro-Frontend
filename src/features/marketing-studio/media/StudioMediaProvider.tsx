import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { canOpenMarketing, isMarketingStaff } from '@/utils/listingStudio';
import { persistMedia, restoreMedia, savedRefs } from './mediaApi';
import { StudioMediaPicker } from './StudioMediaPicker';
import type { OpenMediaOptions, StudioMediaItem } from './types';

import { MediaContext } from './useStudioMedia';

export function StudioMediaProvider({ children }: { children: ReactNode }) {
  const { user, role, isImpersonating } = useAuth();
  const primary = user?.role ?? role;
  if (!user?.id || !canOpenMarketing(primary, isImpersonating, user.isActive)) return <>{children}</>;
  const scope = 'marketing-studio:media:v1:' + user.id + ':' + primary;
  return <ScopedMedia key={scope} scope={scope} staff={isMarketingStaff(primary)}>{children}</ScopedMedia>;
}

function ScopedMedia({ scope, staff, children }: { scope: string; staff: boolean; children: ReactNode }) {
  const [selection, setSelection] = useState<StudioMediaItem[]>([]);
  const [uploads, setUploads] = useState<StudioMediaItem[]>([]);
  const [refs] = useState(() => savedRefs(scope));
  const [restoring, setRestoring] = useState(!!refs.length);
  const [restoreIssue, setRestoreIssue] = useState('');
  const [notice, setNotice] = useState('');
  const [picker, setPicker] = useState<OpenMediaOptions | null>(null);
  const urls = useRef(new Set<string>());
  const pending = useRef<AbortController>();
  const objectUrl = useCallback((file: Blob) => {
    const url = URL.createObjectURL(file);
    urls.current.add(url);
    return url;
  }, []);
  const restore = useCallback(() => {
    if (!refs.length) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setRestoring(true);
    setRestoreIssue('');
    const created = new Set<string>();
    const createUrl = (file: Blob) => {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      const url = objectUrl(file);
      created.add(url);
      return url;
    };
    void restoreMedia(refs, createUrl, signal).then(items => {
      if (signal.aborted) return;
      setSelection(items);
      setUploads(items.filter(i => !!i.file));
      created.clear(); // The provider owns URLs for published items until unmount.
      if (items.length < refs.length) {
        setRestoreIssue(items.length
          ? `Only ${items.length} of ${refs.length} photos reopened. Review your selection.`
          : 'Your saved photos are unavailable.');
      }
    }).catch(() => {
      if (!signal.aborted) setRestoreIssue('We couldn’t reopen your photos.');
      controller.abort();
    }).finally(() => {
      created.forEach(url => {
        if (urls.current.delete(url)) URL.revokeObjectURL(url);
      });
      if (pending.current === controller) setRestoring(false);
    });
  }, [refs, objectUrl]);

  useEffect(() => {
    const ownedUrls = urls.current;
    restore();
    return () => {
      pending.current?.abort();
      pending.current = undefined;
      ownedUrls.forEach(url => URL.revokeObjectURL(url));
      ownedUrls.clear();
    };
  }, [restore]);

  const update = useCallback((items: StudioMediaItem[]) => {
    pending.current?.abort();
    pending.current = undefined;
    setRestoring(false);
    setRestoreIssue('');
    setSelection(items);
    setNotice(persistMedia(scope, items) ? '' : 'This selection will last for this visit only.');
  }, [scope]);
  const openMedia = useCallback((options: OpenMediaOptions = {}) => setPicker(options), []);
  const clearMedia = useCallback(() => update([]), [update]);
  const value = useMemo(() => ({
    provided: true, selection, restoring, clearMedia, openMedia,
    recovery: restoreIssue ? { message: restoreIssue, retry: restore } : undefined,
  }), [selection, restoring, clearMedia, openMedia, restoreIssue, restore]);

  return <MediaContext.Provider value={value}>
    {children}
    {picker && !restoring && <StudioMediaPicker scope={scope} staff={staff} options={picker} notice={restoreIssue || notice}
      initial={picker.selected ?? selection} uploads={uploads} objectUrl={objectUrl}
      addUpload={photo => setUploads(prev => [photo, ...prev.filter(p => p.id !== photo.id)])}
      close={() => setPicker(null)}
      apply={items => {
        if (!picker.preserveSelection) update(items);
        setPicker(null);
        picker.onApply?.(items);
      }} />}
  </MediaContext.Provider>;
}
