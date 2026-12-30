import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ChevronRight, Pentagon, Scan, Undo2 } from 'lucide-react';
import { ReelDialog } from './ReelDialog';
import { clamp, type BeatFocus, type Shot } from './reelModel';
import './featurePicker.css';

const subjects = ['Feature', 'Chair', 'Table', 'Lamp', 'Sofa', 'Bed', 'Island', 'Chandelier'];
const pointLimit = 64;
type Box = Omit<BeatFocus, 'label'>;
type Props = {
  src?: string;
  focus?: BeatFocus;
  closing: boolean;
  patchShot: (changes: Partial<Shot>) => void;
  pause: () => void;
};

export function FeaturePicker({ src, focus, closing, patchShot, pause }: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = focus ? 'Change subject' : 'Choose subject';

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div className="rs-feature">
      <button type="button" ref={trigger} aria-haspopup="dialog" aria-label={title}
        aria-description={focus?.label || 'Camera only'} disabled={!src}
        onClick={() => { pause(); setOpen(true); }}>
        <Scan aria-hidden />
        <span><small>{title}</small><b>{focus?.label || 'Camera only'}</b></span>
        <ChevronRight aria-hidden />
      </button>
      {focus && (
        <button type="button" onClick={() => patchShot({ focus: undefined })}>Camera only</button>
      )}
      {open && src && (
        <ReelDialog title={title} close={close}>
          <SubjectArea src={src} focus={focus} closing={closing} cancel={close}
            apply={next => { patchShot({ focus: next, focalX: undefined, focalY: undefined }); close(); }} />
        </ReelDialog>
      )}
    </div>
  );
}

function frame(x: number, y: number, width: number, height: number): Box {
  const w = clamp(width, 0.04, 1);
  const h = clamp(height, 0.04, 1);
  return { x: clamp(x, w / 2, 1 - w / 2), y: clamp(y, h / 2, 1 - h / 2), w, h };
}

function outlineBox(points: number[]): Box | undefined {
  if (points.length < 6 || points.length > pointLimit * 2) return;
  let left = 1, right = 0, top = 1, bottom = 0, area = 0;
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i], y = points[i + 1], next = (i + 2) % points.length;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    area += x * points[next + 1] - y * points[next];
  }
  if (right - left < 0.01 || bottom - top < 0.01 || Math.abs(area) < 1e-8) return;
  return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top, outline: points };
}

function Outline({ points }: { points: number[] }) {
  const corners = Array.from({ length: points.length / 2 }, (_, i) => [points[i * 2], points[i * 2 + 1]]);
  return (
    <svg className="rs-subject-outline" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={corners.map(p => p.join(',')).join(' ')}
        fill={corners.length >= 3 ? 'rgba(100,220,255,.2)' : 'none'}
        stroke="white" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      {corners.length >= 3 && <line x1={corners.at(-1)![0]} y1={corners.at(-1)![1]}
        x2={corners[0][0]} y2={corners[0][1]} stroke="white" strokeWidth={2}
        strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />}
      {corners.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={0.001} stroke={i ? 'white' : '#6af3ff'}
          strokeWidth={7} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

type AreaProps = Pick<Props, 'focus' | 'closing'> & {
  src: string;
  apply: (focus: BeatFocus) => void;
  cancel: () => void;
};

function SubjectArea({ src, focus, closing, apply, cancel }: AreaProps) {
  const [box, setBox] = useState<Box | undefined>(focus);
  const [tracing, trace] = useState(!!focus?.outline);
  const [points, setPoints] = useState(focus?.outline ?? []);
  const [cursor, moveCursor] = useState({ x: 0.5, y: 0.5 });
  // Retain the original bounds and detailed automatic contour until the user redraws it.
  const selection = tracing ? (points === focus?.outline ? focus : outlineBox(points)) : box;
  const contour = tracing ? points : box?.outline;
  const count = points.length / 2;
  const [label, setLabel] = useState(focus?.label || 'Feature');
  const [failed, fail] = useState(false);
  const start = useRef<{ id: number; x: number; y: number; previous?: Box }>();
  const choices = focus?.label && !subjects.includes(focus.label) ? [focus.label, ...subjects] : subjects;

  function addPoint(x: number, y: number) {
    setPoints(previous => previous.length >= pointLimit * 2 ? previous : [...previous, x, y]);
  }

  function cancelDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!start.current || start.current.id !== event.pointerId) return;
    setBox(start.current.previous);
    start.current = undefined;
  }

  function draw(event: PointerEvent<HTMLButtonElement>, begin = false) {
    const { pointerId, currentTarget } = event;
    const bounds = currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    const y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
    if (begin) {
      if (event.button !== 0 || start.current) return;
      currentTarget.setPointerCapture?.(pointerId);
      start.current = { id: pointerId, x, y, previous: box };
    }
    const anchor = start.current;
    if (!anchor || anchor.id !== pointerId) return;
    if (tracing) {
      moveCursor({ x, y });
      if (event.type === 'pointerup') {
        addPoint(x, y);
        start.current = undefined;
      }
      return;
    }
    const w = Math.abs(x - anchor.x);
    const h = Math.abs(y - anchor.y);
    if (Math.hypot(w * bounds.width, h * bounds.height) < 6) {
      setBox(frame(x, y, anchor.previous?.w ?? 0.25, anchor.previous?.h ?? 0.3));
    } else {
      setBox(frame((x + anchor.x) / 2, (y + anchor.y) / 2, w, h));
    }
    if (event.type === 'pointerup') start.current = undefined;
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>) {
    const dx = event.key === 'ArrowLeft' ? -0.02 : event.key === 'ArrowRight' ? 0.02 : 0;
    const dy = event.key === 'ArrowUp' ? -0.02 : event.key === 'ArrowDown' ? 0.02 : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    if (tracing) {
      moveCursor(({ x, y }) => ({ x: clamp(x + dx, 0, 1), y: clamp(y + dy, 0, 1) }));
      return;
    }
    const { x, y, w, h } = box ?? frame(0.5, 0.5, 0.25, 0.3);
    setBox(event.shiftKey ? frame(x, y, w + dx, h + dy) : frame(x + dx, y + dy, w, h));
  }

  return (
    <div className="rs-subject">
      <div className="rs-subject-tools" role="group" aria-label="Selection tool">
        <button type="button" aria-pressed={!tracing} onClick={() => trace(false)}><Scan />Box</button>
        <button type="button" aria-pressed={tracing} onClick={() => trace(true)}><Pentagon />Trace outline</button>
      </div>
      <p>
        {tracing ? 'Tap around the object’s edge. Use at least 3 points.' : 'Drag a box around one object, or tap to place it.'}
        {closing && ' The closing shot uses the subject for framing only.'}
      </p>
      <div className="rs-subject-stage">
        {failed ? <p role="alert">Couldn’t load this photo. Reopen the picker to retry.</p> : (
          <button type="button" className="rs-subject-photo" aria-label="Select subject area"
            aria-description={tracing ? 'Use arrow keys to move and Enter to add a point.' :
              'Use arrow keys to move. Hold Shift and use arrow keys to resize.'}
            onPointerDown={e => draw(e, true)} onPointerMove={e => { if (start.current) draw(e); }}
            onPointerUp={e => draw(e)}
            onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag}
            onKeyDown={keyboard}
            onClick={e => {
              if (e.detail) return;
              if (tracing) addPoint(cursor.x, cursor.y);
              else if (!box) setBox(frame(0.5, 0.5, 0.25, 0.3));
            }}>
            <img src={src} draggable={false} alt="" onError={() => fail(true)} />
            {tracing && <span className="rs-subject-cursor" style={{ left: cursor.x * 100 + '%', top: cursor.y * 100 + '%' }} />}
            {contour ? <Outline points={contour} /> : box && <span className="rs-subject-area" style={{
              left: (box.x - box.w / 2) * 100 + '%',
              top: (box.y - box.h / 2) * 100 + '%',
              width: box.w * 100 + '%',
              height: box.h * 100 + '%',
            }} />}
          </button>
        )}
      </div>
      {tracing && (
        <div className="rs-subject-points">
          <small role="status">{count > pointLimit ? 'Saved outline' : count + ' / ' + pointLimit + ' points'}</small>
          <button type="button" disabled={!count || count > pointLimit} onClick={() => setPoints(p => p.slice(0, -2))}>
            <Undo2 />Undo point
          </button>
          <button type="button" disabled={!count} onClick={() => setPoints([])}>Clear</button>
        </div>
      )}
      <label>Subject
        <select value={label} onChange={e => setLabel(e.target.value)}>
          {choices.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <div className="rs-subject-actions">
        <button type="button" onClick={cancel}>Cancel</button>
        <button type="button" className="rs-primary" disabled={!selection || failed}
          onClick={() => selection && apply({ ...selection, label })}>Apply subject</button>
      </div>
    </div>
  );
}
