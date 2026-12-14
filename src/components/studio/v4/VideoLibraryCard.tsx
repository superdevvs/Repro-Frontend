import { ArrowRight, Play, type LucideIcon } from 'lucide-react';
import { EffectThumb } from '@/features/studio-video/EffectThumb';
import './video-effects-shelf.css';

interface Props {
  name: string;
  description: string;
  poster: string;
  /** Slug of an effect that ships a real sample clip; shown instead of the poster. */
  sample?: string;
  Icon: LucideIcon;
  iconLabel: string;
  disabled: boolean;
  onPick: () => void;
  onPreview?: () => void;
}

export function VideoLibraryCard({ name, description, poster, sample, Icon, iconLabel, disabled, onPick, onPreview }: Props) {
  return <div className="v4-library-card">
    <button type="button" disabled={disabled} onClick={onPick} className="v4-effect-card group">
      <span className="v4-effect-preview">
        {sample ? <EffectThumb slug={sample} className="v4-effect-thumbnail" /> : <img src={poster} alt="" loading="lazy" decoding="async"
          onError={event => { event.currentTarget.hidden = true; }} className="v4-effect-thumbnail" />}
        <span aria-hidden="true" className="v4-effect-gradient" />
        <span title={iconLabel} className="v4-effect-badge v4-effect-photo-type">
          <Icon aria-hidden="true" size={14} /><span className="sr-only">{iconLabel}</span>
        </span>
        {!onPreview && <span aria-hidden="true" className="v4-effect-badge v4-effect-arrow"><ArrowRight size={13} /></span>}
        <span className="v4-effect-title">{name}</span>
      </span>
      <span className="v4-effect-description">{description}</span>
    </button>
    {onPreview && <button type="button" onClick={onPreview} className="v4-effect-badge v4-effect-arrow v4-library-play" aria-label={`Preview ${name}`}>
      <Play size={12} fill="currentColor" aria-hidden="true" />
    </button>}
  </div>;
}
