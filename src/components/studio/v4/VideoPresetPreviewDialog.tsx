import { lazy, Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import type { VideoEffectPreset } from '@/features/studio-video/types';
import type { VideoStyle } from '@/features/studio-video/videoStyles';
import { samplePath } from '@/features/studio-video/EffectThumb';
import { hasEffectSample } from '@/features/studio-video/effectSamples';
import { effectPoster, stylePoster } from './videoLibrarySamples';

const Demo = lazy(() => import('@/features/studio-video/editor/VideoLibraryDemo'));

type Props = ({ effect: VideoEffectPreset; style?: never } | { style: VideoStyle; effect?: never }) & {
  busy: boolean;
  onClose: () => void;
  onPick: () => void;
};

export function VideoPresetPreviewDialog({ effect, style, busy, onClose, onPick }: Props) {
  const preset = effect ?? style;
  const renderable = Boolean(style || effect?.renderMode === 'render');
  const poster = effect ? effectPoster(effect) : stylePoster(style);
  const sample = effect && !renderable && hasEffectSample(effect.slug) ? effect.slug : null;
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent>
      <DialogTitle>{preset.name}</DialogTitle>
      <DialogDescription>{preset.description}</DialogDescription>
      {renderable ? <Suspense fallback={<img className="v4-video-preset-poster" src={poster} alt="" />}>
        <Demo effect={effect} style={style} poster={poster} />
      </Suspense> : sample ? <video className="v4-video-preset-player" style={{ maxHeight: '48dvh', objectFit: 'contain' }} src={samplePath(sample, 'mp4')}
        poster={samplePath(sample, 'jpg')} autoPlay muted loop playsInline aria-label={`${preset.name} sample`} />
        : <img className="v4-video-preset-poster" src={poster} alt="Example source photo" />}
      {effect?.sourceHint && <p className="v4-video-preset-note">{effect.sourceHint}</p>}
      <p className="v4-video-preset-note">{renderable ? 'Sample edit using example media.' : sample ? 'Sample made from an example photo. Yours is generated from your own photo when you create the video.' : 'AI motion is generated from your own photo when you create the video.'}</p>
      {effect?.illustrative && <p className="v4-video-preset-note">Illustrative effect. Review the property depiction before publishing.</p>}
      <DialogFooter><Button type="button" disabled={busy} onClick={onPick}>{style ? 'Use style' : 'Use effect'}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
