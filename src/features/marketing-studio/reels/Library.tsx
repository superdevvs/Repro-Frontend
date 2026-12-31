import { ArrowLeft, ArrowRight, Clapperboard, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { duration, type Recipe } from './reelModel';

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
  const [deleting, confirmDelete] = useState<number>();
  return (
    <section className="rs-library" aria-label="Personal Reel templates">
      <header className="rs-row">
        <button className="rs-ghost" onClick={onExit}>
          <ArrowLeft /> Back to Reels
        </button>
        <div className="rs-fill" />
        <button className="rs-primary" onClick={robbie}>
          <Sparkles /> Create with Robbie
        </button>
      </header>
      <div className="rs-row">
        <h1>My templates</h1>
        <VideoBetaPill />
      </div>
      <p>{listing && <>{listing} · </>}Saved in this browser. Choose a template to start a new Reel.</p>
      {templates.length ? (
        <ul>
          {templates.map((r, i) => (
            <li key={i}>
              <button className="rs-template" onClick={() => select(r)}>
                <Clapperboard />
                <span className="rs-grow">
                  <strong>{r.name}</strong>
                  <small>{r.shots.length} shots · {duration(r)} sec · 9:16</small>
                </span>
              </button>
              {deleting === i ? (
                <div className="rs-row">
                  <button onClick={() => confirmDelete(undefined)}>Cancel</button>
                  <button aria-label={'Confirm delete ' + r.name} onClick={() => {
                    remove(i);
                    confirmDelete(undefined);
                  }}>Delete</button>
                </div>
              ) : (
                <button className="rs-ghost" aria-label={'Delete ' + r.name} onClick={() => confirmDelete(i)}>
                  <Trash2 />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="rs-empty-templates">
          <Clapperboard />
          <h2>No templates yet</h2>
          <p>Open a Reel and save a template to reuse its timing, transitions and soundtrack.</p>
          <button onClick={onExit}>Browse Reels <ArrowRight /></button>
        </div>
      )}
    </section>
  );
}
