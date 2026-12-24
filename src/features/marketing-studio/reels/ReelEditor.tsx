import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Music2,
  Pause,
  Play,
  Plus,
  Redo2,
  Replace as ReplaceIcon,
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
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { useStudioProject, type StudioProject } from '../studioProject';
import { studio as social, type Listing } from '../social/studioApi';
import { sessionChanged, useStudioSession } from '../social/useStudioSession';
import {
  asTemplate,
  clamp,
  duration,
  effects,
  fillSamples,
  label,
  maxShots,
  scores,
  shotName,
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
import { RobbieBrief } from './RobbieBrief';
import { Replace } from './Replace';
import { defaultHost, verticalById } from './verticals';
import { recipes } from './recipes';
import type { Casting } from './PresenterControls';
import { Takes } from './Takes';
import { ExportReel } from './ExportReel';
import { Framing, Thumb, FilmStrip } from './ReelFrame';
import './reels.css';

type Props = { onExit: () => void; project?: StudioProject };
import { readRecovery, writeRecovery, recoveryKey, type Snapshot } from './reelRecovery';
type Overlay = 'brief' | 'replace' | 'add' | 'takes' | 'export' | 'template' | 'save' | 'leave';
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

export default function ReelEditor({ onExit, project }: Props) {
  const { user } = useAuth();
  const { expired, check, run } = useStudioSession(String(user.id));
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const library = 'reel-templates:v1:' + user.id;
  const [templates, setTemplates] = useState(() => readTemplates(library));
  const [templateName, setName] = useState('');
  const templateKey = params.get('template');
  const templateId = templateKey && /^\d+$/.test(templateKey) ? Number(templateKey) : -1;
  const requested = !project
    ? (verticalById.get(templateId)?.recipe ?? recipes.find((item) => item.id === templateId))
    : undefined;
  const initial = project?.document?.recipe ?? requested;
  const initialListing =
    typeof project?.document?.listing === 'string'
      ? project.document.listing
      : params.get('listing') || undefined;
  const [key] = useState(
    () =>
      recoveryKey(String(user.id), project?.project_id, initialListing) +
      (requested ? ':template:' + requested.id : ''),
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
  const [overlay, open] = useState<Overlay>(() =>
    requested && params.get('start') === 'generate'
      ? 'takes'
      : !project && !resume && params.get('robbie') === '1'
        ? 'brief'
        : undefined,
  );
  const [tab, setTab] = useState<string>('Shots');
  const [wide, expand] = useState(false);
  const [safe, showSafe] = useState(false);
  const [error, fail] = useState('');
  const [notice, notify] = useState(resume ? 'Recovered unsaved changes in this tab.' : '');
  const past = useRef<Snapshot[]>([]),
    future = useRef<Snapshot[]>([]);
  const drag = useRef<number>();
  const footage = useFootage(r, check);
  const { urls } = footage;
  const unavailable = footage.loading || !!footage.errors.length;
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
    if (current) past.current = [...past.current.slice(-59), current];
    future.current = [];
    const ids = current?.editIds || [];
    if (selected) setListing(selected);
    setCurrent({ recipe: next, editIds: edit ? [...ids, edit] : ids, listingId: selected?.id ?? listingId });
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
      if (!project) navigate('/marketing-studio/reel/' + studio.id, { replace: true });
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
  if ((templateKey !== null && !project && !requested) || (project && !validRecipe(initial)))
    return (
      <div role="alert">
        This vertical video could not be restored. <button onClick={onExit}>Return to Marketing</button>
      </div>
    );
  const close = () => modal();
  const brief = () => modal('brief');
  const available = r
    ? [...new Map(r.shots.filter((s) => s.source).map((s) => [sourceKey(s), s])).values()]
    : [];
  const lock = studio.busy;
  const caption = (
    <label>
      On-screen text
      <textarea
        rows={2}
        maxLength={100}
        value={shot?.line || ''}
        onFocus={pause}
        onChange={(e) => patchShot({ line: e.target.value })}
      />
    </label>
  );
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
        title="Mute preview"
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
        <fieldset className="rs-editor" disabled={lock}>
          <header className="rs-head">
            <button aria-label="Back" onClick={leave}>
              <ArrowLeft />
            </button>
            <input
              aria-label="Vertical video name"
              maxLength={100}
              value={r.name}
              onChange={(e) => patch({ name: e.target.value })}
              onBlur={() => {
                if (!r.name.trim()) patch({ name: 'Untitled reel' });
              }}
            />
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
          </header>
          <aside className="rs-sidebar">
            <div className="rs-tabs">
              {tabs.map(([name, Icon]) => (
                <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                  <Icon />
                  {name}
                </button>
              ))}
            </div>
            <div className="rs-controls">
              <div className="rs-row">
                <h3>
                  Shot {index + 1} of {r.shots.length}
                </h3>
                <div className="rs-fill" />
                <button aria-label="Move earlier" disabled={!index} onClick={() => move(index, index - 1)}>
                  <ChevronLeft />
                </button>
                <button
                  aria-label="Move later"
                  disabled={index === r.shots.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
              {tab === 'Shots' ? (
                <>
                  <button className="rs-replace" onClick={() => modal('replace')}>
                    <Thumb shot={shot} urls={urls} />
                    <span>
                      {shotName(shot)}
                      <small>Replace footage</small>
                    </span>
                    <ReplaceIcon />
                  </button>
                  {caption}
                  <div className="rs-two">
                    <label>
                      Length · {shot.sec}s
                      <input
                        aria-label="Shot length"
                        type="range"
                        min="1"
                        max="15"
                        step=".1"
                        value={shot.sec}
                        onChange={(e) => patchShot({ sec: Number(e.target.value) })}
                      />
                    </label>
                    <label>
                      Transition
                      <select
                        value={shot.fx}
                        onChange={(e) => patchShot({ fx: e.target.value as Shot['fx'] })}
                      >
                        {effects.map((f) => (
                          <option key={f} value={f}>
                            {label(f)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Trim · {(shot.trim || 0).toFixed(1)}s
                      <input
                        aria-label="Trim start"
                        type="range"
                        min={0}
                        max={Math.max(0, (shot.source?.duration || 5) - 0.25)}
                        step=".05"
                        value={shot.trim || 0}
                        onChange={(e) => patchShot({ trim: Number(e.target.value) })}
                      />
                    </label>
                    <label>
                      Speed
                      <select
                        value={shot.speed || 0}
                        onChange={(e) => patchShot({ speed: Number(e.target.value) || undefined })}
                      >
                        <option value={0}>{shot.source ? 'Auto' : 'Fit clip'}</option>
                        {shot.speed && ![0.25, 0.5, 1, 1.5, 2, 3, 4].includes(shot.speed) ? (
                          <option value={shot.speed}>{shot.speed.toFixed(2)}×</option>
                        ) : null}
                        {[0.25, 0.5, 1, 1.5, 2, 3, 4].map((n) => (
                          <option key={n} value={n}>
                            {n}×
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {shot.source && <Framing shot={shot} patchShot={patchShot} />}
                  <div className="rs-box">
                    <b>{shot.motion ? 'Camera direction' : r.category}</b>
                    <p>{shot.motion || r.brief}</p>
                  </div>
                </>
              ) : tab === 'Text' ? (
                <>
                  {caption}
                  <label>
                    Typeface
                    <select
                      value={r.font || ''}
                      onChange={(e) => patch({ font: (e.target.value || undefined) as Recipe['font'] })}
                    >
                      <option value="">Template style</option>
                      <option value="bold">Bold</option>
                      <option value="serif">Editorial</option>
                      <option value="clean">Clean</option>
                    </select>
                  </label>
                  <label>
                    Placement
                    <select
                      value={r.placement || ''}
                      onChange={(e) =>
                        patch({ placement: (e.target.value || undefined) as Recipe['placement'] })
                      }
                    >
                      <option value="">Automatic</option>
                      <option value="top">Top</option>
                      <option value="center">Center</option>
                      <option value="lower">Lower third</option>
                    </select>
                  </label>
                  <label>
                    Accent
                    <input
                      type="color"
                      value={r.accent}
                      onChange={(e) => patch({ accent: e.target.value })}
                    />
                  </label>
                  <button
                    aria-pressed={r.showText !== false}
                    onClick={() => patch({ showText: r.showText === false })}
                  >
                    {r.showText === false ? 'Show' : 'Hide'} all captions
                  </button>
                </>
              ) : (
                <>
                  <label>
                    Original score
                    <select
                      value={r.sound}
                      onChange={(e) => patch({ sound: e.target.value as Recipe['sound'] })}
                    >
                      {scores.map((s) => (
                        <option key={s} value={s}>
                          {label(s)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Tempo · {r.bpm} BPM
                    <input
                      type="range"
                      min="60"
                      max="180"
                      step="1"
                      value={r.bpm}
                      onChange={(e) => patch({ bpm: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    Volume · {Math.round((r.volume ?? 0.72) * 100)}%
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={r.volume ?? 0.72}
                      onChange={(e) => patch({ volume: Number(e.target.value) })}
                    />
                  </label>
                  <button
                    onClick={() =>
                      patch({
                        shots: r.shots.map((s) => ({
                          ...s,
                          sec: clamp(
                            Math.round((Math.round((s.sec * r.bpm) / 60) * 60000) / r.bpm) / 1000,
                            1,
                            15,
                          ),
                        })),
                      })
                    }
                  >
                    Align cuts to beat
                  </button>
                  {index > 0 && (
                    <button
                      aria-pressed={shot.cutSound !== false}
                      onClick={() => patchShot({ cutSound: shot.cutSound === false })}
                    >
                      Cut accent · {shot.cutSound === false ? 'Off' : 'On'}
                    </button>
                  )}
                  {shot.source?.kind === 'social' && (
                    <label>
                      Clip audio · {Math.round((shot.clipVolume ?? 0) * 100)}%
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step=".01"
                        value={shot.clipVolume ?? 0}
                        onChange={(e) => patchShot({ clipVolume: Number(e.target.value) })}
                      />
                    </label>
                  )}
                  <label>
                    Shot audio note
                    <textarea
                      rows={2}
                      value={shot.audio || ''}
                      onChange={(e) => patchShot({ audio: e.target.value })}
                      maxLength={300}
                    />
                  </label>
                  <p>Use a 1× speed and enough footage to preserve speech. Notes are for editing only.</p>
                </>
              )}
            </div>
            <div className="rs-bottom">
              <button className="rs-primary" onClick={() => modal('takes')}>
                <WandSparkles /> {defaultHost(r.id) ? 'Presenter & takes' : 'Generate takes'}
              </button>
              <button
                onClick={() => {
                  setName('');
                  modal('template');
                }}
              >
                <Bookmark /> Save template
              </button>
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
              </div>
              {footage.loading ? (
                <p className="rs-warning" role="status">
                  Opening footage…
                </p>
              ) : footage.errors.length ? (
                <div className="rs-warning" role="alert">
                  A video is unavailable. <button onClick={footage.retry}>Retry</button> or replace it.
                </div>
              ) : player.error ? (
                <p className="rs-warning" role="alert">
                  {player.error}
                </p>
              ) : null}
            </div>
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
          </div>
        </fieldset>
      )}
      {overlay === 'brief' && (
        <RobbieBrief
          recipe={r}
          listing={listing}
          importVideo={footage.importVideo}
          waiting={waiting}
          studio={studio}
          close={close}
          adopt={(next, id) => {
            update(next, id, 0);
            modal();
          }}
        />
      )}
      {overlay === 'takes' && !studio.pending && (
        <Takes
          casting={castForRecipe}
          onCastingChange={(next) => {
            bindCast(r.id);
            setCasting(next);
          }}
          recipe={r}
          index={index}
          check={check}
          close={close}
          onClips={(start, clips) => {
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
      {overlay === 'export' && !studio.pending && !unavailable && (
        <ExportReel
          recipe={r}
          urls={urls}
          time={time}
          close={close}
          check={check}
          replace={() => {
            const first = r.shots.findIndex((s) => !s.source);
            if (first >= 0) void select(first);
            modal('replace');
          }}
        />
      )}
      {(overlay === 'save' ||
        (overlay === 'export' && (studio.pending || unavailable)) ||
        (overlay === 'takes' && studio.pending) ||
        overlay === 'leave') && (
        <ReelDialog title={overlay === 'leave' ? 'Leave this reel?' : 'Save your reel'} close={close}>
          <p>
            {overlay === 'takes'
              ? 'Save the Robbie directions before opening the separate video order.'
              : overlay === 'export'
                ? studio.pending
                  ? 'Save the new Robbie work before exporting.'
                  : 'Replace unavailable footage before exporting.'
                : overlay === 'leave'
                  ? 'Unsaved changes will be lost.'
                  : 'Reopen your editable shots, titles and sound in Marketing Studio.'}
          </p>
          {demo > 0 && (
            <p className="rs-notice">This project still has sample footage. Replace it before sharing.</p>
          )}
          <div className="rs-row">
            <button className="rs-primary" onClick={() => void save('save')}>
              <Save /> Save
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
