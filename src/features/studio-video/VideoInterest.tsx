import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowUpRight, Check, Mail, Sparkles, X } from 'lucide-react';
import { apiClient } from '@/services/api';
import { trackTelemetryAction } from '@/features/system-overview/telemetryClient';

export type InterestSource = 'studio' | 'reels' | 'video_editor' | 'holiday';
type Status = {
  interested: boolean;
  emailStatus?: 'pending' | 'queued' | 'sent' | 'failed' | 'skipped';
};

const endpoint = '/marketing-studio/video-interest';
const tiers = [['Starter', '20%'], ['Pro', '30%'], ['Studio', '50%']];

function OfferDialog({ source, onDone, onClose }: {
  source: InterestSource; onDone: () => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [state, setState] = useState<Status>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const saving = useRef(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    const request = new AbortController();
    setError('');
    apiClient.get<Status>(endpoint, { signal: request.signal }).then(({ data }) => {
      if (request.signal.aborted) return;
      setState(data);
      if (data.interested) onDone();
    }).catch(() => {
      if (!request.signal.aborted) setError('We couldn’t check your signup. Try again.');
    });
    return () => request.abort();
  }, [retry, onDone]);

  const submit = async () => {
    if (saving.current || !state || state.interested) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const { data } = await apiClient.post<Status>(endpoint, { consent: true, source });
      if (!data.interested) throw Error();
      setState(data);
      onDone();
    } catch {
      setError('We couldn’t confirm your signup. You can safely try again.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  return (
    <dialog className="sv-interest-dialog" ref={dialog} aria-labelledby={title} onCancel={onClose}>
      <div className="sv-interest-body">
        <div className="sv-interest-bar">
          <span><Sparkles size={15} aria-hidden /> Early subscriber offer</span>
          <button type="button" aria-label="Close offer" onClick={onClose}><X size={17} /></button>
        </div>
        {state?.interested ? (
          <>
            <h2 id={title}>You’re on the list</h2>
            <p role="status">{state.emailStatus === 'sent' ? 'We sent the offer to your account email.' :
              state.emailStatus === 'queued' ? 'Your offer email is queued.' :
                state.emailStatus === 'failed' || state.emailStatus === 'skipped' ?
                  'Your interest is saved. We couldn’t send the email.' :
                  'We saved your request for one email when the offer is ready.'}</p>
            <p>Your subscription hasn’t changed.</p>
            <button type="button" className="sv-interest-submit" onClick={onClose}><Check size={16} /> Done</button>
          </>
        ) : (
          <>
            <h2 id={title}>Get more in your first month</h2>
            <p>Preview the extra usage planned for new subscriptions.</p>
            <div className="sv-interest-annual"><span>Any annual plan</span><strong>+100%</strong></div>
            <div className="sv-interest-monthly">
              {tiers.map(([plan, bonus]) => <div key={plan}><span>{plan} monthly</span><strong>+{bonus}</strong></div>)}
            </div>
            <p>One bonus applies for the first month only. Annual and monthly bonuses don’t combine.</p>
            <p>We’ll send one email to your account address when the offer is ready. This won’t start a subscription.</p>
            {error && <p role="alert">{error}</p>}
            {!state && error ?
              <button className="sv-interest-submit" type="button" onClick={() => setRetry(n => n + 1)}>Retry</button> :
              <button type="button" className="sv-interest-submit" disabled={!state || busy} onClick={submit}>
                <Mail size={16} />{!state ? 'Checking…' : busy ? 'Saving…' : 'Email me the offer'}
              </button>}
          </>
        )}
      </div>
    </dialog>
  );
}

export function VideoInterest({ source }: { source: InterestSource }) {
  const [open, toggle] = useState(false);
  const [joined, setJoined] = useState(false);
  const accepted = useCallback(() => setJoined(true), []);
  return (
    <>
      <button type="button" className="sv-interest" onClick={() => {
        toggle(true);
        trackTelemetryAction('studio_video_offer_opened', { source });
      }}>
        {joined ? <><Check size={14} /> On the list</> : <>I’m interested <ArrowUpRight size={15} /></>}
      </button>
      {open && <OfferDialog source={source} onDone={accepted} onClose={() => toggle(false)} />}
    </>
  );
}
