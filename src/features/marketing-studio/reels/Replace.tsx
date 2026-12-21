import { useEffect, useRef, useState } from 'react';
import { ImagePlay, Upload } from 'lucide-react';
import { studio, describeError, type Listing } from '../social/studioApi';
import { samplePath, shotName, sourceKey, type Shot, type Source } from './reelModel';
import { samples } from './recipes';
import { ReelDialog } from './ReelDialog';

type Props = {
  close: () => void;
  attach: (s: Shot, listing?: Listing) => void;
  samplesLeft: number;
  fill: (sources: Source[], listing?: Listing) => void;
  shot: Shot;
  add: boolean;
  available: Shot[];
  listing?: Listing;
  check: () => AbortSignal;
  importVideo: (name: string, input: string | File) => Promise<Source>;
};
export function Replace({
  close,
  attach,
  shot,
  add,
  available,
  listing,
  check,
  importVideo,
  samplesLeft,
  fill,
}: Props) {
  const [all, setAll] = useState(false);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [choose, setChoose] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Listing[]>([]);
  const [local, select] = useState<Listing>();
  const selected = local || (!choose ? listing : undefined);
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
        const response = await studio.listings(q, page, signal);
        if (!signal.aborted) {
          setMore(response.hasMore);
          setResults(response.listings);
        }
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
  }, [q, page, selected, check]);
  async function importClip(name: string, input: File | string) {
    if (busy) return;
    setBusy(true);
    fail('');
    try {
      const source = await importVideo(name, input);
      if (all) {
        fill([source], typeof input === 'string' ? selected : undefined);
        return;
      }
      attach(
        {
          ...shot,
          zoom: 1,
          focalX: 0.5,
          focalY: 0.5,
          source,
          clipVolume: 0,
          trim: 0,
          speed: 1,
          sec: add ? Math.min(5, Math.max(1, Math.round(source.duration * 10) / 10)) : shot.sec,
        },
        typeof input === 'string' ? selected : undefined,
      );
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
      {!add && samplesLeft > 1 && (
        <>
          <div className="rs-row">
            <button disabled={busy} aria-pressed={!all} onClick={() => setAll(false)}>
              Selected shot
            </button>
            <button disabled={busy} aria-pressed={all} onClick={() => setAll(true)}>
              Fill {samplesLeft} sample shots
            </button>
          </div>
          {all && (
            <p>
              Choose a walkthrough. Its timeline will be cut into consecutive shots, keeping your existing
              captions and edits.
            </p>
          )}
        </>
      )}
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
                  onClick={() => {
                    try {
                      if (all) fill([s.source]);
                      else
                        attach({
                          ...shot,
                          source: s.source,
                          clipVolume: 0,
                          trim: 0,
                          speed: 1,
                          zoom: 1,
                          focalX: 0.5,
                          focalY: 0.5,
                        });
                    } catch (e) {
                      fail(describeError(e));
                    }
                  }}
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
                <button
                  onClick={() => {
                    setChoose(true);
                    select(undefined);
                    fail('');
                  }}
                >
                  Change
                </button>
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
                onChange={(e) => {
                  setPage(1);
                  setQ(e.target.value);
                }}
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
              {(page > 1 || more) && !loading && (
                <div className="rs-row">
                  <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                    Previous
                  </button>
                  <small>Page {page}</small>
                  <button disabled={!more} onClick={() => setPage(page + 1)}>
                    More listings
                  </button>
                </div>
              )}
            </>
          )}
          {!all && (
            <details>
              <summary>Sample motion library</summary>
              <div className="rs-samples">
                {samples.map((slug, clip) => (
                  <button
                    key={slug}
                    onClick={() =>
                      attach({
                        ...shot,
                        clip,
                        zoom: 1,
                        focalX: 0.5,
                        focalY: 0.5,
                        source: undefined,
                        clipVolume: 0,
                        trim: 0,
                        speed: undefined,
                      })
                    }
                  >
                    <img loading="lazy" src={samplePath(clip)} alt="" />
                    {slug.replaceAll('-', ' ')}
                  </button>
                ))}
              </div>
            </details>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </ReelDialog>
  );
}
