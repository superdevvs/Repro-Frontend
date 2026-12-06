import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DndContext, PointerSensor, KeyboardSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Link2, Music2, Plus, Sparkles, Type, Unlink2, Wand2, ZoomIn, ZoomOut } from 'lucide-react';
import { StudioImage } from '@/components/studio/v4/StudioImage';
import { clipStarts, moveClip, setClipDuration, totalDuration } from '../timeline';
import { updateText } from '../editorOps';
import type { TimelineClip, TimelineVariant, VideoEffectPreset } from '../types';
import { TRANSITION_LABELS } from './labels';

export type Selection =
  | { kind: 'clip'; id: string }
  | { kind: 'seam'; afterClipId: string }
  | { kind: 'text'; id: string }
  | { kind: 'audio' }
  | null;

export interface MediaInfo { name: string; thumb: string }

interface Props {
  variant: TimelineVariant;
  presets: VideoEffectPreset[];
  media: Record<string, MediaInfo>;
  selection: Selection;
  playhead: number;
  musicName: string | null;
  onSelect: (selection: Selection) => void;
  onSeek: (seconds: number) => void;
  onChange: (updater: (variant: TimelineVariant) => TimelineVariant, coalesce?: boolean) => void;
  onAddText: () => void;
  onAddPhotos: () => void;
  /** Open the effects library for a clip. */
  onEffect: (clipId: string) => void;
  /** While a video is being created: scrubbing still works, editing does not. */
  locked?: boolean;
}

const LABEL_WIDTH = 92;
const fmt = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

function ClipBlock({ clip, index, pps, info, selected, effectName, onSelect, onTrim }: {
  clip: TimelineClip; index: number; pps: number; info?: MediaInfo; selected: boolean; effectName: string | null;
  onSelect: () => void; onTrim: (seconds: number, coalesce: boolean) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: clip.id });
  const startDuration = useRef(clip.duration);
  const trim = dragStarter((dx, first) => {
    if (first) startDuration.current = clip.duration;
    onTrim(startDuration.current + dx / pps, !first);
  });
  return (
    <div
      ref={setNodeRef}
      className="sv-clip"
      data-selected={selected || undefined}
      data-dragging={isDragging || undefined}
      style={{ width: clip.duration * pps, transform: CSS.Translate.toString(transform), transition }}
    >
      <button type="button" className="sv-clip-body" aria-label={`Clip ${index + 1}: ${info?.name ?? 'photo'}, ${clip.duration.toFixed(1)} seconds${effectName ? `, effect ${effectName}` : ''}`} aria-pressed={selected} onClick={onSelect} {...attributes} {...listeners}>
        {info ? <StudioImage src={info.thumb} alt="" loading="lazy" draggable={false} /> : null}
        <span className="sv-clip-meta"><b>{index + 1}</b>{clip.duration.toFixed(1)}s</span>
        {effectName ? <span className="sv-clip-effect-dot" aria-hidden="true"><Sparkles /></span> : null}
      </button>
      <span className="sv-trim" role="slider" aria-label={`Clip ${index + 1} length`} aria-valuemin={1.5} aria-valuemax={15} aria-valuenow={clip.duration} tabIndex={0}
        onPointerDown={trim}
        onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); onTrim(clip.duration + (e.key === 'ArrowRight' ? 0.1 : -0.1), false); } }} />
    </div>
  );
}

export function Timeline({ variant, presets, media, selection, playhead, musicName, onSelect, onSeek, onChange, onAddText, onAddPhotos, onEffect, locked = false }: Props) {
  const [pps, setPps] = useState(56);
  const [dragging, setDragging] = useState(false);
  const total = totalDuration(variant);
  const starts = useMemo(() => clipStarts(variant), [variant]);
  const width = Math.max(total * pps + 160, 480);
  const presetName = (slug?: string) => presets.find((p) => p.slug === slug)?.name ?? slug ?? null;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const scroller = useRef<HTMLDivElement>(null);

  const seekFromPointer = (clientX: number) => {
    const rect = scroller.current!.getBoundingClientRect();
    const x = clientX - rect.left + scroller.current!.scrollLeft;
    onSeek(Math.max(0, Math.min(total, x / pps)));
  };
  const scrub = (event: ReactPointerEvent) => {
    seekFromPointer(event.clientX);
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => seekFromPointer(e.clientX);
    const up = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
  };

  const onDragEnd = (event: DragEndEvent) => {
    setDragging(false);
    const from = variant.clips.findIndex((c) => c.id === event.active.id);
    const to = variant.clips.findIndex((c) => c.id === event.over?.id);
    if (from >= 0 && to >= 0 && from !== to) onChange((v) => moveClip(v, from, to));
  };

  const ticks = [];
  const step = pps >= 80 ? 1 : pps >= 40 ? 2 : 5;
  for (let s = 0; s <= total + 2; s += step) ticks.push(s);

  const textDrag = (id: string, mode: 'move' | 'resize') => {
    let origin = { start: 0, duration: 0 };
    return dragStarter((dx, first) => {
      const item = variant.text.find((t) => t.id === id);
      if (!item) return;
      if (first) origin = { start: item.start, duration: item.duration };
      const delta = dx / pps;
      onChange((v) => updateText(v, id, mode === 'move' ? { start: origin.start + delta } : { duration: origin.duration + delta }), !first);
    });
  };

  if (!variant.clips.length) {
    return (
      <div className="sv-timeline sv-timeline-empty">
        <p>Add photos to start your video.</p>
        <button type="button" className="sv-chip" onClick={onAddPhotos}><Plus />Add photos</button>
      </div>
    );
  }

  return (
    <div className="sv-timeline" aria-label="Timeline" data-locked={locked || undefined}>
      <div className="sv-timeline-labels" style={{ width: LABEL_WIDTH }}>
        <div className="sv-zoom">
          <button type="button" aria-label="Zoom out" onClick={() => setPps((p) => Math.max(24, p - 12))}><ZoomOut /></button>
          <button type="button" aria-label="Zoom in" onClick={() => setPps((p) => Math.min(140, p + 12))}><ZoomIn /></button>
        </div>
        <span>Photos</span>
        <span>Effects</span>
        <span className="sv-row-label-action">Text<button type="button" aria-label="Add text at the playhead" onClick={onAddText}><Plus /></button></span>
        <span>Music</span>
      </div>
      <div className="sv-timeline-scroll" ref={scroller}>
        <div className="sv-timeline-canvas" style={{ width }}>
          <div className="sv-ruler" onPointerDown={scrub} role="slider" aria-label="Playhead" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.round(playhead * 10) / 10} aria-valuetext={`${fmt(playhead)} of ${fmt(total)}`} tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); onSeek(Math.max(0, Math.min(total, playhead + (e.key === 'ArrowRight' ? 0.5 : -0.5)))); } }}>
            {ticks.map((s) => <span key={s} style={{ left: s * pps }}>{fmt(s)}</span>)}
          </div>

          <div className="sv-row sv-row-clips">
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={() => setDragging(true)} onDragEnd={onDragEnd} onDragCancel={() => setDragging(false)}>
              <SortableContext items={variant.clips.map((c) => c.id)} strategy={horizontalListSortingStrategy}>
                {variant.clips.map((clip, i) => (
                  <ClipBlock key={clip.id} clip={clip} index={i} pps={pps} info={media[clip.mediaId]}
                    selected={selection?.kind === 'clip' && selection.id === clip.id}
                    effectName={clip.effect ? ('preset' in clip.effect ? presetName(clip.effect.preset) : 'AI Motion') : null}
                    onSelect={() => onSelect({ kind: 'clip', id: clip.id })}
                    onTrim={(seconds, coalesce) => onChange((v) => setClipDuration(v, clip.id, seconds), coalesce)} />
                ))}
              </SortableContext>
            </DndContext>
            <button type="button" className="sv-add-clip" aria-label="Add photos" onClick={onAddPhotos}><Plus /></button>
            {!dragging && variant.clips.slice(0, -1).map((clip, i) => {
              const t = variant.transitions.find((x) => x.afterClipId === clip.id);
              const seamSelected = selection?.kind === 'seam' && selection.afterClipId === clip.id;
              return (
                <div key={clip.id} className="sv-seam" style={{ left: starts[i + 1] * pps }}>
                  <button type="button" className="sv-seam-transition" data-selected={seamSelected || undefined} data-linked={clip.linkedToNext || undefined}
                    aria-label={clip.linkedToNext ? `Clips ${i + 1} and ${i + 2} are linked` : `Transition after clip ${i + 1}: ${TRANSITION_LABELS[t?.type ?? 'cut'] ?? t?.type}`}
                    onClick={() => onSelect({ kind: 'seam', afterClipId: clip.id })}>
                    {clip.linkedToNext ? <Link2 /> : t && t.type !== 'cut' ? <Wand2 /> : <Unlink2 />}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="sv-row sv-row-effects">
            {variant.clips.map((clip, i) => {
              const name = clip.effect ? ('preset' in clip.effect ? presetName(clip.effect.preset) : 'AI Motion') : null;
              const selected = selection?.kind === 'clip' && selection.id === clip.id;
              return (
                <button key={clip.id} type="button" className="sv-effect-slot" data-has={name ? true : undefined} data-selected={selected || undefined}
                  style={{ left: starts[i] * pps + 2, width: clip.duration * pps - 4 }}
                  aria-label={name ? `Clip ${i + 1} effect: ${name}` : `Add an effect to clip ${i + 1}`}
                  onClick={() => onEffect(clip.id)}>
                  {name ? <><Sparkles />{name}</> : <><Plus /><span>Effect</span></>}
                </button>
              );
            })}
          </div>

          <div className="sv-row sv-row-text">
            {variant.text.map((t) => {
              const selected = selection?.kind === 'text' && selection.id === t.id;
              return (
                <div key={t.id} className="sv-text-block" data-selected={selected || undefined} style={{ left: t.start * pps, width: Math.max(18, t.duration * pps) }}>
                  <button type="button" className="sv-text-body" aria-label={`Text: ${t.content}`} onClick={() => onSelect({ kind: 'text', id: t.id })} onPointerDown={textDrag(t.id, 'move')}>
                    <Type /><span>{t.content.replace(/\n/g, ' · ') || 'Empty text'}</span>
                  </button>
                  <span className="sv-trim sv-trim-text" onPointerDown={textDrag(t.id, 'resize')} aria-hidden="true" />
                </div>
              );
            })}
          </div>

          <div className="sv-row sv-row-audio">
            <button type="button" className="sv-audio-bar" data-selected={selection?.kind === 'audio' || undefined} data-has={musicName ? true : undefined}
              style={{ width: Math.max(total * pps, 60) }} onClick={() => onSelect({ kind: 'audio' })}>
              <Music2 />{musicName ?? 'Add music'}
              {variant.audio?.beatSync && musicName ? <small>Beat sync</small> : null}
            </button>
          </div>

          <div className="sv-playhead" style={{ left: playhead * pps }} aria-hidden="true"><i /></div>
        </div>
      </div>
    </div>
  );
}

/** Pointer drag starter that ignores tiny moves, so a click still selects. */
function dragStarter(onMove: (dx: number, first: boolean) => void) {
  return (event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    const startX = event.clientX;
    let first = true;
    let moved = false;
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => {
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) < 4) return;
      moved = true;
      onMove(dx, first);
      first = false;
    };
    const up = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up); };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };
}
