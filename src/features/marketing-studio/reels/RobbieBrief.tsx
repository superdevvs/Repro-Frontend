import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronRight, Images, Sparkles } from 'lucide-react';
import type { Listing } from '../social/studioApi';
import type { useStudioProject } from '../studioProject';
import { ReelDialog } from './ReelDialog';
import { Mark } from '../RobbieMark';
import { recipes } from './recipes';
import { fillSamples, fromPlan, label, scores, type Recipe, type Source } from './reelModel';
import { asksForMontage, reelDirection, reelIdeas } from './reelIdeas';
import { verticalById } from './verticals';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import { RobbieBeatReview } from './RobbieBeatReview';
import { placeholder, useRobbieSources } from './RobbieSources';
import './RobbieBrief.css';

const prompts = [
  ['Pet POV', 'Follow a golden retriever through this house. Keep us guessing about the one thing he’s looking for.'],
  ['Golden hour', 'Chase a low beam of golden sunlight through the home. Show long shadows from the first frame.'],
  ['One take', 'One continuous take from a full front view through as many connected rooms as possible to the backyard.'],
  ['Makeover', 'An empty room fills with furniture on the downbeat. Finish with a closer look and invite viewers to vote.'],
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
  adopt: (recipe: Recipe, editId: string, generateMotion?: boolean, selected?: Listing) => void;
  initialBrief?: string;
  onBriefChange?: (brief: string) => void;
  canOrderMotion?: boolean;
};

export function RobbieBrief({
  recipe, listing, studio, close, adopt, importVideo, waiting, initialBrief, onBriefChange, canOrderMotion = true,
}: Props) {
  const [brief, setBrief] = useState(initialBrief || '');
  const [len, setLen] = useState(30);
  const [hook, setHook] = useState('');
  const [end, setEnd] = useState('');
  const [score, setScore] = useState<Recipe['sound']>(recipe?.sound || 'pulse');
  const [candidate, preview] = useState<{ editId: string; plan: Recipe; thumbnails: string[]; motion: boolean }>();
  const [error, fail] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [show, suggest] = useState(!!initialBrief?.trim());
  const [selected, select] = useState(0);
  const content = useRef<HTMLDivElement>(null);
  const choices = useRef<HTMLHeadingElement>(null);
  const source = useRobbieSources(listing, recipe, fail);
  const { chosen, owned, photos, videos, file, names } = source;
  const { ideas, route, steady } = reelIdeas(brief, chosen === 'sample' ? [] : names, recipe?.loop ? recipe.id : undefined);
  const loading = waiting || source.restoring;
  const blocked = preparing || loading || !brief.trim();
  const photoCount = chosen === 'photos' ? photos.length : 0;
  useLayoutEffect(() => {
    const dialog = content.current?.closest('[role="dialog"]');
    if (dialog) dialog.scrollTop = 0;
  }, [candidate]);
  useLayoutEffect(() => {
    if (error) content.current?.querySelector<HTMLElement>('[role="alert"]')?.focus();
  }, [error]);
  function write(value: string) {
    setBrief(value);
    onBriefChange?.(value);
    suggest(false);
    fail('');
    select(0);
  }
  async function propose() {
    if (blocked || !show) return;
    fail('');
    setPreparing(true);
    try {
      if (!names.length || names.length > 100) throw Error('Choose between 1 and 100 source files.');
      const video = file ? await importVideo(file.name, file.id) : undefined;
      if (video && video.duration - 0.05 < len * 0.25)
        throw Error('The chosen walkthrough is too short. Choose another video or a shorter reel.');
      const assets = chosen === 'current' ? owned : names.map((_, i) => placeholder(i));
      const choice = ideas[selected];
      const montage = asksForMontage(brief, choice);
      const tour = chosen === 'photos' && len === 30 && (steady || !montage);
      const single = tour && canOrderMotion && !!(await studioVideoService.catalog()).creation?.continuousReel;
      const loop = single && !montage && choice.loop;
      const direction = reelDirection(choice, route, steady || single, chosen, loop);
      const edit = await studio.generate(brief, {
        assets: names.map((name, i) => name.trim().slice(0, 100) || 'Source ' + (i + 1)),
        direction: loop
          ? direction + ' Plan exactly eight scenes. Start with 4 seconds, then six scenes of 3.5 seconds each. Use the opening photo for the final 5-second return.'
          : single ? direction + ' Plan exactly six scenes of five seconds each for a single 30-second take. Reuse a photo for detail shots where appropriate.' : direction,
        ...(source.listing ? { listing: source.listing.address } : {}),
        ...(recipe && listing?.id === source.listing?.id
          ? { current: recipe.shots.slice(0, 12).map((s) => s.line.trim() || 'Untitled shot') }
          : {}),
        ...(hook.trim() ? { hook: hook.trim() } : {}),
        ...(end.trim() ? { closing: end.trim() } : {}),
        ...(single ? { continuousReel: true } : {}),
        ...(loop ? { loopTemplateId: choice.templateId } : {}),
        score, seconds: len,
      });
      const board = (single || choice.named) && verticalById.get(choice.templateId)?.recipe;
      const result = fromPlan(edit.plan, assets, board || recipe || recipes[0]);
      if (loop) {
        const shots = edit.plan.shots;
        if (shots.length !== 8 || shots[0].assetIndex !== shots[7].assetIndex ||
          shots.some((shot, i) => shot.duration !== (i === 0 ? 4 : i === 7 ? 5 : 3.5))) {
          throw Error('The loop needs eight scenes and the same opening and closing photo. Revise the plan before ordering.');
        }
        result.loop = true;
      }
      const plan = video ? fillSamples(result, [video]) : result;
      plan.shots.forEach((shot, i) => {
        const index = edit.plan.shots[i].assetIndex;
        if (photoCount) shot.room = names[index].slice(0, 60);
        else if (assets[index].room) shot.room = assets[index].room;
        if (steady || single) shot.fx = 'cut';
      });
      if (hook.trim()) plan.shots[0].line = hook.trim();
      if (end.trim()) plan.shots.at(-1).line = end.trim();
      plan.sound = score;
      const thumbnails = photoCount ? edit.plan.shots.map((shot) => source.thumbnails[shot.assetIndex]) : [];
      preview({ editId: edit.edit_id, plan, thumbnails, motion: canOrderMotion && (!tour || single) });
    } catch (e) {
      fail((e as Error).message || 'Couldn’t build the shot plan. Review your sources and try again.');
    } finally {
      setPreparing(false);
    }
  }
  return (
    <ReelDialog title={candidate ? 'Review the shot plan' : 'Edit with Robbie'} close={close} locked={preparing}>
      <div className="rs-director" ref={content}>
        <Mark />
        {candidate ? (
          <RobbieBeatReview
            plan={candidate.plan}
            thumbnails={candidate.thumbnails}
            photoCount={photoCount}
            canOrderMotion={candidate.motion}
            revise={() => preview(undefined)}
            approve={(draft, motion) => adopt(draft, candidate.editId, motion, source.listing)}
          />
        ) : (
          <div className={'rd-main' + (show ? ' rd-ready' : '')}>
            <fieldset className="rd-left" disabled={preparing}>
              <div className="rd-panel">
                <div className="rd-input">
                  <textarea rows={4} aria-label="Direction" maxLength={1800} value={brief}
                    onChange={(e) => write(e.target.value)} placeholder={prompts[0][1]} />
                  <div className="rd-tags">
                    {prompts.map(([title, value]) => (
                      <button key={title} onClick={() => write(value)}>{title}</button>
                    ))}
                  </div>
                </div>
                <div className="rd-actions">
                  {source.available && (
                    <button onClick={source.open} disabled={loading}>
                      <Images /> {photoCount ? photoCount + (photoCount === 1 ? ' photo' : ' photos') : 'Choose photos'}
                    </button>
                  )}
                  <button className="rd-action" disabled={blocked} onClick={() => {
                    suggest(true);
                    fail('');
                    requestAnimationFrame(() => choices.current?.focus());
                  }}>
                    Suggest ideas <ArrowRight />
                  </button>
                </div>
                <details className="rd-settings">
                  <summary>{len} seconds / Vertical 9:16 / {label(score)} <ChevronRight /></summary>
                  <div className="rd-options">
                    <label>Target length
                      <select value={len} onChange={(e) => setLen(Number(e.target.value))}>
                        {[9, 12, 15, 20, 30, 35, 40].map((n) => <option value={n} key={n}>{n} seconds</option>)}
                      </select>
                    </label>
                    <label>Score
                      <select value={score} onChange={(e) => setScore(e.target.value as Recipe['sound'])}>
                        {scores.map((s) => <option key={s} value={s}>{label(s)}</option>)}
                      </select>
                    </label>
                    <label>Opening line
                      <input value={hook} onChange={(e) => setHook(e.target.value)} placeholder="Let Robbie suggest one" maxLength={80} />
                    </label>
                    <label>Final invitation
                      <input value={end} onChange={(e) => setEnd(e.target.value)} placeholder="Optional" maxLength={80} />
                    </label>
                  </div>
                </details>
              </div>
              <div className="rd-listing">
                {source.cover ? <img src={source.cover} alt="" /> : <Images />}
                <div>
                  <b>{loading ? 'Finding listing footage…' : source.listing?.address || 'Choose footage'}</b>
                  <select aria-label="Footage" value={chosen} disabled={loading}
                    onChange={(e) => { source.choose(e.target.value); fail(''); }}>
                    {!!owned.length && <option value="current">Current shots</option>}
                    {!!photos.length && <option value="photos">{photos.length} listing {photos.length === 1 ? 'photo' : 'photos'}</option>}
                    {videos.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                    <option value="sample">Sample motion references</option>
                  </select>
                </div>
              </div>
            </fieldset>
            <section className="rd-ideas">
              <h3 tabIndex={-1} ref={choices}>{show ? 'Three ways to tell it' : 'What’s the story?'}</h3>
              <p>{!show ? 'Describe a moment or start with one of these examples.'
                : route || 'Choose a direction. Robbie will build one editable shot plan.'}</p>
              {!show && prompts.slice(0, 3).map(([name, value]) => (
                <button key={name} className="rd-idea" onClick={() => { write(value); suggest(true); }}>
                  <img src={reelIdeas(value, []).ideas[0].cover} alt="" />
                  <span><b>{name}</b><small>{value}</small></span>
                  <ArrowUpRight />
                </button>
              ))}
              {show && ideas.map((idea, i) => (
                <button key={idea.name} className="rd-idea" aria-pressed={selected === i} disabled={preparing} onClick={() => select(i)}>
                  <img src={idea.cover} alt="" />
                  <span>
                    <b>{idea.name}{i === 0 && <small>Best fit</small>}</b>
                    {idea.loop && canOrderMotion && chosen === 'photos' && len === 30 && !asksForMontage(brief, idea) &&
                      <small>8 scenes · Returns to the opening photo</small>}
                    <span>“{hook.trim() || idea.hook}”</span>
                    <small>{idea.payoff}</small>
                  </span>
                  <ArrowUpRight />
                </button>
              ))}
              {error && <p role="alert" tabIndex={-1}>{error}</p>}
            </section>
            <div className="rd-footer">
              <button disabled={preparing} onClick={close}><ArrowLeft /> {recipe ? 'Back to editor' : 'Back to gallery'}</button>
              {show && <small>Example covers · You’ll review the plan before ordering video.</small>}
              {show && (
                <button className="rd-action" aria-live="polite" disabled={blocked} onClick={() => void propose()}>
                  <Sparkles /> {preparing ? 'Building shot plan…' : 'Build shot plan'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </ReelDialog>
  );
}
