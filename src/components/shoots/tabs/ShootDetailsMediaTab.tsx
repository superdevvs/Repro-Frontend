import React from 'react';
import type { ShootData } from '@/types/shoots';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { InlineSpinner } from '@/components/ui/inline-spinner';

const MediaTabContent = React.lazy(() => import('./media/ShootDetailsMediaTabContent'));

export interface ShootDetailsMediaTabProps {
  contextualSearch?: boolean;
  requestMediaFocus?: boolean;
  mediaRequest?: import('./media/serviceMediaTarget').ServiceMediaRequest;
  shoot: ShootData;
  isAdmin: boolean;
  isPhotographer: boolean;
  isEditor: boolean;
  isClient: boolean;
  isClientReleaseLocked?: boolean;
  role: string;
  onShootUpdate: () => void;
  onPayNow?: () => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onSelectionChange?: (selectedIds: string[]) => void;
  displayTab?: 'uploaded' | 'edited';
  onDisplayTabChange?: (tab: 'uploaded' | 'edited') => void;
}

export function ShootDetailsMediaTab(props: ShootDetailsMediaTabProps) {
  // Contain media rendering inside the modal/page. UploadProvider and its
  // running requests stay mounted above this view, as does dashboard navigation.
  return <ErrorBoundary key={props.shoot.id} scope="shoot_media">
    <React.Suspense fallback={
      <div role="status" className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
        <InlineSpinner aria-hidden="true" /> Loading media…
      </div>
    }>
      <MediaTabContent {...props} />
    </React.Suspense>
  </ErrorBoundary>;
}
