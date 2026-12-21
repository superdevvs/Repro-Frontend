import { useEffect, useRef, useState } from 'react';
import { ImagePlay, Upload } from 'lucide-react';
import { studio, describeError, type Listing } from '../social/studioApi';
import { samplePath, shotName, sourceKey, type Shot, type Source } from './reelModel';
import { samples } from './recipes';
import { ReelDialog } from './ReelDialog';

type Props = {
  close: () => void;
  attach: (s: Shot) => void;
  shot: Shot;
  add: boolean;
  available: Shot[];
  listing?: Listing;
  check: () => AbortSignal;
  importVideo: (name: string, input: string | File) => Promise<Source>;
};
export function Replace({ close, attach, shot, add, available, listing, check, importVideo }: Props) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Listing[]>([]);
  const [selected, select] = useState(listing);
  const [error, fail] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const videos = selected?.assets.filter((a) => a.mime.startsWith('video/')) || [];
  useEffect(() => {
    if (selected) return;
    const c = new AbortController();
    const signal = AbortSignal.any([c.signal, check()]);
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const response = await studio.listings(q, 1, signal);
        if (!signal.aborted) setResults(response.listings);
      } catch (e) {
        if (!signal.aborted) fail(describeError(e));
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [q, selected, check]);
  async function importClip(name: string, input: File | string) {
    if (busy) return;
    setBusy(true);
    fail('');
    try {
      const source = await importVideo(name, input);
      attach({
        ...shot,
        source,
        clipVolume: 0,
        trim: 0,
        speed: 1,
        sec: add ? Math.min(5, Math.max(1, Math.round(source.duration * 10) / 10)) : shot.sec,
      });
    } catch (e) {
      fail(describeError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <ReelDialog title={add ? 'Add shot' : 'Replace footage'} close={close} locked={busy}>
      <input
        ref={picker}
        hidden
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        onChange={(e) => {
          const file = e.target.files[0];
          if (file) void importClip(file.name, file);
          e.target.value = '';
        }}
      />
      <button disabled={busy} className="rs-primary" onClick={() => picker.current.click()}>
        <Upload /> Upload video
      </button>
      <p>MP4, MOV or WebM · up to 150 MB · Enable original audio in Music.</p>
      {busy ? (
        <p role="status">Opening footage…</p>
      ) : (
        <>
          {available.length > 0 && (
            <>
              <h3>This reel</h3>
              {available.map((s) => (
                <button
                  key={sourceKey(s)}
                  onClick={() => attach({ ...shot, source: s.source, clipVolume: 0, trim: 0, speed: 1 })}
                >
                  <ImagePlay />
                  {shotName(s)}
                </button>
              ))}
            </>
          )}
          <h3>Listing videos</h3>
          {selected ? (
            <>
              <div className="rs-row">
                <b>{selected.address}</b>
                <button onClick={() => select(undefined)}>Change</button>
              </div>
              {videos.length ? (
                videos.map((v) => (
                  <button key={v.id} onClick={() => void importClip(v.name, v.id)}>
                    {v.name}
                  </button>
                ))
              ) : (
                <p>No videos available. Use Generate takes to animate a listing photo.</p>
              )}
            </>
          ) : (
            <>
              <input
                aria-label="Find a listing"
                placeholder="Search by address"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <div className="rs-list">
                {loading ? (
                  <p>Finding listings…</p>
                ) : !results.length ? (
                  <p>No matches</p>
                ) : (
                  results.map((l) => (
                    <button key={l.id} onClick={() => select(l)}>
                      {l.address}
                    </button>
                  ))
                )}
              </div>
            </>
          )}
          <details>
            <summary>Sample motion library</summary>
            <div className="rs-samples">
              {samples.map((slug, clip) => (
                <button
                  key={slug}
                  onClick={() =>
                    attach({ ...shot, clip, source: undefined, clipVolume: 0, trim: 0, speed: undefined })
                  }
                >
                  <img loading="lazy" src={samplePath(clip)} alt="" />
                  {slug.replaceAll('-', ' ')}
                </button>
              ))}
            </div>
          </details>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </ReelDialog>
  );
}
