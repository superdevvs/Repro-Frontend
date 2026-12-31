import { useCallback, useEffect, useRef, useState } from 'react';
import { createMotion } from './motion';
import { isBeat } from './beatMusic';
import { createScore } from './sound';
import { clamp, duration, indexAt, startAt, type Recipe } from './reelModel';

export function usePlayer(r: Recipe, urls: Record<string, string>, enabled: boolean) {
  const beat = isBeat(r);
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion = useRef<ReturnType<typeof createMotion>>();
  const score = useRef<ReturnType<typeof createScore>>();
  const clock = useRef(0),
    tick = useRef(0),
    turn = useRef(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [preparing, setPreparing] = useState(false);
  // Some embedded WebKit builds decode MP4 but expose no Web Audio API.
  // Keep the video transport usable without changing the document's audio settings.
  const audioAvailable = typeof AudioContext === 'function';
  const [muted, setMuted] = useState(!audioAvailable);
  const [error, fail] = useState('');
  const pause = useCallback(() => {
    turn.current++;
    cancelAnimationFrame(tick.current);
    score.current?.stop();
    motion.current?.stop();
    setPlaying(false);
    setPreparing(false);
  }, []);
  useEffect(() => {
    if (!canvas.current) {
      clock.current = 0;
      setTime(0);
      return;
    }
    const engine = (motion.current = createMotion(canvas.current, urls, beat ? 2 : 1, 'preview'));
    const music = (score.current = createScore());
    return () => {
      pause();
      engine.dispose();
      music.dispose();
    };
  }, [beat, pause, urls, enabled]);
  const seek = useCallback(
    async (t: number) => {
      pause();
      const seq = turn.current;
      const m = motion.current;
      if (!m || !r) return;
      const target = clamp(t, 0, duration(r));
      setTime(target);
      clock.current = target;
      fail('');
      const ready = await m.ready(r, target);
      if (turn.current !== seq) return;
      m.draw(r, target, false, true);
      if (!ready) fail('Video unavailable. Check the source or replace this shot.');
    },
    [pause, r],
  );
  useEffect(() => {
    if (enabled) void seek(clock.current);
    return pause;
  }, [seek, pause, enabled, urls]);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) pause();
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [pause]);
  async function play() {
    if (playing) {
      pause();
      return;
    }
    pause();
    fail('');
    const seq = turn.current;
    const total = duration(r);
    const offset = clock.current >= total - 0.04 ? 0 : clock.current;
    const motionLayer = motion.current,
      music = score.current;
    setPlaying(true);
    setPreparing(true);
    try {
      const [ready, tracks] = await Promise.all([
        motionLayer.ready(r, offset).then(loaded => {
          if (loaded && turn.current === seq) motionLayer.draw(r, offset, false, true);
          return loaded;
        }),
        audioAvailable ? music.prepare(r, urls) : undefined,
      ]);
      if (turn.current !== seq) return;
      if (!ready) throw Error();
      setPreparing(false);
      if (tracks) music.play(r, offset, muted, tracks);
      const start = performance.now();
      const frame = () => {
        if (turn.current !== seq) return;
        const t = Math.min(total, offset + (performance.now() - start) / 1000);
        motionLayer.draw(r, t, true);
        if (t - clock.current > 0.03 || t >= total || t < clock.current) {
          setTime(t);
          clock.current = t;
        }
        if (t >= total) pause();
        else tick.current = requestAnimationFrame(frame);
      };
      frame();
    } catch (e) {
      if (turn.current === seq) {
        pause();
        fail(
          e instanceof Error && /^(Shot |Music )/.test(e.message)
            ? e.message
            : 'This video cannot play. Check its format or try another browser.',
        );
      }
    }
  }
  function moveToShot(next: Recipe, selected: number) {
    // Seek beyond the transition tail using the NEW cut lengths. The old cut may be shorter.
    const target = startAt(next, selected) + Math.min(0.4, next.shots[selected].sec * 0.4);
    clock.current = target;
    setTime(target);
  }
  const index = r ? indexAt(r, time) : 0;
  return {
    canvas,
    playing,
    preparing,
    play,
    time,
    index,
    muted,
    audioAvailable,
    pause,
    seek,
    error,
    mute: () => {
      if (!audioAvailable) return;
      setMuted(!muted);
      score.current.volume(muted ? 1 : 0);
    },
    moveToShot,
    select: (i: number) => seek(startAt(r, clamp(i, 0, r.shots.length - 1)) + 0.4),
  };
}
