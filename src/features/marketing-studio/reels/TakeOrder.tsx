import { Check, ChevronLeft } from 'lucide-react';
import { StudioImage } from '@/components/studio/v4/StudioImage';
import type { V4Workspace } from '@/components/studio/v4/types';
import type { VideoEffectPreset, VideoFunding, VideoPrice } from '@/features/studio-video/types';
import { handFinishedMap, mapNotice, type Master, type ReelFloorplan } from './continuous';
import { TakeReview } from './takeReview';
import { OrderPresenter } from './OrderPresenter';
import type { Casting } from './PresenterControls';

const dollars = (c: number) => '$' + (c / 100).toFixed(2);

type Props = {
  job: V4Workspace;
  active: boolean;
  busy: boolean;
  locked: boolean;
  staff: boolean;
  available: boolean;
  ai: VideoEffectPreset[];
  cast: Casting;
  plan?: ReelFloorplan;
  quote?: VideoPrice;
  payment?: string;
  master?: Master;
  autoAttach: boolean;
  replacesFootage: boolean;
  shotCount: number;
  index: number;
  onBack: () => void;
  onQuote: () => void;
  onSubmit: (funding?: VideoFunding) => void;
  onPayment: () => void;
  onRefresh: () => void;
  onCancel: () => void;
  take: (ids: string[], start: number) => void;
};

export function TakeOrder({
  job, active, busy, locked, staff, available, ai, cast, plan, quote, payment, master,
  autoAttach, replacesFootage, shotCount, index, onBack, onQuote, onSubmit, onPayment,
  onRefresh, onCancel, take,
}: Props) {
  const variant = job.config.timeline?.variants[0];
  const tour = job.config.timeline?.continuousReel;
  // Older render-only jobs can be reopened for comparison but cannot deliver AI takes.
  const canResume =
    available &&
    variant?.name === 'Reel takes' &&
    variant.clips.length > 0 &&
    variant.clips.every(
      ({ effect }) =>
        effect &&
        ('prompt' in effect ? !!effect.prompt.trim() : ai.some((item) => item.slug === effect.preset)),
    );
  const clips =
    job?.status === 'completed'
      ? job.config.timeline?.variants.flatMap((v) => v.clips).filter((c) => job.videoFiles?.clips?.[c.id]) ||
        []
      : [];

  return (
    <>
      <div className="rs-row">
        <button disabled={busy} onClick={onBack}>
          <ChevronLeft /> {autoAttach && job.status === 'draft' ? 'Edit scenes' : 'Library'}
        </button>
        <b>{job.name}</b>
      </div>
      {(!staff || job.status !== 'draft') && (
        <p>
          {job.status} {active && ' · ' + (job.progress || 0) + '%'} · {job.media.length} photos
        </p>
      )}
      {staff && active && (
        <progress
          className="rs-staff-progress"
          aria-label="Reel generation"
          max={100}
          value={job.progress || undefined}
        />
      )}
      {job.status === 'draft' && canResume && (
        <>
          {tour && (
            <section className="rs-take-note">
              <strong>One continuous 30s tour · 720p · 9:16</strong>
              {tour.floorplanMediaId && (
                <p>
                  Floor plan ·{' '}
                  {plan && tour.floorplanMediaId === 'file:' + plan.fileId
                    ? plan.name
                    : tour.floorplanMediaId}
                </p>
              )}
              {handFinishedMap(tour.templateId) && <p>{mapNotice}</p>}
              {tour.direction && <p>{tour.direction}</p>}
              <p>
                {tour.beats.length} editable scenes · {job.media.length} photos · Ambient sound
              </p>
            </section>
          )}
          <OrderPresenter clips={variant.clips} cast={cast} />
          <TakeReview job={job} />
          {!locked && autoAttach && (
            <p className={staff ? 'rs-staff-auto' : 'rs-take-note'}>
              {staff
                ? 'Keep this window open to add the tour automatically.'
                : 'After approval, keep this window open to add ' +
                  (tour ? 'the full tour' : 'the finished takes') +
                  ' to your timeline.'}
              {replacesFootage &&
                ' This replaces the footage in the selected shots. You can undo the change in the editor.'}
            </p>
          )}
        </>
      )}
      {job.status === 'draft' && !quote && !canResume && (
        <p>To create new takes, go back and choose the photos and camera movement for this reel.</p>
      )}
      {job.status === 'draft' && !locked && !quote && canResume && (
        <button disabled={busy} onClick={onQuote}>
          Check total
        </button>
      )}
      {!locked &&
        quote &&
        (quote.required ? (
          quote.available ? (
            <>
              <h3>Video order · {dollars(quote.pricing.totalPriceCents)}</h3>
              <p>
                Separate from your Robbie edit. Credit is reserved until the video finishes. Keep this
                editor open during card checkout.
              </p>
              <div className="rs-row">
                <button
                  disabled={busy || !quote.credits.available}
                  className="rs-primary"
                  onClick={() => onSubmit('credits')}
                >
                  Use editing credit · {dollars(quote.pricing.totalPriceCents)}
                </button>
                <button
                  disabled={busy || !quote.card.available}
                  onClick={() => onSubmit('card')}
                >
                  Pay by card
                </button>
              </div>
              <p>Editing credit available · {dollars(quote.credits.availableCents)}</p>
            </>
          ) : (
            <p>Checkout is unavailable. Your video order is still a draft.</p>
          )
        ) : staff ? (
          <div className="rs-staff-action">
            <p>Uses provider resources. No client credits or card will be charged.</p>
            <button className="rs-primary" disabled={busy} onClick={() => onSubmit()}>
              Approve and generate tour
            </button>
          </div>
        ) : (
          <button className="rs-primary" disabled={busy} onClick={() => onSubmit()}>
            {tour ? 'Approve and generate tour' : 'Generate takes'}
          </button>
        ))}
      {active && (
        <>
          <p role="status">
            {autoAttach && job.generation?.phase !== 'payment'
              ? tour
                ? 'Keep this window open to add all scenes to your timeline. You can also reopen the tour in Studio takes.'
                : 'Keep this window open to add your takes automatically. If you leave, reopen this order in Studio takes.'
              : 'Reopen this project in Studio takes to check progress later.'}
          </p>
          {!locked &&
            job.generation?.phase === 'payment' &&
            (payment ? (
              <a href={payment} target="_blank" rel="noreferrer">
                Open secure card checkout ↗
              </a>
            ) : (
              <button disabled={busy} onClick={onPayment}>
                Get payment link
              </button>
            ))}
          <div className="rs-row">
            <button disabled={busy} onClick={onRefresh}>
              Refresh
            </button>
            <button disabled={busy} onClick={onCancel}>
              Cancel generation
            </button>
          </div>
        </>
      )}
      {job.status === 'failed' && (
        <p role="alert">Creation failed. Review the original job in Listing Studio before retrying.</p>
      )}
      {job.status === 'completed' &&
        (tour ? (
          master ? (
            <>
              <video
                className="rs-tour-playback"
                controls
                playsInline
                preload="metadata"
                src={job.videoFiles.clips[master.source.id]}
              />
              <p>
                Check the room sequence, continuity and property details before sharing. This replaces the
                current timeline. You can undo the change.
              </p>
              <button className="rs-primary" onClick={() => take([master.source.id], 0)}>
                <Check /> Use all {tour.beats.length} scenes
              </button>
            </>
          ) : (
            <p role="alert">
              The saved tour is missing its film or scene timings. Reopen the order to check again.
            </p>
          )
        ) : !clips.length ? (
          <p>This project has no individual generated takes.</p>
        ) : (
          <>
            <p>
              Check walls, proportions and listing details against the original. Disclose virtual staging
              before sharing.
            </p>
            {clips.map((c, i) => (
              <div className="rs-compare" key={c.id}>
                <StudioImage
                  src={job.media.find((m) => m.id === c.mediaId)?.thumbnailUrl}
                  alt="Original photo"
                />
                <video controls playsInline muted preload="metadata" src={job.videoFiles.clips[c.id]} />
                <button onClick={() => take([c.id], index)}>
                  <Check /> Use take {i + 1}
                </button>
              </div>
            ))}
            {clips.length === shotCount && clips.length > 1 && (
              <button
                className="rs-primary"
                onClick={() =>
                  take(
                    clips.map((c) => c.id),
                    0,
                  )
                }
              >
                Replace all shots
              </button>
            )}
          </>
        ))}
    </>
  );
}
