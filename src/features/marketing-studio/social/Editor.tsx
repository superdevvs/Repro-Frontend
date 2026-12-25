import { ensureFamily } from '../layers';
import { inkText, type Brand } from '../printModel';
import { brandContactLayer } from './brandPlacement';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  MobileActions,
  MobileTools,
  QuickTools,
  EditorHeader,
  SceneList,
  ZoomTools,
  Playback,
  Timeline,
  Thumb,
} from './EditorBars';
import { styleAccent } from '../studioProject';
import { useLayers } from '../useLayers';
import { useStudioMedia, type StudioMediaItem } from '../media';
import { accept, seconds, observeCanvas, clipDuration, withPages, replaceMedia } from './sceneTools';
import { samplePhoto } from './templateArt';
import { fillSampleScenes, sampleDraftTitle } from './listingTemplate';
import { LayerHandles, LayerPanel, ReorderGrip } from '../LayerEditor';
import { RobbiePanel } from '../RobbiePanel';
import { Sparkles, Shapes, Timer, Maximize2, Expand, CheckCircle2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import {
  Brush,
  Check,
  ChevronLeft,
  Crop,
  ImageOff,
  Images,
  Layers,
  LayoutTemplate,
  LoaderCircle,
  Plus,
  SlidersHorizontal,
  Smartphone,
  Type,
  Upload,
  X,
} from 'lucide-react';
import {
  clamp,
  createScene,
  verticalSafeArea,
  isVertical,
  moveScene,
  newId,
  type EditorProps,
  type SocialDesign,
  type SocialMedia,
  type SocialScene,
} from './editorModel';
import { EditorControls, type Panel } from './EditorControls';
import { EditorExport } from './EditorExport';
import { usePlayback } from './editorPlayback';
import './editor.css';
import './socialEditor.css';
import './mobileEditor.css';

const guideInset = [verticalSafeArea.top, verticalSafeArea.right, verticalSafeArea.bottom, verticalSafeArea.left]
  .map((inset) => inset * 100 + '%')
  .join(' ');
const brandType = { headingFont: 'Heading', bodyFont: 'Body', accentFont: 'Accent' } as const;
const typeKeys = Object.keys(brandType) as (keyof typeof brandType)[];

// Only apply a font after it loads. A change of layer or panel cancels the selection.
function BrandFonts({ brand, apply }: { brand: Brand; apply: (name: string) => void }) {
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const current = useRef<typeof apply>();
  useLayoutEffect(() => {
    current.current = apply;
    return () => {
      current.current = undefined;
    };
  }, [apply]);

  async function choose(name: string) {
    setError('');
    setPending(name);
    try {
      await ensureFamily(name);
      current.current?.(name);
    } catch (e) {
      if (current.current) setError(e instanceof Error ? e.message : 'Unable to load this font.');
    } finally {
      if (current.current) setPending('');
    }
  }

  return (
    <>
      <h3>Font for selected text</h3>
      {typeKeys.map((key) => {
        const name = brand[key];
        return name ? (
          <button key={key} className="se-outline" disabled={!!pending} onClick={() => choose(name)}>
            {brandType[key]} · {name}{pending === name && '…'}
          </button>
        ) : null;
      })}
      {error && <p role="alert">{error}</p>}
    </>
  );
}

const tools = [
  ['Templates', LayoutTemplate],
  ['Photos', Images],
  ['Text', Type],
  ['Elements', Shapes],
  ['Robbie', Sparkles],
  ['Crop', Crop],
  ['Brand', Brush],
  ['Design', SlidersHorizontal],
  ['Pages', Layers],
] as const;
export function Editor({
  design: d,
  scope,
  media = [],
  title,
  onTitleChange,
  onChange,
  onBack,
  onUpload,
  onImportMedia,
  isSessionCurrent = () => true,
  onSave,
  generate,
  onReview,
  onVideoDownload,
  saving,
  savedVersion,
  unavailable,
  status,
  loadMore,
  loadingMore,
  remaining,
}: EditorProps) {
  const mobile = useIsMobile();
  const { openMedia, selection } = useStudioMedia();
  const [current, select] = useState(0);
  const index = Math.min(current, d.scenes.length - 1);
  const s = d.scenes[index];
  const missing = !!s.media && !s.media.url;
  const blocked = unavailable || d.scenes.some((scene) => scene.media && !scene.media.url);
  const stageRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => observeCanvas(stageRef.current, d.width, d.height), [d.width, d.height]);
  const latest = useRef(d);
  const latestTitle = useRef(title);
  useLayoutEffect(() => {
    latest.current = d;
    latestTitle.current = title;
    if (blocked) download(false);
  }, [d, blocked, title]);
  const vertical = isVertical(d.format);
  const noun = vertical ? 'scene' : 'page';
  const startRobbie = !!generate && new URLSearchParams(location.search).has('robbie');
  const [panel, setPanel] = useState<Panel>(startRobbie ? 'Robbie' : 'Design');
  const [sheet, show] = useState(startRobbie);
  const toolsForScene = useLayers(s.layers, (layers, gesture) =>
    commit(
      {
        ...d,
        scenes: d.scenes.map((scene, i) => (i === index ? { ...scene, layers } : scene)),
      },
      index,
      gesture && s.id + ':' + gesture,
    ),
  );
  const activeLayer = toolsForScene.item;
  const primaryText = s.layers
    ?.filter((item) => item.kind === 'text' && !item.hidden && !item.locked)
    .sort((a, b) => (b.size || 0) - (a.size || 0))[0];
  const [brand, setBrand] = useState<Brand>();
  const contacts = brand
    ? [...new Set([brand.agent, brand.firm, brand.phone, brand.website].filter(Boolean))]
    : [];
  const hasFonts = brand && typeKeys.some((key) => brand[key]);
  useEffect(() => {
    if (panel !== 'Brand' || !scope) return;
    let live = true;
    void import('../printStore')
      .then(({ loadLibrary }) => loadLibrary(scope))
      .then(({ brand }) => {
        if (live) setBrand(brand);
      })
      .catch(() => {
        if (live) setBrand(undefined);
      });
    return () => {
      live = false;
    };
  }, [panel, scope]);
  const selectLayer = toolsForScene.select;
  const activePage = useRef('');
  const sheetBody = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (mobile && activePage.current !== s.id) {
      selectLayer(primaryText?.id ?? '');
      activePage.current = s.id;
    }
  }, [mobile, s.id, primaryText?.id, selectLayer]);
  useLayoutEffect(() => {
    if (mobile && sheetBody.current) sheetBody.current.scrollTop = 0;
  }, [mobile, panel, sheet]);
  const pending = !!d.pendingEdits?.length;
  const [safe, setSafe] = useState(true);
  const [zoom, scale] = useState(1);
  const [exporting, download] = useState(false);
  const [notice, notify] = useState('');
  const [uploaded, cache] = useState<SocialMedia[]>([]);
  const [uploading, busy] = useState(false);
  const [append, setAppend] = useState(false);
  const [library, toggleLibrary] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const history = useRef<{
    past: SocialDesign[];
    future: SocialDesign[];
    last?: string;
    stamp?: number;
  }>({
    past: [],
    future: [],
  });
  const drag = useRef<{ x: number; y: number; left: number; top: number }>();
  const mounted = useRef(true);
  const player = usePlayback(d, index, select);
  const allMedia = Array.from(
    new Map(
      [...uploaded, ...media, ...d.scenes.flatMap((scene) => (scene.media ? [scene.media] : []))].map(
        (item) => [item.id, item],
      ),
    ).values(),
  ).filter((item) => item.url);
  const disabled = uploading || saving;
  const previous = useRef({ version: savedVersion, design: d });
  useLayoutEffect(() => {
    if (previous.current.version !== savedVersion) {
      // A receipt retires only the suggestions included in that save. Redo
      // cannot re-apply a suggestion rejected on the previous revision.
      const paid = new Set(previous.current.design.pendingEdits);
      const retain = (list: SocialDesign[]) =>
        list
          .filter((doc) => doc.pendingEdits?.every((id) => paid.has(id)) ?? true)
          .map((doc) => (doc.pendingEdits ? { ...doc, pendingEdits: undefined } : doc));
      const h = history.current;
      history.current = { past: retain(h.past), future: retain(h.future) };
    }
    previous.current = { version: savedVersion, design: d };
  }, [d, savedVersion]);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function open(p: Panel, insert = false) {
    player.pause();
    if (p !== 'Elements') toolsForScene.draw(false);
    if (p === 'Layers' && !activeLayer) toolsForScene.select(toolsForScene.layers.at(-1)?.id ?? '');
    if (p === 'Photos') {
      setAppend(insert);
      toggleLibrary(true);
    }
    setPanel(p);
    show(true);
  }
  function close() {
    show(false);
    setPanel('Design');
    setAppend(false);
  }
  function commit(next: SocialDesign, at = index, group?: string) {
    if (disabled || next === d) return;
    const h = history.current;
    const now = Date.now();
    if (!group || group !== h.last || now - (h.stamp ?? 0) > 750) {
      h.past = [...h.past.slice(-49), latest.current];
    }
    h.last = group;
    h.stamp = now;
    h.future = [];
    player.go(at);
    onChange(next);
    notify('');
  }
  function undo(redo = false) {
    if (disabled) return;
    const h = history.current;
    const next = (redo ? h.future : h.past).pop();
    if (!next) return;
    (redo ? h.past : h.future).push(d);
    h.last = undefined;
    player.go(Math.min(index, next.scenes.length - 1));
    onChange(next);
  }
  function change(patch: Partial<SocialDesign>) {
    commit({ ...d, ...patch }, index, Object.keys(patch).join(','));
  }
  function edit(patch: Partial<SocialScene>) {
    commit(
      {
        ...d,
        scenes: d.scenes.map((scene, i) => (i === index ? { ...s, ...patch } : scene)),
      },
      index,
      index + ':' + Object.keys(patch).join(','),
    );
  }
  function add(copy = false) {
    if (d.scenes.length >= 20) return;
    const scenes = [...d.scenes];
    scenes.splice(
      index + 1,
      0,
      copy ? { ...s, id: newId() } : createScene(undefined, { eyebrow: s.eyebrow }),
    );
    commit(withPages(d, scenes), index + 1);
    close();
  }
  function remove() {
    if (d.scenes.length < 2) return;
    commit(
      withPages(
        d,
        d.scenes.filter((_, i) => i !== index),
      ),
      Math.min(index, d.scenes.length - 2),
    );
    close();
  }
  function move(from: number, to: number) {
    commit(moveScene(d, from, to), to);
  }
  function insertMedia(items: SocialMedia[], insert: boolean, targetId = s.id, property?: StudioMediaItem) {
    // Resolve the drop target again after upload. Selection and order can change while a file is in flight.
    const currentDesign = latest.current;
    const source = property ?? selection.find((p) => p.listingId && items.some((item) => item.id === p.id));
    const scenes = [...fillSampleScenes(currentDesign.scenes, source, latestTitle.current)];
    const target = scenes.findIndex((scene) => scene.id === targetId);
    if (target < 0) return notify('The original page was removed. Choose the uploaded file from Photos.');
    const scene = scenes[target];
    const replace = !insert || !(scene.media || scene.art?.sample);
    const at = replace ? target : target + 1;
    if (scenes.length + items.length - Number(replace) > 20)
      return notify('A design can have up to 20 pages or scenes.');
    const added = items.map((item, i) =>
      replace && i === 0 ? replaceMedia(scene, item) : createScene(item, { eyebrow: scene.eyebrow }),
    );
    scenes.splice(at, Number(replace), ...added);
    const next = withPages(currentDesign, scenes);
    if (!isVertical(currentDesign.format) && items.some((m) => m.kind === 'video')) {
      Object.assign(next, {
        format: 'reel',
        width: 1080,
        height: 1920,
        template: 'classic',
      });
    }
    const name = sampleDraftTitle(latestTitle.current, currentDesign.scenes, source);
    if (name !== latestTitle.current) onTitleChange?.(name);
    commit(next, at);
    close();
  }

  async function upload(files: File[], insert: boolean, targetId = s.id) {
    if (!files.length || disabled) return;
    const target = d.scenes.find((scene) => scene.id === targetId);
    if (!target) return;
    if (files.some((f) => !accept.split(',').includes(f.type) || f.size > 150 * 1024 * 1024)) {
      return notify('Use JPEG, PNG, WebP, MP4, WebM or MOV files up to 150 MB each.');
    }
    if (files.length + d.scenes.length - Number(!insert || !(target.media || target.art?.sample)) > 20) {
      return notify('Select fewer files. A design can have up to 20 pages or scenes.');
    }
    player.pause();
    notify('');
    busy(true);
    const list: SocialMedia[] = [];
    let failure = '';
    try {
      for (const file of files) {
        const duration = file.type.startsWith('video/') ? await clipDuration(file) : undefined;
        if (!mounted.current || !isSessionCurrent()) return;
        const asset = await onUpload(file);
        if (!mounted.current || !isSessionCurrent()) return;
        list.push(duration ? { ...asset, duration } : asset);
      }
    } catch (e) {
      failure = e instanceof Error ? e.message : 'Could not upload this file.';
    } finally {
      if (mounted.current && isSessionCurrent()) {
        busy(false);
        if (list.length) {
          cache((old) => [...list, ...old]);
          insertMedia(list, insert, targetId);
        }
        if (failure) notify((list.length ? list.length + ' files added. ' : '') + failure);
      }
    }
  }
  async function addFromLibrary(items: StudioMediaItem[], insert: boolean, targetId = s.id) {
    if (!onImportMedia || !items.length || disabled || !mounted.current || !isSessionCurrent()) return;
    busy(true);
    notify('');
    player.pause();
    try {
      const loaded = await onImportMedia(items);
      if (mounted.current && isSessionCurrent())
        insertMedia(loaded, insert, targetId, items.find((item) => !!item.listingId));
    } catch (e) {
      if (mounted.current && isSessionCurrent())
        notify(e instanceof Error ? e.message : 'These photos could not be opened.');
    } finally {
      if (mounted.current && isSessionCurrent()) busy(false);
    }
  }
  function drop(e: DragEvent, to: number) {
    e.preventDefault();
    if (disabled || !d.scenes[to]) return;
    const targetId = d.scenes[to].id;
    const from = e.dataTransfer.getData('application/x-studio-scene');
    if (from) return move(Number(from), to);
    const id = e.dataTransfer.getData('application/x-studio-asset');
    const picked = selection.find((a) => a.id === id);
    const item = allMedia.find((m) => m.id === id);
    if (item) insertMedia([item], false, targetId);
    else if (picked) void addFromLibrary([picked], false, targetId);
    else if (e.dataTransfer.files.length) void upload(Array.from(e.dataTransfer.files), false, targetId);
  }
  function dragPhoto(e: PointerEvent<HTMLCanvasElement>) {
    if ((!s.media && !s.art?.sample) || player.playing) return;
    const origin = drag.current;
    if (!origin) return;
    edit({
      x: clamp(origin.left - (e.clientX - origin.x) / e.currentTarget.clientWidth, 0, 1),
      y: clamp(origin.top - (e.clientY - origin.y) / e.currentTarget.clientHeight, 0, 1),
    });
  }
  const pages = d.scenes.map((scene, i) => (
    <button
      key={scene.id}
      draggable
      aria-label={'Select ' + noun + ' ' + (i + 1)}
      aria-pressed={index === i}
      onClick={() => player.go(i)}
      onDragStart={(e) => e.dataTransfer.setData('application/x-studio-scene', String(i))}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => drop(e, i)}
      className="se-page"
      style={{ background: scene.background ?? '#0a393c' }}
    >
      <Thumb media={scene.media ?? samplePhoto(scene.art?.sample)} />
      <span>{i + 1}</span>
    </button>
  ));
  const assets = (
    <div className="se-group">
      <div className="se-pair">
        <button className="se-outline" aria-pressed={!append} onClick={() => setAppend(false)}>
          Replace
        </button>
        <button className="se-outline" aria-pressed={append} onClick={() => setAppend(true)}>
          Insert
        </button>
      </div>
      {onImportMedia && (
        <>
          <button
            className="se-blue"
            disabled={disabled}
            onClick={() =>
              openMedia({
                max: Math.max(1, 20 - d.scenes.length + Number(!append || !(s.media || s.art?.sample))),
                onApply: (items) => void addFromLibrary(items, append),
              })
            }
          >
            <Images />
            Choose photos
          </button>
          {selection.length > 0 && (
            <div className="se-photos">
              {selection
                .filter((p) => !allMedia.some((m) => m.id === p.id))
                .map((item) => (
                  <button
                    key={item.id}
                    draggable
                    aria-label={'Add ' + item.name}
                    onDragStart={(e) => e.dataTransfer.setData('application/x-studio-asset', item.id)}
                    onClick={() => void addFromLibrary([item], append)}
                  >
                    <img src={item.thumbnail || item.url} draggable={false} alt="" />
                  </button>
                ))}
            </div>
          )}
        </>
      )}
      <button className={onImportMedia ? 'se-outline' : 'se-blue'} onClick={() => input.current.click()}>
        <Upload />
        Upload media
      </button>
      <div className="se-between">
        <h3>Photos and clips</h3>
        <small>{allMedia.length}</small>
      </div>
      <div className="se-photos">
        {allMedia.map((item) => (
          <button
            key={item.id}
            aria-pressed={item.id === s.media?.id}
            title={item.name}
            aria-label={'Use ' + item.name}
            draggable
            onDragStart={(e) => e.dataTransfer.setData('application/x-studio-asset', item.id)}
            onClick={() => insertMedia([item], append)}
          >
            <Thumb media={item} />
            {item.id === s.media?.id && <Check />}
          </button>
        ))}
      </div>
      {!!remaining && loadMore && (
        <button className="se-outline" disabled={loadingMore} onClick={loadMore}>
          {loadingMore ? 'Loading…' : 'Load more listing media (' + remaining + ')'}
        </button>
      )}
      <p>
        {append
          ? 'Choose a file to insert after this ' + noun + '.'
          : 'Choose a file or drop it on the canvas to replace this media.'}{' '}
        Videos use the vertical editor.
      </p>
    </div>
  );
  function startDownload() {
    player.pause();
    if (pending) {
      notify('Save your Robbie edits before downloading.');
      return;
    }
    download(true);
  }

  const rail = (
    <nav className="se-rail" aria-label="Editor tools">
      {tools
        .filter(([name]) => name !== 'Robbie' || !!generate)
        .map(([name, Icon]) => (
          <button
            key={name}
            aria-pressed={name === (panel === 'Design' && library ? 'Photos' : panel)}
            onClick={() => open(name)}
          >
            <Icon />
            {name}
          </button>
        ))}
    </nav>
  );
  return (
    <section
      className={'se-editor' + (vertical ? ' se-vertical' : '')}
      aria-label="Social Media Studio editor"
    >
      <input
        hidden
        ref={input}
        type="file"
        multiple
        accept={accept}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          void upload(files, append);
        }}
      />
      <fieldset disabled={disabled} className="se-shell">
        <EditorHeader
          {...{
            d,
            mobile,
            onBack,
            onTitleChange,
            title,
            vertical,
            player,
            status,
            undo,
            sheet,
            panel,
            close,
            open,
            blocked,
            onReview,
            startDownload,
            onSave,
            saving,
            pending,
          }}
          canUndo={!!history.current.past.length}
          canRedo={!!history.current.future.length}
        />
        <div className="se-workspace">
          {mobile ? null : vertical ? (
            <SceneList
              {...{ d, index, add, open, drop, player, close }}
              upload={() => {
                setAppend(true);
                input.current.click();
              }}
            />
          ) : (
            <>
              {rail}
              {library && (
                <aside className="se-library">
                  <div className="se-between">
                    <h2>Photos</h2>
                    <button aria-label="Hide photos" onClick={() => toggleLibrary(false)}>
                      <X />
                    </button>
                  </div>
                  {assets}
                </aside>
              )}
            </>
          )}
          <main className="se-main">
            <div className="se-stage">
              {mobile ? (
                !sheet && (
                  <div className="se-mobile-row">
                    <button onClick={() => open('Design')}>
                      {vertical ? <Timer /> : <Expand />}
                      {vertical ? seconds(s.duration) + 's · Timing' : d.width + ' × ' + d.height}
                    </button>
                    <button onClick={() => open('Layers')}>
                      <Layers />
                      Layers
                    </button>
                  </div>
                )
              ) : vertical ? (
                <div className="se-vertical-label">
                  <Smartphone />
                  9:16 · Vertical
                </div>
              ) : (
                <ZoomTools {...{ open, zoom, scale }} />
              )}
              <div
                className="se-fit"
                ref={stageRef}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => drop(e, index)}
              >
                {missing && (
                  <div className="se-busy se-missing" role="alert">
                    <ImageOff />
                    Media unavailable
                    <button className="se-blue" onClick={() => open('Photos')}>
                      Replace media
                    </button>
                  </div>
                )}
                {!missing && player.loading && (
                  <div className="se-busy" role="status">
                    <LoaderCircle className="se-spinner" />
                    Preparing preview…
                  </div>
                )}
                <div
                  className="se-art"
                  style={{
                    aspectRatio: d.width + '/' + d.height,
                    width: 'var(--art-width, 100%)',
                    transform: 'scale(' + (vertical ? 1 : zoom) + ')',
                  }}
                >
                  <canvas
                    style={{ visibility: missing ? 'hidden' : 'visible' }}
                    width={d.width}
                    height={d.height}
                    ref={player.canvas}
                    aria-label="Design preview"
                    onPointerDown={(e) => {
                      if (mobile) toolsForScene.select('');
                      e.currentTarget.setPointerCapture(e.pointerId);
                      drag.current = {
                        x: e.clientX,
                        y: e.clientY,
                        left: s.x ?? 0.5,
                        top: s.y ?? 0.5,
                      };
                    }}
                    onPointerMove={dragPhoto}
                    onLostPointerCapture={() => {
                      drag.current = undefined;
                    }}
                    onDoubleClick={() => open('Text')}
                  />
                  {!missing && !player.playing && (
                    <LayerHandles
                      tools={toolsForScene}
                      activate={() => (mobile ? player.pause() : open('Elements'))}
                    />
                  )}
                  {vertical && safe && !missing && (
                    <div className="se-guides" style={{ inset: guideInset }}>
                      <span>Safe area</span>
                    </div>
                  )}
                </div>
              </div>
              {vertical && (!mobile || !sheet) && <Playback {...{ d, index, player, blocked }} />}
            </div>
            {mobile && (sheet || (!vertical && d.scenes.length === 1)) ? null : vertical ? (
              <Timeline {...{ d, index, open, player, pages, add }} />
            ) : (
              <div className="se-pager">
                <div className="se-strip">
                  {pages}
                  <button
                    className="se-outline se-icon"
                    aria-label="Add page"
                    disabled={d.scenes.length >= 20}
                    onClick={() => add()}
                  >
                    <Plus />
                  </button>
                </div>
                <small>
                  Page {index + 1} of {d.scenes.length}
                </small>
              </div>
            )}
          </main>
          {mobile && !sheet && (
            <>
              <div className="se-mobile-row se-mobile-status">
                <button
                  className="se-save-state"
                  onClick={() => (pending ? open('More') : onSave())}
                  aria-label="Save"
                >
                  {!status || status.startsWith('Saved') ? <CheckCircle2 /> : null}
                  <span role="status">{status || 'Draft saved'}</span>
                </button>
                {d.scenes.length > 1 || vertical ? (
                  <button onClick={() => open('Pages')}>
                    <Layers />
                    {index + 1} / {d.scenes.length} · Arrange
                  </button>
                ) : (
                  <button onClick={() => scale(zoom === 1 ? 1.5 : 1)}>
                    <Maximize2 />
                    {zoom === 1 ? 'Zoom' : 'Fit'}
                  </button>
                )}
              </div>
              {!vertical && d.scenes.length === 1 && <QuickTools {...{ open, toolsForScene, d }} />}
              <MobileTools {...{ open, vertical }} />
            </>
          )}
          <aside ref={sheetBody} className={'se-inspector' + (sheet ? ' se-sheet' : '')}>
            <div className="se-between">
              <h2>
                {mobile
                  ? panel === 'Design'
                    ? vertical
                      ? 'Timing and motion'
                      : 'Resize and design'
                    : panel === 'Pages' && vertical
                      ? 'Scenes'
                      : panel
                  : panel === 'Design' || (panel === 'Photos' && !vertical)
                    ? vertical
                      ? 'Scene ' + (index + 1)
                      : 'Design'
                    : panel === 'Pages' && vertical
                      ? 'Scenes'
                      : panel}
              </h2>
              {sheet && (
                <button aria-label="Close controls" onClick={close}>
                  {mobile ? (
                    <>
                      <Check />
                      Done
                    </>
                  ) : (
                    <X />
                  )}
                </button>
              )}
            </div>
            {mobile && panel === 'Pages' && d.scenes.length > 1 && (
              <div className="se-sort">
                {d.scenes.map((scene, i) => (
                  <div
                    key={scene.id}
                    data-sort-index={i}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('application/x-studio-scene', String(i))}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => drop(e, i)}
                  >
                    <ReorderGrip from={i} onMove={move} />
                    <button aria-pressed={index === i} onClick={() => player.go(i)}>
                      <Thumb media={scene.media ?? samplePhoto(scene.art?.sample)} />
                      <span>
                        {i + 1}.{' '}
                        {scene.headline ||
                          scene.layers?.filter((l) => l.kind === 'text')[1]?.text ||
                          scene.media?.name ||
                          noun}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            )}
            {vertical && panel === 'Design' && (
              <div className="se-between">
                <button className="se-outline" onClick={() => open('Elements')}>
                  <Shapes /> Elements
                </button>
                {generate && (
                  <button className="se-blue" onClick={() => open('Robbie')}>
                    <Sparkles /> Robbie
                  </button>
                )}
              </div>
            )}
            {panel === 'More' ? (
              <MobileActions
                {...{ vertical, open, close, onSave, saving, blocked, pending, startDownload, generate }}
              />
            ) : panel === 'Layers' ? (
              <LayerPanel tools={toolsForScene} stackOnly onEdit={() => open('Elements')} />
            ) : panel === 'Elements' ? (
              <LayerPanel tools={toolsForScene} />
            ) : panel === 'Robbie' && generate ? (
              <RobbiePanel
                key={savedVersion}
                pending={pending}
                generate={generate}
                initial={
                  vertical
                    ? 'Write a short hook and captions for these clips. Keep their order and use only supplied facts.'
                    : 'Create an editorial property post with a clear opening and one invitation to tour.'
                }
                context={{
                  format: d.format,
                  title,
                  copy: d.scenes.map((a) => [a.headline, a.subtitle].join(' ').slice(0, 160)),
                  assets: allMedia.slice(0, 60).map((m) => m.name.slice(0, 80)),
                }}
                apply={(result, style) => {
                  const { plan, edit_id } = result;
                  // Keep any existing pages beyond the proposal, including hand-edited layers.
                  const count = vertical
                    ? d.scenes.length
                    : d.format === 'image'
                      ? 1
                      : Math.max(d.scenes.length, plan.pages.length);
                  const pages = Array.from({ length: count }, (_, i) => plan.pages[i]);
                  const scenes = pages.map((p, i) => {
                    const source = d.scenes[i] || createScene();
                    if (!p) return source;
                    const choice = allMedia[p.assetIndex];
                    const replace = !vertical && choice?.kind === 'image' && source.media?.id !== choice.id;
                    return {
                      ...(replace ? replaceMedia(source, choice) : source),
                      headline: p.title.slice(0, 100),
                      subtitle: p.caption.slice(0, 120),
                      caption: vertical ? p.body.slice(0, 90) : '',
                      background: styleAccent(result, style),
                      font: (['serif', 'sans', 'italic'] as const)[style],
                      template: (['editorial', 'classic', 'minimal'] as const)[style],
                      color: '#ffffff',
                      shade: 0.45,
                    };
                  });
                  commit(
                    {
                      ...withPages(d, scenes),
                      postCaption: plan.pages
                        .map((p) => p.body)
                        .join('\n\n')
                        .slice(0, 2200),
                      pendingEdits: [...(d.pendingEdits || []), edit_id],
                    },
                    0,
                  );
                  close();
                }}
              />
            ) : panel === 'Photos' && (vertical || mobile) ? (
              assets
            ) : (
              <div className={panel === 'Photos' ? 'se-photo-design' : undefined}>
                {panel === 'Brand' && brand && (brand.ink || contacts.length > 0 || hasFonts) && (
                  <div className="se-group se-brand-kit">
                    <h3>Brand kit</h3>
                    {brand.ink && (
                      <>
                        <button className="se-blue" onClick={() => edit({ background: brand.ink })}>
                          <span style={{ width: 18, height: 18, borderRadius: 5, background: brand.ink }} />{' '}
                          Use brand background
                        </button>
                        {activeLayer && !activeLayer.locked && (
                          <button
                            className="se-outline"
                            onClick={() =>
                              toolsForScene.edit(
                                activeLayer.id,
                                activeLayer.kind === 'badge'
                                  ? { fill: brand.ink, color: inkText(brand.ink) }
                                  : { color: brand.ink },
                              )
                            }
                          >
                            Use brand color on selected layer
                          </button>
                        )}
                      </>
                    )}
                    {hasFonts && (
                      activeLayer && !activeLayer.locked && ['text', 'badge'].includes(activeLayer.kind) ? (
                        <BrandFonts
                          key={s.id + ':' + activeLayer.id}
                          brand={brand}
                          apply={(font) => toolsForScene.edit(activeLayer.id, { font })}
                        />
                      ) : (
                        <p>Select an unlocked text layer to use your brand fonts.</p>
                      )
                    )}
                    {contacts.length > 0 && <h3>Add contact details</h3>}
                    {contacts.map((text) => (
                      <button
                        key={text}
                        className="se-outline"
                        disabled={toolsForScene.layers.length >= 60}
                        onClick={() => {
                          const contact = brandContactLayer(d, s, text, brand.ink);
                          if (contact) toolsForScene.add(contact);
                          else notify('Move some text to make room for this contact.');
                          close();
                        }}
                      >
                        <Plus />
                        {text}
                      </button>
                    ))}
                    <hr />
                  </div>
                )}
                <EditorControls
                  design={d}
                  index={index}
                  panel={panel === 'Photos' ? 'Design' : panel}
                  {...{ open, change, edit, add, move, remove, safe, setSafe }}
                />
              </div>
            )}
            {panel === 'Photos' && !vertical && !mobile && <div className="se-mobile-photos">{assets}</div>}
            {panel !== 'Design' && !mobile && (
              <button className="se-outline se-return" onClick={() => open('Design')}>
                <ChevronLeft />
                Back to design
              </button>
            )}
          </aside>
        </div>
        {!mobile && (
          <div className="se-footer">
            <button className="se-outline" onClick={() => open('Design')}>
              {vertical ? 'Edit clips' : 'Edit design'}
            </button>
            <button
              className="se-primary"
              disabled={blocked}
              onClick={() => {
                player.pause();
                onReview();
              }}
            >
              Review {d.format === 'reel' ? 'video' : 'post'}
            </button>
          </div>
        )}
      </fieldset>
      {(uploading || notice || (!missing && player.error)) && (
        <div className="se-notice" role="alert">
          {uploading ? 'Uploading media…' : notice || player.error}
          {notice && (
            <button aria-label="Dismiss" onClick={() => notify('')}>
              <X />
            </button>
          )}
        </div>
      )}
      {!blocked && exporting && (
        <EditorExport
          {...{ design: d, index, title, isSessionCurrent, onVideoDownload }}
          onClose={() => download(false)}
        />
      )}
    </section>
  );
}
