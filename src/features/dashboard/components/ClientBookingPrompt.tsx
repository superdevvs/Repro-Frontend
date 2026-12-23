import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, CalendarDays, EyeOff, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { apiClient, getImpersonatedUserId } from '@/services/api';
import { PromptFrame, type CardPosition } from '@/features/checkins/PromptFrame';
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

  if (!open || !eligible || paused) return null;
  return <BookingCard close={() => setOpen(false)} onBook={() => { setOpen(false); onBook(); }} />;
}

interface BookingCardProps {
  close: () => void;
  onBook: () => void;
  deck?: CardPosition;
}

export function BookingCard({ close, onBook, deck }: BookingCardProps) {
  const { user, setUser, role, isImpersonating } = useAuth();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const client = useRef(user);
  useLayoutEffect(() => {
    client.current = role === 'client' && !isImpersonating ? user : null;
    return () => { client.current = null; };
  }, [user, role, isImpersonating]);

  async function hideReminder() {
    const id = client.current?.id;
    if (!id || saving || getImpersonatedUserId()) return;
    setSaving(true);
    setFailed(false);
    try {
      const { data } = await apiClient.put<{
        user?: { id: number | string; metadata?: { preferences?: { hideClientBookingPrompt?: boolean } } };
      }>('/profile', { preferences: { hideClientBookingPrompt: true } }, { timeout: 10000 });
      // A successful status alone does not confirm that the preference was saved.
      if (String(data.user?.id) !== String(id) || data.user?.metadata?.preferences?.hideClientBookingPrompt !== true) {
        throw new Error('Booking preference was not saved');
      }
      const current = client.current;
      if (current?.id !== id || getImpersonatedUserId()) return;
      // Patch just this preference in the latest session, preserving concurrent profile changes.
      setUser({ ...current, metadata: {
        ...current.metadata,
        preferences: { ...current.metadata?.preferences, hideClientBookingPrompt: true },
      } });
      close();
    } catch {
      if (client.current?.id === id) setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <PromptFrame className="client-prompt booking-prompt-dialog" deck={deck}
      seconds={12} close={close} locked={saving} paused={failed}>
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
            disabled={saving} onClick={onBook}>
            Book a shoot <ArrowRight size={18} aria-hidden />
          </button>
          <button type="button" className="client-prompt-link" disabled={saving} onClick={close}>Maybe later</button>
          {failed && <span className="booking-prompt-error" role="alert">Couldn’t save this choice. Try again.</span>}
          <button type="button" className="booking-prompt-hide" onClick={hideReminder} disabled={saving}>
            <EyeOff size={15} aria-hidden />
            {saving ? 'Saving…' : 'Don’t show this again'}
          </button>
        </div>
        <button type="button" disabled={saving} onClick={close} aria-label="Close" className="client-prompt-close">
          <X size={19} aria-hidden />
        </button>
      </div>
    </PromptFrame>
  );
}
