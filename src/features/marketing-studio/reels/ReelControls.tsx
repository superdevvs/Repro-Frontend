import { ChevronLeft, ChevronRight, Replace as ReplaceIcon } from 'lucide-react';
import { BeatPicker } from './BeatPicker';
import { FeaturePicker } from './FeaturePicker';
import { isBeat } from './beatMusic';
import { Framing, Thumb } from './ReelFrame';
import { isPhoto, clamp, effects, label, minimumShot, scores, shotName, sourceKey, type Recipe, type Shot } from './reelModel';

export function ReelControls({
  r,
  index,
  urls,
  tab,
  move,
  replace,
  patch,
  patchShot,
  pause,
  preview,
  playing,
}: {
  r: Recipe;
  index: number;
  urls: Record<string, string>;
  tab: string;
  move: (from: number, to: number) => void;
  replace: () => void;
  patch: (changes: Partial<Recipe>) => void;
  patchShot: (changes: Partial<Shot>) => void;
  pause: () => void;
  preview?: () => void;
  playing?: boolean;
}) {
  const shot = r.shots[index] || r.shots[0];
  const minLength = minimumShot(r);
  const caption = (
    <label>
      On-screen text
      <textarea
        rows={2}
        maxLength={100}
        value={shot?.line || ''}
        onFocus={pause}
        onChange={(e) => patchShot({ line: e.target.value })}
      />
    </label>
  );

  return (
    <div className="rs-controls">
      <div className="rs-row">
        <h3>
          Shot {index + 1} of {r.shots.length}
        </h3>
        <div className="rs-fill" />
        <button aria-label="Move earlier" disabled={!index} onClick={() => move(index, index - 1)}>
          <ChevronLeft />
        </button>
        <button
          aria-label="Move later"
          disabled={index === r.shots.length - 1}
          onClick={() => move(index, index + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      {tab === 'Shots' ? (
        <>
          <button className="rs-replace" onClick={replace}>
            <Thumb shot={shot} urls={urls} />
            <span>
              {shotName(shot)}
              <small>Replace footage</small>
            </span>
            <ReplaceIcon />
          </button>
          {caption}
          {isBeat(r) && isPhoto(shot) && (
            <FeaturePicker
              key={index + ':' + sourceKey(shot)}
              src={urls[sourceKey(shot)]}
              focus={shot.focus}
              closing={index === r.shots.length - 1}
              patchShot={patchShot}
              pause={pause}
            />
          )}
          <div className="rs-two">
            <label>
              Length · {shot.sec}s
              <input
                aria-label="Shot length"
                type="range"
                min={minLength}
                max="15"
                step=".1"
                value={shot.sec}
                onChange={(e) => patchShot({ sec: Number(e.target.value) })}
              />
            </label>
            <label>
              Transition
              <select value={shot.fx} onChange={(e) => patchShot({ fx: e.target.value as Shot['fx'] })}>
                {effects.map((f) => (
                  <option key={f} value={f}>
                    {label(f)}
                  </option>
                ))}
              </select>
            </label>
            {!isPhoto(shot) && <><label>
              Trim · {(shot.trim || 0).toFixed(1)}s
              <input
                aria-label="Trim start"
                type="range"
                min={0}
                max={Math.max(0, (shot.source?.duration || 5) - 0.25)}
                step=".05"
                value={shot.trim || 0}
                onChange={(e) => patchShot({ trim: Number(e.target.value) })}
              />
            </label>
            <label>
              Speed
              <select
                value={shot.speed || 0}
                onChange={(e) => patchShot({ speed: Number(e.target.value) || undefined })}
              >
                <option value={0}>{shot.source ? 'Auto' : 'Fit clip'}</option>
                {shot.speed && ![0.25, 0.5, 1, 1.5, 2, 3, 4].includes(shot.speed) ? (
                  <option value={shot.speed}>{shot.speed.toFixed(2)}×</option>
                ) : null}
                {[0.25, 0.5, 1, 1.5, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}×
                  </option>
                ))}
              </select>
            </label></>}
          </div>
          {shot.source && <Framing shot={shot} patchShot={patchShot} />}
          <div className="rs-box">
            <b>{shot.motion ? 'Camera direction' : r.category}</b>
            <p>{shot.motion || r.brief}</p>
          </div>
        </>
      ) : tab === 'Text' ? (
        <>
          {caption}
          <label>
            Typeface
            <select
              value={r.font || ''}
              onChange={(e) => patch({ font: (e.target.value || undefined) as Recipe['font'] })}
            >
              <option value="">Template style</option>
              <option value="bold">Bold</option>
              <option value="serif">Editorial</option>
              <option value="clean">Clean</option>
            </select>
          </label>
          <label>
            Placement
            <select
              value={r.placement || ''}
              onChange={(e) => patch({ placement: (e.target.value || undefined) as Recipe['placement'] })}
            >
              <option value="">Automatic</option>
              <option value="top">Top</option>
              <option value="center">Center</option>
              <option value="lower">Lower third</option>
            </select>
          </label>
          <label>
            Accent
            <input type="color" value={r.accent} onChange={(e) => patch({ accent: e.target.value })} />
          </label>
          <button
            aria-pressed={r.showText !== false}
            onClick={() => patch({ showText: r.showText === false })}
          >
            {r.showText === false ? 'Show' : 'Hide'} all captions
          </button>
        </>
      ) : (
        <>
          {isBeat(r) ? <BeatPicker {...{r, patch, replace, preview, playing}} /> : (
          <label>
            Original score
            <select value={r.sound} onChange={(e) => patch({ sound: e.target.value as Recipe['sound'] })}>
              {scores.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
          </label>
          )}
          {(!isBeat(r) || (r.sound !== 'off' && r.beat && r.beat.kind !== 'manor')) && (
          <label>
            Tempo · {r.bpm} BPM
            <input
              type="range"
              min="60"
              max="180"
              step="1"
              value={r.bpm}
              onChange={(e) => patch({ bpm: Number(e.target.value) })}
            />
          </label>
          )}
          <label>
            Volume · {Math.round((r.volume ?? 0.72) * 100)}%
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={r.volume ?? 0.72}
              onChange={(e) => patch({ volume: Number(e.target.value) })}
            />
          </label>
          <button
            onClick={() =>
              patch({
                shots: r.shots.map((s) => ({
                  ...s,
                  sec: clamp(Math.round((Math.round((s.sec * r.bpm) / 60) * 60000) / r.bpm) / 1000, minLength, 15),
                })),
              })
            }
          >
            Align cuts to beat
          </button>
          {index > 0 && (
            <button
              aria-pressed={shot.cutSound !== false}
              onClick={() => patchShot({ cutSound: shot.cutSound === false })}
            >
              Cut accent · {shot.cutSound === false ? 'Off' : 'On'}
            </button>
          )}
          {shot.source && !shot.photo && (
            <label>
              Clip audio · {Math.round((shot.clipVolume ?? 0) * 100)}%
              <input
                type="range"
                min="0"
                max="1"
                step=".01"
                value={shot.clipVolume ?? 0}
                onChange={(e) => patchShot({ clipVolume: Number(e.target.value) })}
              />
            </label>
          )}
          <label>
            Shot audio note
            <textarea
              rows={2}
              value={shot.audio || ''}
              onChange={(e) => patchShot({ audio: e.target.value })}
              maxLength={300}
            />
          </label>
          <p>Use a 1× speed and enough footage to preserve speech. Notes are for editing only.</p>
        </>
      )}
    </div>
  );
}
