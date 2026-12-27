import { Clapperboard, Film, ImagePlus, LoaderCircle, RefreshCw, Undo2 } from 'lucide-react';
import { Mark } from './ReelDock';
import type { ReactNode } from 'react';
import './remixControls.css';

type Props = {
  full: boolean;
  supportsReel: boolean;
  canChooseClip: boolean;
  scene: number;
  total: number;
  busy: boolean;
  ready: boolean;
  changeMode: (full: boolean) => void;
  choose: () => void;
  useSelected?: () => void;
  presenter?: ReactNode;
  guide?: ReactNode;
  plan?: {
    loading: boolean;
    available: number;
    used: number;
    variation: number;
    edited?: boolean;
    inspected: number;
    regenerate: () => void;
    undo?: () => void;
  };
};

export function RemixControls({
  full,
  supportsReel,
  canChooseClip,
  scene,
  total,
  busy,
  ready,
  changeMode,
  choose,
  useSelected,
  plan,
  presenter,
  guide,
}: Props) {
  const disabled = busy || plan?.loading;
  const one = plan?.available === 1;
  return (
    <div className="rs-remix-controls">
      <div className="rs-remix-options">
        {canChooseClip && (
          <div role="group" aria-label="Video length">
            <button type="button" aria-pressed={full} disabled={disabled} onClick={() => changeMode(true)}>
              <Film /> {supportsReel ? 'Full Reel · 30s' : 'All ' + total + ' shots'}
            </button>
            <button type="button" aria-pressed={!full} disabled={disabled} onClick={() => changeMode(false)}>
              <Clapperboard /> Only scene {scene + 1} · 5s
            </button>
          </div>
        )}
        {presenter}
        {useSelected && (
          <button type="button" disabled={disabled} onClick={useSelected}>
            Use selected media
          </button>
        )}
        <button type="button" disabled={busy} className={ready ? undefined : 'rs-primary'} onClick={choose}>
          <ImagePlus />
          {ready ? 'Change photos' : 'Choose photos'}
        </button>
      </div>
      <div className="rs-remix-summary">
        {canChooseClip && (
          <small>
            {!full
              ? 'One separately priced clip. The other scenes stay unchanged.'
              : supportsReel
                ? 'All ' + total + ' scenes in one video.'
                : 'Each scene is a separately priced 5-second clip.'}
          </small>
        )}
        {guide}
      </div>
      {plan && (ready || plan.loading) && (
        <div className="rs-remix-suggestion">
          <Mark />
          <div role="status">
            <strong>
              {plan.loading
                ? 'Robbie is comparing photos…'
                : plan.edited
                  ? 'Your scene plan'
                  : plan.variation
                    ? 'Robbie’s take ' + (plan.variation + 1)
                    : 'Robbie’s picks'}
            </strong>
            <small>
              {plan.loading
                ? 'Checking clarity and variety'
                : one
                  ? 'One photo · New camera moves'
                  : plan.used +
                    ' of ' +
                    plan.available +
                    ' photos' +
                    (plan.used < total ? ' · Views reused' : '')}
            </small>
          </div>
          {plan.loading ? (
            <LoaderCircle className="animate-spin" />
          ) : (
            <>
              {plan.undo && (
                <button
                  type="button"
                  className="rs-remix-undo"
                  disabled={busy}
                  onClick={plan.undo}
                  aria-label="Undo regeneration"
                  title="Undo regeneration"
                >
                  <Undo2 />
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={plan.regenerate}
                title={
                  one
                    ? 'Try new camera directions without ordering a video'
                    : 'Try another photo order and new camera directions without ordering a video'
                }
              >
                <RefreshCw /> Regenerate
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
