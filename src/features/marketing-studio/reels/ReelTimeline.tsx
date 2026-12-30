import { useRef } from 'react';
import { Copy, Music2, Plus, Trash2 } from 'lucide-react';
import { beatTitle, isBeat } from './beatMusic';
import { FilmStrip } from './ReelFrame';
import { duration, label, shotLimit, type Recipe } from './reelModel';
import type { usePlayer } from './usePlayer';

type Props = {
  r: Recipe;
  player: ReturnType<typeof usePlayer>;
  urls: Record<string, string>;
  move: (from: number, to: number) => void;
  setTab: (tab: string) => void;
  add: () => void;
  duplicate: () => void;
  remove: () => void;
  replace: () => void;
  address?: string;
  demo: number;
};

export function ReelTimeline({
  r,
  player,
  urls,
  move,
  setTab,
  add,
  duplicate,
  remove,
  replace,
  address,
  demo,
}: Props) {
  const drag = useRef<number>();
  const { index, time, select, seek } = player;
  const total = duration(r);
  const full = r.shots.length >= shotLimit(r);
  return (
    <section className="rs-timeline">
      <div className="rs-row">
        <button onClick={add} disabled={full}>
          <Plus />
          Add shot
        </button>
        <button
          aria-label="Duplicate shot"
          title="Duplicate shot"
          onClick={duplicate}
          disabled={full}
        >
          <Copy />
        </button>
        <button aria-label="Delete shot" title="Delete shot" disabled={r.shots.length < 2} onClick={remove}>
          <Trash2 />
        </button>
        <div className="rs-fill" />
        <button className="rs-footage" title={address || 'Choose footage'} onClick={replace}>
          {demo ? demo + ' sample shot' + (demo === 1 ? '' : 's') : 'Your footage'}
          {address && <span>{address}</span>}
        </button>
        <small>
          {r.shots.length} clips / {r.bpm} BPM
        </small>
      </div>
      <input
        aria-label="Scrub reel"
        type="range"
        min={0}
        max={total}
        step=".01"
        value={time}
        onChange={(e) => void seek(Number(e.target.value))}
      />
      <div className="rs-tracks">
        <div className="rs-clips">
          {r.shots.map((s, i) => (
            <button
              draggable
              onDragStart={() => {
                drag.current = i;
              }}
              onDragEnd={() => (drag.current = undefined)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                move(drag.current, i);
              }}
              key={i}
              style={{ flex: s.sec }}
              aria-label={'Shot ' + (i + 1)}
              aria-pressed={i === index}
              onClick={() => void select(i)}
            >
              <FilmStrip shot={s} urls={urls} />
              <b>{String(i + 1).padStart(2, '0')}</b>
              <span>{s.sec}s</span>
            </button>
          ))}
        </div>
        <div className="rs-lines">
          {r.shots.map((s, i) => (
            <button
              key={i}
              style={{ flex: s.sec }}
              onClick={() => {
                setTab('Text');
                void select(i);
              }}
            >
              {s.line || 'Add text'}
            </button>
          ))}
        </div>
        <button className="rs-wave" aria-label="Edit music" onClick={() => setTab('Music')}>
          <Music2 />
          {isBeat(r) ? beatTitle(r) : label(r.sound)}
          {r.sound !== 'off' &&
            Array.from({ length: Math.ceil((total * r.bpm) / 60) }, (_, i) => (
              <i
                key={i}
                style={{
                  height: i % 4 === 0 ? '94%' : i % 2 === 0 ? '65%' : '38%',
                }}
              />
            ))}
        </button>
        <i className="rs-cursor" style={{ left: (time / total) * 100 + '%' }} />
      </div>
    </section>
  );
}
