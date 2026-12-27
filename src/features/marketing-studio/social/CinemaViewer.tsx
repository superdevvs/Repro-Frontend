import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Bookmark, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Pause, Play, Volume2, VolumeX,
  WandSparkles, X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { useMediaQuery } from '@/hooks/use-media-query';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import { useVideoBeta, VideoBetaNotice, VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { canFilmContinuous, needsFloorplan } from '../reels/continuous';
import { duration } from '../reels/reelModel';
import { reelRoute } from '../reels/reelRoute';
import { useReelAvailability } from '../reels/useReelAvailability';
import { filmCard, templateClips, type VerticalCard } from '../reels/verticals';
import './cinemaViewer.css';

type Direction = 1 | -1;
type ViewerProps = {
  card: VerticalCard;
  onClose: () => void;
  onStep: (direction: Direction) => void;
  listing?: string;
  saved: boolean;
  onSave: () => void;
  like?: ReactNode;
};

const stamp = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

// A trackpad continues sending wheel events after the parent mounts the next template.
let nextWheel = 0;
const cueKey = 'social-cinema:swipe-hint';

// Keep only the current template's reviewed films in memory. A neighboring film
// can become the active player without a second download.
function useFilms(id: number, identity: string, selected: number, wide: boolean) {
  const [sources, setSources] = useState<Record<string, string | null>>({});
  const [retry, refresh] = useState(0);
  const urls = useRef(new Map<string, string>());

  useEffect(() => {
    const cache = urls.current;
    setSources({});
    return () => {
      for (const url of cache.values()) URL.revokeObjectURL(url);
      cache.clear();
    };
  }, [id, identity]);

  useEffect(() => {
    const controller = new AbortController();
    const films = templateClips(id);
    const active = films[selected];
    if (!active) return;
    const order = [active];
    // Full loop versions are large. Fetch only a selected version, even on desktop.
    if (wide && films.length > 1 && !films[0].loop) {
      order.push(films[(selected + 1) % films.length]);
      if (films.length > 2) order.push(films[(selected + films.length - 1) % films.length]);
    }
    async function load() {
      for (const { sha256 } of order) {
        if (controller.signal.aborted) return;
        if (urls.current.has(sha256)) continue;
        try {
          const blob = await studioVideoService.reelPreview(id, sha256, controller.signal);
          if (controller.signal.aborted) return;
          const url = URL.createObjectURL(blob);
          urls.current.set(sha256, url);
          setSources((prev) => ({ ...prev, [sha256]: url }));
        } catch {
          if (!controller.signal.aborted) setSources((prev) => ({ ...prev, [sha256]: null }));
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [id, identity, selected, wide, retry]);

  function reload(hash: string) {
    const url = urls.current.get(hash);
    if (url) URL.revokeObjectURL(url);
    urls.current.delete(hash);
    setSources((prev) => {
      const next = { ...prev };
      delete next[hash];
      return next;
    });
    refresh((n) => n + 1);
  }
  return { sources, reload };
}

export function CinemaViewer({ card, onClose, onStep, listing, saved, onSave, like }: ViewerProps) {
  const { locked } = useVideoBeta();
  const { user, isImpersonating } = useAuth();
  const wide = useMediaQuery('(min-width: 768px)');
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [selected, select] = useState(0);
  const [direction, setDirection] = useState<Direction>(1);
  const [muted, mute] = useState(true);
  const [paused, pause] = useState(reduced);
  const [elapsed, seek] = useState(0);
  const [failed, fail] = useState(false);
  const [peek, showPeek] = useState(() => {
    try { return !reduced && !sessionStorage.getItem(cueKey); } catch { return false; }
  });
  const id = card.recipe.id;
  const films = templateClips(id);
  const film = films[selected];
  const { sources, reload } = useFilms(id, user?.id + ':' + !!isImpersonating, selected, wide);
  const source = film ? sources[film.sha256] : null;
  const { recipe, cover } = film ? filmCard(id, film.sha256) ?? card : card;
  const continuous = canFilmContinuous(recipe);
  const { canGenerate, checking } = useReelAvailability(!locked && continuous);
  const total = duration(recipe);
  const video = useRef<HTMLVideoElement>(null);
  const resumeAt = useRef(0);
  const frame = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number; id: number }>();
  const suppressClick = useRef(false);
  const multiple = films.length > 1;
  const unavailable = failed || source === null;

  useEffect(() => {
    if (!peek) return;
    try { sessionStorage.setItem(cueKey, '1'); } catch { /* Only an orientation hint. */ }
    const timeout = window.setTimeout(() => showPeek(false), 2050);
    return () => clearTimeout(timeout);
  }, [peek]);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let active = true;
    const sync = () => {
      if (paused || document.hidden) el.pause();
      else el.play()?.catch(() => { if (active && !document.hidden) pause(true); });
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', sync);
      el.pause();
    };
  }, [paused, source]);

  const adjacent = (dir: Direction) => (selected + dir + films.length) % films.length;
  function choose(index: number, dir: Direction) {
    if (index === selected) return;
    showPeek(false);
    // The captioned and clean versions share a timeline and ambient audio.
    resumeAt.current = film?.loop && films[index].loop ? video.current?.currentTime ?? elapsed : 0;
    seek(resumeAt.current);
    fail(false);
    setDirection(dir);
    select(index);
  }

  function move(dir: Direction, horizontal: boolean) {
    if (horizontal) {
      if (multiple) choose(adjacent(dir), dir);
      return;
    }
    showPeek(false);
    onStep(dir);
  }

  function key(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest('dialog, input')) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      move(e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1, e.key === 'ArrowLeft' || e.key === 'ArrowRight');
    } else if (e.key === ' ' && source && !(e.target as HTMLElement).closest('button, a')) {
      e.preventDefault();
      pause(!paused);
    }
  }

  function finishSwipe(e: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.id !== e.pointerId) return;
    gesture.current = undefined;
    e.currentTarget.style.transform = '';
    if (e.type === 'pointercancel') return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const delta = horizontal ? dx : dy;
    suppressClick.current = Math.abs(delta) > 12;
    if (Math.abs(delta) >= 42) move(delta < 0 ? 1 : -1, horizontal);
  }

  function neighbor(dir: Direction) {
    if (!multiple) return null;
    const next = films[adjacent(dir)];
    // With two films there is just one distinct alternative.
    if (wide && films.length === 2 && (selected === 0 ? dir === -1 : dir === 1)) return null;
    const clip = sources[next.sha256];
    const label = dir === 1 ? 'Next variation' : 'Previous variation';
    return (
      <button type="button" className={'cv-alt ' + (dir === 1 ? 'cv-right' : 'cv-left')}
        aria-label={label + ' · ' + next.home} onClick={() => move(dir, true)}>
        {wide && clip && <video key={clip} muted playsInline preload="metadata" src={clip + '#t=0.1'} aria-hidden="true" />}
        {wide && !clip && films[0].loop && (
          <img alt="" src={card.cover} />
        )}
        <span>
          {dir === -1 && <ChevronLeft />}
          {wide && next.home}
          {dir === 1 && <ChevronRight />}
        </span>
      </button>
    );
  }

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="cv-shade" />
        <Dialog.Content className="cv-viewer" aria-describedby={undefined}
          onOpenAutoFocus={(event) => { event.preventDefault(); frame.current?.focus(); }}
          onEscapeKeyDown={(e) => { if (frame.current?.querySelector('dialog[open]')) e.preventDefault(); }}
          onKeyDown={key}
          onWheel={(e) => {
            if (e.ctrlKey || (e.target as HTMLElement).closest('dialog')) return;
            const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
            const delta = sideways ? e.deltaX : e.deltaY;
            if ((sideways && !multiple) || Math.abs(delta) < (e.deltaMode ? 1 : 14) || Date.now() < nextWheel) return;
            nextWheel = Date.now() + 650;
            move(delta > 0 ? 1 : -1, sideways);
          }}>
          <img className="cv-backdrop" alt="" src={cover} />
          <Dialog.Close className="cv-control cv-close" aria-label="Close Reel"><X /></Dialog.Close>
          <div className="cv-deck">
            {neighbor(-1)}
            <div ref={frame} className="cv-frame" tabIndex={-1} data-peek={peek}
              data-playing={!!source && !failed && !paused} data-locked={locked}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0 || (e.target as HTMLElement).closest('dialog, input, a, button:not(.cv-play)')) return;
                showPeek(false);
                suppressClick.current = false;
                gesture.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
                (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
              }}
              onPointerMove={(e) => {
                const start = gesture.current;
                if (!start || start.id !== e.pointerId || reduced) return;
                const x = e.clientX - start.x, y = e.clientY - start.y;
                const sideways = Math.abs(x) > Math.abs(y);
                const shift = Math.max(-100, Math.min(100, (sideways ? x : y) * .45));
                e.currentTarget.style.transform = sideways
                  ? 'translateX(' + (multiple ? shift : shift * .18) + 'px) rotateY(' + -shift / 9 + 'deg)'
                  : 'translateY(' + shift + 'px)';
              }}
              onPointerUp={finishSwipe} onPointerCancel={finishSwipe}>
              <button className="cv-play" type="button" aria-label={paused ? 'Play Reel' : 'Pause Reel'}
                aria-disabled={!source || unavailable}
                onClick={(e) => {
                  if (source && !unavailable && (!e.detail || !suppressClick.current)) pause(!paused);
                }}>
                <img alt="" src={cover} />
                {source && !failed && (
                  <video key={source} ref={video} muted={muted} playsInline loop src={source}
                    data-direction={direction}
                    aria-label={recipe.name + (film?.loop ? (film.clean ? ' clean loop' : ' captioned loop') : ' film')}
                    onLoadedMetadata={(e) => {
                      if (resumeAt.current) e.currentTarget.currentTime = resumeAt.current;
                      resumeAt.current = 0;
                    }}
                    onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
                    onError={() => fail(true)} />
                )}
                {source && !failed && paused && <span className="cv-control"><Play /></span>}
              </button>
              <div className="cv-top">
                {film ? <input type="range" aria-label="Playback position" min={0} max={total} step={0.1}
                  disabled={!source || unavailable} value={Math.min(total, elapsed)}
                  onChange={(e) => { if (video.current) video.current.currentTime = Number(e.target.value); }}
                  style={{ backgroundSize: Math.min(100, 100 * elapsed / total) + '% 100%' }} />
                  : <span className="cv-spacer" />}
                <span className="cv-kind">{film?.loop ? '30s loop' : 'Reels'} <VideoBetaPill /></span>
                <span className="cv-home" aria-live="polite">
                  {film?.loop ? (
                    <span className="cv-versions" role="group" aria-label="Loop version">
                      {films.map((choice, i) => choice.loop && (
                        <button type="button" key={choice.sha256} aria-pressed={i === selected}
                          title={choice.home} onClick={() => choose(i, i > selected ? 1 : -1)}>
                          {choice.clean ? 'Clean' : 'Story'}
                        </button>
                      ))}
                    </span>
                  ) : film?.home}
                  {multiple && <span aria-hidden="true">{films.map((v, i) => <i key={v.sha256} data-current={i === selected} />)}</span>}
                </span>
                <span className="cv-time">{film ? stamp(elapsed) + ' / ' : ''}{stamp(total)}</span>
                {like}
              </div>
              {(!source || unavailable) && (
                <div className="cv-status" role="status">
                  {unavailable ? (film ? 'Preview unavailable' : 'Photo preview') : 'Opening film…'}
                  {unavailable && film && <button type="button" onClick={() => { fail(false); reload(film.sha256); }}>Retry</button>}
                </div>
              )}
              <div className="cv-info">
                <span className="cv-tag">{film?.loop ? film.home : card.tag}</span>
                <Dialog.Title data-long={recipe.name.length > 18}>{recipe.name}</Dialog.Title>
                <p>{recipe.shots.length} scenes · 9:16{needsFloorplan(id) && ' · Floor plan required'}</p>
                <div className="cv-actions" onClickCapture={(e) => {
                  if ((e.target as HTMLElement).closest('.sv-interest')) pause(true);
                }}>
                  <button type="button" className="cv-control" aria-label="Save Reel" aria-pressed={saved} onClick={onSave}>
                    <Bookmark fill={saved ? 'currentColor' : 'none'} />
                  </button>
                  {locked ? <VideoBetaNotice source="reels" /> : checking ? (
                    <span className="cv-remix" role="status">Checking access…</span>
                  ) : (
                    <Link className="cv-remix" to={reelRoute(id, listing, { film: film?.sha256, generate: canGenerate })}>
                      <WandSparkles /> {canGenerate ? 'Remix' : 'Open editor'}
                    </Link>
                  )}
                  {film && <button type="button" className="cv-control" aria-label={muted ? 'Unmute' : 'Mute'}
                    disabled={!source || unavailable} onClick={() => mute(!muted)}>
                    {muted ? <VolumeX /> : <Volume2 />}
                  </button>}
                </div>
              </div>
            </div>
            {neighbor(1)}
          </div>
          {peek && <div className="cv-cue" aria-hidden="true"><ChevronUp />{wide ? 'Scroll' : 'Swipe up'} for the next Reel</div>}
          <div className="cv-switch">
            <button type="button" className="cv-control" aria-label="Previous Reel" onClick={() => move(-1, false)}><ChevronUp /></button>
            <button type="button" className="cv-control" aria-label="Next Reel" onClick={() => move(1, false)}><ChevronDown /></button>
          </div>
          <div className="cv-keys" aria-hidden="true">
            <span><kbd>↑</kbd><kbd>↓</kbd> Reels</span>
            {multiple && <span><kbd>←</kbd><kbd>→</kbd> Variations</span>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
