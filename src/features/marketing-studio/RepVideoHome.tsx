import { Clapperboard, Images } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { V4Media } from '@/components/studio/v4/types';
import type { StudioServiceAvailability } from '@/services/studioProviderService';
import type { StudioWorkspaceSummary } from '@/services/studioWorkspaceService';
import { useStudioMedia } from './media';
import { shootPhoto } from './reels/takePhotos';
import { VideoBetaNotice, VideoBetaPill } from '@/features/studio-video/VideoBeta';

type Props = {
  availability: StudioServiceAvailability | null;
  history: StudioWorkspaceSummary[];
  busy: boolean;
  loading: boolean;
  onResume(id: string): void;
  onStart(sources: V4Media[], name: string): void;
};

export function RepVideoHome({ availability, history, busy, loading, onResume, onStart }: Props) {
  const { selection, restoring, recovery, openMedia } = useStudioMedia();
  const photos = selection.filter(item => item.fileId && item.shootId && item.listingId);
  const projects = history.filter(project => project.presetId === 'video-editor');
  const name = photos[0]?.address || 'Listing video';
  return (
    <div className="mt-6 space-y-7">
      <section aria-label="New video" className="rounded-2xl border bg-card p-5 sm:p-7">
        <h1 className="text-2xl font-semibold">Video editor <VideoBetaPill /></h1>
        <VideoBetaNotice source="video_editor" />
        <p className="mt-1 text-sm text-muted-foreground">
          {restoring ? 'Restoring photos…' : recovery?.message || (photos.length
            ? name + ' · ' + photos.length + (photos.length === 1 ? ' photo' : ' photos')
            : 'Choose released photos from your shoots or your assigned clients’ shoots.')}
        </p>
        {photos.length > 0 && <div className="mt-4 flex gap-2 overflow-x-auto">
          {photos.map(item => <img key={item.id} alt={item.name} src={item.thumbnail || item.url} className="h-20 w-28 shrink-0 rounded-md object-cover" />)}
        </div>}
        <div className="mt-5 flex flex-wrap gap-3">
          <Button variant="outline" disabled={restoring || busy} onClick={() => openMedia({ shootsOnly: true })}>
            <Images size={16} /> Choose photos
          </Button>
          <Button disabled={!availability?.ready || busy || restoring || !!recovery || !photos.length}
            onClick={() => onStart(photos.map(shootPhoto), name)}>
            <Clapperboard size={16} /> {busy ? 'Opening…' : 'Create video draft'}
          </Button>
        </div>
        {availability && !availability.ready && <p role="status" className="mt-3 text-sm">
          {availability.reason || 'Video creation is currently unavailable.'}
        </p>}
      </section>
      <section aria-labelledby="video-projects">
        <h2 id="video-projects" className="mb-3 text-lg font-semibold">Saved video projects</h2>
        {loading ? <p role="status">Loading projects…</p> : !projects.length ? <p>No saved video projects yet.</p> :
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map(project => <button type="button" key={project.id} disabled={busy}
              className="flex items-center gap-3 rounded-xl border bg-card p-3 text-left hover:border-primary"
              onClick={() => onResume(project.id)}>
              {project.thumbnailUrl && <img src={project.thumbnailUrl} className="h-14 w-20 rounded-md object-cover" alt="" />}
              <span className="min-w-0"><strong className="block truncate">{project.name}</strong>
                <span className="text-sm capitalize text-muted-foreground">{project.status}</span></span>
            </button>)}
          </div>}
      </section>
    </div>
  );
}
