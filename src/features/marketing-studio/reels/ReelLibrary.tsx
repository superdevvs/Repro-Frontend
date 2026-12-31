import styles from '../StudioSwitcher.module.css';
import { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronDown, Film, Images } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStudioMedia } from '../media';
import { studio, type Listing } from '../social/studioApi';
import { MediaThumb } from '../social/StudioParts';
import { projectApi, type ProjectInfo } from '../studioProject';

export const designsPath = '/marketing-studio?view=projects';
export function ReelLibrary() {
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    projectApi
      .list(1, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted)
          setProjects(data.projects.filter((p) => p.format === 'reel').slice(0, 3));
      })
      .catch(() => {
        /* The full project library remains available in My designs. */
      });
    return () => controller.abort();
  }, []);
  if (!projects.length) return null;
  return (
    <section className="cine-recent">
      <h2>
        Continue editing
        <Link to={designsPath}>
          My designs <ArrowUpRight size={15} />
        </Link>
      </h2>
      <div>
        {projects.map((p) => (
          <Link key={p.project_id} to={'/marketing-studio/reel/' + encodeURIComponent(p.project_id)}>
            {p.preview_asset_id && p.preview_mime?.startsWith('image/') ? (
              <MediaThumb id={p.preview_asset_id} />
            ) : (
              <span>
                <Film />
              </span>
            )}
            <div>
              <strong>{p.title}</strong>
              <small>
                {p.mode === 'draft' ? 'Draft' : 'Reel'} · {new Date(p.updated_at).toLocaleDateString()}
              </small>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
export function ReelProperty({ listing }: { listing?: string }) {
  const [params, change] = useSearchParams();
  const { selection, openMedia, restoring } = useStudioMedia();
  const pick = selection.find((item) => item.listingId === listing && listing);
  const [loaded, setLoaded] = useState<Listing>();
  const [failed, setFailed] = useState('');
  const property = loaded?.id === listing ? loaded : undefined;
  useEffect(() => {
    if (!listing || pick || restoring) return;
    let ignore = false;
    studio
      .listing(listing)
      .then((p) => {
        if (!ignore) setLoaded(p);
      })
      .catch(() => {
        if (!ignore) setFailed(listing);
      });
    return () => {
      ignore = true;
    };
  }, [listing, pick, restoring]);
  return (
    <button
      className={styles.shootPill}
      disabled={restoring}
      onClick={() =>
        openMedia({
          shootsOnly: true,
          min: 1,
          selected: selection.filter((item) => item.listingId === listing && listing),
          onApply(items) {
            const next = new URLSearchParams(params);
            if (items[0]?.listingId) next.set('listing', items[0].listingId);
            else next.delete('listing');
            change(next);
          },
        })
      }
    >
      {pick?.thumbnail ? (
        <img alt="" src={pick.thumbnail} />
      ) : property?.coverId ? (
        <MediaThumb id={property.coverId} />
      ) : (
        <Images size={16} />
      )}
      <span>
        <strong>
          {pick?.address ||
            property?.address ||
            (listing && failed !== listing ? 'Opening property…' : 'Choose property')}
        </strong>
      </span>
      <ChevronDown size={14} />
    </button>
  );
}
