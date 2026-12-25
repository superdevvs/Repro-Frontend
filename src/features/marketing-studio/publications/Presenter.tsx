import { useEffect, useState, useRef } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { Publication } from './publication';
import { faces, type Picture, type Spread } from './layout';
import type { Sources } from './photos';
import Artboard from './Artboard';
import { studio } from '../social/studioApi';
import { addressOf, countLeaves } from './publication';

export default function Presenter({
  d,
  spreads,
  sources,
  start,
  exit,
  check,
}: {
  d: Publication;
  spreads: Spread[];
  sources: Sources;
  start: number;
  exit: () => void;
  check: () => AbortSignal;
}) {
  const book = d.edition === 'book';
  const [phone, small] = useState(() => matchMedia('(max-width:680px)').matches);
  const [reduced, reduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [playing, play] = useState(d.motion && !book && !reduced);
  const [animatedSlide, animate] = useState<number>();
  const [index, move] = useState(start);
  const [side, turn] = useState(0);
  const [zoom, size] = useState(1);
  const [reading, read] = useState(false);
  const [search, find] = useState('');
  const section = d.sections[index],
    spread = spreads[index];
  const clipId =
    !book && d.motion && (!reduced || section.clipMode === 'voice') ? section.clipId : undefined;
  const [take, setTake] = useState<{ id: string; url: string }>();
  const video = useRef<HTMLVideoElement>(null);
  const [failure, fail] = useState(false);
  const url = take?.id === clipId ? take?.url : undefined;
  useEffect(() => {
    fail(false);
    setTake(undefined);
    if (!clipId) return;
    let disposed = false,
      object: string;
    studio
      .asset(clipId, check())
      .then((file) => {
        if (disposed) return;
        check();
        if (!file.type.startsWith('video/')) throw Error();
        object = URL.createObjectURL(file);
        setTake({ id: clipId, url: object });
      })
      .catch(() => {
        if (!disposed) fail(true);
      });
    return () => {
      disposed = true;
      if (object) URL.revokeObjectURL(object);
    };
  }, [clipId, check]);
  useEffect(() => {
    const media = video.current;
    if (!media) return;
    if (playing && url)
      void media.play().catch((e) => {
        if (e?.name !== 'AbortError') fail(true);
      });
    else media.pause();
  }, [playing, url, index]);
  const photo = section.photos[0];
  const track =
    url && !failure ? (
      <video
        ref={video}
        playsInline
        src={url}
        muted={section.clipMode === 'silent'}
        onError={() => fail(true)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: (photo?.x ?? 50) + '% ' + (photo?.y ?? 50) + '%',
          transform: 'scale(' + (photo?.zoom ?? 100) / 100 + ')',
          transformOrigin: (photo?.x ?? 50) + '% ' + (photo?.y ?? 50) + '%',
        }}
      />
    ) : null;
  const single = book && phone && !reading;
  const previous = index === 0 && !(single && side === 1);
  const last = index === spreads.length - 1;
  const focus = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const q = matchMedia('(max-width:680px)');
    const onChange = () => small(q.matches);
    q.addEventListener('change', onChange);
    focus.current?.focus();
    return () => q.removeEventListener('change', onChange);
  }, []);
  const clock = useRef({ index: start, elapsed: 0, finished: false });
  useEffect(() => {
    if (index !== clock.current.index) {
      clock.current = { index, elapsed: 0, finished: false };
      animate(undefined);
    }
    if (!playing || (clipId && !url && !failure)) return;
    animate(index);
    const mark = performance.now();
    const t = setTimeout(
      () => {
        if (last) {
          clock.current.finished = true;
          play(false);
        } else move(index + 1);
      },
      Math.max(0, section.seconds * 1000 - clock.current.elapsed),
    );
    return () => {
      clearTimeout(t);
      clock.current.elapsed += Math.max(0, performance.now() - mark);
    };
  }, [playing, last, index, section.seconds, clipId, url, failure]);
  function advance(delta: number) {
    play(false);
    if (delta < 0 ? previous : last) return;
    if (single && side + delta >= 0 && side + delta < spread.length) {
      turn(side + delta);
      return;
    }
    turn(single && delta < 0 ? spreads[index - 1].length - 1 : 0);
    move(index + delta);
  }
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        exit();
        return;
      }
      if (e.target instanceof HTMLElement && e.target.matches('input,select')) return;
      if (e.key === 'ArrowLeft') advance(-1);
      if (e.key === 'ArrowRight') advance(1);
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  const results = d.sections
    .map((s, i) => ({
      i,
      title: s.title,
      match: [s.title, s.body, s.caption, i === 0 ? addressOf(d) : '', ...s.photos.map((p) => p.alt)]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    }))
    .filter((s) => s.match);
  const chosen = single ? [spread[side] || spread[0]] : spread;
  const pictures = reading
    ? spread
        .flatMap((page) => page.layers)
        .filter((l): l is Picture => l.kind === 'image')
        .sort((a, b) => a.slot - b.slot)
    : [];
  return (
    <div
      className="pub-player"
      role="dialog"
      aria-modal="true"
      aria-label={book ? 'Digital edition' : 'Presentation'}
    >
      <div className="pub-row">
        <button ref={focus} onClick={exit}>
          <X size={16} />
          Exit
        </button>
        <span aria-live="polite" className="pub-position">
          {single ? chosen[0].number : index + 1} / {single ? countLeaves(d) : spreads.length}
        </span>
        <span className="pub-grow" />
        {failure && <span role="status">Clip unavailable</span>}
        {section.clipMode === 'voice' && <span hidden>{track}</span>}
        {!book && d.motion && (
          <>
            <button aria-pressed={reduced} onClick={() => reduce(!reduced)}>
              Reduce motion
            </button>
            <button
              onClick={() => {
                if (last && !playing && clock.current.finished) move(0);
                play(!playing);
              }}
            >
              {playing ? <Pause size={15} /> : <Play size={15} />}
              {playing ? 'Pause' : 'Play'}
            </button>
          </>
        )}
        {book && (
          <>
            <button className="pub-read" onClick={() => read(!reading)}>
              {reading ? 'Page view' : 'Reading view'}
            </button>
            <button
              aria-label="Zoom out"
              disabled={zoom <= 1}
              onClick={() => size(Math.max(1, zoom - 0.25))}
            >
              <ZoomOut size={16} />
            </button>
            <button
              aria-label="Zoom in"
              disabled={zoom >= 3}
              onClick={() => size(Math.min(3, zoom + 0.25))}
            >
              <ZoomIn size={16} />
            </button>
          </>
        )}
      </div>
      <div className="pub-viewer" data-paused={!playing} key={index + '-' + side}>
        {reading ? (
          <article style={{ fontSize: zoom + 'rem', color: d.ink }}>
            <small>{d.brand}</small>
            <h2 style={{ fontFamily: faces[d.font] }}>{section.title}</h2>
            <p>{section.body || (!index ? addressOf(d) : '')}</p>
            {pictures.map(({ slot, width, height, photo }) => {
              if (!photo) return null;
              const src = sources[photo.assetId];
              const anchor = photo.x + '% ' + photo.y + '%';
              return (
                <figure key={slot} style={{ aspectRatio: width + '/' + height }}>
                  {src ? (
                    <img
                      src={src.url}
                      alt={photo.alt}
                      style={{
                        objectPosition: anchor,
                        transformOrigin: anchor,
                        transform: 'scale(' + photo.zoom / 100 + ')',
                      }}
                    />
                  ) : (
                    <span>{src === null ? 'Photo unavailable' : 'Loading photo…'}</span>
                  )}
                </figure>
              );
            })}
            <p>{section.caption}</p>
            <small>{d.contact}</small>
          </article>
        ) : (
          <div className="pub-zoom" style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}>
            <Artboard
              clip={section.clipMode !== 'voice' ? track : null}
              sources={sources}
              section={section}
              spread={chosen}
              animate={!book && d.motion && !reduced && animatedSlide === index}
            />
          </div>
        )}
      </div>
      <div className="pub-row">
        <button disabled={previous} aria-label="Previous page" onClick={() => advance(-1)}>
          <ArrowLeft size={16} />
        </button>
        {book && (
          <input
            type="search"
            placeholder="Find text"
            aria-label="Find text"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        )}
        <select
          aria-label="Go to section"
          value={index}
          onChange={(e) => {
            move(+e.target.value);
            turn(0);
            play(false);
          }}
        >
          {!results.find((s) => s.i === index) && (
            <option disabled value={index}>
              {results.length ? 'Select a match' : 'No matches'}
            </option>
          )}
          {results.map((s) => (
            <option key={s.i} value={s.i}>
              {s.i + 1} · {s.title}
            </option>
          ))}
        </select>
        <button aria-label="Next page" onClick={() => advance(1)} disabled={last}>
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}
