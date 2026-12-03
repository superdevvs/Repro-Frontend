import type { MediaFile } from '@/hooks/useShootFiles';
import { MediaGrid } from './MediaGrid';
import type { MediaGridProps } from './mediaGridTypes';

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
    <div className="h-full overflow-y-auto p-1 sm:p-2.5">
      <MediaGrid {...props} selectedFiles={NO_SELECTION} onSelectionChange={ignoreSelection} canSelect={false}
        sortOrder="manual" manualOrder={order} manualSortActive={editable} onManualOrderChange={onOrderChange} />
    </div>
  );
}
