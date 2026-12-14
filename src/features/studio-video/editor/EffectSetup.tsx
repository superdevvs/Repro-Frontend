import { useState, type MouseEvent } from 'react';
import { Button } from '@/components/ui/button';
import { StudioImage } from '@/components/studio/v4/StudioImage';
import type { V4Media } from '@/components/studio/v4/types';
import { effectInputsReady } from '../effectInputs';
import type { ClipCrop, EffectPoint, PresetClipEffect, VideoEffectPreset, VideoFormat } from '../types';
import './effect-setup.css';

const CENTER: EffectPoint = { x: 0.5, y: 0.5 };
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const MAX_POINTS = 12;

interface Props {
  preset: VideoEffectPreset;
  source: V4Media;
  media: V4Media[];
  format: VideoFormat;
  crop?: ClipCrop | null;
  initial?: PresetClipEffect;
  onApply: (effect: PresetClipEffect) => void;
  onCancel: () => void;
}

function PointFields({ name, point, onChange }: { name: string; point?: EffectPoint; onChange: (point: EffectPoint) => void }) {
  return <fieldset className="sv-effect-point-fields">
    <legend>{name}</legend>
    {(['x', 'y'] as const).map(axis => (
      <label key={axis}>{axis.toUpperCase()} %
        <input type="number" min={0} max={100} step={1} value={point ? Math.round(point[axis] * 100) : ''}
          placeholder="50" onChange={event => {
            if (!event.currentTarget.value) return;
            const value = event.currentTarget.valueAsNumber;
            if (Number.isFinite(value)) onChange({ ...(point ?? CENTER), [axis]: clamp(value / 100) });
          }} />
      </label>
    ))}
  </fieldset>;
}

export function EffectSetup({ preset, source, media, format, crop, initial, onApply, onCancel }: Props) {
  const input = preset.input!;
  const [value, setValue] = useState<PresetClipEffect>(initial ?? { preset: preset.slug });
  const [target, setTarget] = useState<'anchor' | 'endAnchor'>('anchor');
  const available = media.filter(item => item.id !== source.id && item.kind !== 'video');
  const referenceIds = value.referenceMediaIds ?? [];
  const points = value.path ?? [];
  const referenceFrame = preset.slug === 'floor-plan-locator' || (target === 'endAnchor' && ['architectural-match-cut', 'drone-to-curb-match'].includes(preset.slug));
  const pointPhoto = referenceFrame ? available.find(item => item.id === referenceIds[0]) : source;
  const primaryCrop = pointPhoto?.id === source.id && crop && (crop.width < .999 || crop.height < .999) ? crop : null;
  const addPoint = (point: EffectPoint) => setValue(previous => ({ ...previous, path: [...(previous.path ?? []), point].slice(0, MAX_POINTS) }));
  const pickPoint = (event: MouseEvent<HTMLDivElement>) => {
    const frame = event.currentTarget.getBoundingClientRect();
    const point = { x: clamp((event.clientX - frame.left) / frame.width), y: clamp((event.clientY - frame.top) / frame.height) };
    if (input.pathMinPoints) addPoint(point);
    else setValue(previous => ({ ...previous, [target]: point }));
  };
  const markers = input.pathMinPoints ? points : [value[target]].filter((point): point is EffectPoint => Boolean(point));
  const ready = effectInputsReady(preset, value) && referenceIds.every(id => !id || available.some(item => item.id === id));

  return <section className="sv-effect-setup" aria-label={`Set up ${preset.name}`}>
    <h3>{preset.name}</h3>
    {preset.sourceHint && <p className="sv-muted">{preset.sourceHint}</p>}
    {preset.illustrative && <p className="sv-muted">Illustrative effect. Review the property depiction before publishing.</p>}
    {Array.from({ length: input.referenceCount ?? 0 }, (_, index) => (
      <label className="sv-effect-input" key={index}>Reference {index + 1}
        <select value={referenceIds[index] ?? ''} onChange={event => {
          const id = event.currentTarget.value;
          setValue(previous => {
            const ids = [...(previous.referenceMediaIds ?? [])];
            ids[index] = id;
            return { ...previous, referenceMediaIds: ids };
          });
        }}>
          <option value="">Choose a project photo</option>
          {available.filter(item => !referenceIds.some((id, at) => at !== index && id === item.id)).map(item => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </select>
      </label>
    ))}
    {(input.anchor || input.endAnchor || input.pathMinPoints) && <>
      {input.endAnchor && <div className="sv-segmented sv-segmented-small" aria-label="Point to edit">
        <button type="button" aria-pressed={target === 'anchor'} onClick={() => setTarget('anchor')}>Start point</button>
        <button type="button" aria-pressed={target === 'endAnchor'} onClick={() => setTarget('endAnchor')}>End point</button>
      </div>}
      {pointPhoto && (
        <div className="sv-effect-point-image" data-format={format} data-plan={preset.slug === 'floor-plan-locator' || undefined}
          onClick={pickPoint} role="presentation">
          <div className={primaryCrop ? 'sv-effect-point-crop' : undefined} style={primaryCrop ? {
            width: `${100 / primaryCrop.width}%`, height: `${100 / primaryCrop.height}%`,
            left: `${(-primaryCrop.x / primaryCrop.width) * 100}%`, top: `${(-primaryCrop.y / primaryCrop.height) * 100}%`,
          } : undefined}>
            <StudioImage src={pointPhoto.url || pointPhoto.thumbnailUrl} alt={pointPhoto.name} />
          </div>
          {markers.map((point, index) => <span aria-hidden="true" className="sv-effect-point-marker" key={index}
            style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}>{index + 1}</span>)}
        </div>
      )}
      {input.pathMinPoints ? <>
        <p className="sv-muted">Mark at least {input.pathMinPoints} points in the order they should be connected.</p>
        {points.map((point, index) => <PointFields key={index} name={`Point ${index + 1}`} point={point} onChange={next =>
          setValue(previous => ({ ...previous, path: previous.path?.map((item, at) => at === index ? next : item) }))} />)}
        <div className="sv-actions-row">
          <Button type="button" size="sm" variant="outline" disabled={points.length >= MAX_POINTS} onClick={() => addPoint(CENTER)}>Add point</Button>
          <Button type="button" size="sm" variant="ghost" disabled={!points.length} onClick={() => setValue(previous => ({ ...previous, path: previous.path?.slice(0, -1) }))}>Remove last</Button>
        </div>
      </> : <PointFields name={target === 'endAnchor' ? 'End point' : 'Start point'} point={value[target]}
        onChange={next => setValue(previous => ({ ...previous, [target]: next }))} />}
    </>}
    {input.label && <label className="sv-effect-input">Label {input.label === 'optional' && '(optional)'}
      <input type="text" maxLength={80} value={value.label ?? ''} onChange={event => {
        const label = event.currentTarget.value;
        setValue(previous => ({ ...previous, label }));
      }} />
    </label>}
    <div className="sv-actions-row">
      <Button type="button" size="sm" disabled={!ready} onClick={() => {
        const { label, referenceMediaIds, ...rest } = value;
        onApply({ ...rest, ...(label?.trim() ? { label: label.trim() } : {}), ...(referenceMediaIds?.length ? { referenceMediaIds } : {}) });
      }}>Apply effect</Button>
      <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
    </div>
  </section>;
}
