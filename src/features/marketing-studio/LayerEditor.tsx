import { useRef, useState, type PointerEvent } from 'react';
import {
  GripVertical,
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  Type,
  RectangleHorizontal,
  Circle,
  Minus,
  PenTool,
  Tag,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
} from 'lucide-react';
import type { useLayers } from './useLayers';
import { LayerFontPicker } from './LayerFontPicker';
import { bound, makeLayer, stroke, type Layer } from './layers';
import css from './Layers.module.css';

type Controls = ReturnType<typeof useLayers>;
export function LayerHandles({
  tools,
  activate,
  inset,
}: {
  tools: Controls;
  activate: () => void;
  inset?: string;
}) {
  const { layers, select, selected, drawing, draw, add, edit, remove } = tools;
  const drag = useRef<{
    x: number;
    y: number;
    original: Layer;
    resize: boolean;
  }>();
  const [points, trace] = useState<number[][]>([]);
  const root = useRef<HTMLDivElement>(null);
  function point(e: PointerEvent) {
    const r = root.current!.getBoundingClientRect();
    return [bound((e.clientX - r.left) / r.width, 0, 1), bound((e.clientY - r.top) / r.height, 0, 1)];
  }
  return (
    <div className={css.handles} ref={root} style={{ inset }}>
      {layers.map((l) =>
        l.hidden || l.locked ? null : (
          <div
            role="button"
            aria-label={'Move ' + (l.text || l.kind)}
            tabIndex={0}
            key={l.id}
            className={css.box}
            data-active={selected === l.id}
            style={{
              left: l.x * 100 + '%',
              top: l.y * 100 + '%',
              width: l.w * 100 + '%',
              height: l.h * 100 + '%',
              transform: 'rotate(' + l.angle + 'deg)',
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              select(l.id);
              activate();
              e.currentTarget.setPointerCapture(e.pointerId);
              const [x, y] = point(e);
              drag.current = {
                x,
                y,
                original: l,
                resize: e.target !== e.currentTarget,
              };
            }}
            onPointerMove={(e) => {
              if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const { original: o, x, y, resize } = drag.current;
              const [a, b] = point(e);
              const dx = a - x,
                dy = b - y;
              const snap = (v: number, n: number) =>
                Math.abs(v + n / 2 - 0.5) < 0.008 ? 0.5 - n / 2 : bound(v, 0, 1 - n);
              if (resize)
                edit(l.id, {
                  w: bound(o.w + dx, 0.025, 1 - o.x),
                  h: bound(o.h + dy, 0.008, 1 - o.y),
                });
              else edit(l.id, { x: snap(o.x + dx, o.w), y: snap(o.y + dy, o.h) });
            }}
            onLostPointerCapture={() => (drag.current = undefined)}
            onFocus={() => select(l.id)}
            onKeyDown={(e) => {
              if (['[', ']', '{', '}'].includes(e.key)) {
                e.preventDefault();
                const up = e.key === ']' || e.key === '}';
                tools.move(e.shiftKey ? (up ? layers.length - 1 : 0) - tools.index : up ? 1 : -1);
                return;
              }
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
                e.preventDefault();
                tools.duplicate();
                return;
              }
              if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                remove();
              }
              if (!e.key.startsWith('Arrow')) return;
              e.preventDefault();
              const step = e.shiftKey ? 0.03 : 0.005;
              edit(l.id, {
                x: bound(
                  l.x + (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0),
                  0,
                  1 - l.w,
                ),
                y: bound(l.y + (e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0), 0, 1 - l.h),
              });
            }}
          >
            {selected === l.id && <i title="Resize" />}
          </div>
        ),
      )}
      {drawing && (
        <svg
          className={css.pen}
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            trace([point(e)]);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId) && points.length < 500)
              trace([...points, point(e)]);
          }}
          onPointerUp={() => {
            if (points.length > 1) add(stroke(points));
            trace([]);
            draw(false);
          }}
          onPointerCancel={() => {
            trace([]);
            draw(false);
          }}
        >
          <polyline
            points={points.map(([x, y]) => x * 1000 + ',' + y * 1000).join(' ')}
            stroke="#103d34"
            strokeWidth="6"
            fill="none"
          />
        </svg>
      )}
    </div>
  );
}
/** The grip owns touch gestures. The rest of each row remains scrollable. */
export function ReorderGrip({
  from,
  onMove,
  disabled,
  reversed = false,
}: {
  from: number;
  reversed?: boolean;
  onMove: (from: number, to: number) => void;
  disabled?: boolean;
}) {
  const over = useRef<HTMLElement>();
  const pointer = useRef<number>();
  function clear() {
    if (over.current) delete over.current.dataset.over;
    over.current = undefined;
  }
  return (
    <button
      type="button"
      className={css.grip}
      disabled={disabled}
      aria-label={reversed ? 'Reorder layer' : 'Reorder page'}
      title="Drag or use the up and down arrows to reorder"
      onKeyDown={(event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        const to = from + ((event.key === 'ArrowUp') === reversed ? 1 : -1);
        const list = event.currentTarget.closest('[data-sort-index]')?.parentElement;
        if (list?.querySelector('[data-sort-index="' + to + '"]')) onMove(from, to);
      }}
      data-disabled={!!disabled}
      onPointerDown={(event) => {
        if (disabled || event.pointerType === 'mouse' || !event.isPrimary) return;
        event.preventDefault();
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (pointer.current !== event.pointerId) return;
        const target = document
          .elementFromPoint(event.clientX, event.clientY)
          ?.closest<HTMLElement>('[data-sort-index]');
        clear();
        if (
          target &&
          target.parentElement === event.currentTarget.closest('[data-sort-index]')?.parentElement
        ) {
          target.dataset.over = 'true';
          over.current = target;
        }
      }}
      onPointerUp={(event) => {
        if (pointer.current !== event.pointerId) return;
        const to = Number(over.current?.dataset.sortIndex);
        clear();
        if (Number.isInteger(to) && to !== from && !disabled) onMove(from, to);
      }}
      onLostPointerCapture={() => {
        pointer.current = undefined;
        clear();
      }}
    >
      <GripVertical size={16} />
    </button>
  );
}

export function LayerPanel({
  tools,
  stackOnly = false,
  onEdit,
}: {
  tools: Controls;
  stackOnly?: boolean;
  onEdit?: () => void;
}) {
  const { layers, item: l, select, edit, add, move, remove, index, drawing, draw } = tools;
  const patch = (p: Partial<Layer>) => edit(l.id, p);
  return (
    <div className={css.panel} data-stack={stackOnly}>
      {!stackOnly && (
        <>
          <div className={css.tools}>
            {(
              [
                ['text', 'Text', Type],
                ['badge', 'Badge', Tag],
                ['rectangle', 'Block', RectangleHorizontal],
                ['ellipse', 'Oval', Circle],
                ['line', 'Line', Minus],
                ['path', 'Draw', PenTool],
              ] as const
            ).map(([kind, name, Icon]) => (
              <button
                key={kind}
                disabled={layers.length >= 60}
                onClick={() => {
                  draw(kind === 'path' && !drawing);
                  if (kind !== 'path') add(makeLayer(kind));
                }}
                aria-pressed={kind === 'path' && drawing}
              >
                <Icon size={16} />
                {name}
              </button>
            ))}
          </div>
          <small>
            {drawing
              ? 'Draw a stroke on the design.'
              : 'Drag a layer or use the arrow keys. Drag the corner to resize.'}
          </small>
          {l && (
            <fieldset disabled={l.locked} className={css.fields}>
              <div className={css.order}>
                <button
                  aria-label="Bring forward"
                  title="Move layer up · ]"
                  disabled={index === layers.length - 1}
                  onClick={() => move(1)}
                >
                  <ArrowUp size={15} />
                  Up
                </button>
                <button
                  aria-label="Send backward"
                  title="Move layer down · ["
                  disabled={!index}
                  onClick={() => move(-1)}
                >
                  <ArrowDown size={15} />
                  Down
                </button>
                <button
                  aria-label="Duplicate layer"
                  title="Duplicate layer"
                  disabled={layers.length >= 60}
                  onClick={tools.duplicate}
                >
                  <Copy size={15} />
                  Copy
                </button>
                <button aria-label="Delete layer" title="Delete layer" onClick={remove}>
                  <Trash2 size={15} />
                  Delete
                </button>
              </div>
              {l.text !== undefined && (
                <>
                  <textarea
                    aria-label="Layer text"
                    maxLength={450}
                    rows={2}
                    value={l.text}
                    onChange={(e) => patch({ text: e.target.value })}
                  />
                  <LayerFontPicker key={l.id} value={l.font} onChange={(font) => patch({ font })} />
                  <div className={css.bar}>
                    {(
                      [
                        ['bold', Bold],
                        ['italic', Italic],
                        ['underline', Underline],
                      ] as const
                    ).map(([key, Icon]) => (
                      <button
                        key={key}
                        aria-label={key}
                        aria-pressed={!!l[key]}
                        onClick={() => patch({ [key]: !l[key] })}
                      >
                        <Icon size={15} />
                      </button>
                    ))}
                    {(
                      [
                        ['left', AlignLeft],
                        ['center', AlignCenter],
                        ['right', AlignRight],
                      ] as const
                    ).map(([key, Icon]) => (
                      <button
                        key={key}
                        aria-label={'Align ' + key}
                        aria-pressed={(l.align || 'center') === key}
                        onClick={() => patch({ align: key })}
                      >
                        <Icon size={15} />
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className={css.bar}>
                <label>
                  Color
                  <input type="color" value={l.color} onChange={(e) => patch({ color: e.target.value })} />
                </label>
                {l.kind === 'badge' && (
                  <label>
                    Fill
                    <input type="color" value={l.fill} onChange={(e) => patch({ fill: e.target.value })} />
                  </label>
                )}
                <button aria-pressed={!!l.shadow} onClick={() => patch({ shadow: !l.shadow })}>
                  Shadow
                </button>
              </div>
              {(
                [
                  ['size', l.kind === 'path' ? 'Stroke' : 'Type size', 0.002, 0.2, 0.002],
                  ['tracking', 'Letter spacing', -0.05, 0.35, 0.005],
                  ['angle', 'Rotate', -180, 180, 1],
                  ['opacity', 'Opacity', 0, 1, 0.01],
                  ['w', 'Width', 0.02, 1 - l.x, 0.005],
                  ['h', 'Height', 0.005, 1 - l.y, 0.005],
                ] as const
              ).map(([key, label, min, max, step]) =>
                l[key] === undefined && !(key === 'tracking' && l.text !== undefined) ? null : (
                  <label className={css.meter} key={key}>
                    <span>{label}</span>
                    <output>
                      {key === 'angle'
                        ? Math.round(l[key]) + '°'
                        : Number(((l[key] ?? 0) * 100).toFixed(1)) + '%'}
                    </output>
                    <input
                      type="range"
                      aria-label={label}
                      style={{
                        background:
                          'linear-gradient(to right, var(--layer-fill) ' +
                          (100 * ((l[key] ?? 0) - min)) / (max - min) +
                          '%, transparent 0)',
                      }}
                      min={min}
                      max={max}
                      step={step}
                      value={l[key] ?? 0}
                      onChange={(e) => patch({ [key]: Number(e.target.value) })}
                    />
                  </label>
                ),
              )}
              <div className={css.bar}>
                <button onClick={() => patch({ x: (1 - l.w) / 2, y: (1 - l.h) / 2 })}>Center</button>
                <button disabled={!index} onClick={() => move(-index)}>
                  To back
                </button>
                <button
                  disabled={index === layers.length - 1}
                  onClick={() => move(layers.length - 1 - index)}
                >
                  To front
                </button>
              </div>
            </fieldset>
          )}
        </>
      )}
      {stackOnly ? (
        <div className={css.stackHeading}>
          <strong>
            {layers.length} {layers.length === 1 ? 'layer' : 'layers'}
          </strong>
          <small>Front to back</small>
        </div>
      ) : (
        !!layers.length && <strong>Layers · {layers.length}</strong>
      )}
      {stackOnly && !layers.length && <p>Add text or a shape in Elements to start building your layers.</p>}
      {layers
        .slice()
        .reverse()
        .map((a) => (
          <div
            className={css.bar}
            key={a.id}
            data-sort-index={layers.indexOf(a)}
            data-selected={l === a}
            draggable={!a.locked}
            onDragStart={(e) => {
              e.stopPropagation();
              e.dataTransfer.setData('application/x-studio-layer', a.id);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('application/x-studio-layer')) {
                e.preventDefault();
                e.currentTarget.dataset.over = 'true';
              }
            }}
            onDragLeave={(e) => {
              delete e.currentTarget.dataset.over;
            }}
            onDrop={(e) => {
              delete e.currentTarget.dataset.over;
              const id = e.dataTransfer.getData('application/x-studio-layer');
              if (!id) return;
              e.preventDefault();
              e.stopPropagation();
              tools.reorder(id, layers.indexOf(a));
            }}
          >
            <ReorderGrip
              reversed
              from={layers.indexOf(a)}
              onMove={(_, to) => tools.reorder(a.id, to)}
              disabled={a.locked}
            />
            <button className={css.name} aria-pressed={l === a} onClick={() => select(a.id)}>
              {a.text || a.kind}
            </button>
            <button
              aria-label={a.hidden ? 'Show layer' : 'Hide layer'}
              onClick={() => edit(a.id, { hidden: !a.hidden })}
            >
              {a.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
            <button
              aria-label={a.locked ? 'Unlock layer' : 'Lock layer'}
              onClick={() => edit(a.id, { locked: !a.locked })}
            >
              {a.locked ? <Lock size={14} /> : <Unlock size={14} />}
            </button>
          </div>
        ))}
      {stackOnly && !!layers.length && (
        <div className={css.stackActions}>
          <button
            aria-label="Bring forward"
            disabled={!l || l.locked || index === layers.length - 1}
            onClick={() => move(1)}
          >
            <ArrowUp size={16} /> Up
          </button>
          <button aria-label="Send backward" disabled={!l || l.locked || index <= 0} onClick={() => move(-1)}>
            <ArrowDown size={16} /> Down
          </button>
          <button aria-label="Delete layer" disabled={!l || l.locked} onClick={remove}>
            <Trash2 size={16} /> Delete
          </button>
          {onEdit && (
            <button disabled={!l || l.locked} onClick={onEdit}>
              Edit selected layer
            </button>
          )}
        </div>
      )}
    </div>
  );
}
