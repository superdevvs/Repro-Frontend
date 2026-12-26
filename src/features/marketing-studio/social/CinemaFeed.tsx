import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUp,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Expand,
  Pause,
  Play,
  Square,
  WandSparkles,
} from 'lucide-react';
import { useMediaQuery } from '@/hooks/use-media-query';
import { VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import { canFilmContinuous } from '../reels/continuous';
import { Mark } from '../reels/ReelDock';
import { briefKey, useReelBrief } from '../reels/reelBriefDraft';
import { reelRoute } from '../reels/reelRoute';
import { reelBookmarkId } from '../reels/reelBookmarks';
import { allVerticalCards, previewFilms, verticalById, type VerticalCard } from '../reels/verticals';
import { useReelAvailability } from '../reels/useReelAvailability';
import { ideas, samplePhoto, type SocialIdea } from './templateArt';
import { CinemaViewer } from './CinemaViewer';
import './cinemaFeed.css';

type Props = {
  scope: string;
  listing?: string;
  savedIdeas?: SocialIdea[];
  canRemix: boolean;
  previewOpen: boolean;
  favorites: string[];
  favorite: (id: string) => void;
  open: (idea: SocialIdea) => void;
  onStudio: () => void;
};
type Entry = VerticalCard | SocialIdea;
const tour = (item: Entry): item is VerticalCard => 'recipe' in item;
const key = (item: Entry) => {
  if (!tour(item)) return item.id;
  return reelBookmarkId(item.key);
};
const title = (item: Entry) => (tour(item) ? item.recipe.name : item.pages[0].headline);
const cover = (item: Entry) => (tour(item) ? item.cover : samplePhoto(item.pages[0].asset)?.url);
const post = (id: string) => ideas.find((i) => i.id === id);
const cards = (...ids: (number | string)[]): Entry[] =>
  ids.flatMap((id): Entry[] => {
    const item = typeof id === 'number' ? verticalById.get(id) : post(id);
    return item ? [item] : [];
  });
const featured = cards(1026, 1035, 'p09', 1025, 'p01', 1016);
const tiles = cards(
  'p09',
  1025,
  'p17',
  1035,
  'p22',
  'p01',
  1016,
  'p03',
  1026,
  'p08',
  1005,
  'p18',
  1003,
  'p27',
  1015,
  'p02',
  1047,
  'p28',
  0,
);
const feedTours = tiles.filter(tour);
const period = 6200;

type Cache = Map<string, Blob>;

// Authenticated previews stay in this mounted feed only. No private URL goes into a saved draft.
function Preview({
  card,
  cache,
  feature = false,
  enabled,
  onEnd,
}: {
  card: VerticalCard;
  cache: Cache;
  feature?: boolean;
  enabled: boolean;
  onEnd?: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const id = card.recipe.id;
  const hash = previewFilms(id)[0]?.sha256;
  useEffect(() => {
    const video = ref.current;
    if (!video || !hash || !enabled) return;
    const controller = new AbortController();
    const token = id + ':' + hash;
    let url: string | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const end = () => {
      if (!controller.signal.aborted) {
        setPlaying(false);
        if (onEnd) timer = setTimeout(onEnd, 300);
      }
    };
    async function load(v: HTMLVideoElement, digest: string) {
      try {
        const blob =
          cache.get(token) ?? (await studioVideoService.reelPreview(id, digest, controller.signal));
        if (controller.signal.aborted) return;
        if (blob.size <= 24 * 1024 * 1024) {
          if (cache.size >= 6 && !cache.has(token)) cache.delete(cache.keys().next().value!);
          cache.set(token, blob);
        }
        url = URL.createObjectURL(blob);
        v.src = url;
        v.muted = true;
        await v.play();
        if (controller.signal.aborted) return;
        setPlaying(true);
        if (!feature) timer = setTimeout(end, 2700);
      } catch {
        end();
      }
    }
    void load(video, hash);
    return () => {
      controller.abort();
      clearTimeout(timer);
      setPlaying(false);
      video.pause();
      video.removeAttribute('src');
      if (url) URL.revokeObjectURL(url);
    };
  }, [cache, enabled, feature, hash, id, onEnd]);
  if (!hash) return null;
  return (
    <video
      aria-hidden="true"
      ref={ref}
      preload="none"
      loop={feature}
      muted
      playsInline
      className={playing ? 'cf-moving' : ''}
    />
  );
}

function Composer({
  scope,
  listing,
  saved,
  toggle,
}: {
  scope: string;
  listing?: string;
  saved: boolean;
  toggle: () => void;
}) {
  const navigate = useNavigate();
  const [draft, type] = useReelBrief(briefKey(scope, listing));
  return (
    <div className="cf-tools">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const query = new URLSearchParams({ robbie: '1' });
          if (listing) query.set('listing', listing);
          navigate('/marketing-studio/reel?' + query);
        }}
      >
        <Mark />
        <input
          aria-label="Your Reel idea"
          placeholder="Edit with Robbie…"
          maxLength={1800}
          value={draft}
          onChange={(e) => type(e.target.value)}
        />
        <button aria-label="Start with Robbie">
          <ArrowUp size={17} />
        </button>
      </form>
      <button aria-pressed={saved} aria-label="Saved" onClick={toggle}>
        <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
        <span>Saved</span>
      </button>
    </div>
  );
}

export function CinemaFeed({
  scope,
  savedIdeas = ideas,
  listing,
  open,
  previewOpen,
  favorite,
  favorites,
  canRemix,
  onStudio,
}: Props) {
  const root = useRef<HTMLElement>(null);
  const { canGenerate } = useReelAvailability(canRemix);
  const [columnCount, setColumns] = useState(3);
  useEffect(() => {
    const node = root.current;
    if (!node || !window.ResizeObserver) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      setColumns(width >= 1650 ? 4 : width >= 990 ? 3 : 2);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const railStart = useRef<number>();
  const [cache] = useState<Cache>(() => new Map());
  const [pos, setPos] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const [inView, setInView] = useState(true);
  const [active, setActive] = useState<VerticalCard>();
  const [saved, setSaved] = useState(false);
  const [peek, preview] = useState<string>();
  const [focus, setFocus] = useState(false);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const live = visible && !active && !previewOpen;
  const moving = live && inView && !paused && !reduced && !focus;
  const current = featured[pos];
  const turn = (dir: number) => setPos((i) => (i + dir + featured.length) % featured.length);
  const next = Array.from(
    { length: featured.length - 1 },
    (_, i) => featured[(pos + i + 1) % featured.length],
  );
  const library = saved ? [...savedIdeas, ...allVerticalCards].filter((a) => favorites.includes(key(a))) : tiles;
  const savedTours = saved ? library.filter(tour) : [];
  const tours = active && savedTours.includes(active) ? savedTours : feedTours;
  const openItem = (item: Entry) => (tour(item) ? setActive(item) : open(item));
  useEffect(() => {
    const change = () => setVisible(!document.hidden);
    change();
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);
  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(() => setPos((i) => (i + 1) % featured.length), period);
    return () => clearTimeout(timer);
  }, [moving, pos]);
  useEffect(() => {
    const hero = root.current?.querySelector('.cf-feature');
    if (!hero || !window.IntersectionObserver) return;
    const watch = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= 0.3), {
      threshold: 0.3,
    });
    watch.observe(hero);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const feed = root.current;
    if (!feed || !live || reduced || paused) return;
    let timer: ReturnType<typeof setTimeout>;
    function settle() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const candidates = Array.from(feed.querySelectorAll<HTMLElement>('[data-cf-peek]'));
        const bounds = feed.getBoundingClientRect();
        const min = Math.max(0, bounds.top),
          max = Math.min(window.innerHeight, bounds.bottom);
        const center = (min + max) / 2;
        const choose = candidates
          .map((node) => ({ node, rect: node.getBoundingClientRect() }))
          .filter(
            ({ rect }) =>
              rect.height > 0 && Math.min(max, rect.bottom) - Math.max(min, rect.top) > rect.height * 0.48,
          )
          .sort(
            (a, b) =>
              Math.abs(a.rect.top + a.rect.height / 2 - center) -
              Math.abs(b.rect.top + b.rect.height / 2 - center),
          )[0];
        preview(choose?.node.dataset.cfPeek);
      }, 200);
    }
    window.addEventListener('scroll', settle, true);
    return () => {
      window.removeEventListener('scroll', settle, true);
      clearTimeout(timer);
    };
  }, [live, reduced, paused, saved]);
  const stopPreview = useCallback(() => preview(undefined), []);
  const mark = (item: Entry) => {
    const yes = favorites.includes(key(item));
    return (
      <button
        className="cf-bookmark"
        aria-label={'Save ' + title(item)}
        aria-pressed={yes}
        onClick={() => favorite(key(item))}
      >
        {yes ? <Check /> : <Bookmark />}
      </button>
    );
  };
  const view = (item: Entry) => {
    const reel = tour(item);
    const hint = reel ? item.tag : item.pages[0].kicker;
    return (
      <article
        className={'cf-item ' + (reel ? 'cf-film' : item.id === 'p09' ? 'cf-invite' : 'cf-post')}
        key={key(item)}
      >
        <button
          className="cf-face"
          data-cf-peek={reel ? key(item) : undefined}
          aria-label={'Preview ' + title(item)}
          onClick={() => openItem(item)}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse' && reel) preview(key(item));
          }}
          onFocus={(e) => {
            if (reel && e.currentTarget.matches(':focus-visible')) preview(key(item));
          }}
        >
          <img loading="lazy" src={cover(item)} alt="" />
          {reel && (
            <Preview
              cache={cache}
              card={item}
              enabled={live && !reduced && !paused && peek === key(item)}
              onEnd={stopPreview}
            />
          )}
          <span className="cf-kind">
            {reel ? (
              <>
                <Play size={12} />
                {item.recipe.shots.reduce((t, s) => t + s.sec, 0)}s
              </>
            ) : (
              <>
                <Square size={12} />
                {item.format === 'post' ? 'Post' : item.format}
              </>
            )}
          </span>
          <span className="cf-print">
            <em>{title(item)}</em>
            <small>{hint}</small>
          </span>
        </button>
        {mark(item)}
      </article>
    );
  };
  const isTour = tour(current);
  const direct = isTour && canGenerate && canFilmContinuous(current.recipe);
  const at = active ? tours.findIndex((t) => t.key === active.key) : -1;
  const columns: Entry[][] = Array.from({ length: columnCount }, () => []);
  const heights = columns.map(() => 0);
  for (const item of library) {
    const i = heights.indexOf(Math.min(...heights));
    columns[i].push(item);
    heights[i] += tour(item) ? 1.5 : item.id === 'p09' ? 1.06 : 1.25;
  }
  return (
    <section ref={root} className="cf-feed" aria-label="Cinema feed">
      <div
        className="cf-feature"
        onFocus={(e) => setFocus(e.target.matches(':focus-visible'))}
        onBlur={() => setFocus(false)}
      >
        <button
          className="cf-hero"
          key={key(current)}
          aria-label={'Watch ' + title(current)}
          onClick={() => openItem(current)}
        >
          <img src={cover(current)} alt="" />
          {isTour && <Preview cache={cache} card={current} enabled={moving} feature />}
        </button>
        <div className="cf-label">
          {isTour ? (
            <>
              <span>
                <Play size={13} />
                Reel
              </span>
              <VideoBetaPill />
            </>
          ) : (
            <span>
              <Square size={12} /> Post
            </span>
          )}
        </div>
        <div className="cf-corner">
          {mark(current)}
          <button aria-label="Open full screen" onClick={() => openItem(current)}>
            <Expand size={16} />
          </button>
        </div>
        <div className="cf-info">
          <div className="cf-name" key={key(current)}>
            <small>{isTour ? current.tag : current.group}</small>
            <h2>{title(current)}</h2>
          </div>
          {isTour && canRemix ? (
            <Link
              className="cf-use"
              aria-label={(direct ? 'Remix ' : 'Open editor for ') + title(current)}
              to={reelRoute(current.recipe.id, listing, {
                generate: direct,
                film: previewFilms(current.recipe.id)[0]?.sha256,
              })}
            >
              <WandSparkles size={16} />
              {direct ? 'Remix' : 'Open editor'}
            </Link>
          ) : (
            <button className="cf-use" onClick={() => openItem(current)}>
              <WandSparkles size={16} />
              {isTour ? 'I’m interested' : 'Use post'}
            </button>
          )}
          <div className="cf-next">
            <strong>Up next</strong>
            <span>{moving && <i key={pos} style={{ animationDuration: period + 'ms' }} />}</span>
            <button aria-label="Previous feature" onClick={() => turn(-1)}>
              <ChevronLeft />
            </button>
            {!reduced && (
              <button
                aria-label={paused ? 'Resume rotation' : 'Pause rotation'}
                onClick={() => setPaused(!paused)}
              >
                {paused ? <Play /> : <Pause />}
              </button>
            )}
            <button aria-label="Next feature" onClick={() => turn(1)}>
              <ChevronRight />
            </button>
          </div>
          <div
            className="cf-queue"
            data-cinema-rail=""
            onTouchStart={(e) => {
              railStart.current = e.touches[0]?.clientX;
            }}
            onTouchEnd={(e) => {
              const dx = e.changedTouches[0]?.clientX - (railStart.current ?? 0);
              if (railStart.current != null && Math.abs(dx) > 38) turn(dx < 0 ? 1 : -1);
              railStart.current = undefined;
            }}
          >
            <div key={pos}>
              {next.map((item) => (
                <button key={key(item)} aria-label={'Open ' + title(item)} onClick={() => openItem(item)}>
                  <img alt="" src={cover(item)} />
                  <span>
                    {tour(item) ? <Play /> : <Square />}
                    {tour(item) ? 'Reel' : 'Post'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="cf-browse">
        <div
          className="cf-wall"
          style={{ gridTemplateColumns: 'repeat(' + columns.length + ',minmax(0,1fr))' }}
          key={String(saved)}
          aria-label={saved ? 'Saved ideas' : 'Photos and videos'}
        >
          {!library.length && (
            <div className="cf-empty">
              <Bookmark />
              <strong>No saved ideas yet</strong>
              <button onClick={() => setSaved(false)}>Explore feed</button>
            </div>
          )}
          {columns.map((col, i) => (
            <div key={i} className="cf-col">
              {col.map(view)}
            </div>
          ))}
          <button className="cf-studio" onClick={onStudio}>
            <Clapperboard size={17} />
            Browse Studio
          </button>
        </div>
        <Composer
          key={briefKey(scope, listing)}
          scope={scope}
          listing={listing}
          saved={saved}
          toggle={() => setSaved(!saved)}
        />
      </div>
      {active && (
        <CinemaViewer
          key={active.key}
          card={active}
          listing={listing}
          onClose={() => setActive(undefined)}
          onStep={(dir) => setActive(tours[(Math.max(0, at) + dir + tours.length) % tours.length])}
          onSave={() => favorite(key(active))}
          saved={favorites.includes(key(active))}
        />
      )}
    </section>
  );
}
