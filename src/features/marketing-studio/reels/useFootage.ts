import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { studioWorkspaceService } from '@/services/studioWorkspaceService';
import { studio } from '../social/studioApi';
import { samples } from './recipes';
import { demoPhoto, samplePath, sourceKey, type Recipe, type Source } from './reelModel';

const previews = Object.fromEntries([
  ...samples.map((_, i) => ['sample:' + i, samplePath(i, 'mp4')]),
  ...Array.from({ length: 19 }, (_, i) => ['demo-photo:' + (i + 1), demoPhoto(i + 1)]),
]);

function inspect(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  video.playsInline = true;
  return new Promise<number>((resolve, reject) => {
    const timer = setTimeout(() => done(false), 15000);
    function done(ok: boolean) {
      clearTimeout(timer);
      const duration = video.duration;
      video.onerror = null;
      video.onloadeddata = null;
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      if (ok && Number.isFinite(duration) && duration >= 0.5 && duration <= 86400) resolve(duration);
      else reject(Error('Choose a playable video at least half a second long. MP4 with H.264 works best.'));
    }
    video.onloadeddata = () => done(true);
    video.onerror = () => done(false);
    video.src = url;
  });
}

async function openSource(s: Source, signal: AbortSignal) {
  if (s.kind === 'social') return studio.asset(s.id, signal);
  const workspace = await studioWorkspaceService.get(s.workspace);
  const url = workspace.videoFiles?.clips?.[s.id];
  if (!url || workspace.status !== 'completed') throw Error('That take is unavailable.');
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error('Could not open this take.');
  return response.blob();
}

export function useFootage(recipe: Recipe | undefined, check: () => AbortSignal) {
  const [urls, setUrls] = useState<Record<string, string>>(previews);
  const [missing, setMissing] = useState<string[]>([]);
  const owned = useRef(new Map<string, string>());
  const metadata = useRef(new Map<string, Source>());
  const sources = useMemo(
    () => new Map((recipe?.shots || []).filter((s) => !!s.source).map((s) => [sourceKey(s), s.source])),
    [recipe],
  );
  const loading = Array.from(sources.keys()).some((key) => !urls[key] && !missing.includes(key));
  const errors = Array.from(sources.keys()).filter((key) => missing.includes(key));
  const bind = useCallback(
    (src: Source, blob: Blob) => {
      check();
      const key = sourceKey({ source: src, clip: 0, line: '', sec: 1, fx: 'cut' });
      if (owned.current.has(key)) return;
      if (src.kind === 'social') metadata.current.set(src.id, src);
      const url = URL.createObjectURL(blob);
      owned.current.set(key, url);
      setUrls((record) => ({ ...record, [key]: url }));
      setMissing((m) => m.filter((k) => k !== key));
    },
    [check],
  );
  useEffect(() => {
    const pool = owned.current;
    return () => {
      pool.forEach((url) => URL.revokeObjectURL(url));
      pool.clear();
    };
  }, []);
  useEffect(() => {
    if (!sources.size) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, check()]);
    const pending = Array.from(sources).filter(([key]) => !urls[key] && !missing.includes(key));
    async function hydrate() {
      for (const [key, source] of pending) {
        try {
          const blob = await openSource(source, signal);
          signal.throwIfAborted();
          bind(source, blob);
          return;
        } catch {
          if (!signal.aborted) setMissing((m) => [...new Set([...m, key])]);
          return;
        }
      }
    }
    void hydrate();
    return () => controller.abort();
  }, [sources, check, bind, urls, missing]);

  async function importVideo(name: string, input: File | string, photo = false, read?: (img: HTMLImageElement) => Promise<void>): Promise<Source> {
    const signal = check();
    if (typeof input === 'string' && metadata.current.has(input) && owned.current.has('asset:' + input)) {
      if (photo && read) {
        const image = new Image();
        image.src = owned.current.get('asset:' + input);
        await image.decode();
        await read(image);
      }
      return metadata.current.get(input);
    }
    const file = typeof input === 'string' ? await studio.asset(input, signal) : input;
    if (file.size > 150 * 1024 * 1024) throw Error('Choose a video up to 150 MB.');
    if (photo) {
      if (!/^image\/(jpeg|webp|png)$/.test(file.type)) throw Error('Choose a JPG, PNG or WebP photo.');
      const url = URL.createObjectURL(file);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (read) await read(image);
      } catch {
        throw Error('Could not read this photo. Try a JPG or PNG.');
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    const duration = photo ? 5 : await inspect(file);
    check();
    const id = typeof input === 'string' ? input : (await studio.upload(input, signal)).id;
    const source: Source = { id, name: name.slice(0, 240), kind: 'social', duration };
    bind(source, file);
    return source;
  }
  return { urls, importVideo, errors, loading, retry: () => setMissing([]) };
}
