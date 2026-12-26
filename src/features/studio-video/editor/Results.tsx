import { CreditCard, Download, Film, Loader2, RotateCcw, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { V4Workspace } from '@/components/studio/v4/types';
import type { VideoTimeline } from '../types';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

interface VideoOutput { id: string; kind: string; variant?: number; branding?: string; resolution?: string; durationSeconds?: number | null; renderId?: string }

/** Finished videos from the last Create video, with signed links from the workspace response. */
export function VideoResults({ workspace, timeline }: { workspace: V4Workspace; timeline: VideoTimeline }) {
  const outputs = (workspace.outputs as unknown as VideoOutput[]).filter((o) => o.kind === 'video' && o.renderId);
  const files = workspace.videoFiles?.renders ?? {};
  if (!outputs.length) {
    return (
      <div className="sv-stage-empty">
        <Film />
        <h2>No videos yet</h2>
        <p>Create video renders every version you set up, with AI effects, text, music and your branding.</p>
      </div>
    );
  }

  return (
    <div className="sv-results">
      {outputs.map((output) => {
        const file = files[output.renderId!];
        const name = timeline.variants[output.variant ?? 0]?.name ?? `Video ${(output.variant ?? 0) + 1}`;
        return (
          <article key={output.id} className="sv-result">
            <div className="sv-result-media" data-format={timeline.format}>
              {file ? <video controls preload="metadata" playsInline poster={file.posterUrl} src={file.url} aria-label={`${name}, ${output.branding}`} /> : <span className="sv-muted">Refresh to load this video.</span>}
            </div>
            <div className="sv-result-meta">
              <div>
                <b>{name}{output.branding === 'branded' ? ' · Branded' : output.branding === 'unbranded' && timeline.branding === 'both' ? ' · Unbranded' : ''}</b>
                <small>{[output.resolution, output.durationSeconds ? fmt(output.durationSeconds) : null].filter(Boolean).join(' · ')}</small>
              </div>
              {file ? <Button asChild variant="outline" size="sm"><a href={file.downloadUrl} download><Download />Download</a></Button> : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}

const PHASE: Record<string, string> = {
  submitting: 'Sending photos to the AI video model',
  generating: 'Generating AI clips',
  rendering: 'Rendering your video',
};

/** Progress while the server creates clips and renders, with cancel; or the failure and a retry. */
export function CreateStatus({ workspace, onCancel, onRetry, onPay, busy, locked }: { workspace: V4Workspace; onCancel: () => void; onRetry: () => void; onPay: () => void; busy: boolean; locked: boolean }) {
  if (workspace.status === 'failed' && workspace.error) {
    return (
      <div className="sv-create sv-create-failed" role="alert">
        <div><b>The video wasn’t finished</b><p>{workspace.error}</p></div>
        <Button size="sm" variant="outline" disabled={busy || locked} onClick={onRetry}><RotateCcw />Retry</Button>
      </div>
    );
  }
  if (workspace.status !== 'generating') return null;
  const g = workspace.generation as (V4Workspace['generation'] & { rendered?: number; renders?: number }) | null | undefined;
  if (g?.phase === 'payment') {
    return (
      <div className="sv-create" role="status">
        <span className="sv-create-icon"><CreditCard /></span>
        <div className="sv-create-body">
          <b>Waiting for card payment</b>
          <small>Nothing is generated until your payment is confirmed. Editing is paused; cancel to make changes.</small>
        </div>
        <Button size="sm" disabled={busy || locked} onClick={onPay}>Pay now</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}><X />Cancel</Button>
      </div>
    );
  }
  const progress = Math.max(2, Math.min(100, workspace.progress ?? 0));
  const detail = !g ? 'Starting…'
    : g.phase === 'rendering' ? `Video ${Math.min((g.rendered ?? 0) + 1, g.renders || 1)} of ${g.renders || 1}`
    : g.total ? `${g.completed} of ${g.total} AI clip${g.total === 1 ? '' : 's'} ready` : 'No AI clips needed';
  return (
    <div className="sv-create" role="status" aria-live="polite">
      <span className="sv-create-icon">{g?.phase === 'rendering' ? <Film /> : <Sparkles />}</span>
      <div className="sv-create-body">
        <b>{PHASE[g?.phase ?? 'submitting']}<Loader2 className="sv-spin" aria-hidden="true" /></b>
        <small>{detail} · editing is paused until it finishes. AI clips usually take a few minutes.</small>
        <div className="sv-create-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><i style={{ width: `${progress}%` }} /></div>
      </div>
      <Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}><X />Cancel</Button>
    </div>
  );
}
