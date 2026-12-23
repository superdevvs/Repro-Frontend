import { ArrowRight, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { studioGenerationLabel } from './studioPresentation';

export function StudioGenerationBalance({ remaining, readOnly }: { remaining?: number; readOnly: boolean }) {
  if (!remaining) return null;
  return <section aria-label="Generation credits" className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4 sm:gap-4 sm:p-5">
    <Sparkles aria-hidden="true" className="h-10 w-10 shrink-0 rounded-xl bg-primary/10 p-2.5 text-primary" />
    <div className="min-w-0 flex-1">
      <h2 className="font-semibold tabular-nums">{studioGenerationLabel(remaining)}</h2>
      <p className="mt-1 text-sm leading-5 text-muted-foreground">
        Open a delivered shoot photo and select <strong className="font-medium text-foreground">AI edits</strong>.
        {' '}These credits are shared across presets and used after each preset’s included previews.
      </p>
    </div>
    {!readOnly && <Button asChild variant="outline" className="max-sm:w-full">
      <Link to="/shoot-history">View shoots<ArrowRight aria-hidden="true" className="ml-2 h-4 w-4" /></Link>
    </Button>}
  </section>;
}
