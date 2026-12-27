import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, LoaderCircle, RefreshCw } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import type { V4Workspace } from '@/components/studio/v4/types';
import { studioWorkspaceService } from '@/services/studioWorkspaceService';
import { studioNotificationRoute } from '@/utils/studioNotificationRoute';
import { sessionChanged, useStudioSession } from '../social/useStudioSession';
import { ReelDialog } from './ReelDialog';

type Props = {
  params: URLSearchParams;
  scope: string;
  onExit: () => void;
  children: (order: V4Workspace) => ReactNode;
};

// A workspace may have been retried since the alert. Load fresh signed playback
// URLs from the owner-scoped API and verify the exact generation before showing it.
export function LinkedTake({ params, scope, onExit, children }: Props) {
  const { expired, run } = useStudioSession(scope);
  const [retry, setRetry] = useState(0);
  const [order, setOrder] = useState<V4Workspace>();
  const [failure, setFailure] = useState('');
  const id = params.get('take');
  const operation = params.get('operation');
  const attempt = params.get('attempt');
  const { pathname, search, hash } = useLocation();
  const invalid = !studioNotificationRoute(pathname + search + hash);

  useEffect(() => {
    if (invalid || expired) return;
    let alive = true;
    run(() => studioWorkspaceService.get(id))
      .then((saved) => {
        if (!alive) return;
        const receipt = saved.operationReceipt;
        const variants = saved.config?.timeline?.variants;
        if (
          saved.id !== id ||
          saved.presetId !== 'video-editor' ||
          variants?.length !== 1 ||
          variants[0]?.name !== 'Reel takes' ||
          !variants[0].clips?.length ||
          !Array.isArray(saved.media) ||
          receipt?.id !== operation ||
          (receipt.attempt ?? 1) !== Number(attempt ?? 1) ||
          !['preparing', 'generating', 'completed', 'failed'].includes(saved.status)
        ) {
          setFailure('This generation is no longer available. The order may have changed or been retried.');
          return;
        }
        setOrder(saved);
      })
      .catch(() => {
        if (alive)
          setFailure(
            'Could not open this order. Check your connection and the account you used to create it.',
          );
      });
    return () => {
      alive = false;
    };
  }, [attempt, expired, id, invalid, operation, retry, run]);

  if (order && !expired) return children(order);
  const reason = expired ? sessionChanged : invalid ? 'This Studio takes link is incomplete.' : failure;
  return (
    <main className="rs-ui rs-root">
      <ReelDialog title="Studio takes" close={onExit}>
        {!reason ? (
          <p role="status">
            <LoaderCircle className="motion-safe:animate-spin" /> Opening your video order…
          </p>
        ) : (
          <>
            <p role="alert">{reason}</p>
            <div className="rs-row">
              <button onClick={onExit}>
                <ArrowLeft /> Back to videos
              </button>
              {!invalid && !expired && (
                <button
                  className="rs-primary"
                  onClick={() => {
                    setFailure('');
                    setRetry((value) => value + 1);
                  }}
                >
                  <RefreshCw /> Retry
                </button>
              )}
            </div>
          </>
        )}
      </ReelDialog>
    </main>
  );
}
