import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Images,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import type { VideoHost } from '@/features/studio-video/types';
import { checkPortrait } from './presenterPhoto';
import { verticalById } from './verticals';

export type Casting = { host?: VideoHost; file?: File };
export type PresenterStep = 'choose' | 'style' | 'scenes';
const features = {
  wardrobe: ['As pictured', 'Tailored suit', 'Smart casual', 'Linen', 'Evening wear', 'Outdoor'],
  delivery: ['Warm', 'Understated', 'Enthusiastic', 'Playful', 'Dramatic'],
  framing: ['Waist up', 'Full length', 'Close up'],
  age: ['Adult', 'Young adult', 'Middle aged', 'Older adult'],
  hair: ['Natural', 'Short', 'Wavy', 'Curly', 'Long', 'Shaved'],
  skin: ['Natural', 'Fair', 'Light', 'Medium', 'Olive', 'Brown', 'Deep'],
};
export function PresenterControls({
  value,
  change,
  original,
  tag,
  cover,
  disabled,
  step,
  setStep,
  next,
  nextLabel,
  onChecking,
  title,
}: {
  value: Casting;
  change: (next: Casting) => void;
  original?: VideoHost;
  tag?: string;
  cover?: string;
  disabled: boolean;
  step?: PresenterStep;
  setStep?: (next: PresenterStep) => void;
  next?: () => void;
  nextLabel?: string;
  onChecking?: (checking: boolean) => void;
  title?: string;
}) {
  const { host, file } = value;
  const [preview, setPreview] = useState(''),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (step && panel.current?.parentElement) panel.current.parentElement.scrollTop = 0;
  }, [step, host?.mode]);
  useEffect(() => {
    if (!file) {
      setPreview('');
      return;
    }
    const src = URL.createObjectURL(file);
    setPreview(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  const validation = useRef(0);
  useEffect(() => () => {
    validation.current++;
    onChecking?.(false);
  }, [onChecking]);
  const choose = async (f?: File) => {
    if (!f) return;
    const attempt = ++validation.current;
    setError('');
    setLoading(true);
    onChecking?.(true);
    try {
      await checkPortrait(f);
      if (attempt !== validation.current) return;
      // Swap only after decoding. Permission and an uploaded reference belong to one file.
      change({ host: { ...host, mode: 'portrait', assetId: undefined, consent: false }, file: f });
    } catch (e) {
      if (attempt === validation.current) setError((e as Error).message);
    } finally {
      if (attempt === validation.current) {
        setLoading(false);
        onChecking?.(false);
      }
    }
  };
  const modes: [string, VideoHost | undefined][] = [['No host', undefined]];
  if (original?.mode === 'character') modes.push([tag || 'Character', original]);
  modes.push(
    ['Male', { mode: 'male' }],
    ['Female', { mode: 'female' }],
    ['My photo', { mode: 'portrait' }],
  );
  const update = (patch: Partial<VideoHost>) =>
    change({ ...value, host: { ...host, ...patch } as VideoHost });
  function select(choice?: VideoHost) {
    setError('');
    if (choice?.mode !== host?.mode) change({ host: choice });
    setStep?.(choice ? 'style' : 'scenes');
  }
  const human = (mode: 'male' | 'female') => verticalById.get(mode === 'male' ? 1001 : 1002)!.cover;
  if (step === 'choose')
    return (
      <fieldset className="vh-pick" disabled={disabled || loading} ref={panel}>
        <h2>Who’s giving the tour?</h2>
        <p>Start with a host or use a portrait.</p>
        {original?.mode === 'character' && (
          <button className="vh-character" onClick={() => select(original)}>
            <img src={cover} alt="" />
            <span>Keep {tag}</span>
            <ChevronRight />
          </button>
        )}
        <div>
          {(['male', 'female'] as const).map((mode) => (
            <button key={mode} onClick={() => select({ mode })}>
              <img src={human(mode)} alt="" />
              <span>
                {mode === 'male' ? 'Male host' : 'Female host'}
                <ChevronRight />
              </span>
            </button>
          ))}
        </div>
        <button className="vh-own" onClick={() => select({ mode: 'portrait' })}>
          <Upload />
          <div>
            Use my own photo<small>Choose a clear portrait and customize the presenter.</small>
          </div>
          <ChevronRight />
        </button>
        <p>
          <SlidersHorizontal />
          Personalize the wardrobe, expression and framing before generating your video.
        </p>
        <button onClick={() => select()}>Continue without a presenter</button>
      </fieldset>
    );
  return (
    <fieldset disabled={disabled || loading} className="vh-panel" data-step={step} ref={panel}>
      {step === 'style' ? (
        <>
          <div className="vh-host">
            {host?.mode && host.mode !== 'portrait' && (
              <img src={host.mode === 'character' ? cover : human(host.mode)} alt="" />
            )}
            <div>
              {host?.mode !== 'portrait' && (
                <>
                  <h2>
                    {host?.mode === 'character' ? tag : host?.mode === 'male' ? 'Male host' : 'Female host'}
                  </h2>
                  <p>{title}</p>
                </>
              )}
              <button onClick={() => setStep('choose')}>
                <ChevronLeft />
                Change host
              </button>
              {host?.mode !== 'portrait' && (
                <button onClick={() => select({ mode: 'portrait' })}>
                  <Upload />
                  Use my photo
                </button>
              )}
            </div>
          </div>
        </>
      ) : (
        <>
          <legend>Presenter</legend>
          <div className="vh-options">
            {modes.map(([label, c]) => (
              <button
                key={label}
                type="button"
                aria-pressed={host?.mode === c?.mode}
                onClick={() => {
                  if (host?.mode !== c?.mode) {
                    setError('');
                    change({ host: c });
                  }
                }}
              >
                {host?.mode === c?.mode && <Check size={14} />}
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      {host?.mode === 'portrait' && (
        <>
          <input
            ref={input}
            type="file"
            hidden
            aria-label="Presenter photo"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              void choose(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {step && (
            <input
              ref={camera}
              type="file"
              hidden
              aria-label="Camera portrait"
              accept="image/*"
              capture="user"
              onChange={(e) => {
                void choose(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          )}
          <div
            className="vh-upload"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!disabled && !loading) void choose(e.dataTransfer.files[0]);
            }}
          >
            {preview ? <img src={preview} alt="Presenter preview" /> : <Camera aria-hidden />}
            <div>
              <b>{file?.name || 'One adult, facing the camera'}</b>
              <small>JPG, PNG or WebP · 10 MB max</small>
            </div>
            <button type="button" onClick={() => input.current?.click()}>
              <Upload size={16} />
              {loading ? 'Checking…' : file ? 'Change' : step ? 'Choose photo' : 'Upload'}
            </button>
            {file && (
              <button
                type="button"
                aria-label="Remove portrait"
                onClick={() => {
                  setError('');
                  change({ host: { ...host, mode: 'portrait', assetId: undefined, consent: false } });
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>
          {error && (
            <p role="alert">{error}{file && ' Your previous portrait is still selected.'}</p>
          )}
          {step && !file && (
            <>
              <button onClick={() => camera.current?.click()}>
                <Camera />
                Take a photo
              </button>
              <h3>For the best results</h3>
              <p>
                Face the camera in even light. Keep your entire face in the frame and use a photo of just
                one adult.
              </p>
            </>
          )}
          {file && (
            <label className="vh-consent">
              <input
                type="checkbox"
                checked={!!host.consent}
                onChange={(e) => update({ consent: e.target.checked })}
              />
              I have permission to use this adult’s likeness. Review will save this photo privately in
              Social Studio. Generation sends the reference to the video service.
            </label>
          )}
        </>
      )}
      {!step && host?.mode === 'character' && cover && (
        <div className="vh-upload">
          <img src={cover} alt="Character inspiration" />
          <div>
            <b>{tag}</b>
            <small>Use the original character, or choose a human presenter.</small>
          </div>
        </div>
      )}
      {host && (!step || host.mode !== 'portrait' || file) && (
        <div className="vh-settings">
          {Object.entries(features)
            .filter(([k]) => ['male', 'female'].includes(host.mode) || !['age', 'hair', 'skin'].includes(k))
            .map(([k, options]) => (
              <label key={k}>
                {k === 'skin'
                  ? 'Skin tone'
                  : k === 'delivery'
                    ? 'Expression'
                    : k[0].toUpperCase() + k.slice(1)}
                <select value={host[k] || options[0]} onChange={(e) => update({ [k]: e.target.value })}>
                  {options.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            ))}
        </div>
      )}
      {host && (!step || host.mode !== 'portrait' || file) && (
        <p>
          Applied to the selected shots. The presenter appears in generated footage. Appearance may vary
          between takes.
        </p>
      )}
      {step && (
        <button
          className="rs-primary"
          disabled={host?.mode === 'portrait' && (!file || !host.consent)}
          onClick={next}
        >
          <Images />
          {nextLabel}
        </button>
      )}
    </fieldset>
  );
}
