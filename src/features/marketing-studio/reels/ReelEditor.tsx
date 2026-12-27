import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Copy,
  Download,
  Ellipsis,
  Film,
  LayoutGrid,
  MapPin,
  Maximize2,
  Minimize2,
  Music2,
  Pause,
  Play,
  Plus,
  Redo2,
  Save,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  WandSparkles,
  X,
} from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { V4Workspace } from '@/components/studio/v4/types';
import { useAuth } from '@/components/auth/AuthProvider';
import { useVideoBeta, VideoBetaNotice, VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { useStudioProject, type StudioProject } from '../studioProject';
import { studio as social, type Listing } from '../social/studioApi';
import { sessionChanged, useStudioSession } from '../social/useStudioSession';
import {
  asTemplate,
  duration,
  fillSamples,
  label,
  maxShots,
  sourceKey,
  stamp,
  validRecipe,
  type Recipe,
  type Shot,
} from './reelModel';
import { useFootage } from './useFootage';
import { usePlayer } from './usePlayer';
import { Library } from './Library';
import { ReelDialog } from './ReelDialog';
import { briefKey, useReelBrief } from './reelBriefDraft';
import { RobbieBrief } from './RobbieBrief';
import { Replace } from './Replace';
import { defaultHost, editorTemplateId, filmCard, verticalById } from './verticals';
import { recipes } from './recipes';
import type { Casting } from './PresenterControls';
import { Takes } from './Takes';
import { LinkedTake } from './LinkedTake';
import { importMaster } from './continuous';
import { useReelMap } from './useReelMap';
import { ReelMapDialog } from './ReelMapDialog';
import { routeAfterEdit, mapMaster } from './reelMap';
import { ExportReel } from './ExportReel';
import { ReelControls } from './ReelControls';
import { MobileScenes } from './MobileScenes';
import { useMediaQuery } from '@/hooks/use-media-query';
import { FilmStrip } from './ReelFrame';
import './reels.css';
import './reels-mobile.css';
import './reelTheme.css';

type Props = { onExit: () => void; project?: StudioProject };
import { readRecovery, writeRecovery, recoveryKey, type Snapshot } from './reelRecovery';
type Overlay =
  | 'brief'
  | 'replace'
  | 'add'
  | 'takes'
  | 'notification'
  | 'photos'
  | 'export'
  | 'template'
  | 'save'
  | 'leave'
  | 'options'
  | 'map';
const tabs = [
  ['Shots', Film],
  ['Text', Type],
  ['Music', Music2],
] as const;
function readTemplates(key: string): Recipe[] {
  try {
    return (JSON.parse(localStorage.getItem(key) || '[]') as unknown[])
      .filter(validRecipe)
      .map((r) => asTemplate(r, r.name));
  } catch {
    return [];
  }
}

export default function ReelEditor(props: Props) {
  const { user } = useAuth();
  const location = useLocation();
  const [params] = useSearchParams();
  if (!params.has('take')) return <ReelDocument {...props} />;
  // Clicking another alert (even on this same editor route) starts a fresh, scoped read.
  return (
    <LinkedTake
      key={user.id + ':' + location.key + ':' + location.search}
      params={params}
      scope={String(user.id)}
      onExit={props.onExit}
    >
      {(order) => <ReelDocument {...props} order={order} />}
    </LinkedTake>
  );
}

function ReelDocument({ onExit, project, order }: Props & { order?: V4Workspace }) {
  const { user } = useAuth();
  const { active: videoBeta, locked: videoLocked } = useVideoBeta();
  const { expired, check, run } = useStudioSession(String(user.id));
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const library = 'reel-templates:v1:' + user.id;
  const [templates, setTemplates] = useState(() => readTemplates(library));
  const [templateName, setName] = useState('');
  const plan = order?.config.timeline?.continuousReel;
  const templateKey = plan ? String(editorTemplateId(plan.templateId)) : params.get('template');
  const templateId = templateKey && /^\d+$/.test(templateKey) ? Number(templateKey) : -1;
  const variant = params.get('film');
  const requested = !project
    ? (filmCard(templateId, variant)?.recipe ?? recipes.find((item) => item.id === templateId))
    : undefined;
  const initial = project?.document?.recipe ?? requested;
  const initialListing =
    typeof project?.document?.listing === 'string'
      ? project.document.listing
      : params.get('listing') || undefined;
  const [briefDraft, setBriefDraft] = useReelBrief(briefKey(String(user.id), initialListing));
  const [key] = useState(
    () =>
      recoveryKey(String(user.id), project?.project_id, initialListing) +
      (requested ? ':template:' + requested.id + (variant ? ':' + variant : '') : ''),
  );
  const [resume] = useState(() => readRecovery(key, project?.project_id, project?.version));
  const [revision, setRevision] = useState(project?.version ?? 0);
  const [current, setCurrent] = useState<Snapshot>(
    () =>
      resume ||
      (validRecipe(initial) ? { recipe: initial, editIds: [], listingId: initialListing } : undefined),
  );
  const [pristine, setPristine] = useState<Recipe>(requested);
  const r = current?.recipe;
  const [saved, setSaved] = useState(project?.document?.recipe);
  const [casting, setCasting] = useState<Casting>();
  const [castRecipe, bindCast] = useState<number>();
  const castForRecipe = castRecipe === r?.id ? casting : undefined;
  const [listing, setListing] = useState<Listing>();
  const listingId = current ? current.listingId : initialListing;
  const [waiting, wait] = useState(!!listingId);
  const studio = useStudioProject('reel', project, {
    editIds: current?.editIds,
    id: resume?.projectId,
    version: revision,
    onSaved: (receipt) => setRevision(receipt.version),
  });
  const [overlay, open] = useState<Overlay>(() => {
    if (order) return 'notification';
    return (requested || (project && r && !resume)) && params.get('start') === 'generate'
      ? defaultHost(r?.id ?? requested?.id)
        ? 'takes'
        : 'photos'
      : !project && !resume && params.get('robbie') === '1'
        ? 'brief'
        : undefined;
  });
  const [tab, setTab] = useState<string>('Shots');
  const mobile = useMediaQuery('(max-width: 767px)');
  const [panel, showPanel] = useState(false);
  const takes = overlay === 'takes' || overlay === 'photos';
  const [wide, expand] = useState(false);
  const [safe, showSafe] = useState(false);
  const [error, fail] = useState('');
  const [notice, notify] = useState(resume ? 'Recovered unsaved changes in this tab.' : '');
  const past = useRef<Snapshot[]>([]),
    future = useRef<Snapshot[]>([]);
  const drag = useRef<number>();
  const footage = useFootage(r, check);
  const map = useReelMap(r, overlay === 'map', check, footage.urls);
  const { urls } = map;
  const mapMissing = !!r?.floorplan && !map.diagram;
  const unavailable = footage.loading || !!footage.errors.length || mapMissing;
  const player = usePlayer(r, urls, !!r && !unavailable);
  const { index, playing, time, select, seek, pause } = player;
  const dirty = !!r && r !== saved && r !== pristine;
  const shot = r?.shots[index] || r?.shots[0];
  const demo = r?.shots.filter((s) => !s.source).length;
  const total = r ? duration(r) : 0;

  useEffect(() => {
    if (!listingId) {
      setListing(undefined);
      wait(false);
      return;
    }
    if (listingId === listing?.id) {
      wait(false);
      return;
    }
    wait(true);
    let alive = true;
    run(() => social.listing(listingId))
      .then((list) => {
        if (alive) setListing(list);
      })
      .catch(() => {
        if (alive) {
          setListing(undefined);
          notify('This listing could not be opened. Choose another in Replace.');
        }
      })
      .finally(() => {
        if (alive) wait(false);
      });
    return () => {
      alive = false;
    };
  }, [listingId, listing?.id, run]);
  useEffect(() => {
    if (expired) return;
    const ok = writeRecovery(
      key,
      dirty ? { ...current, projectId: studio.id, version: revision } : undefined,
    );
    if (!ok && dirty) notify('Local recovery is unavailable. Save before leaving this tab.');
  }, [current, dirty, key, expired, studio.id, revision]);
  useEffect(() => {
    if (!dirty) return;
    const block = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', block);
    return () => window.removeEventListener('beforeunload', block);
  }, [dirty]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  function modal(view?: Overlay) {
    pause();
    fail('');
    open(view);
  }
  function update(next: Recipe, edit?: string, target?: number, selected?: Listing) {
    pause();
    next = routeAfterEdit(r, next);
    if (current) past.current = [...past.current.slice(-59), current];
    future.current = [];
    const ids = current?.editIds || [];
    if (selected) setListing(selected);
    setCurrent({
      recipe: next,
      editIds: edit ? [...ids, edit] : ids,
      listingId: selected?.id ?? listingId,
    });
    if (target != null) player.moveToShot(next, target);
  }
  function patch(changes: Partial<Recipe>) {
    update({ ...r, ...changes });
  }
  function patchShot(changes: Partial<Shot>) {
    const shots = r.shots.map((s, i) => (i === index ? { ...s, ...changes } : s));
    const next = { ...r, shots };
    update(next, undefined, changes.sec !== undefined ? index : undefined);
  }
  function restore(back: boolean) {
    const source = back ? past : future,
      destination = back ? future : past;
    if (!source.current.length) return;
    pause();
    destination.current.push(current);
    setCurrent(source.current.pop());
    void seek(0);
  }
  function move(from: number, to: number) {
    if (!Number.isInteger(from) || from === to || !r.shots[to]) return;
    const shots = [...r.shots];
    shots.splice(to, 0, shots.splice(from, 1)[0]);
    update({ ...r, shots }, undefined, to);
  }
  function attach(s: Shot, add = false, selected?: Listing) {
    const shots = [...r.shots];
    if (add) shots.splice(index + 1, 0, s);
    else shots[index] = s;
    update({ ...r, shots }, undefined, index + Number(add), selected);
    modal();
  }
  function remove() {
    if (r.shots.length < 2) return;
    update(
      { ...r, shots: r.shots.filter((_, i) => i !== index) },
      undefined,
      Math.min(index, r.shots.length - 2),
    );
  }
  function writeTemplates(next: Recipe[]) {
    try {
      check();
      localStorage.setItem(library, JSON.stringify(next));
      setTemplates(next);
      modal();
      notify('Template library updated');
    } catch {
      fail('Browser storage is unavailable. Allow site data to keep templates.');
    }
  }
  async function save(mode: 'draft' | 'save') {
    modal();
    const ok = await studio.save(
      r.name,
      { v: 1, recipe: r, ...(listingId ? { listing: listingId } : {}) },
      mode,
    );
    if (ok) {
      writeRecovery(key);
      setSaved(r);
      setCurrent({ recipe: r, editIds: [], listingId });
      past.current = [];
      future.current = [];
      if (!project) {
        const next = new URLSearchParams();
        if (listingId) next.set('listing', listingId);
        if (takes && mode === 'save') next.set('start', 'generate');
        navigate('/marketing-studio/reel/' + studio.id + (next.size ? '?' + next : ''), { replace: true });
      } else if (takes && mode === 'save') modal('photos');
    }
  }
  function leave() {
    if (dirty) modal('leave');
    else goBack();
  }
  function goBack() {
    modal();
    pause();
    writeRecovery(key);
    if (project || !r || saved || requested) onExit();
    else {
      setCurrent(undefined);
      past.current = [];
      future.current = [];
      expand(false);
      showPanel(false);
      setTab('Shots');
    }
  }
  useEffect(() => {
    if (!r || overlay || studio.busy) return;
    const shortcut = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[contenteditable=true]'))
        return;
      if (
        e.code === 'Space' &&
        !unavailable &&
        !(e.target instanceof HTMLElement && e.target.closest('button'))
      ) {
        e.preventDefault();
        void player.play();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        restore(!e.shiftKey);
      } else if (e.key === 'Escape') expand(false);
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  });
  if (expired) return <p role="alert">{sessionChanged}</p>;
  if ((order && !r) || (templateKey !== null && !project && !requested) || (project && !validRecipe(initial)))
    return (
      <div role="alert">
        This vertical video could not be restored. <button onClick={onExit}>Return to Marketing</button>
      </div>
    );
  const close = () => modal();
  const mapButton = map.available && (
    <button aria-label="Map route" aria-pressed={!!r.floorplan} onClick={() => modal('map')}>
      <MapPin />
      Map route
    </button>
  );
  const brief = () => modal('brief');
  const missingShot = r?.shots.findIndex((s) => footage.errors.includes(sourceKey(s))) ?? -1;
  function replaceMissing() {
    if (missingShot < 0) return;
    player.moveToShot(r, missingShot);
    modal('replace');
  }
  const loaded = r?.shots.filter((s) => s.source && urls[sourceKey(s)]) ?? [];
  const available = [...new Map(loaded.map((s) => [sourceKey(s), s])).values()];
  const lock = studio.busy;
  const transport = r && (
    <div className="rs-playbar">
      <button aria-label="Previous shot" onClick={() => void select(index - 1)}>
        <SkipBack />
      </button>
      <button
        className="rs-play"
        disabled={unavailable}
        aria-label={playing ? 'Pause' : 'Play'}
        onClick={() => void player.play()}
      >
        {playing ? <Pause /> : <Play />}
      </button>
      <button aria-label="Next shot" onClick={() => void select(index + 1)}>
        <SkipForward />
      </button>
      <output>
        {stamp(time)} / {stamp(total)}
      </output>
      <button
        title={player.audioAvailable ? 'Mute preview' : 'Audio preview unavailable in this browser'}
        disabled={!player.audioAvailable}
        aria-label="Mute preview"
        aria-pressed={player.muted}
        onClick={player.mute}
      >
        {player.muted ? <VolumeX /> : <Volume2 />}
      </button>
      <button
        title="Safe areas"
        aria-label="Show safe areas"
        aria-pressed={safe}
        onClick={() => showSafe(!safe)}
      >
        <ShieldCheck />
      </button>
      <button aria-label={wide ? 'Close wide preview' : 'Expand preview'} onClick={() => expand(!wide)}>
        {wide ? <Minimize2 /> : <Maximize2 />}
      </button>
    </div>
  );
  return (
    <main className={'rs-ui rs-root' + (wide ? ' rs-wide' : '')}>
      {!r ? (
        <Library
          onExit={onExit}
          select={(next) => {
            setPristine(next);
            update(next);
          }}
          robbie={brief}
          templates={templates}
          listing={listing?.address}
          remove={(i) => writeTemplates(templates.filter((_, j) => i !== j))}
        />
      ) : (
        <fieldset className="rs-editor" disabled={lock} data-panel={mobile && panel && !wide}>
          <header className="rs-head">
            <button aria-label="Back" onClick={leave}>
              {mobile ? <X /> : <ArrowLeft />}
            </button>
            <div className="rs-name">
              <input
                aria-label="Vertical video name"
                maxLength={100}
                value={r.name}
                onChange={(e) => patch({ name: e.target.value })}
                onBlur={() => {
                  if (!r.name.trim()) patch({ name: 'Untitled reel' });
                }}
              />
              {mobile && (
                <small>
                  {videoBeta ? <VideoBetaPill /> : 'Vertical video ·'} 9:16
                  {dirty ? ' · Unsaved' : saved ? ' · Saved' : ''}
                </small>
              )}
            </div>
            {mobile ? (
              <>
                <button aria-label="Video options" onClick={() => modal('options')}>
                  <Ellipsis />
                </button>
                <button aria-label="Review and export" className="rs-primary" onClick={() => modal('export')}>
                  Review
                </button>
              </>
            ) : (
              <>
                <VideoBetaPill />
                <span className="rs-hide">{dirty ? 'Unsaved' : saved ? 'Saved' : 'Preview'}</span>
                <div className="rs-fill" />
                <button
                  aria-label="Undo"
                  title="Undo"
                  disabled={!past.current.length}
                  onClick={() => restore(true)}
                >
                  <Undo2 />
                </button>
                <button
                  aria-label="Redo"
                  title="Redo"
                  disabled={!future.current.length}
                  onClick={() => restore(false)}
                >
                  <Redo2 />
                </button>
                {mapButton}
                <button aria-label="Robbie" onClick={brief}>
                  <Sparkles />
                  <span className="rs-hide">Robbie</span>
                </button>
                <button aria-label="Save" onClick={() => modal('save')}>
                  <Save />
                  <span className="rs-hide">Save</span>
                </button>
                <button aria-label="Export" className="rs-primary" onClick={() => modal('export')}>
                  <Download />
                  <span className="rs-hide">Export</span>
                </button>
              </>
            )}
          </header>
          <aside className="rs-sidebar">
            <div className="rs-tabs">
              {tabs.map(([name, Icon]) => (
                <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                  <Icon />
                  {name}
                </button>
              ))}
              {mobile && <button onClick={() => showPanel(false)}>Done</button>}
            </div>
            <ReelControls
              {...{ r, index, urls, tab, move, patch, patchShot, pause }}
              replace={() => modal('replace')}
            />
            <div className="rs-bottom">
              {mobile ? (
                <>
                  <button onClick={() => modal('add')} disabled={r.shots.length >= maxShots}>
                    <Plus />
                    Add
                  </button>
                  <button onClick={() => attach({ ...shot }, true)} disabled={r.shots.length >= maxShots}>
                    <Copy />
                    Duplicate
                  </button>
                  <button onClick={remove} disabled={r.shots.length < 2}>
                    <Trash2 />
                    Delete
                  </button>
                </>
              ) : (
                <>
                  <button className="rs-primary" onClick={() => modal('takes')}>
                    <WandSparkles />
                    {defaultHost(r.id) ? 'Presenter & takes' : videoLocked ? 'Plan scenes' : 'Generate takes'}
                  </button>
                  <button
                    onClick={() => {
                      setName('');
                      modal('template');
                    }}
                  >
                    <Bookmark /> Save template
                  </button>
                </>
              )}
            </div>
          </aside>
          <div className="rs-stage">
            <div className="rs-screen">
              <button
                className="rs-badge"
                title={listing?.address || 'Choose footage'}
                onClick={() => modal('replace')}
              >
                {demo ? demo + ' sample shot' + (demo === 1 ? '' : 's') : 'Your footage'}
                <small>{listing?.address || 'Replace'}</small>
              </button>
              <div className="rs-frame">
                <canvas ref={player.canvas} aria-label="Vertical video preview" />
                {safe && <div className="rs-safe" />}
                {mobile && (
                  <button
                    className="rs-toggle-play"
                    disabled={unavailable}
                    aria-label={playing ? 'Pause' : 'Play'}
                    onClick={() => void player.play()}
                  >
                    {playing ? <Pause /> : <Play />}
                  </button>
                )}
              </div>
              {footage.loading ? (
                <p className="rs-warning" role="status">
                  Opening footage…
                </p>
              ) : footage.errors.length ? (
                <div className="rs-warning" role="alert">
                  Shot {missingShot + 1} is unavailable. <button onClick={footage.retry}>Retry</button>{' '}
                  <button onClick={replaceMissing}>Replace shot {missingShot + 1}</button>
                </div>
              ) : mapMissing ? (
                <div className="rs-warning" role={map.error ? 'alert' : 'status'}>
                  {map.error || 'Opening the simplified map…'}
                  {map.error && <button onClick={() => modal('map')}>Review map</button>}
                </div>
              ) : player.error ? (
                <p className="rs-warning" role="alert">
                  {player.error}
                </p>
              ) : null}
            </div>
            {mobile ? (
              <>
                <div className="rs-scrubber">
                  <span>{stamp(time)}</span>
                  <input
                    aria-label="Scrub video"
                    type="range"
                    min={0}
                    max={total}
                    step=".01"
                    value={time}
                    onChange={(e) => void seek(Number(e.target.value))}
                  />
                  <span>{stamp(total)}</span>
                  <button
                    aria-label={wide ? 'Close wide preview' : 'Expand preview'}
                    onClick={() => expand(!wide)}
                  >
                    {wide ? <Minimize2 /> : <Maximize2 />}
                  </button>
                </div>
                {!panel && !wide && (
                  <MobileScenes
                    recipe={r}
                    current={index}
                    {...{ time, urls, select, move }}
                    takes={(host) => modal(host ? 'takes' : 'photos')}
                    edit={(name) => {
                      pause();
                      setTab(name);
                      showPanel(true);
                    }}
                  />
                )}
              </>
            ) : (
              <>
                {transport}
                <section className="rs-timeline">
                  <div className="rs-row">
                    <button onClick={() => modal('add')} disabled={r.shots.length >= maxShots}>
                      <Plus />
                      Add shot
                    </button>
                    <button
                      aria-label="Duplicate shot"
                      title="Duplicate shot"
                      onClick={() => attach({ ...shot }, true)}
                      disabled={r.shots.length >= maxShots}
                    >
                      <Copy />
                    </button>
                    <button
                      aria-label="Delete shot"
                      title="Delete shot"
                      disabled={r.shots.length < 2}
                      onClick={remove}
                    >
                      <Trash2 />
                    </button>
                    <div className="rs-fill" />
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
                      {label(r.sound)}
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
              </>
            )}
          </div>
        </fieldset>
      )}
      {overlay === 'brief' && (
        <RobbieBrief
          recipe={r}
          listing={listing?.id === listingId ? listing : undefined}
          initialBrief={briefDraft}
          onBriefChange={setBriefDraft}
          importVideo={footage.importVideo}
          waiting={waiting}
          studio={studio}
          canOrderMotion={!videoLocked}
          close={!r && params.get('robbie') === '1' ? onExit : close}
          adopt={(next, id, order, selected) => {
            update(next, id, 0, selected);
            setBriefDraft('');
            modal(order ? 'photos' : undefined);
          }}
        />
      )}
      {overlay === 'map' && map.available && (
        <ReelMapDialog
          recipe={r}
          map={map}
          close={close}
          apply={(floorplan) => {
            patch({ floorplan });
            close();
            notify(floorplan ? 'Map applied to the preview and export.' : 'Map removed.');
          }}
        />
      )}
      {overlay === 'options' && (
        <ReelDialog title="Video options" close={close}>
          {mapButton}
          <div className="rs-two">
            <button disabled={!past.current.length} onClick={() => restore(true)}>
              <Undo2 />
              Undo
            </button>
            <button disabled={!future.current.length} onClick={() => restore(false)}>
              <Redo2 />
              Redo
            </button>
            <button aria-pressed={safe} onClick={() => showSafe(!safe)}>
              <ShieldCheck />
              Safe areas
            </button>
            <button aria-pressed={player.muted} disabled={!player.audioAvailable} onClick={player.mute}>
              {player.muted ? <VolumeX /> : <Volume2 />}
              {player.audioAvailable ? 'Mute preview' : 'Silent preview'}
            </button>
          </div>
          <button onClick={brief}>
            <Sparkles />
            Robbie
          </button>
          <button
            onClick={() => {
              setName('');
              modal('template');
            }}
          >
            <Bookmark />
            Save template
          </button>
          <button className="rs-primary" onClick={() => modal('save')}>
            <Save />
            Save video
          </button>
        </ReelDialog>
      )}
      {(overlay === 'notification' || (takes && !studio.pending)) && (
        <Takes
          initialOrder={overlay === 'notification' ? order : undefined}
          leaveOrder={overlay === 'notification' ? () => modal('takes') : undefined}
          project={project?.project_id}
          film={variant || undefined}
          autoAttach
          propertyCheck={filmCard(r.id, variant)?.propertyCheck}
          listingId={listingId}
          listing={listing?.id === listingId ? listing : undefined}
          setupKey={key + ':shots:' + user.role + ':' + r.id + ':' + revision}
          startWithPhotos={overlay === 'photos'}
          casting={castForRecipe}
          onCastingChange={(next) => {
            bindCast(r.id);
            setCasting(next);
          }}
          recipe={r}
          index={index}
          check={check}
          close={close}
          onClips={(start, clips, master) => {
            if (master) {
              try {
                const tour = importMaster(r, master);
                update(tour, undefined, 0);
                modal();
                if (mapMaster(tour))
                  notify(
                    mobile
                      ? 'Add a location marker in Video options → Map route.'
                      : 'Select Map route to mark each scene on the floor plan.',
                  );
              } catch (error) {
                modal();
                fail((error as Error).message);
              }
              return;
            }
            update(
              {
                ...r,
                shots: r.shots.map((s, i) =>
                  clips[i - start]
                    ? {
                        ...s,
                        source: clips[i - start],
                        zoom: 1,
                        focalX: 0.5,
                        focalY: 0.5,
                        clipVolume: 0,
                        trim: 0,
                        speed: undefined,
                      }
                    : s,
                ),
              },
              undefined,
              start,
            );
            modal();
          }}
        />
      )}
      {(overlay === 'add' || overlay === 'replace') && (
        <Replace
          shot={overlay === 'add' ? { clip: 0, line: '', sec: 3, fx: 'cut' } : shot}
          add={overlay === 'add'}
          available={available}
          attach={(s, chosen) => attach(s, overlay === 'add', chosen)}
          samplesLeft={demo}
          fill={(sources, chosen) => {
            update(fillSamples(r, sources), undefined, index, chosen);
            modal();
          }}
          close={close}
          check={check}
          listing={listing}
          importVideo={footage.importVideo}
        />
      )}
      {overlay === 'export' && !studio.pending && unavailable && (
        <ReelDialog title="Review & export" close={close}>
          {mapMissing && map.error ? (
            <>
              <p role="alert">{map.error}</p>
              <button onClick={() => modal('map')}>Review or remove map</button>
            </>
          ) : footage.loading || mapMissing ? (
            <>
              <p role="status">Opening footage… Your review will open automatically.</p>
              <button onClick={close}>Keep editing</button>
            </>
          ) : (
            <>
              <p role="alert">Shot {missingShot + 1} couldn’t load. Retry or replace it to continue.</p>
              <div className="rs-row">
                <button className="rs-primary" onClick={footage.retry}>
                  Retry
                </button>
                <button onClick={replaceMissing}>Replace shot {missingShot + 1}</button>
              </div>
              <button onClick={() => void save('draft')}>Save draft</button>
            </>
          )}
        </ReelDialog>
      )}
      {overlay === 'export' && !studio.pending && !unavailable && (
        <ExportReel
          scope={String(user.id)}
          recipe={r}
          urls={urls}
          time={time}
          close={close}
          check={check}
          saveDraft={() => void save('draft')}
          replace={() => {
            const first = r.shots.findIndex((s) => !s.source);
            if (first >= 0) void select(first);
            modal('replace');
          }}
        />
      )}
      {(overlay === 'save' ||
        (overlay === 'export' && studio.pending) ||
        (takes && studio.pending) ||
        overlay === 'leave') && (
        <ReelDialog title={overlay === 'leave' ? 'Leave this reel?' : 'Save your reel'} close={close}>
          {(takes || overlay === 'export') && <VideoBetaNotice source="reels" />}
          <p>
            {takes
              ? videoLocked
                ? 'Save your Robbie directions to continue planning scenes.'
                : 'Save the Robbie directions before opening the separate video order.'
              : overlay === 'export'
                ? 'Save the new Robbie work before exporting.'
                : overlay === 'leave'
                  ? 'Unsaved changes will be lost.'
                  : 'Reopen your editable shots, titles and sound in Marketing Studio.'}
          </p>
          {demo > 0 && (
            <p className="rs-notice">This project still has sample footage. Replace it before sharing.</p>
          )}
          <div className="rs-row">
            <button className="rs-primary" onClick={() => void save('save')}>
              <Save />
              {takes ? (videoLocked ? 'Save and plan scenes' : 'Save and review video order') : 'Save'}
            </button>
            <button onClick={() => void save('draft')}>Save draft</button>
            {overlay === 'leave' && <button onClick={goBack}>Discard changes</button>}
          </div>
        </ReelDialog>
      )}
      {overlay === 'template' && (
        <ReelDialog title="Save a personal template" close={close}>
          <p>
            Keep timing, transitions, type and sound for your next project. Text, prompts and private footage
            are removed. Available in this browser.
          </p>
          <input
            aria-label="Template name"
            maxLength={60}
            placeholder="Template name"
            value={templateName}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="rs-primary"
            disabled={!templateName.trim() || studio.pending}
            onClick={() => writeTemplates([asTemplate(r, templateName), ...templates])}
          >
            <LayoutGrid />
            Save template
          </button>
          {studio.pending && <p>Save your Robbie edits before creating a template.</p>}
          {error && <p role="alert">{error}</p>}
        </ReelDialog>
      )}
      {studio.dialog}
      {notice && (
        <small className="rs-toast" role="status">
          {notice}
        </small>
      )}
      {!overlay && error && <p role="alert">{error}</p>}
    </main>
  );
}
