import { Button } from '@/components/ui/button';
import type { useWalkthroughOrder } from './useWalkthroughOrder';
import './walkthroughSortMotion.css';

export function WalkthroughSortStatus({ session, apply, dismiss }: ReturnType<typeof useWalkthroughOrder>) {
  if (!session || (session.phase === 'applied' && session.noticeDismissed)) return null;
  const isDetecting = session.phase === 'preparing';
  const isApplying = session.phase === 'applying';
  const error = session.phase === 'error' ? session.message : 'error' in session ? session.error : undefined;
  return (
    <div className="relative flex flex-wrap items-center justify-between gap-2 border-b bg-background px-2.5 py-2">
      <div className="text-sm" role="status">
        {isDetecting && 'Detecting photo scenes…'}
        {session.phase === 'ready' && 'Walkthrough preview. Drag photos to adjust the order.'}
        {isApplying && 'Saving walkthrough order…'}
        {session.phase === 'applied' && 'Walkthrough order saved.'}
        {error && <p className="text-destructive">{error}</p>}
      </div>
      <div className="flex gap-2">
        {(session.phase === 'ready' || isApplying) && (
          <Button size="sm" disabled={isApplying} onClick={() => void apply()}>Apply order</Button>
        )}
        {!isApplying && (
          <Button size="sm" variant="outline" onClick={dismiss}>
            {session.phase === 'error' || session.phase === 'applied' ? 'Dismiss' : 'Cancel'}
          </Button>
        )}
      </div>
      {isDetecting && (
        <div className="walkthrough-detection-progress" role="progressbar" aria-label="Scene detection">
          <span />
        </div>
      )}
    </div>
  );
}
