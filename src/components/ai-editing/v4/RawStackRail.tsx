import { ChevronLeft, ChevronRight, ChevronsLeft, Layers } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { StudioImage } from '@/components/studio/v4/StudioImage';
import type { V4Media } from '@/components/studio/v4/types';
import type { FilmstripItem } from './EditorShell';
import './rawStackRail.css';

export interface StackItem extends FilmstripItem {
  sources: V4Media[];
}

interface Props {
  items: StackItem[];
  exposureCount: number;
  generating: boolean;
  selectedId: string;
  expandedId?: string;
  sourceId?: string;
  onSelect: (id: string) => void;
  onExposure: (source: V4Media) => void;
}

const number = (index: number) => String(index + 1).padStart(2, '0');
const duration = 400;

// Center the changing group, including when another group to its left is closing.
function useRailPosition(selectedId: string, expandedId?: string) {
  const rail = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const node = rail.current;
    const selected = node?.querySelector<HTMLElement>('[data-current="true"]');
    if (!node || !selected) return;
    const offset = () => selected.offsetLeft + (selected.offsetWidth - node.clientWidth) / 2;
    const start = performance.now();
    const initialOffset = node.scrollLeft - offset();
    let frame = 0;
    const center = () => { node.scrollLeft = offset(); };
    const move = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      node.scrollLeft = offset() + initialOffset * (1 - t) ** 3;
      if (t < 1) frame = requestAnimationFrame(move);
    };
    if (first.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) center();
    else frame = requestAnimationFrame(move);
    first.current = false;

    const stop = () => cancelAnimationFrame(frame);
    node.addEventListener('wheel', stop);
    node.addEventListener('pointerdown', stop);
    window.addEventListener('resize', center);
    return () => {
      stop();
      node.removeEventListener('wheel', stop);
      node.removeEventListener('pointerdown', stop);
      window.removeEventListener('resize', center);
    };
  }, [selectedId, expandedId]);
  return rail;
}

interface CardProps extends Pick<Props, 'onSelect' | 'onExposure' | 'sourceId' | 'generating'> {
  item: StackItem;
  current: boolean;
  open: boolean;
  index: number;
}

function StackCard({ item, index, current, open, generating, sourceId, onSelect, onExposure }: CardProps) {
  const group = useId();
  const count = item.sources.length;
  const [closing, setClosing] = useState(false);
  // Keep only the outgoing thumbnails mounted for the fold animation.
  useEffect(() => {
    if (open) { setClosing(true); return; }
    if (!closing) return;
    const timer = window.setTimeout(() => setClosing(false), duration);
    return () => window.clearTimeout(timer);
  }, [open, closing]);

  return <div className="v4-raw-stack" data-current={current} data-open={open}
    style={{ '--count': Math.max(1, count) } as CSSProperties}>
    <button type="button" aria-label={`Select ${item.name}`} aria-pressed={current && !sourceId}
      title={count ? `${open ? 'Collapse' : 'Expand'} ${count} RAW exposures · ${item.name}` : item.name}
      className="v4-stack-cover" onClick={() => onSelect(item.id)}
      data-stack-index={index} aria-expanded={count ? open : undefined} aria-controls={count ? group : undefined}>
      {Array.from({ length: Math.min(4, count - 1) }, (_, layer) => (
        <span key={layer} className="v4-stack-sheet" style={{ '--depth': Math.min(4, count - 1) - layer } as CSSProperties} />
      ))}
      <span className="v4-stack-thumb">
        <StudioImage src={item.url} loading="lazy" alt="" />
        <span className="v4-stack-index">{number(index)}</span>
        {count > 0 && <span className="v4-stack-count"><Layers size={13} />{count}
          {open ? <ChevronsLeft size={12} /> : <ChevronRight size={12} />}</span>}
      </span>
      <span className="v4-stack-name">{item.name}</span>
      <span className="v4-stack-short">{count ? 'HDR ' : ''}{number(index)}</span>
    </button>
    {count > 0 && <>
      <span className="v4-stack-heading" aria-hidden="true"><Layers size={13} /> Stack {number(index)} · {count} RAW exposures</span>
      <div id={group} className="v4-stack-originals" aria-hidden={!open}>
        {item.sources.map((source, i) => <button type="button" key={source.id} disabled={!open || generating} tabIndex={open && !generating ? 0 : -1}
          data-exposure-index={i} style={{ '--order': i } as CSSProperties}
          aria-pressed={open && source.id === sourceId} title={source.name}
          aria-label={`RAW ${i + 1} of ${count}, ${source.name}`}
          onClick={() => { if (open) onExposure(source); }}>
          <span className="v4-stack-thumb">
            {(open || closing) && <StudioImage src={source.thumbnailUrl || source.url} alt="" loading="lazy" />}
            <span className="v4-stack-index"><span>RAW </span>{i + 1}</span>
          </span>
          <span className="v4-stack-name">{source.name}</span>
          <span className="v4-stack-short">{source.name.replace(/\.[^.]+$/, '').slice(-5)}</span>
        </button>)}
      </div>
    </>}
  </div>;
}

export function RawStackRail({ items, selectedId, expandedId, sourceId, exposureCount, generating, onSelect, onExposure }: Props) {
  const total = `${exposureCount} original exposures`;
  const rail = useRailPosition(selectedId, expandedId);
  const step = (dir: number) => {
    const el = rail.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.65, behavior: 'auto' });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape' && expandedId) {
      event.preventDefault();
      rail.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus({ preventScroll: true });
      onSelect(expandedId);
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(rail.current?.querySelectorAll<HTMLButtonElement>('button[tabindex="0"],button[data-stack-index]') || []);
    const at = buttons.indexOf(event.target as HTMLButtonElement);
    if (at < 0) return;
    event.preventDefault();
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : at + (event.key === 'ArrowRight' ? 1 : -1);
    const target = buttons[index];
    target?.focus();
    if (target?.hasAttribute('data-exposure-index')) target.click();
  };
  return <div className="v4-raw-rail" onKeyDown={onKeyDown}>
    <div className="v4-rail-bar">
      <strong>Edited images</strong><span>{items.length} items</span><span className="v4-rail-total">{total}</span>
      {expandedId && <button type="button" className="v4-rail-collapse" onClick={() => onSelect(expandedId)}><ChevronsLeft size={15} />Collapse stack</button>}
      <button type="button" aria-label="Scroll photos left" onClick={() => step(-1)}><ChevronLeft size={16} /></button>
      <button type="button" aria-label="Scroll photos right" onClick={() => step(1)}><ChevronRight size={16} /></button>
    </div>
    <div className="v4-rail-track" ref={rail} role="group" aria-label={`Edited images · ${total}`}>
      {items.map((item, index) => <StackCard key={item.id} item={item} index={index}
        current={item.id === selectedId} open={item.id === expandedId} generating={generating} sourceId={sourceId}
        onSelect={onSelect} onExposure={onExposure} />)}
    </div>
  </div>;
}
