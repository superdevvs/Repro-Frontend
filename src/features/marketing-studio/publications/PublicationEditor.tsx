import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Film,
  Images,
  LayoutGrid,
  ListChecks,
  Lock,
  Monitor,
  Palette,
  Play,
  Plus,
  Printer,
  Redo2,
  Share2,
  Sparkles,
  Trash2,
  Type,
  Undo2,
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
  trims,
  carousel,
} from './publication';
import { pagesFor, inspectPages } from './layout';
import { type OutputKind } from './exports';
import { usePublication } from './usePublication';
import { usePreviews } from './photos';
import Artboard from './Artboard';
import { ListingPicker, Photos, Robbie } from './Inspector';
import Presenter from './Presenter';
import MotionTrack from './MotionTrack';
import RecoveryComparison from './RecoveryComparison';
import './publication.css';

const panels = {
  main: '',
  outline: 'Campaign outline',
  text: 'Heading and text',
  photos: 'Listing photos',
  notes: 'Presenter notes',
  brand: 'Colors and type',
  listing: 'Linked facts',
  motion: 'Slide timing',
  binding: 'Binding and size',
  proof: 'Print proof',
  export: 'Share and export',
  robbie: 'Create with Robbie',
  social: 'Create a carousel',
};
type Panel = keyof typeof panels;
type Props = {
  onExit: () => void;
  project?: StudioProject;
  format: Publication['edition'];
  animated?: boolean;
};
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
  const { expired, check } = useStudioSession(scope);
  const controller = usePublication(
    scope,
    project,
    format,
    !!animated,
    name,
    params.get('listing') || '',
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
  const listingId = project || hasRecovery ? null : params.get('listing');
  const [panel, setPanel] = useState<Panel>(params.get('robbie') === '1' ? 'robbie' : 'main');
  const [position, select] = useState(0);
  const [slot, pick] = useState(0);
  const [start, setStart] = useState(0);
  const [mobile, show] = useState(!!params.get('robbie'));
  const [progress, percent] = useState<number>();
  const [working, block] = useState(!!listingId);
  const [playing, present] = useState(false);
  const [error, fail] = useState('');
  const [preview, compare] = useState<{ doc: Publication | null; index: number }>();
  const [choice, choose] = useState<number[]>([]);
  const [socialId, ready] = useState('');
  const [loaded, fonts] = useState(false);
  const cancel = useRef<AbortController>();
  const drag = useRef<number>();
  const strip = useRef<HTMLDivElement>();
  const inspectorRef = useRef<HTMLDivElement>();
  const reviewing = !!preview;
  useEffect(() => {
    if (inspectorRef.current) inspectorRef.current.scrollTop = 0;
  }, [reviewing]);
  const current = Math.min(position, d.sections.length - 1);
  const s = d.sections[current];
  const viewed = preview?.doc || d;
  const active = Math.min(preview?.index ?? current, viewed.sections.length - 1);
  const spreads =
    useMemo(() => (loaded ? pagesFor(viewed) : null), [viewed, loaded]) ?? pagesFor(viewed);
  const book = d.edition === 'book';
  const proof = panel === 'proof';
  const busy = working || studio.busy || progress !== undefined;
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
  const applyInitial = useRef(change);
  useEffect(() => {
    if (!listingId) return;
    let disposed = false;
    async function init() {
      try {
        check();
        const listing = await library.listing(listingId!);
        if (disposed) return;
        check();
        applyInitial.current(linkListing(initial.current, listing));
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
  }, [listingId, check]);
  useEffect(() => {
    if (document.fonts)
      void Promise.all([document.fonts.load('18px PubMarcellus'), document.fonts.load('16px PubJost')])
        .then(() => fonts(true))
        .catch(() => fail('Document fonts did not load. Reload before exporting.'));
    return () => cancel.current?.abort();
  }, []);
  useEffect(() => {
    strip.current
      ?.querySelector('[aria-pressed=true]')
      ?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
  }, [active]);
  useEffect(() => {
    if (expired || playing || controller.conflict) return;
    const shortcuts = (event: KeyboardEvent) => {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.isComposing ||
        event.defaultPrevented
      )
        return;
      const key = event.key.toLowerCase();
      if (key === 's' && !event.shiftKey) {
        event.preventDefault();
        if (!busy && !reviewing && !event.repeat && !document.querySelector('[role="dialog"]'))
          void save('save');
        return;
      }
      if (busy || reviewing || document.querySelector('[role="dialog"]')) return;
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('input,textarea,select,[contenteditable=true]')
      )
        return;
      if (key === 'z' || key === 'y') {
        event.preventDefault();
        if (key === 'y' || event.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, [busy, controller.conflict, expired, playing, redo, reviewing, save, undo]);
  function open(p: Panel) {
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
        !window.confirm(
          'Leave with unsaved changes? Save a draft first to keep them with your projects.',
        ))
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
    list.splice(
      current + 1,
      0,
      duplicate ? { ...s, id: newId(), locked: false } : section('New section'),
    );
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
      saveFile(
        blob,
        (d.title.trim() || 'Publication').replace(/[<>:"/\\|?*]/g, '-') +
          '-' +
          kind +
          '.' +
          extension(kind),
      );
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
    <button disabled={blocked || studio.pending} onClick={() => download(kind)}>
      <Download size={15} />
      {title}
    </button>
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
  const outlineTools = (
    <div className="pub-row">
      <button
        title="Move earlier"
        aria-label="Move earlier"
        disabled={current === 0}
        onClick={() => relocate(current, current - 1)}
      >
        <ChevronLeft size={16} />
      </button>
      <button
        title="Move later"
        aria-label="Move later"
        disabled={current === d.sections.length - 1}
        onClick={() => relocate(current, current + 1)}
      >
        <ChevronRight size={16} />
      </button>
      <button
        title="Duplicate section"
        aria-label="Duplicate section"
        disabled={d.sections.length >= 40}
        onClick={() => insert(true)}
      >
        <Copy size={15} />
      </button>
      <button
        title="Delete section"
        aria-label="Delete section"
        disabled={d.sections.length <= 2 || s.locked}
        onClick={remove}
      >
        <Trash2 size={15} />
      </button>
      <button
        title="Add section"
        aria-label="Add section"
        disabled={d.sections.length >= 40}
        onClick={() => insert()}
      >
        <Plus size={16} />
      </button>
    </div>
  );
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
  const main = (
    <>
      {!book && mode}
      {!d.assets.length && (
        <button className="pub-primary" onClick={() => open('listing')}>
          <Images size={16} />
          Choose listing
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
          ? item(
              Play,
              'Slide timing',
              s.seconds + ' seconds · ' + (s.push ? 'Subtle push' : 'Still'),
              () => open('motion'),
            )
          : item(FileText, 'Presenter notes', s.notes || 'Only visible to you', () => open('notes'))}
      {item(Palette, 'Colors and type', d.brand || 'Master style', () => open('brand'))}
      {item(Lock, 'Linked facts', d.listing?.address || 'Select a released listing', () =>
        open('listing'),
      )}
      {item(Sparkles, 'Refine with Robbie', 'Keep approved sections locked', () => open('robbie'))}
      {locks}
    </>
  );
  const timing = (
    <>
      {mode}
      <label>
        Slide length · {s.seconds} seconds
        <input
          type="range"
          min={2}
          max={30}
          value={s.seconds}
          onChange={(e) => edit({ seconds: +e.target.value })}
        />
      </label>
      <label>
        Text reveal · {s.reveal ? s.reveal + ' s' : 'Instant'}
        <input
          type="range"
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
      {outlineTools}
      <button onClick={() => open('robbie')}>
        <Sparkles size={14} />
        Propose outline
      </button>
      {d.sections.map((item, i) => (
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
      ))}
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
        <textarea
          value={s.body}
          rows={4}
          maxLength={500}
          onChange={(e) => edit({ body: e.target.value })}
        />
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
        <input
          type="checkbox"
          checked={d.folios}
          onChange={(e) => patch({ folios: e.target.checked })}
        />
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
    <>
      <label>
        Binding
        <select
          value={d.binding}
          onChange={(e) => patch({ binding: e.target.value as Publication['binding'] })}
        >
          {['Saddle stitch', 'Perfect bound', 'Half fold'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Finished page
        <select value={d.trim} onChange={(e) => patch({ trim: e.target.value as Publication['trim'] })}>
          {Object.keys(trims).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {d.binding === 'Perfect bound' && (
        <label>
          Printer’s spine width in inches
          <input
            type="number"
            min={0}
            step={0.001}
            max={3}
            value={d.spine || ''}
            onChange={(e) => patch({ spine: +e.target.value })}
          />
        </label>
      )}
      <p>
        {countLeaves(d)} pages including covers. A new trim, binding or page count resets the spine
        width.
      </p>
      {bookWarnings.map((v) => (
        <p className="pub-note" key={v}>
          {v}
        </p>
      ))}
      <button onClick={() => open('outline')}>Check page order</button>
    </>
  ) : panel === 'proof' ? (
    <>
      <div className="pub-tip">
        Review copies only. Dashed lines show a 20 pt inset. Confirm bleed, stock, binding clearance and
        color requirements with your printer.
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
        Select 2–10 sections with photos. Your carousel opens as a private draft for crop and caption
        review.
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
          {output('mp4', 'Timed video · MP4')}
          {d.sections.some((v) => v.caption.trim()) && output('srt', 'Slide captions · SRT')}
          <p>
            PDF and PowerPoint use static layouts. Video uses slide timing and captions. Speaker notes
            stay private.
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

  return (
    <div className="pub" data-open={mobile}>
      {studio.dialog}
      <fieldset disabled={busy || playing} aria-hidden={playing || undefined} className="pub-work">
        <header className="pub-row">
          <button aria-label="Back to Marketing Studio" onClick={() => leave()}>
            <ArrowLeft size={16} />
          </button>
          <img className="pub-wide" alt="R/E Pro Photos" src="/images/repro-logo-dark.png" />
          <input
            className="pub-name"
            aria-label="Project title"
            disabled={!!preview}
            maxLength={160}
            value={d.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
          <button title="Undo" aria-label="Undo" disabled={!canUndo || !!preview} onClick={undo}>
            <Undo2 size={16} />
          </button>
          <button title="Redo" aria-label="Redo" disabled={!canRedo || !!preview} onClick={redo}>
            <Redo2 size={16} />
          </button>
          <span className="pub-wide" role="status">
            {state}
          </span>
          <span className="pub-grow" />
          <button className="pub-wide" onClick={() => leave('/marketing-studio/print')}>
            <Printer size={14} />
            Print Studio
          </button>
          <button className="pub-wide" onClick={() => leave('/marketing-studio/reel')}>
            <Film size={14} />
            Reel Studio
          </button>
          <button className="pub-rob" aria-label="Robbie" onClick={() => open('robbie')}>
            <Sparkles size={15} />
            <span>Robbie</span>
          </button>
          <button disabled={!!preview} onClick={() => save('draft')}>
            Save draft
          </button>
          <button disabled={!!preview} className="pub-primary" onClick={() => save('save')}>
            Save
          </button>
        </header>
        <aside>
          <div className="pub-row">
            {panel !== 'main' && (
              <button aria-label="Back to tools" onClick={() => open('main')}>
                <ChevronLeft size={15} />
              </button>
            )}
            <h2>{panels[panel] || label}</h2>
            <span className="pub-grow" />
            <button className="pub-mobile" aria-label="Hide panel" onClick={() => show(false)}>
              <X size={17} />
            </button>
          </div>
          <div className="pub-scroll" ref={inspectorRef} key={panel}>
            {controller.recoveryFailed && (
              <p role="alert">This tab could not keep a recovery copy. Save a draft before leaving.</p>
            )}
            {inspector}
          </div>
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
        </aside>
        <main>
          <nav className="pub-row">
            <button className="pub-mobile" onClick={() => show(!mobile)}>
              Edit
            </button>
            <button aria-pressed={panel === 'outline'} onClick={() => open('outline')}>
              <ListChecks size={15} />
              Outline
            </button>
            <button aria-pressed={panel !== 'outline' && !book} onClick={() => switchTo('presentation')}>
              <Monitor size={15} />
              Slides
            </button>
            <button aria-pressed={panel !== 'outline' && book} onClick={() => switchTo('book')}>
              <BookOpen size={15} />
              Book
            </button>
            <span className="pub-grow" />
            <button aria-label="Brand" aria-pressed={panel === 'brand'} onClick={() => open('brand')}>
              <Palette size={15} />
              <span>Brand</span>
            </button>
            <button aria-label="Share" aria-pressed={panel === 'export'} onClick={() => open('export')}>
              <Share2 size={15} />
              <span>Share</span>
            </button>
          </nav>
          <div className="pub-stage">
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
          <div className="pub-strip" ref={strip}>
            {spreads.map((spread, n) => (
              <button
                key={viewed.sections[n].id}
                aria-label={'Section ' + (n + 1) + ' · ' + viewed.sections[n].title}
                aria-pressed={n === active}
                disabled={!!preview}
                draggable={!preview}
                onDragStart={() => {
                  drag.current = n;
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (drag.current != null) relocate(drag.current, n);
                  drag.current = undefined;
                }}
                onDragEnd={() => {
                  drag.current = undefined;
                }}
                onClick={() => go(n)}
              >
                <Artboard {...{ sources, spread }} section={viewed.sections[n]} />
              </button>
            ))}
            <button
              aria-label="Add a section"
              disabled={d.sections.length >= 40 || !!preview}
              onClick={() => insert()}
            >
              <Plus size={16} />
            </button>
          </div>
        </main>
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
