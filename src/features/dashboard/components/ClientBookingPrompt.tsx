import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, CalendarDays, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { hasClientBookingLogin, takeClientBookingLogin } from '../utils/clientBookingLogin';
import calendar from './booking-calendar.svg';
import { PromptDecor } from './PromptDecor';
import './clientBookingPrompt.css';

interface ClientBookingPromptProps {
  userId?: string | number | null;
  ready: boolean;
  eligible: boolean;
  paused: boolean;
  studioDue?: (signal: AbortSignal) => Promise<boolean>;
  onBook: () => void;
}

export function ClientBookingPrompt({ userId, ready, eligible, paused, studioDue, onBook }: ClientBookingPromptProps) {
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    setChecking(false);
    if (!eligible) setOpen(false);
    if (!ready || userId == null || paused || !hasClientBookingLogin(userId)) return;
    if (!eligible) {
      takeClientBookingLogin(userId);
      return;
    }
    const controller = new AbortController();
    const anotherDialog = () => document.querySelector(
      '[role="dialog"]:not([data-state="closed"]),[role="alertdialog"],[aria-modal="true"]'
    );
    let observer: MutationObserver | undefined;
    const waitUntilFree = (next: () => void) => {
      if (controller.signal.aborted) return;
      if (!anotherDialog()) return next();
      observer = new MutationObserver(() => {
        if (controller.signal.aborted || anotherDialog()) return;
        observer?.disconnect();
        next();
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true,
        attributeFilter: ['data-state', 'role', 'aria-modal'] });
    };
    const finish = (due: boolean) => waitUntilFree(() => {
      setChecking(false);
      if (takeClientBookingLogin(userId)) setOpen(!due);
    });
    waitUntilFree(() => {
      if (!studioDue) return finish(false);
      setChecking(true);
      void studioDue(controller.signal).catch(() => false).then(finish);
    });
    return () => {
      controller.abort();
      observer?.disconnect();
    };
  }, [userId, ready, eligible, studioDue, paused]);

  if (checking) return <span hidden data-checkin-busy="true" />;

  return (
    <Dialog.Root open={open && eligible && !paused} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="client-prompt-scrim" />
        <Dialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.target as HTMLElement).querySelector<HTMLElement>('h2')?.focus();
          }}
          className="client-prompt booking-prompt-dialog"
        >
          <BookingCard close={() => setOpen(false)} onBook={() => { setOpen(false); onBook(); }} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function BookingCard({ close, onBook }: { close: () => void; onBook: () => void }) {
  return (
    <div className="client-prompt-card">
      <header className="client-prompt-hero">
        <PromptDecor />
        <p className="client-prompt-label"><CalendarDays size={16} aria-hidden /> Book a shoot</p>
        <Dialog.Title tabIndex={-1}>Ready for your<br />next listing?</Dialog.Title>
        <img alt="" src={calendar} className="booking-prompt-calendar" />
      </header>
      <div className="booking-prompt-body">
        <Dialog.Description>
          You have no shoots scheduled. Choose a date and time for your next shoot.
        </Dialog.Description>
        <button type="button" className="client-prompt-cta"
          onClick={onBook}>
          Book a shoot <ArrowRight size={18} aria-hidden />
        </button>
        <button type="button" className="client-prompt-link" onClick={close}>Maybe later</button>
      </div>
      <button type="button" onClick={close} aria-label="Close" className="client-prompt-close">
        <X size={19} aria-hidden />
      </button>
    </div>
  );
}
