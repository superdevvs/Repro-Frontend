import { useIsMobile } from '@/hooks/use-mobile';
import { StudioShootPill } from '../StudioSwitcher';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Bookmark,
  FolderOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Copy,
  Images,
  Layers,
  Plus,
  Search,
  Smartphone,
  Square,
  X,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useStudioMedia } from '../media';
import { type SocialDesign } from './editorModel';
import { describeError, designListing, packDesign, root, studio } from './studioApi';
import { drawScene, SceneSources } from './renderScene';
import {
  designFromIdea,
  ideas,
  postSizes,
  type ArtworkFormat,
  type GalleryFormat,
  type SocialIdea,
} from './templateArt';
import { listingIdea } from './listingTemplate';
import './gallery.css';

const Videos = lazy(() =>
  import('../reels/VerticalGallery').then((m) => ({
    default: m.VerticalGallery,
  })),
);
const tabs = [
  ['post', 'Posts', Square],
  ['carousel', 'Carousels', Copy],
  ['story', 'Stories', Smartphone],
  ['vertical-videos', 'Vertical Videos', Clapperboard],
] as const;

export function SocialFormats({ format }: { format: GalleryFormat }) {
  const [params] = useSearchParams();
  const { selection, restoring, openMedia } = useStudioMedia();
  return (
    <>
      <div className="sg-toolbar">
        <nav aria-label="Social formats">
          {tabs.map(([id, title, Icon]) => {
            const next = new URLSearchParams(params);
            next.set('format', id);
            next.delete('create');
            next.delete('robbie');
            next.delete('view');
            return (
              <Link key={id} to={root + '?' + next} aria-current={format === id ? 'page' : undefined}>
                <Icon size={16} aria-hidden />
                {title}
              </Link>
            );
          })}
        </nav>
        {format !== 'vertical-videos' && (
          <button
            className="sg-source"
            disabled={restoring}
            onClick={() => openMedia()}
            title="Select photos from your shoots or uploads"
          >
            {selection[0]?.thumbnail ? <img src={selection[0].thumbnail} alt="" /> : <Images size={17} />}
            <span>
              {restoring
                ? 'Restoring photos…'
                : selection.length
                  ? selection.length +
                    ' selected' +
                    (selection[0].address ? ' · ' + selection[0].address : '')
                  : 'Choose photos'}
            </span>
            <ChevronRight size={15} />
          </button>
        )}
      </div>
      {format === 'vertical-videos' && (
        <Suspense fallback={<p role="status">Loading vertical videos…</p>}>
          <Videos />
        </Suspense>
      )}
    </>
  );
}

export function IdeaCanvas({
  design,
  index = 0,
  large = false,
}: {
  design: SocialDesign;
  index?: number;
  large?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [error, fail] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !window.IntersectionObserver) return;
    const source = new SceneSources(),
      lifetime = new AbortController();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        fail(false);
        void drawScene(canvas, source, design, index, 0, lifetime.signal)
          .catch(() => {
            if (!lifetime.signal.aborted) fail(true);
          })
          .finally(() => source.close());
      },
      { rootMargin: '150px' },
    );
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      lifetime.abort();
      source.close();
    };
  }, [design, index]);
  const w = large ? 850 : 480;
  return (
    <>
      <canvas aria-hidden ref={ref} width={w} height={Math.round((w * design.height) / design.width)} />
      {error && <span className="sg-failed">Preview unavailable</span>}
    </>
  );
}

type Props = {
  scope: string;
  format: ArtworkFormat;
  blank: () => void;
  listing: () => void;
  recent: () => void;
};
const titles = {
  post: 'Create a post',
  carousel: 'Create a carousel',
  story: 'Create a story',
};
function favoriteIds(key: string): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}
export function SocialGallery({ scope, format, blank, listing, recent }: Props) {
  const mobile = useIsMobile();
  const [params] = useSearchParams();
  const [searching, toggle] = useState(() => !!params.get('q'));
  const navigate = useNavigate();
  const { selection, restoring, openMedia, clearMedia } = useStudioMedia();
  const storage = 'marketing-studio:ideas:' + scope;
  const [favorites, setFavorites] = useState<string[]>(() => favoriteIds(storage));
  const [saved, showSaved] = useState(false);
  const [category, filter] = useState('');
  const [search, setSearch] = useState(() => params.get('q') || '');
  const [size, setSize] = useState(0);
  const [preview, show] = useState<SocialIdea>();
  const [page, go] = useState(0);
  const [limit, expand] = useState(20);
  const [saving, busy] = useState(false);
  const [error, fail] = useState('');
  const [notice, notify] = useState('');
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const available = useMemo(() => ideas.filter((i) => i.format === format), [format]);
  const categories = [...new Set(available.map((i) => i.group))];
  const matched = available.filter(
    (i) =>
      (!category || i.group === category) &&
      (!saved || favorites.includes(i.id)) &&
      [i.title, i.description, i.group, ...i.pages.map((p) => p.headline)]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const cards = useMemo(
    () => new Map(available.map((i) => [i.id, designFromIdea(i, [], postSizes[size])])),
    [available, size],
  );
  const draft = useMemo(() => {
    if (!preview || !selection.length) return;
    const picks = selection.slice(0, preview.pages.length);
    try {
      const listing = designListing(picks);
      const property = listing ? picks.find((item) => item.listingId === listing) : undefined;
      const idea = listingIdea(preview, property);
      const media = picks.map((item) => ({
        id: item.id,
        name: item.name,
        url: item.thumbnail || item.url,
        kind: 'image' as const,
      }));
      return { listing, idea, design: designFromIdea(idea, media, postSizes[size]) };
    } catch (e) {
      return { problem: describeError(e) };
    }
  }, [preview, selection, size]);
  function favorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id];
    setFavorites(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
    } catch {
      notify('Saved for this session only.');
    }
  }
  function reset() {
    filter('');
    showSaved(false);
    setSearch('');
    expand(20);
  }
  async function create() {
    if (!preview || saving || restoring) return;
    busy(true);
    fail('');
    try {
      if (draft?.problem) return fail(draft.problem);
      const idea = draft?.idea ?? preview;
      const design = draft?.design ?? cards.get(preview.id);
      const result = await studio.create(packDesign(idea.title, design, draft?.listing ?? null));
      if (active.current) navigate(root + '/designs/' + result.id);
    } catch (e) {
      if (active.current) fail(describeError(e));
    } finally {
      if (active.current) busy(false);
    }
  }
  const sizes = format === 'post' && (
    <select aria-label="Post size" value={size} onChange={(e) => setSize(+e.target.value)}>
      {postSizes.map((s, i) => (
        <option key={s.title} value={i}>
          {s.title} · {s.width} × {s.height}
        </option>
      ))}
    </select>
  );
  return (
    <section className="sg-gallery" data-format={format}>
      {mobile ? (
        <>
          <div className="sg-mobile-heading">
            <Link
              to={
                root + (params.get('listing') ? '?listing=' + encodeURIComponent(params.get('listing')!) : '')
              }
              aria-label="Back to Social Studio"
            >
              <ChevronLeft />
            </Link>
            <h1>{tabs.find(([id]) => id === format)?.[1]}</h1>
            <button
              aria-expanded={searching}
              aria-label={searching ? 'Close search' : 'Search ideas'}
              onClick={() => {
                toggle(!searching);
                setSearch('');
              }}
            >
              {searching ? <X /> : <Search />}
            </button>
          </div>
          <StudioShootPill />
          <div className="sg-mobile-size">
            {sizes || <span>{format === 'carousel' ? '1080 × 1350' : '1080 × 1920'}</span>}
            <button onClick={recent}>
              <FolderOpen size={17} /> My designs
            </button>
          </div>
        </>
      ) : (
        <div className="sg-top">
          <h1>{titles[format]}</h1>
          <div className="sg-actions">
            <button onClick={recent}>
              <Layers size={16} />
              My designs
            </button>
            <button onClick={listing}>
              <Images size={16} />
              From a listing
            </button>
            <button className="sg-primary" onClick={blank}>
              <Plus size={16} />
              Start from scratch
            </button>
          </div>
        </div>
      )}
      {(!mobile || searching) && (
        <div className="sg-options">
          <label>
            <Search size={17} />
            <input
              type="search"
              autoFocus={mobile}
              placeholder="Search ideas"
              aria-label="Search ideas"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                expand(20);
              }}
            />
          </label>
          {!mobile && sizes}
          {!mobile && (
            <select
              aria-label="All categories"
              value={category}
              onChange={(e) => {
                filter(e.target.value);
                expand(20);
              }}
            >
              <option value="">All categories</option>
              {categories.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          )}
          <button className="sg-save" aria-pressed={saved} onClick={() => showSaved(!saved)}>
            <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
            Saved
          </button>
        </div>
      )}
      <div className="sg-groups">
        {mobile && (
          <>
            <button onClick={blank}>
              <Plus size={16} /> Blank
            </button>
            <button onClick={listing}>
              <Images size={16} /> From a listing
            </button>
            <button aria-pressed={saved} onClick={() => showSaved(!saved)}>
              <Bookmark size={16} /> Saved
            </button>
          </>
        )}
        {['', ...categories].map((k) => (
          <button
            key={k}
            className="sg-category"
            aria-pressed={category === k && !saved}
            onClick={() => {
              filter(k);
              showSaved(false);
              expand(20);
            }}
          >
            {k || (mobile ? 'For you' : 'All ideas')}{' '}
            <span>{k ? available.filter((i) => i.group === k).length : available.length}</span>
          </button>
        ))}
      </div>
      {notice && <p role="status">{notice}</p>}
      {!matched.length ? (
        <div className="sg-empty">
          <h2>{saved ? 'No saved ideas here yet' : 'No matching ideas'}</h2>
          <p>{saved ? 'Bookmark an idea to find it here.' : 'Try another search or category.'}</p>
          <button onClick={reset}>Show all ideas</button>
        </div>
      ) : (
        <div className="sg-grid">
          {matched.slice(0, limit).map((i) => {
            const bookmarked = favorites.includes(i.id);
            return (
              <article key={i.id}>
                <button
                  className="sg-card"
                  onClick={() => {
                    show(i);
                    go(0);
                    fail('');
                  }}
                >
                  <span className="sg-preview">
                    <IdeaCanvas design={cards.get(i.id)} />
                    {i.pages.length > 1 && (
                      <span className="sg-count">
                        <Copy size={13} />
                        {i.pages.length}
                      </span>
                    )}
                  </span>
                  <strong>{i.title}</strong>
                  {mobile && <ArrowUpRight size={16} aria-hidden />}
                  <small>{i.group}</small>
                </button>
                <button
                  className="sg-bookmark"
                  onClick={() => favorite(i.id)}
                  aria-pressed={bookmarked}
                  aria-label={(bookmarked ? 'Unsave ' : 'Save ') + i.title}
                >
                  <Bookmark size={16} fill={bookmarked ? 'currentColor' : 'none'} />
                </button>
              </article>
            );
          })}
        </div>
      )}
      {matched.length > limit && (
        <button className="sg-more" onClick={() => expand(limit + 20)}>
          Show more ideas · {matched.length - limit} left
        </button>
      )}
      <Dialog
        open={!!preview}
        onOpenChange={(v) => {
          if (!v && !saving) show(undefined);
        }}
      >
        {preview && (
          <DialogContent className="sg-dialog">
            <div className="sg-stage">
              <IdeaCanvas large design={draft?.design ?? cards.get(preview.id)} index={page} />
              {preview.pages.length > 1 && (
                <div className="sg-pagination">
                  <button aria-label="Previous page" disabled={!page} onClick={() => go(page - 1)}>
                    <ChevronLeft size={18} />
                  </button>
                  {page + 1} / {preview.pages.length}
                  <button
                    aria-label="Next page"
                    disabled={page === preview.pages.length - 1}
                    onClick={() => go(page + 1)}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              )}
            </div>
            <div className="sg-details">
              <small>
                {preview.group} · {preview.pages.length === 1 ? '1 page' : preview.pages.length + ' pages'}
              </small>
              <DialogTitle>{draft?.idea?.title ?? preview.title}</DialogTitle>
              <DialogDescription>
                {draft?.idea ? 'Preview with your photos in the order you chose.' : preview.description}
              </DialogDescription>
              {sizes}
              <button disabled={saving} onClick={() => openMedia({ max: preview.pages.length })}>
                <Images size={16} />
                {selection.length ? 'Change photos' : 'Choose photos'}
              </button>
              {selection.length ? (
                <div className="sg-selection">
                  {selection.slice(0, Math.min(preview.pages.length, 5)).map((item) => (
                    <img key={item.id} alt={item.name} src={item.thumbnail || item.url} />
                  ))}
                  <button aria-label="Clear selection" onClick={clearMedia}>
                    <X size={14} />
                  </button>
                </div>
              ) : null}
              <p>
                {draft?.idea
                  ? 'Check the wording, listing status and tour details before sharing.'
                  : 'This design uses sample photos. Check the sample text and property details before sharing.'}
              </p>
              {error && <p role="alert">{error}</p>}
              <button className="sg-primary" disabled={saving || restoring} onClick={() => void create()}>
                <Check size={16} />
                {saving ? 'Creating design…' : 'Use this template'}
              </button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
