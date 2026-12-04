import type { ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { InlineSpinner } from '@/components/ui/inline-spinner';
import type { ShootOverviewOrigin } from '../modal/shootOverviewOrigin';
import { useShootOverviewMotion } from '../modal/useShootOverviewMotion';
import '../shootDetailsMotion.css';
import '../shootDetailsPhotoOverview.css';

type ShootOverviewDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  onCloseAutoFocus?: (event: Event) => void;
  title: string;
  loading: boolean;
  hasShoot: boolean;
  photoOrigin?: ShootOverviewOrigin;
  children: ReactNode;
};

export function ShootOverviewDialog({
  isOpen, onClose, onCloseAutoFocus, title, loading, hasShoot, photoOrigin, children,
}: ShootOverviewDialogProps) {
  const { contentRef, previewRef } = useShootOverviewMotion({ open: isOpen, origin: photoOrigin });
  const status = loading ? 'Loading shoot details' : !hasShoot ? 'Shoot not found' : undefined;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        ref={photoOrigin ? contentRef : undefined}
        onCloseAutoFocus={onCloseAutoFocus}
        data-shoot-overview-source={photoOrigin ? 'photo' : undefined}
        className={photoOrigin
          ? 'shoot-details-surface shoot-details-photo-overview'
          : 'shoot-details-surface top-0 translate-y-0 w-screen h-[100dvh] max-w-none rounded-none overflow-hidden flex flex-col gap-0 p-0 sm:top-4 sm:w-[calc(100vw-2rem)] sm:max-w-none sm:max-h-[calc(100dvh-2rem)] sm:h-[calc(100dvh-2rem)] sm:rounded-lg [&>button.absolute]:hidden [&>button.absolute]:shootDesktop:flex'}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{status || 'View and manage shoot details including media, notes, issues, and settings'}</DialogDescription>
        </DialogHeader>
        {photoOrigin?.imageUrl && (
          <img ref={previewRef} className="shoot-details-photo-overview__preview" src={photoOrigin.imageUrl} alt="" aria-hidden="true" />
        )}
        {status ? (
          <div className="shoot-details-photo-overview__status" role="status">
            {loading && <InlineSpinner aria-hidden="true" className="h-6 w-6" />}
            <p>{status}</p>
          </div>
        ) : children}
      </DialogContent>
    </Dialog>
  );
}
