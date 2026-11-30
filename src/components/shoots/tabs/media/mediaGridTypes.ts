import type React from 'react';
import type { MediaFile } from '@/hooks/useShootFiles';
import type { MediaImageSize } from './mediaPreviewUtils';
import type { MediaStack } from './mediaGridStacks';
import type { MediaSortOrder } from './mediaSort';

export interface MediaGridProps {
  files: MediaFile[];
  shootAddress?: string;
  onFileClick: (index: number, sortedFiles: MediaFile[], stacks?: ReadonlyMap<string, number[]>) => void;
  selectedFiles: Set<string>;
  onSelectionChange: (fileId: string | string[]) => void;
  onSelectAll?: () => void;
  canSelect: boolean;
  canSelectFile?: (file: MediaFile) => boolean;
  canReorderFile?: (file: MediaFile) => boolean;
  sortOrder?: MediaSortOrder;
  /** Whether tiles accept drags. Manual order still applies when false. */
  manualSortActive?: boolean;
  manualOrder?: string[];
  onManualOrderChange?: (newOrder: string[]) => void;
  getImageUrl: (file: MediaFile, size?: MediaImageSize) => string;
  getSrcSet: (file: MediaFile) => string;
  isImage: (file: MediaFile) => boolean;
  isVideo?: (file: MediaFile) => boolean;
  viewMode?: 'list' | 'grid';
  isClient?: boolean;
  toggleFileHidden?: (fileId: string, hidden: boolean) => void;
  canManageVisibility?: (file: MediaFile) => boolean;
  canSetHero?: (file: MediaFile) => boolean;
  onSetHero?: (fileId: string) => void;
  separateExtras?: boolean;
  canInteractSingleMedia?: boolean;
  canInteractWithFile?: (file: MediaFile) => boolean;
  canDownloadSingleMedia?: boolean | ((file: MediaFile) => boolean);
  onToggleFavorite?: (fileId: string) => void;
  onAddComment?: (fileId: string, comment: string) => void;
  onDownloadSingle?: (fileId: string) => void | Promise<void>;
  downloadingFileIds?: ReadonlySet<string>;
  rawStacks?: ReadonlyMap<string, MediaStack>;
  renderScanStatus?: (file: MediaFile) => React.ReactNode | null;
}
