import { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import type { Listing } from '../social/studioApi';
import type { Proposal, useStudioProject } from '../studioProject';
import { ReelDialog } from './ReelDialog';
import { recipes, samples } from './recipes';
import {
  fillSamples,
  duration,
  fromPlan,
  label,
  samplePath,
  scores,
  shotName,
  type Recipe,
  type Shot,
  type Source,
} from './reelModel';

const prompts = [
  [
    'Makeover',
    'An empty room fills with furniture on the downbeat. Finish with a closer look and invite viewers to vote.',
  ],
  ['Pet POV', 'Drop from the sky to the front door and let the puppy introduce the open house.'],
  ['Twilight', 'Match the roofline from sunrise to dusk. Start with a question and end on the same angle.'],
  ['Quick cuts', 'Show the unexpected details of the home on each beat. Loop back to the opening shot.'],
];
type Props = {
  recipe?: Recipe;
  listing?: Listing;
  importVideo: (name: string, id: string) => Promise<Source>;
  waiting?: boolean;
  studio: ReturnType<typeof useStudioProject>;
  close: () => void;
  adopt: (recipe: Recipe, editId: string) => void;
};
export function RobbieBrief({ recipe, listing, studio, close, adopt, importVideo, waiting }: Props) {
  const videos = listing?.assets.filter((a) => a.mime.startsWith('video/')) || [];
  const owned = recipe?.shots.filter((s) => s.source) || [];
  const [videoId, choose] = useState<string>();
  const chosen = videoId ?? (owned.length ? 'current' : (videos[0]?.id ?? 'sample'));
  const [preparing, setPreparing] = useState(false);
  const [brief, write] = useState('');
  const [len, setLen] = useState(12);
  const [hook, setHook] = useState('');
  const [end, setEnd] = useState('');
  const [score, setScore] = useState<Recipe['sound']>(recipe?.sound || 'pulse');
  const [candidate, preview] = useState<{ edit: Proposal; recipe: Recipe }>();
  const [error, fail] = useState('');
  async function propose() {
    fail('');
    setPreparing(true);
    try {
      const base = recipe || recipes[0];
      const file = videos.find((v) => v.id === chosen);
      const source = file ? await importVideo(file.name, file.id) : undefined;
      if (source && source.duration - 0.05 < len * 0.25)
        throw Error('The chosen walkthrough is too short. Choose another video or a shorter reel.');
      const assets: Shot[] = source
        ? [{ clip: 0, source, sec: 3, fx: 'cut', line: '' }]
        : chosen === 'current'
          ? owned
          : samples.map((_, clip) => ({ clip, sec: 3, fx: 'cut', line: '' }));
      const edit = await studio.generate(brief, {
        assets: assets.map((s) => shotName(s).slice(0, 120)),
        direction:
          '9:16 vertical. Start with a hook, a clear motion direction in each shot and one closing invitation. ' +
          (chosen !== 'sample'
            ? 'Use only the available video slots.'
            : 'Use the sample effects only as motion references.'),
        ...(listing ? { listing: listing.address } : {}),
        ...(recipe ? { current: recipe.shots.map((s) => s.line.trim() || 'Untitled shot') } : {}),
        ...(hook ? { hook } : {}),
        ...(end ? { closing: end } : {}),
        score,
        seconds: len,
      });
      const plan = fromPlan(edit.plan, assets, base);
      const cut = source
        ? fillSamples({ ...plan, shots: plan.shots.map((s) => ({ ...s, source: undefined })) }, [source])
        : plan;
      if (hook) cut.shots[0].line = hook;
      if (end) cut.shots.at(-1).line = end;
      cut.sound = score;
      preview({ edit, recipe: cut });
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setPreparing(false);
    }
  }
  return (
    <ReelDialog
      title={candidate ? 'Review the shot plan' : recipe ? 'Remix with Robbie' : 'Create with Robbie'}
      close={close}
      locked={preparing}
    >
      {!candidate ? (
        <>
          <p>
            {listing?.address || 'Describe the property and what happens on camera.'} Review the plan before
            applying it. A plan doesn’t order video generation.
          </p>
          {!!(videos.length || owned.length || waiting) && (
            <label>
              Footage
              <select value={chosen} onChange={(e) => choose(e.target.value)} disabled={preparing || waiting}>
                {!!owned.length && <option value="current">Current shots</option>}
                {videos.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
                <option value="sample">
                  {waiting ? 'Finding listing footage…' : 'Sample motion references'}
                </option>
              </select>
            </label>
          )}
          <label>
            Direction
            <textarea
              rows={4}
              maxLength={1800}
              value={brief}
              onChange={(e) => write(e.target.value)}
              placeholder={prompts[1][1]}
            />
          </label>
          <div className="rs-row">
            {prompts.map(([name, value]) => (
              <button key={name} onClick={() => write(value)}>
                {name}
              </button>
            ))}
          </div>
          <div className="rs-two">
            <label>
              Opening line
              <input
                value={hook}
                onChange={(e) => setHook(e.target.value)}
                placeholder="Let Robbie suggest one"
                maxLength={80}
              />
            </label>
            <label>
              Final invitation
              <input
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                placeholder="Optional"
                maxLength={80}
              />
            </label>
            <label>
              Target length
              <select value={len} onChange={(e) => setLen(Number(e.target.value))}>
                {[9, 12, 15, 20].map((n) => (
                  <option value={n} key={n}>
                    {n} seconds
                  </option>
                ))}
              </select>
            </label>
            <label>
              Score
              <select value={score} onChange={(e) => setScore(e.target.value as Recipe['sound'])}>
                {scores.map((s) => (
                  <option value={s} key={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            disabled={!brief.trim() || preparing || waiting}
            className="rs-primary"
            onClick={() => void propose()}
          >
            <Sparkles />
            {preparing ? 'Building shot plan…' : 'Build shot plan'}
          </button>
        </>
      ) : (
        <>
          <h3>
            {candidate.recipe.name} · {duration(candidate.recipe)}s
          </h3>
          <p>{candidate.recipe.brief}</p>
          {candidate.recipe.shots.some((s) => !s.source) && (
            <p className="rs-notice">
              Sample footage shows the proposed timing. Replace it with your own video or generate takes from
              listing photos.
            </p>
          )}
          {candidate.recipe.shots.map((s, i) => (
            <div key={i} className="rs-row rs-box">
              {!s.source && <img src={samplePath(s.clip)} width={48} alt="" />}
              <div className="rs-grow">
                <small>
                  {i + 1} · {shotName(s)} · {s.sec}s
                </small>
                <b>{s.line}</b>
                <p>{s.motion}</p>
                {s.audio && <small>Audio · {s.audio}</small>}
              </div>
            </div>
          ))}
          <div className="rs-row">
            <button onClick={() => preview(undefined)}>Revise brief</button>
            <button className="rs-primary" onClick={() => adopt(candidate.recipe, candidate.edit.edit_id)}>
              <Check /> Use this plan
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </ReelDialog>
  );
}
