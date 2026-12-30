import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeft, ArrowRight, Bookmark, Pause, Play, Repeat2, Volume2, VolumeX, WandSparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { approvedLoop, captionPairStart, filmCard, orderTemplateId, templateClips, type VerticalCard } from './verticals';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import { useVideoBeta, VideoBetaNotice, VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { duration, indexAt, demoPhoto, samplePath, sourceKey, stamp, type Recipe } from './reelModel';
import { approvedShowcase, storyboard, storyboardFrame } from './reelShowcaseMedia';
import { usePlayer } from './usePlayer';
import { canFilmContinuous, handFinishedMap, needsFloorplan, mapNotice } from './continuous';
import { useReelAvailability } from './useReelAvailability';
import './reelShowcase.css';

type Props = {
  card: VerticalCard;
  onClose: () => void;
  onUse: (film?: string) => void;
  onBookmark?: () => void;
  saved?: boolean;
  route?: string;
};

type Playback = Pick<HTMLVideoElement, 'currentTime' | 'paused' | 'muted' | 'volume'>;

function playVideo(video: HTMLVideoElement) {
  // A browser may require another gesture after the protected video has loaded.
  // Keep the native controls available in that case.
  void video.play().catch(() => {});
}

export function ReelShowcase({ card: initial, onClose, onUse, onBookmark, saved, route: base }: Props) {
  const { locked, tester } = useVideoBeta();
  const { canGenerate, checking } = useReelAvailability(!locked && !!base && !initial.previewSrc);
  const video = useRef<HTMLVideoElement>(null);
  const [selected, select] = useState(0);
  const [failed, setFailed] = useState(false);
  const resume = useRef<Playback>();
  const list = templateClips(initial.recipe.id);
  const clip = list[selected];
  const pair = captionPairStart(list, selected);
  const paired = pair >= 0;
  const media = failed ? undefined : approvedShowcase(initial.recipe.id, selected);
  // A loop and its older tours need distinct editor links even when generation is locked.
  const variant = !locked || initial.recipe.loop || clip?.plan || clip?.presenter || paired ? clip?.sha256 : undefined;
  const card = variant ? (filmCard(initial.recipe.id, variant) ?? initial) : initial;
  const route = base && base + (variant ? '&film=' + variant : '');
  const [opener] = useState(() => document.activeElement);
  const { recipe } = card;
  const story = storyboard(recipe.id);
  const worksWith = clip?.loop ? approvedLoop(recipe.id)?.fit : story?.worksWith;
  const hook = (story || clip?.loop) && recipe.shots[0].line;
  const brief = hook && recipe.brief.startsWith(hook) ? recipe.brief.slice(hook.length).trim() : recipe.brief;
  const localPreview = failed ? undefined : card.previewSrc;
  const heading = !media && !localPreview ? 'Template preview' : media?.loop
    ? duration(recipe) + (media.clean ? 's clean loop' : 's full loop')
    : 'Full Reel preview';
  function choose(index: number) {
    if (selected === index) return;
    const player = video.current;
    if (!paired || captionPairStart(list, index) !== pair) {
      resume.current = undefined;
    } else if (player && player.readyState > 0) {
      const { currentTime, paused, muted, volume } = player;
      resume.current = { currentTime, paused, muted, volume };
    }
    setFailed(false);
    select(index);
  }
  function restorePlayback(player: HTMLVideoElement) {
    const previous = resume.current;
    if (!previous) return;
    resume.current = undefined;
    player.muted = previous.muted;
    if (player.volume !== previous.volume) player.volume = previous.volume;
    player.currentTime = previous.currentTime;
    if (!previous.paused) playVideo(player);
  }
  const remix = canGenerate && canFilmContinuous(recipe) && (
    <>
      <WandSparkles size={17} /> Remix
    </>
  );
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="rs-preview-overlay" />
        <Dialog.Content
          className="rs-preview"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            if (opener instanceof HTMLElement && opener.isConnected) {
              event.preventDefault();
              opener.focus({ preventScroll: true });
            }
          }}
        >
          <header>
            <img src="/brand/re/favicon-64.png" alt="" width={32} height={32} />
            <span className="rs-brand">Marketing Studio</span>
            <Dialog.Close aria-label="Back to videos">
              <ArrowLeft size={20} />
            </Dialog.Close>
            <span aria-live="polite">{heading} <VideoBetaPill /></span>
            {onBookmark && (
              <button
                type="button"
                className="rs-save"
                onClick={onBookmark}
                aria-label={'Save ' + recipe.name}
                aria-pressed={!!saved}
              >
                <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} />
              </button>
            )}
            <Dialog.Close className="rs-exit" aria-label="Exit preview">
              <X size={20} />
              <span>Exit</span>
            </Dialog.Close>
          </header>
          <div className="rs-scroll">
            <div className="rs-layout">
              <div className="rs-film-column">
                <Preview
                  key={media?.sha256 ?? card.key + ':fallback:' + selected}
                  card={card}
                  media={media}
                  localPreview={localPreview}
                  video={video}
                  setFailed={setFailed}
                  restorePlayback={restorePlayback}
                />
                {failed && (
                  <div className="rs-demo-homes">
                    <p role="status">Video unavailable. Showing the {duration(recipe)}s template preview.</p>
                    <button type="button" onClick={() => setFailed(false)}>Retry preview</button>
                  </div>
                )}
                {list.length > 1 && (
                  <div className="rs-demo-homes" role="group" aria-label="Video versions">
                    {list.map(({ home, sha256, loop, clean }, i) => (
                      <button
                        type="button"
                        key={sha256}
                        aria-pressed={i === selected}
                        aria-description={loop ? (clean ? 'Loop without captions' : 'Loop with captions')
                          : captionPairStart(list, i) >= 0 ? (clean ? 'No captions' : 'With captions') : undefined}
                        onClick={() => choose(i)}
                      >
                        {!loop && captionPairStart(list, i) >= 0
                          ? (list.length > 2 ? list[captionPairStart(list, i)].home + ' · ' : '') + (clean ? 'Clean' : 'Story')
                          : home}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <section className="rs-details">
                <p className="rs-meta">
                  {media && paired ? (media.clean ? 'No captions' : 'With captions') :
                    tester ? recipe.shots.length + ' scenes' : story ? 'Story reel' : card.tag}
                  <span>/</span> {duration(recipe)}s template <span>/</span> 9:16
                </p>
                <Dialog.Title>{recipe.name}</Dialog.Title>
                {hook && <blockquote>“{hook}”</blockquote>}
                {brief && <p className="rs-brief">{brief}</p>}
                {needsFloorplan(recipe.id) && (
                  <div className="rs-fit">
                    <strong>Matching floor plan required</strong>
                    {handFinishedMap(recipe.id)
                      ? mapNotice
                      : 'Choose a floor plan from the same shoot as your photos. Studio uses it to position the rooms.'}
                  </div>
                )}
                {card.propertyCheck && (
                  <div className="rs-fit">
                    <strong>Before you film</strong>
                    {card.propertyCheck}
                  </div>
                )}
                {worksWith && (
                  <div className="rs-fit">
                    <strong>Works best with</strong>
                    {worksWith}
                  </div>
                )}
                <details>
                  <summary>Shot list · {recipe.shots.length} scenes</summary>
                  <ol>
                    {recipe.shots.map((shot, i) => (
                      <li key={i}>
                        <strong>{shot.room || 'Shot ' + (i + 1)}</strong> · {shot.sec}s<br />
                        {shot.line}
                      </li>
                    ))}
                  </ol>
                </details>
                <VideoBetaNotice source="reels" />
                {media?.previewSeconds && media.previewSeconds !== duration(recipe) && (
                  <p className="rs-remix-note">
                    This preview runs {media.previewSeconds} seconds. Your generated Reel runs {duration(recipe)} seconds.
                  </p>
                )}
                {remix && (
                  <p className="rs-remix-note">
                    {tester
                      ? 'Choose photos and review the scenes. Staff generation uses provider credits without charging the client.'
                      : 'Choose your photos and review the scenes and price before generating.'}
                  </p>
                )}
                {!locked && route && !remix && !card.previewSrc && (
                  <p className="rs-remix-note">
                    {checking ? 'Checking video tools…' : 'Continuous tours are unavailable. You can still edit and save this plan.'}
                  </p>
                )}
                <footer>
                  {route && remix && (
                    <Link className="rs-use" to={route + '&start=generate'}>
                      {remix}
                    </Link>
                  )}
                  {!route && (
                    <button type="button" className="rs-use" onClick={() => onUse(variant)}>
                      Use this template <ArrowRight size={17} />
                    </button>
                  )}
                  {route && <Link className={card.previewSrc ? 'rs-use' : undefined} to={route}>Open editor</Link>}
                </footer>
              </section>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type PreviewProps = {
  card: VerticalCard;
  media?: ReturnType<typeof approvedShowcase>;
  localPreview?: string;
  video: RefObject<HTMLVideoElement>;
  setFailed: (failed: boolean) => void;
  restorePlayback: (player: HTMLVideoElement) => void;
};

// Mount only the selected video. The other versions can be large protected files.
function Preview({ card, media, localPreview, video, setFailed, restorePlayback }: PreviewProps) {
  const [protectedSrc, setSrc] = useState<string>();
  const src = localPreview ?? protectedSrc;
  const hash = media?.sha256;
  const replayAt = media?.loop ? Math.max(0, duration(card.recipe) - 7) : undefined;
  useEffect(() => {
    if (!hash) return;
    const controller = new AbortController();
    let url: string | undefined;
    studioVideoService
      .reelPreview(orderTemplateId(card.recipe.id), hash, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [hash, card.recipe.id, setFailed]);
  return (
    <div className="rs-player">
      {media && !src ? (
        <div className="rs-frame">
          <img src={card.cover} alt="" />
          <span className="rs-label" role="status">
            Opening film…
          </span>
        </div>
      ) : src ? (
        <video
          ref={video}
          aria-label={card.recipe.name + (media?.loop
            ? (media.clean ? ' loop without captions' : ' loop with captions')
            : ' demo')}
          loop={media?.loop}
          controls
          playsInline
          preload="metadata"
          poster={card.cover}
          src={src}
          onLoadedMetadata={(event) => restorePlayback(event.currentTarget)}
          onError={() => setFailed(true)}
        />
      ) : storyboard(card.recipe.id) ? (
        <Storyboard recipe={card.recipe} />
      ) : (
        <Sample card={card} />
      )}
      {replayAt !== undefined && (
        <div className="rs-demo-homes">
          <button
            type="button"
            disabled={!src}
            onClick={() => {
              if (!video.current) return;
              video.current.currentTime = replayAt;
              playVideo(video.current);
            }}
          >
            <Repeat2 size={15} aria-hidden="true" /> Watch the loop from {stamp(replayAt)}
          </button>
        </div>
      )}
    </div>
  );
}

function Storyboard({ recipe }: { recipe: Recipe }) {
  const [time, setTime] = useState(0);
  const [origin, setOrigin] = useState<number>();
  const playing = origin !== undefined;
  const total = duration(recipe);
  const index = indexAt(recipe, time);
  const shot = recipe.shots[index];
  const started = playing || time > 0;
  const frames = storyboard(recipe.id)?.frames;

  useEffect(() => {
    if (origin === undefined) return;
    const timer = window.setInterval(() => {
      const elapsed = (performance.now() - origin) / 1000;
      setTime(Math.min(total, elapsed));
      if (elapsed >= total) setOrigin(undefined);
    }, 100);
    function hide() {
      if (document.hidden) setOrigin(undefined);
    }
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [origin, total]);

  return (
    <Transport
      label="AI demo home · Storyboard"
      playing={playing}
      time={time}
      total={total}
      play={() => {
        const offset = time >= total ? 0 : time;
        setTime(offset);
        setOrigin(playing ? undefined : performance.now() - offset * 1000);
      }}
      seek={(t) => {
        setOrigin(undefined);
        setTime(t);
      }}
    >
      <img
        src={storyboardFrame(recipe.id, index)}
        alt=""
        className={frames && index === 1 ? 'rs-door' : undefined}
      />
      {started && recipe.showText !== false && (
        <div className="rs-caption">
          <span>
            {String(index + 1).padStart(2, '0')} / {shot.room}
          </span>
          {shot.line}
        </div>
      )}
    </Transport>
  );
}

function Sample({ card }: { card: VerticalCard }) {
  const { recipe } = card;
  const urls = useMemo(
    () => Object.fromEntries(recipe.shots.map((s) => [sourceKey(s), s.demoStill ? demoPhoto(s.demoStill) : samplePath(s.clip, 'mp4')])),
    [recipe],
  );
  const player = usePlayer(recipe, urls, false);
  const started = player.playing || player.time > 0;
  return (
    <Transport
      label={started && !player.audioAvailable ? 'Silent preview' : 'Sample footage'}
      playing={player.playing}
      time={player.time}
      total={duration(recipe)}
      play={player.play}
      seek={player.seek}
    >
      <canvas ref={player.canvas} />
      {!started && <img src={card.cover} alt="" />}
      {player.audioAvailable && recipe.sound !== 'off' && (
        <button
          className="rs-mute"
          type="button"
          aria-label={player.muted ? 'Unmute preview' : 'Mute preview'}
          onClick={player.mute}
        >
          {player.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
      )}
      {player.error && <p role="alert">{player.error}</p>}
    </Transport>
  );
}

type TransportProps = {
  label: string;
  time: number;
  total: number;
  playing: boolean;
  play: () => void;
  seek: (t: number) => void;
  children: ReactNode;
};

function Transport({ label, time, total, playing, play, seek, children }: TransportProps) {
  return (
    <div className="rs-frame">
      {children}
      <span className="rs-label">{label}</span>
      <button
        className="rs-play"
        type="button"
        aria-label={playing ? 'Pause preview' : 'Play sample preview'}
        onClick={play}
      >
        <span>
          {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
        </span>
        {stamp(time)} &nbsp;/&nbsp; {stamp(total)}
      </button>
      <input
        aria-label="Preview position"
        type="range"
        min={0}
        max={total}
        step={0.1}
        value={time}
        aria-valuetext={stamp(time) + ' of ' + stamp(total)}
        onChange={(e) => seek(e.currentTarget.valueAsNumber)}
      />
    </div>
  );
}
