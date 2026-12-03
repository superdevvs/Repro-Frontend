import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import './walkthroughSortMotion.css';

const MINIMUM_ARRANGING_TIME = 950;
const THUMBNAIL_WAIT_LIMIT = 750;

export function WalkthroughPhotoMotion({ previewReady }: { previewReady: boolean }) {
  const coverRef = useRef<HTMLDivElement>(null);
  const startedAt = useRef<number | null>(null);
  const [phase, setPhase] = useState<'arranging' | 'revealing' | 'done'>('arranging');

  useEffect(() => {
    const now = performance.now();
    startedAt.current ??= now;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setPhase('done');
      return;
    }
    if (!previewReady) return;

    const gallery = coverRef.current?.parentElement?.querySelector('.walkthrough-photo-viewport');
    const earliestReveal = startedAt.current + MINIMUM_ARRANGING_TIME;
    const remaining = Math.max(0, Math.ceil(earliestReveal - now));

    function stopWaiting() {
      window.clearTimeout(minimumTimer);
      window.clearTimeout(deadlineTimer);
      gallery?.removeEventListener('load', checkThumbnails, true);
    }
    function reveal() {
      stopWaiting();
      setPhase('revealing');
    }
    function checkThumbnails() {
      if (performance.now() < earliestReveal) return;
      const thumbnails = Array.from(gallery?.querySelectorAll('img') ?? []).slice(0, 4);
      const loaded = thumbnails.filter(image => image.complete && image.naturalWidth > 0).length;
      if (loaded >= Math.min(2, thumbnails.length)) reveal();
    }

    const minimumTimer = window.setTimeout(checkThumbnails, remaining);
    const deadlineTimer = window.setTimeout(reveal, Math.max(remaining, THUMBNAIL_WAIT_LIMIT));
    gallery?.addEventListener('load', checkThumbnails, true);
    checkThumbnails();
    return stopWaiting;
  }, [previewReady]);

  return (
    <div ref={coverRef} className="walkthrough-reveal" data-phase={phase} aria-hidden="true" data-testid="walkthrough-reveal"
      onAnimationEnd={event => {
        if (event.target === event.currentTarget && event.animationName === 'walkthrough-reveal') setPhase('done');
      }}>
      <span className="walkthrough-reveal__label">
        <Sparkles />
        {previewReady ? 'Arranging photos…' : 'Detecting scenes…'}
      </span>
    </div>
  );
}
