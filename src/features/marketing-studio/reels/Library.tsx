import { ArrowLeft, ArrowRight, Clapperboard, Play, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { VideoBetaNotice, VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { classicCards } from './verticals';
import { duration, samplePath, type Recipe } from './reelModel';

const heroes = [7, 22, 3, 16, 20, 24, 10, 6, 17, 23, 19, 0];
function Card({ recipe: r, select }: { recipe: Recipe; select: () => void }) {
  const [hover, preview] = useState(false);
  const movie = heroes[r.id];
  return (
    <button
      className="rs-card"
      onClick={select}
      title={r.brief}
      onMouseEnter={() => preview(true)}
      onMouseLeave={() => preview(false)}
      onFocus={() => preview(true)}
      onBlur={() => preview(false)}
    >
      {hover ? (
        <video muted playsInline autoPlay loop poster={samplePath(movie)} src={samplePath(movie, 'mp4')} />
      ) : (
        <img src={samplePath(movie)} alt="" />
      )}
      {r.id === 4 && <img src={samplePath(8)} alt="" className="rs-second" />}
      <span>
        <Play />
        {duration(r)}s
      </span>
      <span>
        <small style={{ color: r.accent }}>{r.category}</small>
        <strong className={[0, 2, 5, 8, 11].includes(r.id) ? 'rs-serif' : ''}>{r.name}</strong>
      </span>
    </button>
  );
}
export function Library({
  onExit,
  select,
  robbie,
  templates,
  remove,
  listing,
}: {
  onExit: () => void;
  select: (r: Recipe) => void;
  robbie: () => void;
  templates: Recipe[];
  remove: (index: number) => void;
  listing?: string;
}) {
  return (
    <>
      <header className="rs-head">
        <b className="rs-brand">
          <Clapperboard /> Reel Studio
        </b>
        <button className="rs-ghost" onClick={onExit}>
          <ArrowLeft />
          <span className="rs-hide">Marketing Studio</span>
        </button>
        <div className="rs-fill" />
        <button className="rs-primary" onClick={robbie}>
          <Sparkles />
          Create with Robbie
        </button>
      </header>
      <section className="rs-library">
        <div className="rs-row">
          <h1>Start with a story <VideoBetaPill /></h1>
          <div className="rs-fill" />
          <p>12 templates / 9:16 vertical / Sample footage</p>
        </div>
        <VideoBetaNotice source="reels" />
        {listing && <p>{listing}</p>}
        <div className="rs-cards">
          {classicCards.map(({ recipe: r }) => (
            <Card key={r.id} recipe={r} select={() => select(r)} />
          ))}
        </div>
        <div className="rs-callout rs-row">
          <Sparkles />
          <b>Have your own idea?</b>
          <p>Describe the hook, movement and ending. Robbie builds an editable shot plan.</p>
          <div className="rs-fill" />
          <button className="rs-primary" onClick={robbie}>
            Start with a brief <ArrowRight />
          </button>
        </div>
        {!!templates.length && (
          <>
            <h2>My templates · this browser</h2>
            <div className="rs-row">
              {templates.map((r, i) => (
                <div key={i} className="rs-row">
                  <button onClick={() => select(r)}>{r.name}</button>
                  <button aria-label={'Delete ' + r.name} onClick={() => remove(i)}>
                    <Trash2 />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}
