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
  const [restoring, setRestoring] = useState(() => !!savedRefs(scope).length);
  const [notice, setNotice] = useState('');
  const [picker, setPicker] = useState<OpenMediaOptions | null>(null);
  const urls = useRef(new Set<string>());
  const pending = useRef<AbortController>();
  const objectUrl = useCallback((file: Blob) => {
    const url = URL.createObjectURL(file);
    urls.current.add(url);
    return url;
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    const ownedUrls = urls.current;
    const refs = savedRefs(scope);
    if (refs.length) {
      void restoreMedia(refs, objectUrl, signal).then(items => {
        if (signal.aborted) return;
        setSelection(items);
        setUploads(items.filter(i => !!i.file));
        if (items.length < refs.length) setNotice('Some photos are no longer available. Review your selection.');
      }).catch(() => {
        if (!signal.aborted) setNotice('Could not reopen your last selection. Choose photos to continue.');
      }).finally(() => { if (!signal.aborted) setRestoring(false); });
    }
    return () => {
      controller.abort();
      ownedUrls.forEach(url => URL.revokeObjectURL(url));
      ownedUrls.clear();
    };
  }, [scope, objectUrl]);

  const update = useCallback((items: StudioMediaItem[]) => {
    pending.current?.abort();
    setRestoring(false);
    setSelection(items);
    setNotice(persistMedia(scope, items) ? '' : 'This selection will last for this visit only.');
  }, [scope]);
  const openMedia = useCallback((options: OpenMediaOptions = {}) => setPicker(options), []);
  const clearMedia = useCallback(() => update([]), [update]);
  const value = useMemo(() => ({ provided:true, selection, restoring, clearMedia, openMedia }), [selection, restoring, clearMedia, openMedia]);

  return <MediaContext.Provider value={value}>
    {children}
    {picker && !restoring && <StudioMediaPicker scope={scope} staff={staff} options={picker} notice={notice}
      initial={picker.selected ?? selection} uploads={uploads} objectUrl={objectUrl}
      addUpload={photo => setUploads(prev => [photo, ...prev.filter(p => p.id !== photo.id)])}
      close={() => setPicker(null)}
      apply={items => { update(items); setPicker(null); picker.onApply?.(items); }} />}
  </MediaContext.Provider>;
}
