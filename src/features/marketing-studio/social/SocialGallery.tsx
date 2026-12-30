import { duration } from '../reels/reelModel';
import { useIsMobile } from '@/hooks/use-mobile';
import { useVideoBeta } from '@/features/studio-video/VideoBeta';
import { useEffect, useMemo, useRef, useState, type Touch, type TouchEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FolderOpen,
  Images,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DeskHeader } from '../DeskHeader';
import { StudioSwitcher } from '../StudioSwitcher';
import { reelRoute } from '../reels/reelRoute';
import { readStudioBookmarks, reelBookmarkId, writeStudioBookmarks } from '../reels/reelBookmarks';
import { canFilmContinuous } from '../reels/continuous';
import { allVerticalCards, previewTag, templateClips, series, verticalById, type VerticalCard } from '../reels/verticals';
import { useReelAvailability } from '../reels/useReelAvailability';
import { useStudioMedia } from '../media';
import { describeError, designListing, packDesign, root, studio } from './studioApi';
import {
  designFromIdea,
  ideas,
  postSizes,
  type ArtworkFormat,
  type GalleryFormat,
  type SocialIdea,
} from './templateArt';
import { listingIdea } from './listingTemplate';
import { IdeaCanvas } from './IdeaCanvas';
import { useTemplateLikes } from './useTemplateLikes';
import { CinemaFeed } from './CinemaFeed';
import { CinemaViewer } from './CinemaViewer';
import { FeaturedReel, RecentDesigns, SocialDesk, type SocialOverview } from './SocialDesk';
import './gallery.css';

const tabs = [
  ['home', 'For you'],
  ['post', 'Posts'],
  ['carousel', 'Carousels'],
  ['story', 'Stories'],
  ['vertical-videos', 'Verticals'],
] as const;
const highlights = ['p18', 'p27', 'p21', 'p08', 'p28', 'p05'].map(
  (id) => ideas.find((idea) => idea.id === id)!,
);
const post = ideas.find((idea) => idea.id === 'p01')!;
const courtyard = ideas.find((idea) => idea.id === 'c02')!;
const openHouse = {
  ...courtyard,
  id: 'c81',
  title: 'Open house',
  description: 'Invite visitors to explore the rooms around the courtyard.',
  pages: [
    { ...courtyard.pages[0], kicker: 'You’re invited', headline: 'Open house', detail: 'Ask for tour times' },
    ...courtyard.pages.slice(1),
  ],
};
const catalog = [...ideas, openHouse];

type Props = {
  scope: string;
  format: ArtworkFormat | 'home';
  blank: () => void;
  listing: () => void;
  recent: () => void;
  desk: SocialOverview;
};
export function SocialGallery(props: Props) {
  const likes = useTemplateLikes(props.scope);
  return <Gallery {...props} likes={likes} />;
}

type PreviewProps = { scope: string; format: GalleryFormat | 'home' };
const noop = () => {};
export function SocialPreviewGallery(props: PreviewProps) {
  return <Gallery {...props} readOnly blank={noop} listing={noop} recent={noop} />;
}

type GalleryProps = Omit<Props, 'format' | 'desk'> & (
  | { readOnly?: false; format: Props['format']; desk: SocialOverview; likes: ReturnType<typeof useTemplateLikes> }
  | { readOnly: true; format: PreviewProps['format']; desk?: never; likes?: never }
);

function Gallery({ scope, format, blank, listing, recent, desk, likes, readOnly }: GalleryProps) {
  const mobile = useIsMobile();
  const { tester, locked } = useVideoBeta();
  const canRemix = !readOnly && (tester || !locked);
  const [params] = useSearchParams();
  const [searching, toggle] = useState(() => !!params.get('q'));
  const navigate = useNavigate();
  const { selection, restoring, openMedia, clearMedia } = useStudioMedia();
  const [favorites, setFavorites] = useState(() => readOnly ? [] : readStudioBookmarks(scope));
  const [saved, showSaved] = useState(false);
  const [category, filter] = useState('');
  const [search, setSearch] = useState(() => params.get('q') || '');
  const [size, setSize] = useState(0);
  const [preview, show] = useState<SocialIdea>();
  const [reel, watch] = useState<VerticalCard>();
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
  const home = format === 'home';
  const available = useMemo(
    () => (home ? catalog : catalog.filter((i) => i.format === format)),
    [format, home],
  );
  const selectedListing = readOnly ? undefined : selection.find((item) => item.listingId)?.listingId || params.get('listing');
  const feed = home && params.get('tab') !== 'studio' && !params.get('q');
  const { canGenerate } = useReelAvailability(canRemix && home && !feed);
  const swipeStart = useRef<Touch>();
  const panel = useRef<HTMLDivElement>(null);
  function path(id: GalleryFormat | 'home', showFeed = false) {
    const next = new URLSearchParams();
    if (id !== 'home') next.set('format', id);
    else {
      if (!showFeed) next.set('tab', 'studio');
      if (selectedListing) next.set('view', 'home');
    }
    if (selectedListing) next.set('listing', selectedListing);
    return root + (next.size ? '?' + next : '');
  }
  function switchView(toFeed: boolean) {
    if (toFeed === feed) return;
    const scroller = panel.current?.closest('main');
    if (scroller) scroller.scrollTop = 0;
    navigate(path('home', toFeed), { replace: true });
  }
  // Keep vertical pull-to-refresh and the Up next rail independent of page swipes.
  const swipe =
    mobile && !preview && !reel
      ? {
          onTouchStart(event: TouchEvent) {
            const target = event.target as Element;
            const touch = event.touches[0];
            swipeStart.current =
              event.touches.length === 1 &&
              touch.clientX > 20 &&
              touch.clientX < window.innerWidth - 20 &&
              !target.closest(
                '[data-cinema-rail], [data-cinema-no-swipe], [role="dialog"], [role="slider"], form, input, select, textarea, [contenteditable], .sd-bar, .sg-options, .cf-tools, .cf-next, .cf-corner, .cf-bookmark, .cf-use',
              )
                ? touch
                : undefined;
          },
          onTouchCancel() {
            swipeStart.current = undefined;
          },
          onTouchEnd(event: TouchEvent) {
            const start = swipeStart.current;
            swipeStart.current = undefined;
            const end = event.changedTouches[0];
            if (!start || !end || event.touches.length || start.identifier !== end.identifier) return;
            const dx = end.clientX - start.clientX;
            const dy = end.clientY - start.clientY;
            if (Math.abs(dx) >= 58 && Math.abs(dx) > Math.abs(dy) * 1.6) switchView(dx > 0);
          },
        }
      : {};
  const categories = [...new Set(available.map((i) => i.group))];
  const matched = available.filter(
    (i) =>
      (!category || i.group === category) &&
      (!saved || favorites.includes(i.id)) &&
      [i.title, i.format, i.description, i.group, ...i.pages.map((p) => p.headline)]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const overview = home && !saved && !category && !search.trim();
  const visible = overview ? highlights : matched.slice(0, limit);
  const sample = useMemo(() => preview && designFromIdea(preview, [], postSizes[size]), [preview, size]);
  const draft = useMemo(() => {
    if (readOnly || !preview || !selection.length) return;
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
  }, [readOnly, preview, selection, size]);
  function favorite(id: string) {
    if (readOnly) return;
    const next = favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id];
    setFavorites(next);
    if (!writeStudioBookmarks(scope, next)) notify('Saved for this session only.');
  }
  function reset() {
    filter('');
    showSaved(false);
    setSearch('');
    expand(20);
  }
  async function create() {
    if (readOnly || !preview || saving || restoring) return;
    busy(true);
    fail('');
    try {
      if (draft?.problem) return fail(draft.problem);
      const idea = draft?.idea ?? preview;
      const design = draft?.design ?? sample!;
      const result = await studio.create(packDesign(idea.title, design, draft?.listing ?? null));
      if (active.current) navigate(root + '/designs/' + result.id);
    } catch (e) {
      if (active.current) fail(describeError(e));
    } finally {
      if (active.current) busy(false);
    }
  }
  const sizes = (preview?.format ?? format) === 'post' && (
    <select aria-label="Post size" value={size} onChange={(e) => setSize(+e.target.value)}>
      {postSizes.map((s, i) => (
        <option key={s.title} value={i}>
          {s.title} · {s.width} × {s.height}
        </option>
      ))}
    </select>
  );
  function open(idea: SocialIdea) {
    show(idea);
    go(0);
    fail('');
  }
  function bookmark(id: string, name: string) {
    if (readOnly) return null;
    const marked = favorites.includes(id);
    return (
      <>
        {likes.like(id, name, 'sd-like')}
        <button
          className="sd-bookmark"
          onClick={() => favorite(id)}
          aria-pressed={marked}
          aria-label={(marked ? 'Unsave ' : 'Save ') + name}
        >
          <Bookmark size={15} fill={marked ? 'currentColor' : 'none'} />
        </button>
      </>
    );
  }
  // Keep the original bookmark tied to the six-scene classic, even for staff.
  const action = canGenerate ? 'Remix' : 'Open editor';
  const classic = {
    id: 'private-tour',
    title: 'Step inside',
    label: 'A private tour',
    href: canRemix
      ? reelRoute(0, selectedListing, { film: templateClips(0)[0]?.sha256, generate: canGenerate })
      : path('vertical-videos'),
    action: canRemix ? action : undefined,
  };
  const featuredTour = {
    id: 'reel-1026',
    title: 'One Last Light',
    label: 'Continuous tour',
    cover: '/studio-video/verticals/26.jpg',
    detail: '6 scenes · 30 sec · 9:16',
    href: reelRoute(1026, selectedListing, { film: templateClips(1026)[0]?.sha256, generate: canGenerate }),
    action,
  };
  const featuredVideo = readOnly
    ? { ...featuredTour, action: undefined, onPreview: () => watch(verticalById.get(1026)) }
    : canRemix ? featuredTour : classic;
  const matchingVideos =
    (home || format === 'vertical-videos') && !category && !overview && !feed
      ? allVerticalCards.filter((card) =>
          (!saved || favorites.includes(reelBookmarkId(card.key))) &&
          [card.recipe.name, card.recipe.brief, series[card.group], card.tag, previewTag(card), card.host,
            'reel vertical video verticals', card.recipe.id === 0 ? classic.label : '']
            .join(' ').toLowerCase().includes(search.trim().toLowerCase()),
        )
      : [];
  const reels = matchingVideos.length ? matchingVideos : allVerticalCards;
  const grid = (
    <div className="sg-grid">
      {matchingVideos.slice(0, limit).map((card) => {
        const { recipe, key, cover } = card;
        const generate = canGenerate && canFilmContinuous(recipe);
        const clip = templateClips(recipe.id)[0];
        const video = {
          id: reelBookmarkId(key),
          title: recipe.name,
          label: recipe.id === 0 ? classic.label : previewTag(card),
          detail: clip?.previewSeconds ? clip.previewSeconds + 's preview · 30s Remix · 9:16'
            : clip?.loop ? '30s loop · ' + recipe.shots.length + ' scenes · 9:16' : recipe.shots.length + ' scenes · ' + duration(recipe) + ' sec · 9:16',
          cover,
          href: canRemix
            ? reelRoute(recipe.id, selectedListing, { film: clip?.sha256, generate })
            : path('vertical-videos') + '&preview=' + recipe.id,
          action: canRemix ? (generate ? 'Remix' : 'Open editor') : undefined,
          onPreview: readOnly ? () => watch(card) : undefined,
          photoOnly: readOnly && !clip && !card.previewSrc,
        };
        return <FeaturedReel key={key} videos={video} bookmark={bookmark} />;
      })}
      {visible.map((idea) => (
        <article key={idea.id}>
          <button className="sg-card" onClick={() => open(idea)}>
            <span className="sg-preview">
              <Preview idea={idea} size={size} />
              {idea.pages.length > 1 && (
                <span className="sg-count">
                  <Copy size={13} />
                  {idea.pages.length}
                </span>
              )}
            </span>
            <strong>{idea.title}</strong>
            <small>{idea.group}</small>
          </button>
          {bookmark(idea.id, idea.title)}
        </article>
      ))}
    </div>
  );
  return (
    <>
      {mobile && !feed && <StudioSwitcher />}
      <DeskHeader
        title="Social Studio"
        createLabel="Create"
        onCreate={blank}
        overlay={mobile && feed}
        onProjects={recent}
        switcher={
          <div className="sd-views" role="group" aria-label="Social Studio views">
            <button type="button" aria-pressed={feed} onClick={() => switchView(true)}>
              Feed
            </button>
            <button type="button" aria-pressed={!feed} onClick={() => switchView(false)}>
              Studio
            </button>
          </div>
        }
        onSearch={() => {
          if (feed) switchView(false);
          if (!feed && searching) reset();
          toggle(feed || !searching);
        }}
      />
      {likes?.unavailable && (
        <button type="button" className="sd-like-retry" onClick={() => void likes.retry()}>
          Likes unavailable. Retry
        </button>
      )}
      <div ref={panel} className={feed ? 'sd-cinema' : 'sd-studio'} {...swipe}>
        {feed ? (
          <CinemaFeed
            readOnly={readOnly}
            like={likes?.like}
            artwork={catalog}
            listing={selectedListing || undefined}
            scope={scope}
            open={open}
            favorites={favorites}
            favorite={favorite}
            previewOpen={!!preview}
            canRemix={canRemix}
            onStudio={() => switchView(false)}
          />
        ) : (
          <>
            <div className="sd-bar">
              <nav aria-label="Social formats">
                {tabs.map(([id, label]) => (
                  <Link
                    key={id}
                    to={path(id)}
                    aria-current={id === format ? 'page' : undefined}
                    onClick={() => {
                      reset();
                      toggle(false);
                    }}
                  >
                    {mobile && id === 'home' ? 'All' : label}
                  </Link>
                ))}
              </nav>
              <div className="sd-actions">
                {!readOnly && mobile && !saved && (
                  <button onClick={recent} aria-label="My designs">
                    <FolderOpen size={17} />
                  </button>
                )}
                {!readOnly && (!mobile || saved) && (
                  <button aria-label="Saved" aria-pressed={saved} onClick={() => showSaved(!saved)}>
                    <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
                    {!mobile && 'Saved'}
                  </button>
                )}
                <button
                  aria-label="Filters and more"
                  aria-expanded={searching}
                  onClick={() => toggle(!searching)}
                >
                  <SlidersHorizontal size={17} />
                </button>
              </div>
            </div>
            <section className="sg-gallery" data-format={format}>
              {(searching || category || search || (!mobile && !home)) && (
                <div className="sg-options">
                  <label>
                    <Search size={17} />
                    <input
                      type="search"
                      autoFocus={searching}
                      placeholder="Search ideas"
                      aria-label="Search ideas"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        expand(20);
                      }}
                    />
                  </label>
                  {sizes}
                  {categories.length > 0 && <select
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
                  </select>}
                  {!readOnly && mobile && !saved && (
                    <button className="sg-save" onClick={() => showSaved(true)}>
                      <Bookmark size={15} />
                      Saved
                    </button>
                  )}
                  {(search || category) && (
                    <button className="sg-save" onClick={reset}>
                      Clear
                    </button>
                  )}
                </div>
              )}
              {!readOnly && searching && (
                <div className="sd-shortcuts">
                  <button onClick={listing}>From a listing</button>
                  <button onClick={blank}>Start from scratch</button>
                  {mobile && (
                    <>
                      <Link to={root + '/calendar'}>Calendar</Link>
                      <Link to={root + '/automations'}>Automations</Link>
                      <Link to={root + '/accounts'}>Accounts</Link>
                    </>
                  )}
                </div>
              )}
              {notice && <p role="status">{notice}</p>}
              {desk && home && search.trim() && !saved && (
                <RecentDesigns desk={desk} recent={recent} query={search} />
              )}
              {overview ? (
                <SocialDesk
                  desk={desk}
                  open={open}
                  recent={recent}
                  bookmark={bookmark}
                  videos={featuredVideo}
                  post={post}
                  carousel={openHouse}
                  postsPath={path('post')}
                >
                  {grid}
                </SocialDesk>
              ) : !matched.length && !matchingVideos.length ? (
                <div className="sg-empty">
                  <h2>{saved ? 'No saved ideas here yet' : 'No matching ideas'}</h2>
                  <p>{saved ? 'Bookmark an idea to find it here.' : 'Try another search or category.'}</p>
                  <button onClick={reset}>Show all ideas</button>
                </div>
              ) : (
                grid
              )}
              {!overview && (matched.length > limit || matchingVideos.length > limit) && (
                <button className="sg-more" onClick={() => expand(limit + 20)}>
                  Show more ideas · {Math.max(0, matched.length - limit) + Math.max(0, matchingVideos.length - limit)} left
                </button>
              )}
            </section>
          </>
        )}
      </div>
      {readOnly && reel && (
        <CinemaViewer
          key={reel.key}
          readOnly
          card={reel}
          onClose={() => watch(undefined)}
          onStep={(dir) => watch(reels[(reels.indexOf(reel) + dir + reels.length) % reels.length])}
          saved={false}
          onSave={noop}
        />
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
              <IdeaCanvas large design={draft?.design ?? sample!} index={page} />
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
              <div className="sg-like-heading">
                <DialogTitle>{draft?.idea?.title ?? preview.title}</DialogTitle>
                {likes?.like(preview.id, preview.title, 'sg-like')}
              </div>
              <DialogDescription>
                {draft?.idea ? 'Preview with your photos in the order you chose.' : preview.description}
              </DialogDescription>
              {sizes}
              {!readOnly && <button disabled={saving} onClick={() => openMedia({ max: preview.pages.length })}>
                <Images size={16} />
                {selection.length ? 'Change photos' : 'Choose photos'}
              </button>}
              {!readOnly && selection.length ? (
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
                {readOnly ? 'Read-only preview using sample photos.' : draft?.idea
                  ? 'Check the wording, listing status and tour details before sharing.'
                  : 'This design uses sample photos. Check the sample text and property details before sharing.'}
              </p>
              {error && <p role="alert">{error}</p>}
              {!readOnly && <button className="sg-primary" disabled={saving || restoring} onClick={() => void create()}>
                <Check size={16} />
                {saving ? 'Creating design…' : 'Use this template'}
              </button>}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function Preview({ idea, size }: { idea: SocialIdea; size: number }) {
  const design = useMemo(() => designFromIdea(idea, [], postSizes[size]), [idea, size]);
  return <IdeaCanvas design={design} />;
}
