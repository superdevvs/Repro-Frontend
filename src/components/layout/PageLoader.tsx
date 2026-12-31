import { BrandLoader } from '@/components/ui/brand-loader';
import { cn } from '@/lib/utils';

type PageLoaderProps = { label?: string; className?: string; showLabel?: boolean };

/** The dashboard animation inside an existing page shell, without covering navigation. */
export function PageLoader({ label = 'Loading page', className, showLabel = false }: PageLoaderProps) {
  return (
    <div role="status" aria-label={label} className={cn('grid min-h-36 flex-1 place-content-center justify-items-center gap-3', className)}>
      <BrandLoader className="page-loading-logo" aria-hidden="true" />
      <span className={showLabel ? 'text-sm text-slate-300' : 'sr-only'}>{label}</span>
    </div>
  );
}
