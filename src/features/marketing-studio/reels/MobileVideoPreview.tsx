import { useMemo } from 'react';
import { Bookmark, ChevronLeft, Images, Pause, Play, Smartphone, Timer, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DialogContent, DialogTitle } from '@/components/ui/dialog';
import type { VerticalCard } from './verticals';
import { duration, demoPhoto, samplePath, sourceKey, stamp } from './reelModel';
import { usePlayer } from './usePlayer';

type Props = {
  card: VerticalCard;
  saved: boolean;
  bookmark: () => void;
  close: () => void;
  route: string;
};

export function MobileVideoPreview(props: Props) {
  return (
    <DialogContent className="vg-preview" aria-describedby={undefined}>
      <PreviewContent {...props} />
    </DialogContent>
  );
}

// Mount the player inside the portaled dialog so its canvas exists on initialization.
function PreviewContent({ card, saved, bookmark, close, route }: Props) {
  const { recipe, cover } = card;
  const urls = useMemo(
    () => Object.fromEntries(recipe.shots.map((s) => [sourceKey(s), s.demoStill ? demoPhoto(s.demoStill) : samplePath(s.clip, 'mp4')])),
    [recipe],
  );
  // Leave the cover in place until the viewer asks to load the sample clips.
  const player = usePlayer(recipe, urls, false);
  const started = player.playing || player.time > 0;
  return (
    <>
      <header className="vg-phone-header">
        <button aria-label="Back to videos" onClick={close}>
          <ChevronLeft />
        </button>
        Template preview
        <button aria-label={'Save ' + recipe.name} aria-pressed={saved} onClick={bookmark}>
          <Bookmark size={20} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </header>
      <button
        className="vg-player"
        aria-label={player.playing ? 'Pause preview' : 'Play sample preview'}
        onClick={() => void player.play()}
      >
        <canvas ref={player.canvas} />
        {!started && <img src={cover} alt="" />}
        <span>
          {started ? stamp(player.time) + ' / ' + stamp(duration(recipe)) : duration(recipe) + 's'}
        </span>
        {player.playing ? <Pause /> : <Play />}
        <b>{started ? (player.audioAvailable ? 'Sample footage' : 'Silent preview') : '9:16'}</b>
      </button>
      <section>
        <DialogTitle>{recipe.name}</DialogTitle>
        {player.error && <p role="alert">{player.error}</p>}
        <p>{recipe.brief}</p>
        <div>
          <span>
            <Images />
            {recipe.shots.length} photos
          </span>
          <span>
            <Timer />
            {duration(recipe)} seconds
          </span>
          <span>
            <Smartphone />
            9:16
          </span>
        </div>
        <details>
          <summary>Shot list</summary>
          <ol>
            {recipe.shots.map((s, i) => (
              <li key={i}>
                {s.line || s.room || 'Video clip'} · {s.sec}s
              </li>
            ))}
          </ol>
        </details>
        <footer>
          <Link to={route}>Open editor</Link>
          <Link to={route + '&start=generate'}>
            {card.host ? (
              <>
                <UserRound />
                Choose presenter
              </>
            ) : (
              <>
                <Images />
                Choose photos
              </>
            )}
          </Link>
        </footer>
      </section>
    </>
  );
}
