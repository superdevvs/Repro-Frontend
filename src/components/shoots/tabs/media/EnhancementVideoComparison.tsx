import { useRef, useState } from 'react';

export function EnhancementVideoComparison({ original, preview, onReady, onError }: { original: string; preview: string; onReady: () => void; onError: () => void }) {
  const [view, setView] = useState<'original' | 'enhanced'>('enhanced');
  const video = useRef<HTMLVideoElement>(null);
  const position = useRef({ time: 0, playing: false });
  const switchView = (next: typeof view) => {
    if (next === view) return;
    position.current = { time: video.current?.currentTime ?? 0, playing: video.current ? !video.current.paused : false };
    setView(next);
  };
  return <>
    <video ref={video} controls playsInline src={view === 'original' ? original : preview}
      onError={view === 'enhanced' ? onError : undefined} onLoadedMetadata={event => {
        const player = event.currentTarget;
        player.currentTime = Math.min(position.current.time, player.duration || 0);
        if (view === 'enhanced') onReady();
        if (position.current.playing) void player.play().catch(() => undefined);
      }} />
    <div className="media-enhance-video-switch" role="group" aria-label="Video comparison">
      {original && <button aria-pressed={view === 'original'} onClick={() => switchView('original')}>Original</button>}
      <button aria-pressed={view === 'enhanced'} onClick={() => switchView('enhanced')}>Enhanced</button>
    </div>
  </>;
}
