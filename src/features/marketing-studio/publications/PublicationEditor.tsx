import { ShareExport } from '../ShareExport';
import { PublicationBrandKit } from './PublicationBrandKit';
import { useStudioMedia } from '../media';
import { useIsMobile } from '@/hooks/use-mobile';
import { PublicationHeader, PublicationStrip, PublicationOutlineTools } from './PublicationControls';
import { PrintMobileTools, PrintMobileView } from '../PrintMobile';
import { placePhotos } from './placePhotos';
import { PrintRange } from '../PrintRange';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Images,
  LayoutGrid,
  LayoutTemplate,
  Rows3,
  Lock,
  Monitor,
  Palette,
  Play,
  Printer,
  Sparkles,
  Type,
  Unlock,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { studio as library, root, describeError, packDesign, saveFile } from '../social/studioApi';
import { useStudioSession } from '../social/useStudioSession';
import type { StudioProject } from '../studioProject';
import { newId } from '../social/editorModel';
import {
  images,
  type Publication,
  type Section,
  bindingIssues,
  countLeaves,
  linkListing,
  moveSection,
  section,
  isPublication,
  carousel,
} from './publication';
import { publicationFonts } from './typography';
import { pagesFor, inspectPages } from './layout';
import { type OutputKind } from './exports';
import { usePublication } from './usePublication';
import { usePreviews } from './photos';
import Artboard from './Artboard';
import { ListingPicker, Photos, Robbie } from './Inspector';
import Presenter from './Presenter';
import MotionTrack from './MotionTrack';
import RecoveryComparison from './RecoveryComparison';
import { BindingSettings } from './BindingSettings';
import { usePublicationShortcuts } from './usePublicationShortcuts';
import { collections, treatments } from './collections';
import { PublicationNav } from './PublicationNav';
import { panels, type Panel } from './publicationPanels';
import './publication.css';

type Props = {
  onExit: () => void;
  project?: StudioProject;
  format: Publication['edition'];
  animated?: boolean;
};
function TimedExport({
  doc,
  save,
  children,
}: {
  doc: Publication;
  save?: () => void;
  children: React.ReactNode;
}) {
  const audio = doc.motion && doc.sections.some((s) => !!s.clipId && s.clipMode !== 'silent');
  const tooLong = doc.sections.reduce((total, s) => total + s.seconds, 0) > 180;
  const [supported, setSupported] = useState<boolean>();
  useEffect(() => {
    if (tooLong) return;
    let active = true;
    setSupported(undefined);
    void import('../social/reelEncode')
      .then(({ canExportReel }) => canExportReel(audio, undefined, { width: 1920, height: 1080 }))
      .then((ok) => {
        if (active) setSupported(ok);
      })
      .catch(() => {
        if (active) setSupported(false);
      });
    return () => {
      active = false;
    };
  }, [audio, tooLong]);
  if (tooLong) return <p role="status">Shorten this deck to three minutes or less to export MP4.</p>;
  if (supported === undefined) return <p role="status">Checking MP4 support…</p>;
  if (supported) return <>{children}</>;
  return (
    <div className="pub-tip" role="status">
      This browser can’t export MP4. Save a draft and open it in a browser with MP4 support, or download the
      editable PowerPoint here.
      {save && <button onClick={save}>Save draft</button>}
    </div>
  );
}

export default function PublicationEditor(props: Props) {
  const { user } = useAuth();
  const [params] = useSearchParams();
  if (props.project && !isPublication(props.project.document)) {
    return (
      <section role="alert">
        This edition cannot be opened safely.{' '}
        <button onClick={props.onExit}>Return to Marketing Studio</button>
      </section>
    );
  }
  return (
    <Workspace
      key={[
        user.id,
        props.format,
        props.project?.project_id,
        params.get('listing'),
        params.get('design'),
        props.animated,
      ].join(':')}
      {...props}
      scope={String(user.id)}
      name={user.name || ''}
    />
  );
}

function Workspace({
  scope,
  name,
  project,
  format,
  animated,
  onExit,
}: Props & { scope: string; name: string }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { selection, openMedia, restoring, recovery, clearMedia } = useStudioMedia();
  const { expired, check } = useStudioSession(scope);
  const controller = usePublication(
    scope,
    project,
    format,
    !!animated,
    name,
    params.get('listing') || '',
    params.get('design') || '',
  );
  const {
    doc: d,
    studio,
    change,
    dirty,
    save,
    undo,
    redo,
    canUndo,
    canRedo,
    restored,
    hasRecovery,
  } = controller;
  // Freeze the selection only after restoration. Later picker changes must never restart
  // template setup and replace a saved project, a recovered draft or edits in progress.
  const [templateSelection, setTemplateSelection] = useState<typeof selection | null>(() =>
    !project && !hasRecovery && params.has('design') ? null : [],
  );
  useEffect(() => {
    if (!templateSelection && !restoring && !recovery) setTemplateSelection(selection);
  }, [templateSelection, restoring, recovery, selection]);
  const listingId = project || hasRecovery ? null : params.get('listing');
  const [panel, setPanel] = useState<Panel>(params.get('robbie') === '1' ? 'robbie' : 'main');
  const [position, select] = useState(0);
  const [slot, pick] = useState(0);
  const [start, setStart] = useState(0);
  const [mobile, show] = useState(!!params.get('robbie'));
  const phone = useIsMobile();
  const [full, setFull] = useState(false);
  const [zoom, scale] = useState(1);
  const [progress, percent] = useState<number>();
  const [exported, setExported] = useState<{ doc: Publication; kind: OutputKind; file: File }>();
  // A file belongs only to the revision it was made from, and may be a large video.
  useEffect(() => {
    setExported(undefined);
  }, [d]);
  const [working, block] = useState(!!listingId);
  const [playing, present] = useState(false);
  const [error, fail] = useState('');
  const [preview, compare] = useState<{ doc: Publication | null; index: number }>();
  const [choice, choose] = useState<number[]>([]);
  const [socialId, ready] = useState('');
  const [loaded, fonts] = useState(false);
  const cancel = useRef<AbortController>();
  const inspectorRef = useRef<HTMLDivElement>();
  const reviewing = !!preview;
  useEffect(() => {
    if (inspectorRef.current) inspectorRef.current.scrollTop = 0;
  }, [reviewing]);
  const current = Math.min(position, d.sections.length - 1);
  const s = d.sections[current];
  const viewed = preview?.doc || d;
  const active = Math.min(preview?.index ?? current, viewed.sections.length - 1);
  const spreads = useMemo(() => (loaded ? pagesFor(viewed) : null), [viewed, loaded]) ?? pagesFor(viewed);
  const book = d.edition === 'book';
  const proof = panel === 'proof' && (!phone || mobile);
  const busy = !templateSelection || working || studio.busy || progress !== undefined;
  const { sources, retry } = usePreviews(
    viewed,
    panel === 'photos'
      ? images(d)
          .slice(start, start + 9)
          .map((a) => a.id)
      : [],
    check,
  );
  const issues = inspectPages(viewed, spreads, sources, book);
  const blocked = issues.some((v) => v.blocking);
  const bookWarnings = bindingIssues(d);
  const state = busy
    ? studio.busy
      ? 'Working…'
      : progress !== undefined
        ? 'Exporting ' + progress + '%'
        : 'Loading…'
    : dirty
      ? 'Unsaved changes'
      : project
        ? 'Saved'
        : 'Draft';
  const label = book
    ? current === 0
      ? 'Front cover'
      : current === d.sections.length - 1
        ? 'Back cover'
        : 'Inside spread'
    : 'Presentation';
  const locked = s.locked && ['text', 'notes', 'photos', 'motion'].includes(panel);
  const initial = useRef(d);
  const placed = useRef(false);
  const applyInitial = useRef(change);
  useEffect(() => {
    if (!templateSelection) return;
    if (!listingId) {
      if (!placed.current && templateSelection.length) {
        placed.current = true;
        try {
          check();
          applyInitial.current(placePhotos(initial.current, templateSelection));
        } catch (error) {
          fail(error instanceof Error ? error.message : 'Choose photos for this design.');
        }
      }
      return;
    }
    let disposed = false;
    async function init() {
      try {
        check();
        const listing = await library.listing(listingId!);
        if (disposed) return;
        check();
        const doc = linkListing(initial.current, listing);
        const picks = templateSelection.filter((m) => !m.listingId || m.listingId === listing.id);
        applyInitial.current(
          picks.length
            ? placePhotos({ ...doc, sections: doc.sections.map((s) => ({ ...s, photos: [] })) }, picks)
            : doc,
        );
      } catch (e) {
        if (!disposed) fail(describeError(e));
      } finally {
        if (!disposed) block(false);
      }
    }
    void init();
    return () => {
      disposed = true;
    };
  }, [listingId, check, templateSelection]);
  useEffect(() => {
    if (document.fonts)
      void Promise.all(publicationFonts.map((font) => document.fonts.load(font)))
        .then(() => fonts(true))
        .catch(() => fail('Document fonts did not load. Reload before exporting.'));
    return () => cancel.current?.abort();
  }, []);
  usePublicationShortcuts({
    suspended: expired || playing || !!controller.conflict,
    busy,
    reviewing,
    save,
    undo,
    redo,
  });
  function open(p: Panel) {
    setFull(false);
    if (panel === 'robbie' && p === panel) {
      show(true);
      return;
    }
    setPanel(p);
    show(true);
    fail('');
    compare(undefined);
    if (p === 'social') {
      choose(
        d.sections
          .map((v, i) => (v.photos[0] ? i : -1))
          .filter((i) => i !== -1)
          .slice(0, 10),
      );
      ready('');
    }
    if (p === 'photos') setStart(0);
  }
  function go(n: number) {
    select(n);
    pick(0);
    fail('');
  }
  function leave(path?: string) {
    if (
      busy ||
      (dirty &&
        !window.confirm('Leave with unsaved changes? Save a draft first to keep them with your projects.'))
    )
      return;
    if (path) navigate(path);
    else onExit();
  }
  function patch(values: Partial<Publication>) {
    change({ ...d, ...values });
  }
  function edit(values: Partial<Section>) {
    patch({ sections: d.sections.map((item, i) => (i === current ? { ...s, ...values } : item)) });
  }
  function switchTo(edition: Publication['edition']) {
    if (d.edition !== edition) patch({ edition });
    open('main');
  }
  function relocate(from: number, to: number) {
    if (from < 0 || to < 0 || from >= d.sections.length || to >= d.sections.length) return;
    change(moveSection(d, from, to));
    go(to);
  }
  function insert(duplicate = false) {
    const list = d.sections.slice();
    list.splice(current + 1, 0, duplicate ? { ...s, id: newId(), locked: false } : section('New section'));
    patch({ sections: list });
    go(current + 1);
    open('text');
  }
  function remove() {
    if (d.sections.length <= 2 || s.locked) return;
    patch({ sections: d.sections.filter((_, i) => i !== current) });
    go(Math.min(current, d.sections.length - 2));
  }
  async function download(kind: OutputKind) {
    if (studio.pending || busy || blocked) return;
    const task = new AbortController();
    cancel.current = task;
    const detach = () => task.abort();
    const signal = check();
    signal.addEventListener('abort', detach, { once: true });
    fail('');
    setExported(undefined);
    percent(0);
    try {
      await document.fonts.ready;
      const { publish, extension } = await import('./exports');
      const blob = await publish(
        { d, signal: task.signal, progress: (n) => percent(Math.round(n * 100)) },
        kind,
      );
      task.signal.throwIfAborted();
      check();
      const filename =
        (d.title.trim() || 'Publication').replace(/[<>:"/\\|?*]/g, '-') + '-' + kind + '.' + extension(kind);
      saveFile(blob, filename);
      if (phone) setExported({ doc: d, kind, file: new File([blob], filename, { type: blob.type }) });
    } catch (e) {
      if (!task.signal.aborted) fail(describeError(e));
    } finally {
      signal.removeEventListener('abort', detach);
      cancel.current = undefined;
      percent(undefined);
    }
  }
  async function adapt() {
    fail('');
    block(true);
    try {
      const design = carousel(
        d,
        [...choice].sort((a, b) => a - b),
      );
      const { verifyListing } = await import('./exports');
      await verifyListing(d, check());
      check();
      const result = await library.create(packDesign(d.title, design, d.listing?.id || null));
      check();
      ready(result.id);
    } catch (e) {
      fail(describeError(e));
    } finally {
      block(false);
    }
  }
  if (expired) return <div role="alert">Your sign-in changed. Reopen Marketing Studio to continue.</div>;
  if (controller.conflict) return <RecoveryComparison controller={controller} onExit={onExit} />;
  const item = (Icon: LucideIcon, title: string, sub: string, go: () => void, on = false) => (
    <button className="pub-item" aria-pressed={on} onClick={go}>
      <Icon size={16} />
      <span>
        {title}
        <small>{sub}</small>
      </span>
      {on ? <Check size={15} /> : <ChevronRight size={15} />}
    </button>
  );
  const output = (kind: OutputKind, title: string) => (
    <>
      <button disabled={blocked || studio.pending} onClick={() => download(kind)}>
        <Download size={15} />
        {title}
      </button>
      {exported?.doc === d && exported.kind === kind && !blocked && !studio.pending && (
        <ShareExport file={exported.file} check={check} />
      )}
    </>
  );
  const warn = studio.pending && (
    <div className="pub-tip">
      Save your new Robbie changes to export or adapt this edition.{' '}
      <button onClick={() => save('draft')}>Save draft</button>
    </div>
  );
  const review = (
    <>
      {book &&
        bookWarnings.map((v) => (
          <button className="pub-note" key={v} onClick={() => open('binding')}>
            {v}
          </button>
        ))}
      {issues.map(({ index, reason, blocking, slot }, i) => (
        <button
          className="pub-note"
          data-block={blocking}
          key={i}
          onClick={() => {
            go(index);
            pick(slot ?? 0);
            open(/photo|ppi/i.test(reason) ? 'photos' : /header|footer/.test(reason) ? 'brand' : 'text');
          }}
        >
          {index + 1} · {reason}
        </button>
      ))}
      {Object.values(sources).includes(null) && <button onClick={retry}>Retry missing photos</button>}
    </>
  );
  const outlineTools = <PublicationOutlineTools {...{ d, current, relocate, insert, remove }} />;
  const mode = (
    <div className="pub-row pub-modes">
      <button aria-pressed={!d.motion} onClick={() => patch({ motion: false })}>
        <Monitor size={15} />
        Static
      </button>
      <button aria-pressed={d.motion} onClick={() => patch({ motion: true })}>
        <Play size={14} />
        Motion
      </button>
    </div>
  );
  const locks = (
    <button onClick={() => edit({ locked: !s.locked })}>
      {s.locked ? <Unlock size={15} /> : <Lock size={15} />}
      {s.locked ? 'Unlock section' : 'Lock section'}
    </button>
  );
  const vacant = d.sections.filter((s) => !s.locked && !s.photos.length).length;
  const main = (
    <>
      {phone && (
        <>
          <label>
            Project title
            <input maxLength={160} value={d.title} onChange={(e) => patch({ title: e.target.value })} />
          </label>
          <span role="status">{state}</span>
          <div className="pub-row">
            <button onClick={() => save('draft')}>Save draft</button>
            <button className="pub-primary" onClick={() => save('save')}>
              Save
            </button>
          </div>
          <button onClick={() => switchTo(book ? 'presentation' : 'book')}>
            {book ? 'Switch to slides' : 'Switch to property book'}
          </button>
        </>
      )}
      {!book && mode}
      {!d.assets.length && (
        <button className="pub-primary" onClick={() => open('listing')}>
          <Images size={16} />
          Choose listing
        </button>
      )}
      {vacant > 0 && (
        <button
          onClick={() =>
            openMedia({
              min: 1,
              max: vacant,
              selected: selection.slice(0, vacant),
              onApply: (items) => {
                try {
                  check();
                  change(placePhotos(d, items));
                } catch (error) {
                  fail(error instanceof Error ? error.message : 'Photos could not be placed.');
                }
              },
            })
          }
        >
          <Images size={16} />
          Fill {vacant} empty {vacant === 1 ? 'section' : 'sections'}
        </button>
      )}
      {book && item(BookOpen, 'Binding and size', d.binding + ' · ' + d.trim, () => open('binding'))}
      {item(Type, 'Heading and text', s.title || 'Add a heading', () => open('text'))}
      {item(
        Images,
        'Listing photos',
        s.photos.length ? 'Replace or change the focal point' : 'Upload photos or choose from a listing',
        () => {
          pick(0);
          open('photos');
        },
      )}
      {book
        ? item(
            LayoutGrid,
            'Inside pages',
            countLeaves(d) + ' pages · ' + (d.sections.length - 2) + ' inside spreads',
            () => open('outline'),
          )
        : d.motion
          ? item(Play, 'Slide timing', s.seconds + ' seconds · ' + (s.push ? 'Subtle push' : 'Still'), () =>
              open('motion'),
            )
          : item(FileText, 'Presenter notes', s.notes || 'Only visible to you', () => open('notes'))}
      {item(Palette, 'Colors and type', d.brand || 'Master style', () => open('brand'))}
      {item(Lock, 'Linked facts', d.listing?.address || 'Select a released listing', () => open('listing'))}
      {item(Sparkles, 'Refine with Robbie', 'Keep approved sections locked', () => open('robbie'))}
      {locks}
    </>
  );
  const timing = (
    <>
      {mode}
      <label>
        Slide length · {s.seconds} seconds
        <PrintRange min={2} max={30} value={s.seconds} onChange={(e) => edit({ seconds: +e.target.value })} />
      </label>
      <label>
        Text reveal · {s.reveal ? s.reveal + ' s' : 'Instant'}
        <PrintRange
          min={0}
          max={1.5}
          step={0.1}
          value={s.reveal}
          onChange={(e) => edit({ reveal: +e.target.value })}
        />
      </label>
      <label className="pub-check">
        <input type="checkbox" checked={s.push} onChange={(e) => edit({ push: e.target.checked })} />
        Subtle photo push
      </label>
      <MotionTrack key={s.id} {...{ d, index: current, change, check, block, fail }} />
      <button onClick={() => open('notes')}>Presenter notes</button>
      <button onClick={() => open('text')}>Edit captions</button>
      <button className="pub-primary" onClick={() => present(true)}>
        <Play size={14} />
        Preview from here
      </button>
    </>
  );
  const inspector = locked ? (
    <>
      <p>Unlock this section to edit it.</p>
      {locks}
    </>
  ) : panel === 'main' ? (
    main
  ) : panel === 'outline' ? (
    <>
      {phone ? <div className="pm-reorder">{outlineTools}</div> : outlineTools}
      <button onClick={() => open('robbie')}>
        <Sparkles size={14} />
        Propose outline
      </button>
      {phone ? (
        <div className="pm-pages">
          {spreads.map((spread, i) => (
            <button key={d.sections[i].id} onClick={() => go(i)} aria-pressed={i === current}>
              <Artboard sources={sources} spread={spread} section={d.sections[i]} />
              <span>
                {i + 1} · {d.sections[i].title}
              </span>
            </button>
          ))}
        </div>
      ) : (
        d.sections.map((item, i) => (
          <button className="pub-item" aria-pressed={current === i} key={item.id} onClick={() => go(i)}>
            <span className="pub-thumb">
              {item.photos[0] && sources[item.photos[0].assetId] ? (
                <img src={sources[item.photos[0].assetId]!.url} alt="" />
              ) : (
                i + 1
              )}
            </span>
            <span>
              {item.title}
              <small>
                Section {i + 1} · {item.layout}
              </small>
            </span>
            {item.locked ? <Lock size={15} /> : current === i ? <Check size={15} /> : null}
          </button>
        ))
      )}
      <button onClick={() => open('text')}>Edit selected section</button>
      {locks}
    </>
  ) : panel === 'text' ? (
    <>
      <label>
        Layout
        <select value={s.layout} onChange={(e) => edit({ layout: e.target.value as Section['layout'] })}>
          {['cover', 'feature', 'gallery', 'detail', 'closing'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Heading
        <textarea
          value={s.title}
          rows={2}
          maxLength={180}
          onChange={(e) => edit({ title: e.target.value })}
        />
      </label>
      <label>
        Body
        <textarea value={s.body} rows={4} maxLength={500} onChange={(e) => edit({ body: e.target.value })} />
      </label>
      <label>
        Caption
        <input value={s.caption} maxLength={150} onChange={(e) => edit({ caption: e.target.value })} />
      </label>
      {spreads[current]
        .flatMap((v) => v.errors)
        .map((v) => (
          <small key={v} role="alert">
            {v}
          </small>
        ))}
      <button onClick={() => open('photos')}>Edit photos</button>
      {locks}
    </>
  ) : panel === 'notes' ? (
    <>
      <p>Keep prompts here for rehearsal. Audience files exclude your notes.</p>
      <label>
        Private notes
        <textarea
          rows={7}
          value={s.notes}
          maxLength={1500}
          onChange={(e) => edit({ notes: e.target.value })}
        />
      </label>
    </>
  ) : panel === 'brand' ? (
    <>
      <PublicationBrandKit scope={scope} apply={patch} />
      <label>
        Brand or section line
        <input value={d.brand} maxLength={65} onChange={(e) => patch({ brand: e.target.value })} />
      </label>
      <label>
        Contact or disclosure
        <textarea
          rows={3}
          maxLength={135}
          value={d.contact}
          onChange={(e) => patch({ contact: e.target.value })}
        />
      </label>
      <label>
        Page style
        <select
          value={d.designId || d.style || 'Classic'}
          onChange={(e) => {
            const selected = collections.find((c) => c.id === e.target.value);
            patch({
              designId: selected?.id,
              style: selected?.style ?? (e.target.value as Publication['style']),
            });
          }}
        >
          <optgroup label="Collections">
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </optgroup>
          <optgroup label="Simple layouts">
            {treatments.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </optgroup>
        </select>
      </label>
      <label>
        Heading font
        <select value={d.font} onChange={(e) => patch({ font: e.target.value as Publication['font'] })}>
          <option value="serif">Marcellus</option>
          <option value="sans">Jost</option>
        </select>
      </label>
      <div className="pub-row">
        {['#113c36', '#23345a', '#292321', '#6b312a', '#302746', '#414939'].map((c) => (
          <button
            key={c}
            aria-label={'Ink ' + c}
            style={{ backgroundColor: c, color: 'white' }}
            onClick={() => patch({ ink: c })}
          >
            {d.ink === c && <Check size={14} />}
          </button>
        ))}
      </div>
      <label className="pub-check">
        <input type="checkbox" checked={d.folios} onChange={(e) => patch({ folios: e.target.checked })} />
        Book page numbers
      </label>
    </>
  ) : panel === 'motion' ? (
    timing
  ) : panel === 'listing' ? (
    <>
      <ListingPicker
        {...{ d, change, check, fail }}
        done={() => {
          setStart(0);
          go(0);
          open('main');
        }}
      />
      <button onClick={() => open('photos')}>Choose or upload photos</button>
    </>
  ) : panel === 'photos' ? (
    <Photos
      {...{
        d,
        index: current,
        change,
        check,
        fail,
        sources,
        slot: Math.min(slot, s.photos.length),
        pick,
        start,
        setStart,
        block,
      }}
      listing={() => open('listing')}
    />
  ) : panel === 'robbie' ? (
    <Robbie
      {...{ controller, d, fail, index: current }}
      compare={(doc, index) => compare(doc === undefined ? undefined : { doc, index: index ?? 0 })}
      done={(n) => {
        go(n);
        open('outline');
      }}
    />
  ) : panel === 'binding' ? (
    <BindingSettings d={d} patch={patch} bookWarnings={bookWarnings} onOutline={() => open('outline')} />
  ) : panel === 'proof' ? (
    <>
      <div className="pub-tip">
        Review copies only. Dashed lines show a 20 pt inset. Confirm bleed, stock, binding clearance and color
        requirements with your printer.
      </div>
      {item(Printer, 'Printer specifications', d.binding + ' · ' + d.trim, () => open('binding'))}
      {warn}
      {output('pdf', 'Review PDF')}
      {!bookWarnings.length && (
        <>
          {output('interior', 'Interior proof')}
          {output('wrap', 'Cover proof')}
        </>
      )}
      {review}
    </>
  ) : panel === 'social' ? (
    <>
      <p>
        Select 2–10 sections with photos. Your carousel opens as a private draft for crop and caption review.
      </p>
      {d.sections.map((item, n) => (
        <label key={item.id} className="pub-check">
          <input
            type="checkbox"
            disabled={!item.photos.length || !!socialId}
            checked={choice.includes(n)}
            onChange={(e) => choose(e.target.checked ? [...choice, n] : choice.filter((i) => i !== n))}
          />
          {item.title}
        </label>
      ))}
      {socialId ? (
        <button onClick={() => leave(root + '/designs/' + socialId)}>Open carousel</button>
      ) : (
        <button
          className="pub-primary"
          disabled={studio.pending || choice.length < 2 || choice.length > 10}
          onClick={adapt}
        >
          Create private draft
        </button>
      )}
    </>
  ) : (
    <>
      {warn}
      {book ? (
        <>
          {output('reader', 'Digital reader · HTML')}
          {output('pdf', 'Searchable PDF')}
          <button onClick={() => open('proof')}>
            <Printer size={15} />
            Print proof
          </button>
        </>
      ) : (
        <>
          {output('pdf', 'Searchable PDF')}
          {output('handout', 'Two-slide handout')}
          {output('pptx', 'Editable PowerPoint')}
          <TimedExport doc={d} save={dirty && !studio.pending ? () => save('draft') : undefined}>
            {output('mp4', 'Timed video · MP4')}
          </TimedExport>
          {d.sections.some((v) => v.caption.trim()) && output('srt', 'Slide captions · SRT')}
          <p>
            PDF and PowerPoint use static layouts. Video uses slide timing and captions. Speaker notes stay
            private.
          </p>
        </>
      )}
      <button disabled={studio.pending} onClick={() => open('social')}>
        <LayoutGrid size={15} />
        Adapt to carousel
      </button>
      {review}
    </>
  );

  if (!templateSelection) {
    return (
      <div className="pub">
        <section className="pub-recover">
          {recovery ? (
            <>
              <h2 role="alert">{recovery.message}</h2>
              <button className="pub-primary" onClick={recovery.retry}>
                Retry photos
              </button>
              <button onClick={() => openMedia({ min: 1, max: 40 })}>Review selection</button>
              <button onClick={clearMedia}>Clear photo selection</button>
            </>
          ) : (
            <p role="status">Opening selected photos…</p>
          )}
          <button onClick={onExit}>Back to Print Studio</button>
        </section>
      </div>
    );
  }
  const closePanel = () => {
    show(false);
    compare(undefined);
  };
  return (
    <div
      className={'pub' + (phone ? ' pm-phone' : '')}
      data-open={mobile}
      data-panel={phone && mobile}
      data-expanded={full}
    >
      {studio.dialog}
      <fieldset disabled={busy || playing} aria-hidden={playing || undefined} className="pub-work">
        <PublicationHeader
          {...{
            phone,
            mobile,
            listingId,
            panel,
            d,
            leave,
            closePanel,
            open,
            patch,
            undo,
            redo,
            canUndo,
            canRedo,
            state,
            save,
            book,
          }}
          preview={!!preview}
        />
        <aside hidden={phone && !mobile}>
          <div className="pub-row">
            {panel !== 'main' && (
              <button aria-label="Back to tools" onClick={() => open('main')}>
                <ChevronLeft size={15} />
              </button>
            )}
            <h2>{phone && panel === 'outline' ? label + ' · ' + (current + 1) : panels[panel] || label}</h2>
            <span className="pub-grow" />
            <button className="pub-mobile" aria-label="Hide panel" onClick={closePanel}>
              <X size={17} />
            </button>
          </div>
          <div className="pub-scroll" ref={inspectorRef} key={panel}>
            {controller.recoveryFailed && (
              <p role="alert">This tab could not keep a recovery copy. Save a draft before leaving.</p>
            )}
            {inspector}
          </div>
          {(!phone || panel === 'main') && (
            <div className="pub-bottom">
              <button onClick={() => present(true)} disabled={!!preview}>
                <Monitor size={15} />
                {book ? 'Digital edition' : 'Present'}
              </button>
              <button className="pub-primary" onClick={() => open(book && !proof ? 'proof' : 'export')}>
                <ArrowRight size={15} />
                {book && !proof ? 'Review proof' : 'Export'}
              </button>
            </div>
          )}
        </aside>
        <main>
          {phone ? (
            <PrintMobileView
              undo={undo}
              redo={redo}
              canUndo={canUndo && !preview}
              canRedo={canRedo && !preview}
              zoom={zoom}
              scale={scale}
              expanded={full}
              toggle={() => {
                closePanel();
                setFull(!full);
              }}
              layers={() => open('outline')}
              label={book ? 'Organize pages' : 'Organize slides'}
            />
          ) : (
            <PublicationNav {...{ panel, book, open, switchTo }} toggleEditor={() => show(!mobile)} />
          )}
          <div className="pub-stage">
            <div
              className="pm-stage-inner"
              style={phone ? { width: zoom * 100 + '%', height: zoom * 100 + '%' } : { display: 'contents' }}
            >
              <Artboard
                key={viewed.sections[active].id}
                spread={spreads[active]}
                sources={sources}
                section={viewed.sections[active]}
                proof={proof}
                onPick={
                  !preview && !busy
                    ? (n) => {
                        pick(n ?? 0);
                        open(n == null ? 'text' : 'photos');
                      }
                    : undefined
                }
              />
            </div>
          </div>
          <PublicationStrip
            {...{ phone, book, label, active, spreads, viewed, sources, open, relocate, go, insert }}
            preview={!!preview}
          />
        </main>
        {phone && !mobile && !full && (
          <PrintMobileTools
            tools={[
              ['Layouts', LayoutTemplate, () => open('main'), panel === 'main'],
              ['Text', Type, () => open('text'), panel === 'text'],
              ['Photos', Images, () => open('photos'), panel === 'photos'],
              [book ? 'Pages' : 'Slides', Rows3, () => open('outline'), panel === 'outline'],
              ['Brand', Palette, () => open('brand'), panel === 'brand'],
            ]}
          />
        )}
      </fieldset>
      {restored && (
        <div className="pub-banner">
          Recovered edits from this tab.<button onClick={controller.acknowledge}>Keep</button>
          <button onClick={controller.discard}>Discard</button>
        </div>
      )}
      {error && (
        <div className="pub-banner" role="alert">
          {error}
          <button aria-label="Dismiss" onClick={() => fail('')}>
            <X size={15} />
          </button>
        </div>
      )}
      {busy && (
        <div className="pub-banner" role="status">
          {state}
          {progress !== undefined && <button onClick={() => cancel.current?.abort()}>Cancel</button>}
        </div>
      )}
      {playing && (
        <Presenter {...{ d, spreads, sources, start: current, check }} exit={() => present(false)} />
      )}
    </div>
  );
}
