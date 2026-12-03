import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { MediaFile } from '@/hooks/useShootFiles';
import { MediaGrid } from './MediaGrid';
import type { MediaGridProps } from './mediaGridTypes';
import './walkthroughSortMotion.css';

const NO_SELECTION = new Set<string>();
const ignoreSelection = () => undefined;

type Props = Pick<MediaGridProps, 'getImageUrl' | 'getSrcSet' | 'isImage' | 'isClient' | 'viewMode' | 'onFileClick'> & {
  files: MediaFile[];
  order: string[];
  editable: boolean;
  onOrderChange: (order: string[]) => void;
};

export function WalkthroughPhotoGrid({ order, editable, onOrderChange, ...props }: Props) {
  const [isRevealing, setIsRevealing] = useState(true);

  return (
    <div className="walkthrough-photo-viewport h-full" data-revealing={(editable && isRevealing) || undefined}>
      <div className="h-full overflow-y-auto p-1 sm:p-2.5">
        <MediaGrid {...props} selectedFiles={NO_SELECTION} onSelectionChange={ignoreSelection} canSelect={false}
          sortOrder="manual" manualOrder={order} manualSortActive={editable} onManualOrderChange={onOrderChange} />
      </div>
      <div className="walkthrough-reveal" aria-hidden="true" data-testid="walkthrough-reveal"
        onAnimationEnd={event => { if (event.target === event.currentTarget) setIsRevealing(false); }}>
        <span className="walkthrough-reveal__label">
          <Sparkles />
          Arranging photos…
        </span>
      </div>
    </div>
  );
}
