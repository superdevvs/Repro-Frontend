import type { ReactNode } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

export function ReelDialog({
  title,
  children,
  close,
  locked = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  locked?: boolean;
}) {
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !locked) close();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        onPointerDownOutside={(event) => {
          // A touch on a nested picker may finish after its portal has closed.
          // Dismiss only the top dialog, keeping the scene setup underneath.
          if (event.target instanceof Element && event.target.closest('[role="dialog"]')) {
            event.preventDefault();
          }
        }}
        className={'rs-ui rs-dialog' + (locked ? ' rs-locked' : '')}
      >
        <DialogTitle>{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
