import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { hasClientBookingLogin, takeClientBookingLogin } from '../utils/clientBookingLogin';
import calendar from './booking-calendar.svg';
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
  const title = useRef<HTMLHeadingElement>(null);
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
        <Dialog.Overlay className="fixed inset-0 booking-prompt-scrim" />
        <Dialog.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            title.current?.focus();
          }}
          className="fixed left-1/2 top-1/2 booking-prompt-dialog -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[24px] border border-white/70 bg-background shadow-2xl outline-none"
        >
          <div className="booking-prompt-hero relative overflow-hidden px-5 py-10 sm:px-10 sm:py-14">
            <img alt="" src={calendar} className="absolute bottom-0 right-0 booking-prompt-calendar sm:right-3" />
            <p className="mb-3 text-sm font-semibold booking-prompt-label sm:text-base">Book a shoot</p>
            <Dialog.Title ref={title} tabIndex={-1} className="relative outline-none booking-prompt-title font-bold">
              Ready for your<br />next listing?
            </Dialog.Title>
          </div>
          <div className="space-y-6 p-5 sm:px-9 sm:py-7">
            <Dialog.Description className="text-[15px] leading-6 text-muted-foreground sm:text-base">
              You have no shoots scheduled. Choose a date and time for your next shoot.
            </Dialog.Description>
            <div className="flex items-center justify-between gap-2">
              <Dialog.Close className="rounded-full py-3 text-sm font-medium text-muted-foreground hover:text-foreground sm:text-base">
                Maybe later
              </Dialog.Close>
              <button
                type="button"
                className="rounded-full booking-prompt-action px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 sm:px-8 sm:text-base"
                onClick={() => { setOpen(false); onBook(); }}
              >
                Book a shoot
              </button>
            </div>
          </div>
          <Dialog.Close aria-label="Close" className="absolute right-2 top-2 grid size-10 place-items-center rounded-full booking-prompt-close hover:bg-white/60">
            <X size={22} strokeWidth={1.6} />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
