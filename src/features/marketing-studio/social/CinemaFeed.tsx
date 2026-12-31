import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUp,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Expand,
  Pause,
  Play,
  WandSparkles,
  ArrowUpRight,
} from 'lucide-react';
import { useMediaQuery } from '@/hooks/use-media-query';
import { VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import { canFilmContinuous } from '../reels/continuous';
import { Mark } from '../RobbieMark';
import { MobileRobbieDock } from '../MobileRobbieDock';
import { useIsMobile } from '@/hooks/use-mobile';
import { LISTING_STUDIO_CLIENT_PATH } from '@/config/listingStudio';
import { briefKey, useReelBrief } from '../reels/reelBriefDraft';
import { reelRoute } from '../reels/reelRoute';
import { orderTemplateId, previewTag, templateClips, type VerticalCard } from '../reels/verticals';
import { useReelAvailability } from '../reels/useReelAvailability';
import { ideas, type SocialIdea } from './templateArt';
import { cinemaCatalog, cover, feedFormat, key, title, tour, type Entry } from './cinemaCatalog';
import type { LikeControl } from './useTemplateLikes';
import { FeedFormatIcon } from './FeedFormat';
import { CinemaWall } from './CinemaWall';
import { CinemaViewer } from './CinemaViewer';
import './cinemaFeed.css';

type Props = {
  scope: string;
  readOnly?: boolean;
  listing?: string;
  artwork?: SocialIdea[];
  canRemix: boolean;
  previewOpen: boolean;
  favorites: string[];
  favorite: (id: string) => void;
  open: (idea: SocialIdea) => void;
  onStudio: () => void;
  like?: LikeControl;
};
const period = 6200;
const noop = () => {};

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
  const hash = templateClips(id)[0]?.sha256;
  // Hover only plays the first 2.7s. Keep the full movie for the feature and viewer.
  const previewSrc = feature ? card.previewSrc : card.hoverSrc ?? card.previewSrc;
  useEffect(() => {
    const video = ref.current;
    if (!video || (!hash && !previewSrc) || !enabled) return;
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
    async function load(v: HTMLVideoElement, digest?: string) {
      try {
        if (previewSrc) {
          v.src = previewSrc;
        } else if (digest) {
          const blob =
            cache.get(token) ?? (await studioVideoService.reelPreview(orderTemplateId(id), digest, controller.signal));
          if (controller.signal.aborted) return;
          if (blob.size <= 24 * 1024 * 1024) {
            if (cache.size >= 6 && !cache.has(token)) cache.delete(cache.keys().next().value!);
            cache.set(token, blob);
          }
          url = URL.createObjectURL(blob);
          v.src = url;
        }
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
  }, [cache, enabled, feature, hash, id, onEnd, previewSrc]);
  if (!hash && !previewSrc) return null;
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
  const start = () => {
    const query = new URLSearchParams({ robbie: '1' });
    if (listing) query.set('listing', listing);
    navigate('/marketing-studio/reel?' + query);
  };
  return (
    <ComposerControls listing={listing} draft={draft} write={type} start={start} toggle={toggle} saved={saved} />
  );
}

function ComposerControls({
  listing, draft, write, start, toggle, saved, readOnly,
}: {
  listing?: string;
  draft: string;
  write: (text: string) => void;
  start: () => void;
  toggle?: () => void;
  saved?: boolean;
  readOnly?: boolean;
}) {
  const mobile = useIsMobile();
  const bookmarks = !readOnly && (
    <button aria-pressed={saved} aria-label="Saved" onClick={toggle}>
      <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
      <span>Saved</span>
    </button>
  );
  if (mobile) return (
    <>
      <div className="cf-shortcuts" data-cinema-no-swipe="">
        <Link to={LISTING_STUDIO_CLIENT_PATH}>Listing Studio <ArrowUpRight size={15} /></Link>
        {bookmarks}
      </div>
      <MobileRobbieDock studio="social" listing={listing} draft={draft} write={write} onSubmit={start} readOnly={readOnly} />
    </>
  );
  return (
    <div className="cf-tools">
      <form onSubmit={(event) => { event.preventDefault(); start(); }}>
        <Mark />
        <input
          aria-label="Your Reel idea"
          placeholder={readOnly ? 'Robbie · Read-only preview' : 'Edit with Robbie…'}
          disabled={readOnly}
          maxLength={1800}
          value={draft}
          onChange={(e) => write(e.target.value)}
        />
        <button aria-label="Start with Robbie" disabled={readOnly}>
          <ArrowUp size={17} />
        </button>
      </form>
      {bookmarks}
    </div>
  );
}

export function CinemaFeed({
  scope,
  readOnly,
  artwork = ideas,
  listing,
  open,
  previewOpen,
  favorite,
  favorites,
  canRemix,
  onStudio,
  like,
}: Props) {
  const root = useRef<HTMLElement>(null);
  const { canGenerate } = useReelAvailability(!readOnly && canRemix);
  const { wall, tours: feedTours, featured } = useMemo(() => cinemaCatalog(artwork), [artwork]);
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
  const next = Array.from({ length: 5 }, (_, i) => featured[(pos + i + 1) % featured.length]);
  const library = useMemo(() => {
    if (!saved) return wall;
    const ids = new Set(favorites);
    return wall.filter((item) => ids.has(key(item)));
  }, [wall, saved, favorites]);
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
  }, [moving, pos, featured.length]);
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
    if (readOnly) return null;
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
  const view = (item: Entry, position: CSSProperties) => {
    const reel = tour(item);
    const format = feedFormat(item);
    const hasFilm = format.kind === 'reel';
    const hint = reel ? previewTag(item) : item.pages[0].kicker;
    return (
      <article
        className={'cf-item ' + (reel ? 'cf-film' : item.id === 'p09' ? 'cf-invite' : 'cf-post')}
        key={key(item)}
        data-cf-id={key(item)}
        style={position}
      >
        <button
          className="cf-face"
          data-cf-peek={hasFilm ? key(item) : undefined}
          aria-label={'Preview ' + title(item)}
          aria-description={format.description}
          onClick={() => openItem(item)}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse' && hasFilm) preview(key(item));
          }}
          onFocus={(e) => {
            if (hasFilm && e.currentTarget.matches(':focus-visible')) preview(key(item));
          }}
        >
          <img loading="lazy" src={cover(item)} alt="" />
          {reel && hasFilm && peek === key(item) && (
            <Preview cache={cache} card={item} enabled={live && !reduced && !paused} onEnd={stopPreview} />
          )}
          <span className="cf-print">
            <em>{title(item)}</em>
            <small>{hint}</small>
          </span>
        </button>
        {mark(item)}
        <div className="cf-label">
          <FeedFormatIcon kind={format.kind} />
          {like?.(key(item), title(item), 'cf-like')}
        </div>
      </article>
    );
  };
  const isTour = tour(current);
  const currentFormat = feedFormat(current);
  const currentClip = isTour ? templateClips(current.recipe.id)[0] : undefined;
  const direct = isTour && canGenerate && canFilmContinuous(current.recipe);
  const at = active ? tours.findIndex((t) => t.key === active.key) : -1;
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
          aria-description={currentFormat.description}
          onClick={() => openItem(current)}
        >
          <img src={cover(current)} alt="" />
          {isTour && <Preview cache={cache} card={current} enabled={moving} feature />}
        </button>
        <div className="cf-label">
          <FeedFormatIcon kind={currentFormat.kind} />
          {isTour && <VideoBetaPill />}
        </div>
        <div className="cf-corner">
          {mark(current)}
          <button aria-label="Open full screen" onClick={() => openItem(current)}>
            <Expand size={16} />
          </button>
        </div>
        <div className="cf-info">
          <div className="cf-name" key={key(current)}>
            <small>{currentClip?.previewSeconds ? currentFormat.description : isTour ? previewTag(current) : current.group}</small>
            <h2>{title(current)}</h2>
          </div>
          <div className="cf-actions" data-preview={readOnly || undefined}>
            {like?.(key(current), title(current), 'cf-like')}
            {readOnly ? (
              <button className="cf-use" onClick={() => openItem(current)}>
                {isTour ? <Play size={16} /> : <Expand size={16} />}
                {isTour ? 'Watch Reel' : 'Preview'}
              </button>
            ) : isTour && canRemix ? (
              <Link
                className="cf-use"
                aria-label={(direct ? 'Remix ' : 'Open editor for ') + title(current)}
                to={reelRoute(current.recipe.id, listing, {
                  generate: direct,
                  film: currentClip?.sha256,
                })}
              >
                <WandSparkles size={16} />
                {direct ? 'Remix' : 'Open editor'}
              </Link>
            ) : (
              <button className="cf-use" onClick={() => openItem(current)}>
                <WandSparkles size={16} />
                {isTour ? 'I’m interested' : 'Use ' + current.format}
              </button>
            )}
          </div>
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
              {next.map((item) => {
                const format = feedFormat(item);
                return (
                  <button
                    key={key(item)}
                    aria-label={'Open ' + title(item)}
                    aria-description={format.description}
                    onClick={() => openItem(item)}
                  >
                    <img alt="" src={cover(item)} />
                    <FeedFormatIcon kind={format.kind} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <div className="cf-browse">
        {readOnly ? (
          <ComposerControls readOnly draft="" write={noop} start={noop} />
        ) : (
          <Composer
            key={briefKey(scope, listing)}
            scope={scope}
            listing={listing}
            saved={saved}
            toggle={() => {
              preview(undefined);
              setSaved(!saved);
            }}
          />
        )}
        <CinemaWall
          entries={library}
          saved={saved}
          render={view}
          onStudio={onStudio}
          onExplore={() => setSaved(false)}
        />
      </div>
      {active && (
        <CinemaViewer
          key={active.key}
          readOnly={readOnly}
          card={active}
          like={like?.(key(active), title(active), 'cv-like')}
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
