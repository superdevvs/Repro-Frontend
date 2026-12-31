import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, House, Layers, Printer, WandSparkles } from 'lucide-react';
import { Mark } from './RobbieMark';
import s from './MobileRobbieDock.module.css';

type Props = {
  studio: 'home' | 'social' | 'listing' | 'print' | 'other';
  listing?: string;
  draft: string;
  write: (text: string) => void;
  onSubmit: () => void;
  blocked?: boolean;
  readOnly?: boolean;
};

export function MobileRobbieDock({ studio, listing, draft, write, onSubmit, blocked, readOnly }: Props) {
  const social = studio !== 'listing';
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [expanded, setOpen] = useState(false);
  const open = expanded && !readOnly;
  const [composing, setComposing] = useState(false);
  const empty = !draft.trim();
  const href = (path: string) => '/marketing-studio' + path +
    (listing ? (path.includes('?') ? '&' : '?') + 'listing=' + encodeURIComponent(listing) : '');

  function collapse() {
    setOpen(false);
    setComposing(false);
    if (form.current?.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    if (!open) return;
    // Keep focus in the original tap so iOS can present its keyboard.
    input.current?.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    const dock = form.current?.parentElement;
    if (!viewport || !dock) return;
    const lift = () => {
      const inset = window.innerHeight - viewport.height - viewport.offsetTop;
      dock.style.setProperty('--keyboard', Math.max(0, inset) + 'px');
    };
    lift();
    viewport.addEventListener('resize', lift);
    viewport.addEventListener('scroll', lift);
    return () => {
      viewport.removeEventListener('resize', lift);
      viewport.removeEventListener('scroll', lift);
      dock.style.removeProperty('--keyboard');
    };
  }, [open]);

  useEffect(() => {
    if (!open || composing || !empty) return;
    const timer = window.setTimeout(collapse, 5000);
    return () => window.clearTimeout(timer);
  }, [open, composing, empty]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!form.current?.contains(event.target as Node)) collapse();
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  return (
    <nav className={s.dock} data-expanded={open} data-cinema-no-swipe="" aria-label="Marketing Studio">
      <Link aria-label="Marketing Studio home" aria-current={studio === 'home' ? 'page' : undefined} to={href('')}><House />Home</Link>
      <Link aria-label="Social Media Studio" aria-current={studio === 'social' ? 'page' : undefined}
        to={href('/social?view=home')}><Layers />Social</Link>
      <form
        className={s.composer}
        ref={form}
        aria-label={social ? 'Reel idea' : 'Photo edit request'}
        onKeyDown={event => {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) collapse();
        }}
        onSubmit={event => {
          event.preventDefault();
          if (!open || empty || composing || blocked) return;
          collapse();
          onSubmit();
        }}
      >
        <button type="button" className={s.toggle} ref={trigger} aria-controls={id} disabled={readOnly}
          title={readOnly ? 'Robbie is unavailable in read-only preview' : undefined}
          aria-expanded={open} aria-label={open ? 'Collapse Robbie' : 'Edit with Robbie'}
          onClick={() => open ? collapse() : setOpen(true)}>
          <Mark />
        </button>
        <input id={id} ref={input} aria-hidden={!open} disabled={!open} type="text" autoComplete="off" enterKeyHint="go"
          aria-label={social ? 'Your Reel idea' : 'Describe your edit'}
          placeholder="Edit with Robbie…" maxLength={social ? 1800 : 1200}
          value={readOnly ? '' : draft} onChange={event => { if (!readOnly) write(event.target.value); }}
          onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)} />
        <button type="submit" aria-hidden={!open} className={s.send} disabled={!open || empty || blocked}
          aria-label={social ? 'Start with Robbie' : 'Review your edit'}><ArrowUp size={20} /></button>
      </form>
      <Link aria-label="Print Studio" aria-current={studio === 'print' ? 'page' : undefined} to={href('/print')}><Printer />Print</Link>
      <Link aria-label="Listings" aria-current={studio === 'listing' ? 'page' : undefined} to="/marketing-studio/listing"><WandSparkles />Listing</Link>
    </nav>
  );
}
