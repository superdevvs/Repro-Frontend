import { useEffect, useRef, useState } from 'react';
import { mixAudio } from './reelAudio';
import { sceneAt } from './render';
import { drawScene, SceneSources } from './renderScene';
import { totalDuration, type SocialDesign } from './editorModel';

export function usePlayback(design: SocialDesign, index: number, select: (index: number) => void) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sources = useRef<SceneSources>();
  const [playing, play] = useState(false);
  const [elapsed, position] = useState(0);
  const [error, report] = useState('');
  const [playbackError, playbackFailed] = useState('');
  const [muted, mute] = useState(false);
  const [loading, load] = useState(false);
  const seekFrom = useRef(0);
  const duration = totalDuration(design);
  const start = design.scenes.slice(0, index).reduce((sum, s) => sum + s.duration, 0);
  const time = start + elapsed;

  function pause() {
    play(false);
  }
  function go(index: number, elapsed = 0) {
    pause();
    playbackFailed('');
    position(elapsed);
    select(index);
  }
  function seek(sec: number) {
    const at = sceneAt(design, sec);
    go(at.index, at.elapsed);
  }
  function toggle() {
    if (playing) return pause();
    seekFrom.current = time >= duration - 0.01 ? 0 : time;
    play(true);
  }

  useEffect(() => {
    sources.current = new SceneSources();
    return () => sources.current.close();
  }, []);

  useEffect(() => {
    if (playing) return;
    const controller = new AbortController();
    const { signal } = controller;
    report('');
    const timer = setTimeout(() => load(true), 180);
    drawScene(canvas.current, sources.current, design, index, elapsed, signal)
      .catch((e) => {
        if (!signal.aborted) report(e.message);
      })
      .finally(() => {
        clearTimeout(timer);
        if (!signal.aborted) load(false);
      });
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [design, index, playing, elapsed]);

  useEffect(() => {
    if (!playing) return;
    const controller = new AbortController();
    const { signal } = controller;
    let context: AudioContext | undefined;
    let handle = 0;
    const from = seekFrom.current;
    report('');
    playbackFailed('');
    load(true);
    const fail = (e: Error) => {
      if (!signal.aborted) {
        play(false);
        playbackFailed(e.message);
      }
    };
    async function run() {
      if (duration > 180) throw Error('Shorten the video to 180 seconds or less.');
      if (!muted) {
        context = new AudioContext();
        await context.resume();
        const audio = await mixAudio(design, signal);
        signal.throwIfAborted();
        if (audio) {
          const source = context.createBufferSource();
          source.buffer = audio;
          source.connect(context.destination);
          source.start(0, from);
        }
      }
      load(false);
      const anchor = performance.now();
      const draw = async () => {
        const time = Math.min(duration, from + (performance.now() - anchor) / 1000);
        const current = sceneAt(design, time);
        await drawScene(
          canvas.current,
          sources.current,
          design,
          current.index,
          current.elapsed,
          signal,
          true,
        );
        if (signal.aborted) return;
        select(current.index);
        position(current.elapsed);
        if (time >= duration) play(false);
        else
          handle = requestAnimationFrame(() => {
            draw().catch(fail);
          });
      };
      await draw();
    }
    run().catch(fail);
    return () => {
      controller.abort();
      cancelAnimationFrame(handle);
      load(false);
      void context?.close();
    };
  }, [design, duration, muted, playing, select]);

  return {
    canvas,
    playing,
    loading,
    error: error || playbackError,
    time,
    duration,
    muted,
    go,
    seek,
    pause,
    toggle,
    toggleMute: () => {
      seekFrom.current = time;
      mute(!muted);
    },
  };
}
