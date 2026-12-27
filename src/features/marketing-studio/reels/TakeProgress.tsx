import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  CircleStop,
  Clock3,
  CreditCard,
  ExternalLink,
  Film,
  Images,
  Info,
  Library,
  Play,
  RefreshCw,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { StudioImage } from '@/components/studio/v4/StudioImage';
import type { V4Workspace } from '@/components/studio/v4/types';
import './takeProgress.css';

type Props = {
  job: V4Workspace;
  busy: boolean;
  locked: boolean;
  autoAttach: boolean;
  payment?: string;
  onPayment: () => void;
  onBack: () => void;
  onRefresh: () => void;
  onCancel: () => void;
  onNotify: (enabled: boolean) => void;
};

function stage(job: V4Workspace) {
  switch (job.generation?.phase) {
    case 'payment':
      return 'Waiting for payment';
    case 'submitting':
      return 'Preparing photos';
    case 'rendering':
      return 'Rendering video';
    default:
      if (job.status === 'preparing') return 'Preparing photos';
      return job.config.timeline?.continuousReel ? 'Generating your Reel' : 'Generating takes';
  }
}

export function TakeProgress({
  job,
  busy,
  locked,
  autoAttach,
  payment,
  onPayment,
  onBack,
  onRefresh,
  onCancel,
  onNotify,
}: Props) {
  const [confirm, setConfirm] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const tour = job.config.timeline?.continuousReel;
  const awaitingPayment = job.generation?.phase === 'payment';
  const canNotify =
    job.status === 'generating' &&
    !awaitingPayment &&
    job.operationReceipt?.type === 'generate' &&
    !!job.operationReceipt.id &&
    job.version != null &&
    job.config.timeline?.variants[0]?.name === 'Reel takes' &&
    typeof job.videoNotificationEnabled === 'boolean';
  const subscribed = canNotify && job.videoNotificationEnabled === true;
  const progress = Number.isFinite(job.progress)
    ? Math.max(0, Math.min(100, Math.round(job.progress!)))
    : null;
  const photos = job.media.filter((m) => m.thumbnailUrl && m.kind !== 'video').slice(0, 3);
  const seconds = tour && Math.round(tour.beats.reduce((sum, beat) => sum + beat.seconds, 0));

  useEffect(() => {
    if (confirm) keep.current?.focus();
  }, [confirm]);

  function dismiss() {
    setConfirm(false);
    cancel.current?.focus();
  }

  return (
    <section
      className="rs-generation"
      aria-label="Generation details"
      aria-busy={busy}
      data-waiting={awaitingPayment}
      onKeyDownCapture={(event) => {
        if (confirm && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          dismiss();
        }
      }}
    >
      <div className="rg-feature">
        <div className="rg-stack" aria-hidden="true">
          {photos.map((media, i) => (
            <StudioImage key={media.id} src={media.thumbnailUrl} loading="eager" alt="" data-layer={i} />
          ))}
          <span className="rg-orbit">{awaitingPayment ? <CreditCard /> : <Sparkles />}</span>
        </div>
        <div className="rg-detail">
          <div className="rg-stage">
            <span role="status">{stage(job)}</span>
            {!awaitingPayment && progress != null && <strong>{progress}%</strong>}
          </div>
          <h3>{tour?.title || job.name.replace(/^Takes · /, '')}</h3>
          <div className="rg-meta">
            <span>
              <Images /> {job.media.length} {job.media.length === 1 ? 'photo' : 'photos'}
            </span>
            {tour && (
              <span>
                <Film /> {tour.beats.length} scenes
              </span>
            )}
            {!!seconds && (
              <span>
                <Clock3 /> {seconds}s
              </span>
            )}
          </div>
          {!awaitingPayment && (
            <div
              role="progressbar"
              aria-label="Reel generation"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress ?? undefined}
              className="rg-track"
            >
              <span style={progress == null ? undefined : { width: progress + '%' }} />
            </div>
          )}
        </div>
      </div>
      {!locked &&
        awaitingPayment &&
        (payment ? (
          <a className="rg-pay" href={payment} target="_blank" rel="noreferrer">
            <ExternalLink /> Open secure card checkout
          </a>
        ) : (
          <button type="button" disabled={busy} onClick={onPayment}>
            <CreditCard /> Get payment link
          </button>
        ))}
      <div className="rg-message" data-subscribed={subscribed} role="status">
        {subscribed ? <Check /> : <Info />}
        <p>
          {subscribed
            ? 'You can close this window. Your Dashboard alert will reopen this order when it finishes.'
            : awaitingPayment
              ? 'Generation starts after payment is confirmed.'
              : autoAttach
                ? tour
                  ? canNotify
                    ? 'Stay here to add scenes automatically, or choose Notify me and come back later.'
                    : 'Keep this window open to add the scenes automatically.'
                  : 'Keep this window open to add your takes automatically, or return later in Studio takes.'
                : 'You can leave this window and return to the order in Studio takes.'}
        </p>
      </div>
      <div className="rg-actions">
        <button type="button" disabled={busy} onClick={onBack}>
          <Library /> Library
        </button>
        <button type="button" disabled={busy} onClick={onRefresh}>
          <RefreshCw className={busy ? 'rg-busy' : undefined} /> Refresh
        </button>
        <button
          ref={cancel}
          type="button"
          className="rg-cancel"
          disabled={busy}
          aria-expanded={confirm}
          onClick={() => setConfirm(!confirm)}
        >
          <CircleStop /> Cancel generation
        </button>
        {canNotify && (
          <button
            type="button"
            className="rg-notify"
            aria-pressed={subscribed}
            title={
              subscribed
                ? 'Turn off this notification'
                : 'Get a Dashboard notification when this order finishes'
            }
            disabled={busy}
            onClick={() => {
              setConfirm(false);
              onNotify(!subscribed);
            }}
          >
            {subscribed ? <BellRing /> : <Bell />} {subscribed ? 'Alert on' : 'Notify me'}
          </button>
        )}
      </div>
      {confirm && (
        <div role="group" aria-label="Confirm cancellation" className="rg-confirm">
          <strong>
            <TriangleAlert /> Cancel this generation?
          </strong>
          <button type="button" ref={keep} onClick={dismiss} disabled={busy}>
            <Play /> Keep going
          </button>
          <button type="button" className="rg-cancel" onClick={onCancel} disabled={busy}>
            <CircleStop /> Yes, cancel
          </button>
        </div>
      )}
    </section>
  );
}
