import { BrandLoader } from '@/components/ui/brand-loader';
import { cn } from '@/lib/utils';

interface PageLoadingOverlayProps {
  className?: string;
  bottomInset?: number;
  decorative?: boolean;
}

export function PageLoadingOverlay({ className, bottomInset = 0, decorative = false }: PageLoadingOverlayProps) {
  return (
    <div
      className={cn('absolute inset-0 z-40 grid place-items-center overflow-hidden bg-background/45 backdrop-blur-md', className)}
      style={{ paddingBottom: bottomInset }}
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : 'status'}
      aria-label={decorative ? undefined : 'Loading page'}
    >
      <BrandLoader className="page-loading-logo" aria-hidden="true" />
      {!decorative && <span className="sr-only">Loading page</span>}
    </div>
  );
}
