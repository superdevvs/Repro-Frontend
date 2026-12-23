import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, MoveHorizontal, Pause, Play, X } from 'lucide-react';
import {
  useCallback, useEffect, useLayoutEffect, useRef, useState,
  type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode,
} from 'react';
import './mobileCardStack.css';

export interface MobileCardStackProps {
  position: number;
  total: number;
  labels: string[];
  className: string;
  children: ReactNode;
  onAdvance: () => void;
  paused?: boolean;
  locked?: boolean;
  seconds: number;
}

const nativeControls = 'video, input, textarea, select, [contenteditable=true]';
const exitMs = 190;
type Gesture = { id: number; x: number; y: number; axis?: 'x' | 'y' };

function useIdleCountdown(seconds: number, stopped: boolean, finish: () => void) {
  const [remaining, setRemaining] = useState(seconds * 1000);
  const balance = useRef(seconds * 1000);
  useEffect(() => {
    balance.current = seconds * 1000;
    setRemaining(balance.current);
  }, [seconds]);
  useEffect(() => {
    if (stopped || seconds <= 0) return;
    const end = Date.now() + balance.current;
    const tick = window.setInterval(() => setRemaining(Math.max(0, end - Date.now())), 100);
    const timeout = window.setTimeout(() => {
      setRemaining(0);
      finish();
    }, balance.current);
    return () => {
      balance.current = Math.max(0, end - Date.now());
      window.clearTimeout(timeout);
      window.clearInterval(tick);
    };
  }, [stopped, seconds, finish]);
  return remaining;
}

// The parent keys this frame by card ID. Previews are purely decorative so the
// hidden cards never mount their controls, start playback or send requests.
export function MobileCardStack({
  position, total, labels, className, children, onAdvance, seconds, paused, locked,
}: MobileCardStackProps) {
  const front = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const swallowClick = useRef(false);
  const advancing = useRef(false);
  const exitTimer = useRef<number>();
  const idleTimer = useRef<number>();
  const [phase, setPhase] = useState<'idle' | 'dragging' | 'exiting'>('idle');
  const [manualPause, setManualPause] = useState(false);
  // Mobile Safari can have a visible page without desktop-style window focus.
  const [away, setAway] = useState(() => document.hidden);
  const [engaged, setEngaged] = useState(false);
  const [editing, setEditing] = useState(false);
  const next = useRef(onAdvance);

  useLayoutEffect(() => { next.current = onAdvance; }, [onAdvance]);
  const settle = useCallback(() => {
    if (gesture.current?.axis === 'x') swallowClick.current = true;
    gesture.current = null;
    if (!advancing.current) {
      front.current?.style.removeProperty('transform');
      setPhase('idle');
    }
    setEngaged(false);
  }, []);

  useEffect(() => {
    const leave = () => { setAway(true); settle(); };
    const visibility = () => {
      if (document.hidden) leave();
      else setAway(false);
    };
    window.addEventListener('blur', leave);
    window.addEventListener('focus', visibility);
    window.addEventListener('pageshow', visibility);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', leave);
      window.removeEventListener('focus', visibility);
      window.removeEventListener('pageshow', visibility);
      document.removeEventListener('visibilitychange', visibility);
      window.clearTimeout(exitTimer.current);
      window.clearTimeout(idleTimer.current);
    };
  }, [settle]);

  useLayoutEffect(() => {
    if (!locked) return;
    window.clearTimeout(exitTimer.current);
    advancing.current = false;
    settle();
  }, [locked, settle]);

  const advance = useCallback((direction = -1) => {
    if (advancing.current || locked) return;
    advancing.current = true;
    gesture.current = null;
    setPhase('exiting');
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      next.current();
      return;
    }
    if (front.current) {
      front.current.style.transform = 'translate3d(' + direction * 115 + 'vw,0,0) rotate(' + direction * 9 + 'deg)';
    }
    exitTimer.current = window.setTimeout(() => next.current(), exitMs);
  }, [locked]);
  const stopped = Boolean(paused || locked || manualPause || away || engaged || editing || phase !== 'idle');
  const remaining = useIdleCountdown(seconds, stopped, advance);

  const activity = () => {
    setEngaged(true);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => {
      if (!gesture.current) setEngaged(false);
    }, 900);
  };
  const start = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (locked || advancing.current || event.button > 0) return;
    if (event.isPrimary === false) { settle(); return; }
    swallowClick.current = false;
    const native = (event.target as Element).closest(nativeControls);
    gesture.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      axis: native ? 'y' : undefined,
    };
    window.clearTimeout(idleTimer.current);
    setEngaged(true);
  };
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId || drag.axis === 'y') return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.3) {
        drag.axis = 'y';
        swallowClick.current = true;
        return;
      }
      drag.axis = 'x';
      swallowClick.current = true;
      setPhase('dragging');
      if (event.isTrusted && event.currentTarget.hasPointerCapture?.(drag.id) === false) {
        event.currentTarget.setPointerCapture?.(drag.id);
      }
    }
    const rotate = Math.max(-9, Math.min(9, dx * 0.043));
    event.currentTarget.style.transform = 'translate3d(' + dx + 'px,0,0) rotate(' + rotate + 'deg)';
  };
  useEffect(() => {
    const release = (event: PointerEvent) => {
      const drag = gesture.current;
      if (!drag || drag.id !== event.pointerId) return;
      const distance = event.clientX - drag.x;
      const threshold = Math.max(52, Math.min(90, (front.current?.offsetWidth || 320) * .21));
      if (event.type === 'pointerup' && drag.axis === 'x' && Math.abs(distance) >= threshold) {
        advance(Math.sign(distance));
      } else {
        settle();
      }
    };
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    return () => {
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
    };
  }, [advance, settle]);

  const behind = labels.slice(position, Math.min(total, position + 2));
  const last = position >= total;
  const blocked = Boolean(locked || phase === 'exiting');
  const elapsed = seconds > 0 ? 1 - remaining / (seconds * 1000) : 0;
  return (
    <div className="mobile-card-stack" data-testid="mobile-card-stack" data-state={phase}
      data-position={position} data-depth={behind.length} data-paused={stopped} data-single={total === 1}
      style={{ '--deck-depth': behind.length } as CSSProperties}>
      {total > 1 && (
        <div className="mobile-card-controls">
          {seconds > 0 && (
            <button type="button" data-testid="mobile-card-pause" disabled={blocked}
              aria-label={manualPause ? 'Resume timer' : 'Pause timer'}
              onClick={() => setManualPause(value => !value)}>
              {manualPause ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />}
              <span aria-hidden>{Math.ceil(remaining / 1000)}s</span>
            </button>
          )}
          <span className="mobile-card-progress" aria-hidden>
            {Array.from({ length: total }, (_, i) => (
              <span key={i}><i style={{ transform: 'scaleX(' + (i < position - 1 ? 1 : i === position - 1 ? elapsed : 0) + ')' }} /></span>
            ))}
          </span>
          <span className="mobile-card-count" role="status" aria-atomic="true">
            <span className="sr-only">Card </span>{position} of {total}
          </span>
          <Dialog.Close type="button" className="mobile-card-close-all" data-testid="mobile-card-close-all" disabled={blocked}>
            Close all <X size={15} aria-hidden />
          </Dialog.Close>
        </div>
      )}
      <div className="mobile-card-stage">
        {behind.map((label, i) => (
          <div key={i} className="mobile-card-back" data-testid="mobile-card-back"
            aria-hidden="true" data-label={label} data-layer={i + 1} />
        ))}
        <div ref={front} data-testid="mobile-card-front" className={'mobile-card-front ' + className}
          onPointerDownCapture={start} onPointerMoveCapture={move} onScrollCapture={activity}
          onFocusCapture={e => setEditing(e.target.matches('input,textarea,select,[contenteditable=true]'))}
          onBlurCapture={() => setEditing(false)}
          onKeyDownCapture={() => { swallowClick.current = false; activity(); }}
          onClickCapture={e => {
            if (locked || swallowClick.current || advancing.current) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}>
          {children}
        </div>
      </div>
      {total > 1 && (
        <div className="mobile-card-navigation">
          <span aria-hidden><MoveHorizontal size={19} /> Swipe to {last ? 'finish' : 'continue'}</span>
          <button type="button" data-testid="mobile-card-next" disabled={blocked} onClick={() => advance()}>
            {last ? 'Done' : 'Next'} <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
