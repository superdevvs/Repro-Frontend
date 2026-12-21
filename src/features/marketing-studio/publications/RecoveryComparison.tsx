import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { addressOf, type Publication } from './publication';
import type { usePublication } from './usePublication';

function Snapshot({ label, d }: { label: string; d: Publication }) {
  return (
    <section className="min-w-0 rounded-lg border p-4 [overflow-wrap:anywhere]">
      <h3 className="text-sm font-medium text-muted-foreground">{label}</h3>
      <p className="my-2 font-semibold">{d.title}</p>
      <p className="text-xs text-muted-foreground">{addressOf(d)}</p>
      <ol className="divide-y">
        {d.sections.map((s, n) => (
          <li key={s.id} className="space-y-1 py-3 text-sm">
            <strong>
              {n + 1} · {s.title}
            </strong>
            {s.body && <p>{s.body}</p>}
            {s.caption && <p>{s.caption}</p>}
            <p className="text-xs text-muted-foreground">
              {s.photos.length} photos · {s.layout}
            </p>
            {!!s.notes && (
              <details>
                <summary className="cursor-pointer text-xs">Private notes</summary>
                {s.notes}
              </details>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
export default function RecoveryComparison({
  controller,
  onExit,
}: {
  controller: ReturnType<typeof usePublication>;
  onExit: () => void;
}) {
  const { conflict, doc, resolve } = controller;
  if (!conflict) return null;
  const manual = conflict.edits.length === 0;
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onExit();
      }}
    >
      <DialogContent className="flex max-h-[90dvh] max-w-[min(92vw,780px)] flex-col rounded-xl">
        <DialogTitle>A newer version was saved</DialogTitle>
        <DialogDescription>
          Your local draft is from an earlier revision.{' '}
          {manual
            ? 'Review both versions. Keeping your local edits opens an unsaved draft.'
            : 'This draft contains unsaved Robbie changes tied to the earlier revision. Review them here and regenerate on the latest version.'}
        </DialogDescription>
        <div className="grid min-h-0 grid-cols-1 gap-3 overflow-auto sm:grid-cols-2">
          <Snapshot label="Latest saved version" d={doc} />
          <Snapshot label="Recovered in this tab" d={conflict.doc} />
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button className="rounded-lg border px-3 py-2" onClick={onExit}>
            Leave both in place
          </button>
          <button className="rounded-lg border px-3 py-2" onClick={() => resolve(false)}>
            Discard local draft
          </button>
          {manual && (
            <button
              className="rounded-lg bg-primary px-3 py-2 text-primary-foreground"
              onClick={() => resolve(true)}
            >
              Keep local edits
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
