import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { MediaFile } from '@/hooks/useShootFiles';
import { MediaGrid } from './MediaGrid';
import type { MediaGridProps } from './mediaGridTypes';
import './walkthroughSortMotion.css';

const NO_SELECTION = new Set<string>();
const ignoreSelection = () => undefined;
const THUMBNAIL_WAIT_LIMIT = 750;

type Props = Pick<MediaGridProps, 'getImageUrl' | 'getSrcSet' | 'isImage' | 'isClient' | 'viewMode' | 'onFileClick'> & {
  files: MediaFile[];
  order: string[];
  editable: boolean;
  onOrderChange: (order: string[]) => void;
};

export function WalkthroughPhotoGrid({ order, editable, onOrderChange, ...props }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'waiting' | 'revealing' | 'done'>('waiting');

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setPhase('done');
      return;
    }

    // Give the first visible thumbnails time to paint, with a deadline for slow or missing images.
    function reveal() {
      window.clearTimeout(deadline);
      viewport?.removeEventListener('load', checkThumbnails, true);
      setPhase('revealing');
    }
    function checkThumbnails() {
      const thumbnails = Array.from(viewport?.querySelectorAll('img') ?? []).slice(0, 4);
      const loaded = thumbnails.filter(image => image.complete && image.naturalWidth > 0).length;
      if (loaded >= Math.min(2, thumbnails.length)) reveal();
    }
    const deadline = window.setTimeout(reveal, THUMBNAIL_WAIT_LIMIT);
    viewport.addEventListener('load', checkThumbnails, true);
    checkThumbnails();
    return () => {
      window.clearTimeout(deadline);
      viewport.removeEventListener('load', checkThumbnails, true);
    };
  }, []);

  return (
    <div ref={viewportRef} className="walkthrough-photo-viewport h-full" data-reveal-phase={phase}
      data-revealing={(editable && phase === 'revealing') || undefined}>
      <div className="h-full overflow-y-auto p-1 sm:p-2.5">
        <MediaGrid {...props} selectedFiles={NO_SELECTION} onSelectionChange={ignoreSelection} canSelect={false}
          sortOrder="manual" manualOrder={order} manualSortActive={editable} onManualOrderChange={onOrderChange} />
      </div>
      <div className="walkthrough-reveal" aria-hidden="true" data-testid="walkthrough-reveal"
        onAnimationEnd={event => { if (event.target === event.currentTarget) setPhase('done'); }}>
        <span className="walkthrough-reveal__label">
          <Sparkles />
          Arranging photos…
        </span>
      </div>
    </div>
  );
}
