import { Image as ImageIcon, Sparkles } from 'lucide-react';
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
  return (
    <div className="walkthrough-photo-viewport h-full">
      <div className="h-full overflow-y-auto p-1 sm:p-2.5">
        <MediaGrid {...props} selectedFiles={NO_SELECTION} onSelectionChange={ignoreSelection} canSelect={false}
          sortOrder="manual" manualOrder={order} manualSortActive={editable} onManualOrderChange={onOrderChange} />
      </div>
      <div className="walkthrough-reveal" aria-hidden="true" data-testid="walkthrough-reveal">
        <div className="walkthrough-reveal__tiles">
          <span className="walkthrough-reveal__tile walkthrough-reveal__tile--left"><ImageIcon /></span>
          <span className="walkthrough-reveal__tile walkthrough-reveal__tile--middle"><ImageIcon /></span>
          <span className="walkthrough-reveal__tile walkthrough-reveal__tile--right"><ImageIcon /></span>
          <Sparkles className="walkthrough-reveal__sparkles" />
        </div>
      </div>
    </div>
  );
}
