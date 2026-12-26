import { ArrowLeft, Check, Clapperboard } from 'lucide-react';
import { useState } from 'react';
import { duration, samplePath, shotName, startAt, type Recipe, type Shot } from './reelModel';
import { canFilmContinuous } from './continuous';

export function RobbieBeatReview({
  plan, revise, approve, canOrderMotion, photoCount, thumbnails,
}: {
  plan: Recipe;
  revise: () => void;
  approve: (recipe: Recipe, motion: boolean) => void;
  canOrderMotion: boolean;
  photoCount: number;
  thumbnails: string[];
}) {
  const [draft, setDraft] = useState(plan);
  const missing = draft.shots.filter((shot) => !shot.source).length;
  const update = (index: number, patch: Partial<Shot>) =>
    setDraft((current) => ({
      ...current,
      shots: current.shots.map((shot, i) => (i === index ? { ...shot, ...patch } : shot)),
    }));
  return (
    <div className="rd-review">
      <section className="rd-summary">
        <small>{draft.shots.length} shots · {duration(draft)} seconds · Vertical 9:16</small>
        <h3>{draft.name}</h3>
        <p>{draft.brief}</p>
        {!!missing && (
          <p className="rd-note">
            {missing === 1 ? '1 shot needs footage.' : missing + ' shots need footage.'} Sample clips show timing only.
            {photoCount > 0 && canFilmContinuous(draft)
              ? ' Review the photo path for a continuous tour. A close-up can use the same photo again.'
              : photoCount > 0 && photoCount < missing
              ? ' Choose ' + (missing - photoCount) + ' more photos to cover every shot or replace clips in the timeline.'
              : ' Replace samples with your video or make takes from listing photos.'}
          </p>
        )}
        <p>Review editing credits when you save. Video generation has a separate price and approval.</p>
      </section>
      <div className="rd-beats">
        {draft.shots.map((shot, i) => {
          const title = !i ? 'Hook' : i === draft.shots.length - 1 ? 'Payoff' : 'Beat ' + (i + 1);
          const start = startAt(draft, i);
          return (
            <section className="rd-beat" key={i} aria-label={title}>
              <header>
                {thumbnails[i] ? <img src={thumbnails[i]} alt="Listing photo" />
                  : !shot.source && !photoCount && <img src={samplePath(shot.clip)} alt="Sample clip" />}
                <div>
                  <b>{title} · {start}s – {startAt(draft, i + 1)}s</b>
                  <small>{shot.source ? shotName(shot) : shot.room ? 'Photo · ' + shot.room : 'Sample · ' + shotName(shot)}</small>
                </div>
              </header>
              <label>Caption
                <input value={shot.line} maxLength={100} onChange={(e) => update(i, { line: e.target.value })} />
              </label>
              <label>Camera and action
                <textarea value={shot.motion || ''} rows={2} maxLength={300} onChange={(e) => update(i, { motion: e.target.value })} />
              </label>
              {shot.audio && <small>Audio · {shot.audio}</small>}
            </section>
          );
        })}
      </div>
      <div className="rd-footer">
        <button onClick={revise}><ArrowLeft /> Revise brief</button>
        <button className="rd-action" onClick={() => approve(draft, false)}><Check /> Use this plan</button>
        {canOrderMotion && !!missing && (
          <button onClick={() => approve(draft, true)}><Clapperboard /> Review video order</button>
        )}
      </div>
    </div>
  );
}
