import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { toast } from '@/components/ui/use-toast';
import { MEDIA_MARK_EVENT, type MediaMarkRequest } from '@/components/shoots/tabs/media/mark/mediaMarkEvents';
import { registerMediaVersions, type MediaVersionRequest } from '@/services/mediaVersions';
import { registerEditingDialog, type EditingDialogRequest } from '@/services/shootEditingDispatch';

const ShootEditingDialog = lazy(() => import('@/components/shoots/ShootEditingDialog')
  .then(module => ({ default: module.ShootEditingDialog })));
const MediaVersionsDialog = lazy(() => import('@/components/shoots/MediaVersionsDialog')
  .then(module => ({ default: module.MediaVersionsDialog })));
const MediaMarkDialog = lazy(() => import('@/components/shoots/tabs/media/mark/MediaMarkDialog')
  .then(module => ({ default: module.MediaMarkDialog })));

function RequestedDialog({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const handleError = () => {
    onClose();
    toast({ title: 'Unable to open the media dialog', description: 'Please try again.', variant: 'destructive' });
  };

  return <ErrorBoundary fallback={<></>} onError={handleError}>
    <Suspense fallback={null}>{children}</Suspense>
  </ErrorBoundary>;
}

function ShootEditingDialogHost() {
  const [request, setRequest] = useState<EditingDialogRequest | null>(null);
  const pending = useRef<EditingDialogRequest | null>(null);
  useEffect(() => {
    const unregister = registerEditingDialog(next => {
      pending.current?.resolve(false);
      pending.current = next;
      setRequest(next);
    });
    return () => {
      unregister();
      pending.current?.resolve(false);
      pending.current = null;
    };
  }, []);

  if (!request) return null;
  const close = (sent: boolean) => {
    request.resolve(sent);
    pending.current = null;
    setRequest(null);
  };
  return <RequestedDialog onClose={() => close(false)}>
    <ShootEditingDialog key={JSON.stringify([request.shootId, request.fileIds])}
      shootId={request.shootId} fileIds={request.fileIds} onClose={close} />
  </RequestedDialog>;
}

export function MediaVersionsDialogHost() {
  const [request, setRequest] = useState<MediaVersionRequest | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => registerMediaVersions(setRequest), []);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const shootId = params.get('editingShootId');
    const fileId = params.get('editingFileId');
    if (!shootId || !fileId || !/^\d+$/.test(shootId) || !/^\d+$/.test(fileId)) return;
    setRequest({ shootId, fileId, name: 'File #' + fileId });
    params.delete('editingShootId');
    params.delete('editingFileId');
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
  }, [location.pathname, location.search, navigate]);

  if (!request) return null;
  const close = () => setRequest(null);
  return <RequestedDialog onClose={close}>
    <MediaVersionsDialog key={JSON.stringify([request.shootId, request.fileId])} request={request} onClose={close} />
  </RequestedDialog>;
}

export function MediaMarkDialogHost() {
  const { user, role } = useAuth();
  const [request, setRequest] = useState<(MediaMarkRequest & { key: number }) | null>(null);
  useEffect(() => setRequest(null), [user?.id, role]);
  useEffect(() => {
    const open = (event: Event) => setRequest(current => current ?? { ...(event as CustomEvent<MediaMarkRequest>).detail, key: Date.now() });
    window.addEventListener(MEDIA_MARK_EVENT, open);
    return () => window.removeEventListener(MEDIA_MARK_EVENT, open);
  }, []);

  if (!request) return null;
  const close = () => setRequest(null);
  return <RequestedDialog onClose={close}>
    <MediaMarkDialog key={request.key} request={request} onClose={close} />
  </RequestedDialog>;
}

export function AppMediaDialogHosts() {
  return <>
    <ShootEditingDialogHost />
    <MediaVersionsDialogHost />
    <MediaMarkDialogHost />
  </>;
}
