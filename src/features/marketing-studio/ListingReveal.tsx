import { useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Bookmark, ChevronLeft, ChevronRight, Crop, House, Moon, Snowflake, Sparkles, Sun } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { ListingIdea } from './ListingIdeas';
import s from './ListingReveal.module.css';

function Reveal({ idea, split, setSplit, onOpen, children }: {
  idea: ListingIdea;
  split: number;
  setSplit(value: number): void;
  onOpen?: () => void;
  children?: ReactNode;
}) {
  const id = useId().replace(/:/g, '');
  const pointer = useRef<{ id: number; x: number; y: number; dragged: boolean }>();
  const skipClick = useRef(false);
  const [dragging, drag] = useState(false);
  const bend = Math.sign(idea.bend) * Math.min(Math.abs(idea.bend), split, 100 - split);
  const a = (split + bend) / 100;
  const b = (split - bend) / 100;
  const curve = ' C' + a + ' .4 ' + b + ' .6 ' + b + ' 1';
  const update = (value: number) => setSplit(Math.min(100, Math.max(0, value)));
  const move = (event: PointerEvent) => {
    const start = pointer.current;
    if (!start || start.id !== event.pointerId) return;
    if (!start.dragged) {
      const x = Math.abs(event.clientX - start.x);
      const y = Math.abs(event.clientY - start.y);
      if (Math.max(x, y) < 4) return;
      skipClick.current = true;
      if (y > x && event.pointerType === 'touch') {
        pointer.current = undefined;
        return;
      }
      start.dragged = true;
      drag(true);
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    update((event.clientX - bounds.left) * 100 / bounds.width);
  };
  const end = () => { pointer.current = undefined; drag(false); };
  const label = idea.title + ' · ' + idea.cue;
  return <div className={s.reveal} data-large={!onOpen} data-dragging={dragging}
    onPointerDown={event => {
      skipClick.current = false;
      if (event.button !== 0 || !event.isPrimary || (event.target as Element).closest('[data-save]')) return;
      pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false };
      (event.target as Element).setPointerCapture(event.pointerId);
    }}
    onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
    onClickCapture={event => {
      if (event.detail && skipClick.current) { event.stopPropagation(); skipClick.current = false; }
    }}>
    <img className={s.image} src={idea.after} alt="" loading="lazy" draggable={false} />
    <div className={s.before} style={{ clipPath: 'url(#' + id + ')' }}>
      {idea.before ? <img className={s.image} src={idea.before} alt="" loading="lazy" draggable={false} /> :
        <div className={s.frame}><i /><i /><i /><i /></div>}
    </div>
    <svg className={s.curve} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
      <defs><clipPath id={id} clipPathUnits="objectBoundingBox"><path d={'M0 0 H' + a + curve + ' H0 Z'} /></clipPath></defs>
      {split > 0 && split < 100 && <path d={'M' + a + ' 0' + curve} fill="none" stroke="white" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />}
    </svg>
    {onOpen ? <button className={s.open} aria-label={'Compare ' + label} onClick={onOpen} /> : <>
      {split > 0 && <span className={s.tag}>Before</span>}
      {split < 100 && <span className={s.after}>After</span>}
    </>}
    <div role="slider" tabIndex={0} aria-label={label + ' before and after'}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split)}
      aria-valuetext={Math.round(split) + '% before, ' + (100 - Math.round(split)) + '% after'}
      className={s.handle} style={{ left: split + '%' }} onClick={onOpen}
      onKeyDown={event => {
        const step = event.shiftKey ? 10 : 2;
        switch (event.key) {
          case 'ArrowLeft': case 'ArrowDown': update(split - step); break;
          case 'ArrowRight': case 'ArrowUp': update(split + step); break;
          case 'Home': update(0); break;
          case 'End': update(100); break;
          case 'Enter': onOpen?.(); break;
          default: return;
        }
        event.preventDefault();
      }}>
      {split > 0 && split < 100 && <svg viewBox="0 0 34 34" fill="white" aria-hidden>
        {[[17, 17, 9], [27, 7, 3], [7, 27, 3]].map(([x,y,r]) =>
          <path key={x} transform={'translate(' + x + ' ' + y + ') scale(' + r + ')'}
            d="M0-1 C.16-.28 .28-.16 1 0 C.28.16 .16.28 0 1 C-.16.28-.28.16-1 0 C-.28-.16-.16-.28 0-1Z" />)}
      </svg>}
    </div>
    {children}
  </div>;
}

export function ListingCard({ idea, saved, save, open, edit, blocked }: {
  idea: ListingIdea; saved: boolean; blocked: boolean; save?(): void; open(): void; edit?(): void;
}) {
  const [split, setSplit] = useState(idea.split);
  const Icon = idea.tool === 'twilight' ? Moon : idea.tool === 'declutter' ? Sparkles :
    idea.tool === 'holiday' ? Snowflake : idea.category === 'Framing' ? Crop :
    idea.category === 'Lighting' || idea.tool === 'sky-replacement' ? Sun : House;
  return <article aria-label={idea.title + ' · ' + idea.cue} className={s.tile}
    style={{ '--height': idea.height, '--mobile': idea.mobile } as React.CSSProperties}>
    <Reveal {...{ idea, split, setSplit }} onOpen={open}>
      <span className={s.tag}><Icon size={13} />{idea.category}</span>
      {save && <button className={s.save} data-save="" aria-label={'Bookmark ' + idea.title + (idea.id !== idea.tool ? ' · ' + idea.cue : '')}
        aria-pressed={saved} onClick={save}><Bookmark size={16} fill={saved ? 'currentColor' : 'none'} /></button>}
      <button className={s.copy} onClick={edit ?? open} disabled={!!edit && blocked} title={(edit ? 'Try ' : 'Compare ') + idea.title}>
        <strong className={idea.tool === 'twilight' || idea.category === 'Lighting' ? s.italic : undefined}>{idea.title}</strong>
        <span>{idea.cue}</span>
      </button>
    </Reveal>
  </article>;
}

export function ListingPreview({ ideas, idea, show, edit, blocked }: {
  ideas: ListingIdea[]; idea: ListingIdea; blocked: boolean; show(idea?: ListingIdea): void; edit?(): void;
}) {
  const [split, setSplit] = useState(50);
  const next = (by: number) => {
    setSplit(50);
    show(ideas[(ideas.indexOf(idea) + by + ideas.length) % ideas.length]);
  };
  const ratio = idea.after.startsWith('/studio-video/') && idea.id !== 'twilight' ? 376 / 504 :
    idea.tool === 'twilight' ? 16 / 9 : 1.5;
  return <Dialog open onOpenChange={open => { if (!open) show(); }}>
    <DialogContent className="max-h-[96dvh] w-auto max-w-[96vw] gap-3 overflow-auto rounded-2xl p-3 sm:p-4">
      <DialogTitle className="pr-8 text-base">{idea.title} · {idea.cue}</DialogTitle>
      <DialogDescription className="sr-only">{idea.description} Drag the sparkle or use the arrow keys to compare.</DialogDescription>
      <div className={s.stage} style={{ '--ratio': ratio } as React.CSSProperties}>
        <Reveal {...{ idea, split, setSplit }} />
      </div>
      <div className={s.controls}>
        <button disabled={ideas.length < 2} aria-label="Previous idea" onClick={() => next(-1)}><ChevronLeft size={17} /></button>
        {(['Before', 'Compare', 'After'] as const).map((name, i) =>
          <button key={name} aria-pressed={split === 100 - i * 50} onClick={() => setSplit(100 - i * 50)}>{name}</button>)}
        <button disabled={ideas.length < 2} aria-label="Next idea" onClick={() => next(1)}><ChevronRight size={17} /></button>
      </div>
      {edit && <Button disabled={blocked} onClick={edit}>Try {idea.title.toLowerCase()}</Button>}
    </DialogContent>
  </Dialog>;
}
