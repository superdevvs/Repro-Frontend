import { useRef, useEffect } from 'react';
import {
  Copy,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Film,
  Undo2,
  Redo2,
  Printer,
  Sparkles,
  Plus,
} from 'lucide-react';
import { PrintMobileHeader } from '../PrintMobile';
import { panels, type Panel } from './publicationPanels';
import type { Publication } from './publication';
import type { Spread } from './layout';
import type { Sources } from './photos';
import Artboard from './Artboard';
type Common = { phone: boolean; book: boolean; preview: boolean; open: (panel: Panel) => void };
type Header = Common & {
  mobile: boolean;
  format: Publication['edition'];
  animated?: boolean;
  listingId?: string | null;
  panel: Panel;
  d: Publication;
  leave: (path?: string) => void;
  closePanel: () => void;
  patch: (v: Partial<Publication>) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  state: string;
  save: (mode: 'draft' | 'save') => void;
  project: boolean;
};
export function PublicationHeader({
  phone,
  mobile,
  format,
  animated,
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
  preview,
  project,
}: Header) {
  const backTab = format === 'book' ? 'Property books' : animated ? 'Motion decks' : 'Slides';
  const backParams = new URLSearchParams({ tab: backTab });
  if (listingId) backParams.set('listing', listingId);
  const unit = book ? 'pages' : 'slides';
  const heading = book ? 'Property book' : 'Presentation';
  const panelHeading = panel === 'outline' ? 'All ' + unit : panels[panel] || 'Project settings';

  return (
    <>
      {' '}
      {phone ? (
        <PrintMobileHeader
          format={mobile ? panelHeading : heading}
          name={d.title}
          onBack={() => (project ? leave() : leave('/marketing-studio/print?' + backParams))}
          backLabel={project ? 'Back to Marketing Studio' : 'Back to ' + backTab}
          editing={mobile}
          onDone={closePanel}
          onProject={() => open('main')}
          onExport={() => open('export')}
        />
      ) : (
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
            Vertical videos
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
      )}
    </>
  );
}
type Strip = Common & {
  label: string;
  active: number;
  spreads: Spread[];
  viewed: Publication;
  sources: Sources;
  relocate: (from: number, to: number) => void;
  go: (n: number) => void;
  insert: () => void;
};
export function PublicationStrip({
  phone,
  book,
  label,
  active,
  spreads,
  viewed,
  sources,
  open,
  relocate,
  go,
  insert,
  preview,
}: Strip) {
  const unit = book ? 'pages' : 'slides';
  const drag = useRef<number>();
  const strip = useRef<HTMLDivElement>();
  useEffect(() => {
    strip.current
      ?.querySelector('[aria-pressed=true]')
      ?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
  }, [active]);

  return (
    <>
      {' '}
      {phone && (
        <div className="pm-counter">
          <h2>
            {book ? label + ' · ' : 'Slide '}
            {active + 1} of {spreads.length}
          </h2>
          <button onClick={() => open('outline')}>All {unit}</button>
        </div>
      )}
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
            {phone && <span>{n + 1}</span>}
          </button>
        ))}
        <button
          aria-label="Add a section"
          disabled={viewed.sections.length >= 40 || !!preview}
          onClick={() => insert()}
        >
          <Plus size={16} />
        </button>
      </div>
    </>
  );
}
export function PublicationOutlineTools({
  d,
  current,
  relocate,
  insert,
  remove,
}: {
  d: Publication;
  current: number;
  relocate: Strip['relocate'];
  insert: (duplicate?: boolean) => void;
  remove: () => void;
}) {
  return (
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
        disabled={d.sections.length <= 2 || d.sections[current].locked}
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
}
