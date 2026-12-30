import { useEffect, useRef, useState } from 'react';
import { ImagePlay, Upload } from 'lucide-react';
import { studio, describeError, type Listing } from '../social/studioApi';
import { samplePath, shotName, sourceKey, type Shot, type Source } from './reelModel';
import { samples } from './recipes';
import { directShot, studyPhoto, type FrameNote } from './propertyDirector';
import { ReelDialog } from './ReelDialog';
import { MediaThumb as ListingPhoto } from '../social/StudioParts';

type Props = {
  close: () => void;
  attach: (s: Shot, listing?: Listing) => void;
  samplesLeft: number;
  fill: (sources: Source[], listing?: Listing, photos?: Set<string>, notes?: Map<string, FrameNote>, arrange?: boolean) => void;
  photos?: boolean;
  shot: Shot;
  add: boolean;
  available: Shot[];
  listing?: Listing;
  check: () => AbortSignal;
  importVideo: (name: string, input: string | File, photo?: boolean, read?: (img: HTMLImageElement) => Promise<void>) => Promise<Source>;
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
  photos = false,
  fill,
}: Props) {
  const [all, setAll] = useState(photos && !add && samplesLeft > 1 && !shot.source);
  const [arrange, setArrange] = useState(true);
  const [progress, report] = useState('');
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
  const stills = photos ? selected?.assets.filter(a => ['image/jpeg', 'image/png', 'image/webp'].includes(a.mime)) || [] : [];
  const [photoPage, showPhotos] = useState(0);
  const [chosen, choosePhoto] = useState<string[]>([]);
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
  async function importPhotos(items: { name: string; input: File | string }[]) {
    if (busy || !items.length) return;
    if (items.length > samplesLeft) {
      fail('Choose up to ' + samplesLeft + ' photos.');
      return;
    }
    setBusy(true);
    fail('');
    try {
      const sources: Source[] = [];
      const notes = new Map<string, FrameNote>();
      for (const item of items) {
        report('Finding room details · ' + (sources.length + 1) + ' of ' + items.length);
        let note: FrameNote;
        const src = await importVideo(item.name, item.input, true, async img => { note = await studyPhoto(img); });
        check();
        if (note) notes.set(src.id, note);
        sources.push(src);
      }
      fill(sources, typeof items[0].input === 'string' ? selected : undefined, new Set(sources.map(s => s.id)), notes, arrange);
    } catch (e) {
      fail(describeError(e));
    } finally {
      report('');
      setBusy(false);
    }
  }
  async function importClip(name: string, input: File | string, photo = false) {
    if (busy) return;
    setBusy(true);
    fail('');
    try {
      let note: FrameNote;
      const source = await importVideo(name, input, photo, photo ? async img => { note = await studyPhoto(img); } : undefined);
      if (all) {
        fill([source], typeof input === 'string' ? selected : undefined);
        return;
      }
      const next: Shot = {
          ...shot,
          zoom: 1,
          focalX: 0.5,
          focalY: 0.5,
          source,
          photo: photo || undefined,
          clipVolume: 0,
          trim: 0,
          speed: 1,
          sec: add ? Math.min(5, Math.max(1, Math.round(source.duration * 10) / 10)) : shot.sec,
        };
      attach(photos ? directShot(next, note) : next, typeof input === 'string' ? selected : undefined);
    } catch (e) {
      fail(describeError(e));
    } finally {
      report('');
      setBusy(false);
    }
  }
  return (
    <ReelDialog title={add ? 'Add shot' : 'Replace footage'} close={close} locked={busy}>
      <input
        ref={picker}
        hidden
        type="file"
        accept={'video/mp4,video/webm,video/quicktime' + (photos ? ',image/jpeg,image/png,image/webp' : '')}
        multiple={photos && all}
        onChange={(e) => {
          const files = Array.from(e.target.files);
          const file = files[0];
          if (photos && all && files.length && files.every(f => f.type.startsWith('image/'))) {
            void importPhotos(files.map(input => ({ input, name: input.name })));
          } else if (files.length > 1) fail('Choose several photos or one video.');
          else if (file) void importClip(file.name, file, photos && file.type.startsWith('image/'));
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
          {all && photos && <>
            <p>Pick up to {samplesLeft} photos in order. Short sets get closer cuts. We look for furniture on this device. Adjust any subject in Shots.</p>
            <label><input type="checkbox" checked={arrange} disabled={busy} onChange={e => setArrange(e.target.checked)} /> Move a standout detail to the long middle shot</label>
          </>}
          {all && !photos && (
            <p>
              Choose a walkthrough. Its timeline will be cut into consecutive shots, keeping your existing
              captions and edits.
            </p>
          )}
        </>
      )}
      <button disabled={busy} className="rs-primary" onClick={() => picker.current.click()}>
        <Upload /> {photos ? 'Upload photos or video' : 'Upload video'}
      </button>
      <p>{photos && 'JPG, PNG, WebP, '}MP4, MOV or WebM · up to 150 MB · Enable original audio in Music.</p>
      {busy ? (
        <p role="status">{progress || 'Opening footage…'}</p>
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
                      if (all) fill([s.source], undefined, s.photo ? new Set([s.source.id]) : undefined,
                        new Map([[s.source.id, { focus: s.focus, labels: [], quality: 0 }]]));
                      else
                        attach({
                          ...shot,
                          ...(photos ? { room: s.room, motion: s.motion, focus: s.focus, line: s.line } : {}),
                          source: s.source,
                          photo: s.photo,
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
          <h3>{photos ? 'Listing photos and videos' : 'Listing videos'}</h3>
          {selected ? (
            <>
              <div className="rs-row">
                <b>{selected.address}</b>
                <button
                  onClick={() => {
                    setChoose(true);
                    select(undefined);
                    choosePhoto([]);
                    showPhotos(0);
                    fail('');
                  }}
                >
                  Change
                </button>
              </div>
              {stills.length > 0 && (
                <>
                  {all && <button disabled={!chosen.length} className="rs-primary" onClick={() => void importPhotos(
                    chosen.map(id => ({ input: id, name: stills.find(s => s.id === id).name }))
                  )}>Use selected photos · {chosen.length}/{samplesLeft}</button>}
                  <div className="rs-samples">
                    {stills.slice(photoPage * 12, (photoPage + 1) * 12).map(v => (
                      <button key={v.id} aria-pressed={all && chosen.includes(v.id)}
                        disabled={all && chosen.length >= samplesLeft && !chosen.includes(v.id)}
                        onClick={() => all
                          ? choosePhoto(chosen.includes(v.id) ? chosen.filter(id => id !== v.id) : [...chosen, v.id])
                          : void importClip(v.name, v.id, true)}>
                        <ListingPhoto id={v.id} />
                        {chosen.includes(v.id) && all ? (chosen.indexOf(v.id) + 1) + ' · ' : ''}{v.name}
                      </button>
                    ))}
                  </div>
                  {stills.length > 12 && <div className="rs-row">
                    <button disabled={photoPage === 0} onClick={() => showPhotos(photoPage - 1)}>Previous</button>
                    <small>Page {photoPage + 1} of {Math.ceil(stills.length / 12)}</small>
                    <button disabled={(photoPage + 1) * 12 >= stills.length} onClick={() => showPhotos(photoPage + 1)}>Next</button>
                  </div>}
                </>
              )}
              {videos.length ? (
                videos.map((v) => (
                  <button key={v.id} onClick={() => void importClip(v.name, v.id)}>
                    {v.name}
                  </button>
                ))
              ) : (
                !stills.length && <p>No videos available. Use Generate takes to animate a listing photo.</p>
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
                        photo: undefined,
                        demoStill: undefined,
                        ...(photos ? { focus: undefined, motion: undefined, room: undefined, line: '' } : {}),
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
