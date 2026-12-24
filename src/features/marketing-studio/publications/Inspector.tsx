import { useStudioMedia } from '../media';
import { placePhotos } from './placePhotos';
import { PrintRange } from '../PrintRange';
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Images, Lock, Search, Sparkles, Upload } from 'lucide-react';
import { studio, describeError, type Listing, type Asset } from '../social/studioApi';
import { MediaThumb } from '../social/StudioParts';
import type { Sources } from './photos';
import {
  type Publication,
  images,
  linkListing,
  photo,
  addressOf,
  planDocument,
  removedSources,
} from './publication';
import type { Proposal } from '../studioProject';
import type { usePublication } from './usePublication';

type Controller = ReturnType<typeof usePublication>;
type Common = {
  d: Publication;
  check: () => AbortSignal;
  change: Controller['change'];
  fail: (e: string) => void;
};

export function ListingPicker({ d, check, change, fail, done }: Common & { done: () => void }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<{ listings: Listing[]; hasMore: boolean }>();
  const [error, setError] = useState('');
  const [fresh, setFresh] = useState<Listing>();
  const [checking, setChecking] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const missing = fresh ? removedSources(d, fresh) : [];
  async function refresh() {
    if (!d.listing) return;
    setChecking(true);
    setRefreshError('');
    try {
      check();
      const result = await studio.listing(d.listing.id);
      check();
      setFresh(result);
    } catch (e) {
      setRefreshError(describeError(e));
    } finally {
      setChecking(false);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    const update = setTimeout(async () => {
      try {
        setResults(undefined);
        setError('');
        check();
        const value = await studio.listings(search, page, controller.signal);
        if (!controller.signal.aborted) {
          check();
          setResults(value);
        }
      } catch (e) {
        if (!controller.signal.aborted) setError(describeError(e));
      }
    }, 250);
    return () => {
      clearTimeout(update);
      controller.abort();
    };
  }, [page, search, check]);
  const locked = d.sections.some((s) => s.locked);
  return (
    <>
      {d.listing && (
        <p className="pub-tip">
          <Lock size={14} /> {addressOf(d)}
          <br />
          Listing facts stay linked to the selected property.
        </p>
      )}
      {d.listing && (
        <button disabled={checking} onClick={refresh}>
          {checking ? 'Checking…' : 'Check for updates'}
        </button>
      )}
      {refreshError && <p role="alert">{refreshError}</p>}
      {fresh && (
        <section className="pub-compare">
          <strong>Current listing</strong>
          {addressOf({ ...d, listing: fresh })}
          {missing.length ? (
            <p role="alert">
              These sections have media that is no longer available. Updating removes it from{' '}
              {missing.map((s) => s.title).join(', ')}.
            </p>
          ) : (
            <p>Your selected media, crops and captions will stay in place.</p>
          )}
          <button
            disabled={missing.some((s) => s.locked)}
            onClick={() => {
              check();
              change(linkListing(d, fresh));
              done();
            }}
          >
            Update listing
          </button>
          {missing.some((s) => s.locked) && <p>Unlock affected sections before removing media.</p>}
        </section>
      )}
      {locked ? (
        <p>Unlock all sections before replacing listing photos.</p>
      ) : (
        <>
          <label>
            Find a listing
            <input
              type="search"
              value={search}
              placeholder="Street, city or ZIP"
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>
          {error ? (
            <p role="alert">{error}</p>
          ) : !results ? (
            <p>Looking for listings…</p>
          ) : (
            <>
              {!results.listings.length && (
                <p>No released listings found. You can also upload your photos.</p>
              )}
              {results.listings.map((l) => (
                <button
                  key={l.id}
                  className="pub-item"
                  onClick={() => {
                    if (d.listing?.id === l.id) {
                      setFresh(l);
                      return;
                    }
                    if (
                      d.assets.length &&
                      !window.confirm(
                        'Replace all media and crops, including uploaded photos and narration? Check existing text for details about the previous listing.',
                      )
                    )
                      return;
                    try {
                      check();
                      change(linkListing(d, l));
                      done();
                    } catch (e) {
                      fail(describeError(e));
                    }
                  }}
                >
                  <span className="pub-thumb">
                    <MediaThumb id={l.coverId} />
                  </span>
                  <span>
                    {l.address}
                    <small>
                      {[l.city, l.state].filter(Boolean).join(', ')} · {l.assetCount} files
                    </small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
              {(page > 1 || results.hasMore) && (
                <div className="pub-row">
                  <button
                    aria-label="Previous listings"
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  Page {page}
                  <button
                    aria-label="More listings"
                    disabled={!results.hasMore}
                    onClick={() => setPage(page + 1)}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}

export function Photos({
  d,
  check,
  change,
  fail,
  index,
  sources,
  slot,
  pick,
  start,
  setStart,
  listing,
  block,
}: Common & {
  index: number;
  sources: Sources;
  slot: number;
  pick: (n: number) => void;
  start: number;
  setStart: (n: number) => void;
  listing: () => void;
  block: (value: boolean) => void;
}) {
  const s = d.sections[index],
    selected = s.photos[slot];
  const { selection, openMedia } = useStudioMedia();
  const photos = s.photos.slice();
  function put(asset: Asset, assets = d.assets) {
    if (photos[slot]?.assetId === asset.id && assets.length === d.assets.length) return;
    if (photos[slot]?.assetId !== asset.id) photos[slot] = photo(asset.id);
    change({ ...d, assets, sections: d.sections.map((v, i) => (i === index ? { ...v, photos } : v)) });
  }
  const apply = () =>
    change({ ...d, sections: d.sections.map((v, i) => (i === index ? { ...v, photos } : v)) });
  const library = images(d);
  const placed = d.sections.flatMap((s) => s.photos.map((p) => p.assetId));
  async function upload(files: File[]) {
    if (!files.length) return;
    block(true);
    const assets = d.assets.slice();
    let first: Asset | undefined;
    try {
      for (const file of files) {
        const value = await studio.upload(file, check());
        check();
        if (!value.mime?.startsWith('image/')) throw Error('Choose a photo.');
        if (!first) first = value;
        if (!assets.some((a) => a.id === value.id)) assets.push(value);
      }
    } catch (e) {
      fail(describeError(e));
    } finally {
      if (first) {
        put(first, assets);
        setStart(
          Math.floor(
            assets.filter((a) => a.mime.startsWith('image/')).findIndex((a) => a.id === first!.id) / 9,
          ) * 9,
        );
      }
      block(false);
    }
  }
  return (
    <>
      <div className="pub-row">
        {['Main', 'Detail 1', 'Detail 2'].map((label, n) => (
          <button key={n} aria-pressed={slot === n} disabled={n > photos.length} onClick={() => pick(n)}>
            {label}
          </button>
        ))}
      </div>
      {selected && (
        <>
          <label>
            Photo description
            <input
              value={selected.alt}
              maxLength={220}
              placeholder="Describe what is visible"
              onChange={(e) => {
                photos[slot] = { ...selected, alt: e.target.value };
                apply();
              }}
            />
          </label>
          {(['x', 'y', 'zoom'] as const).map((key) => (
            <label key={key} className="pub-slider">
              {key === 'x' ? 'Horizontal' : key === 'y' ? 'Vertical' : 'Zoom'}
              <PrintRange
                min={key === 'zoom' ? 100 : 0}
                max={key === 'zoom' ? 220 : 100}
                value={selected[key]}
                onChange={(e) => {
                  photos[slot] = { ...selected, [key]: +e.target.value };
                  apply();
                }}
              />
              {selected[key]}%
            </label>
          ))}
          <button
            onClick={() => {
              photos.splice(slot, 1);
              pick(0);
              apply();
            }}
          >
            Remove photo
          </button>
        </>
      )}
      <div className="pub-row">
        <button
          onClick={() =>
            openMedia({
              min: 1,
              max: 1,
              selected: selection.slice(0, 1),
              onApply: (items) => {
                try {
                  check();
                  change(placePhotos(d, items, { index, slot }));
                } catch (error) {
                  fail(error instanceof Error ? error.message : 'Photo could not be placed.');
                }
              },
            })
          }
        >
          Photo library
        </button>
        <button onClick={listing}>
          <Search size={14} />
          Listings
        </button>
        <label className="pub-upload">
          <Upload size={14} />
          Upload photos
          <input
            type="file"
            aria-label="Upload photos"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              void upload(Array.from(e.target.files || []));
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <div className="pub-library">
        {library.slice(start, start + 9).map((a) => (
          <button
            key={a.id}
            aria-label={a.name}
            title={a.name}
            aria-pressed={selected?.assetId === a.id}
            onClick={() => put(a)}
          >
            {sources[a.id] ? <img src={sources[a.id]!.url} alt={a.name} /> : <Images size={17} />}
            {placed.includes(a.id) && <small>Used</small>}
          </button>
        ))}
      </div>
      {(start > 0 || library.length > start + 9) && (
        <div className="pub-row">
          <button
            aria-label="Previous photos"
            disabled={!start}
            onClick={() => setStart(Math.max(0, start - 9))}
          >
            <ChevronLeft size={14} />
          </button>
          {start + 1}–{Math.min(start + 9, library.length)} of {library.length}
          <button
            aria-label="More photos"
            disabled={library.length <= start + 9}
            onClick={() => setStart(start + 9)}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </>
  );
}

export function Robbie({
  controller,
  d,
  fail,
  index,
  done,
  compare,
}: {
  controller: Controller;
  d: Publication;
  fail: Common['fail'];
  index: number;
  done: (n: number) => void;
  compare: (doc?: Publication | null, n?: number) => void;
}) {
  const [scope, setScope] = useState('whole');
  const [style, setStyle] = useState('Warm editorial');
  const stitched = d.edition === 'book' && d.binding === 'Saddle stitch';
  const [length, setLength] = useState(stitched ? 7 : 6);
  const [brief, setBrief] = useState('');
  const [purpose, setPurpose] = useState('Buyer tour');
  const [preview, setPreview] = useState<{ doc: Publication; proposal: Proposal }>();
  const [which, pick] = useState(index);
  const one = scope === 'one';
  const target = d.sections[index];
  const allowed = one ? !target.locked : d.sections.some((s) => !s.locked);
  async function generate() {
    try {
      const instruction = one
        ? 'Rewrite only this section and return one page.'
        : 'Create an outline with ' + length + ' sections including a cover and invitation.';
      const proposal = await controller.studio.generate([purpose, style, instruction, brief].join('. '), {
        singlePage: one,
        pageCount: one ? 1 : length,
        edition: d.edition,
        assets: images(d)
          .slice(0, 100)
          .map((a) => a.name.slice(0, 55)),
        address: addressOf(d),
        outline: one
          ? [target.title, target.body, target.caption]
          : d.sections.map((s) => s.title.slice(0, 90)),
      });
      const doc = planDocument(d, proposal.plan, one ? index : undefined);
      setPreview({ doc, proposal });
      pick(one ? index : 0);
      compare(doc, one ? index : 0);
    } catch (e) {
      fail(describeError(e));
    }
  }
  if (preview) {
    const proposed = preview.doc.sections[which],
      previous = d.sections[which];
    return (
      <>
        <p className="pub-tip">{preview.proposal.plan.summary}</p>
        <div className="pub-row">
          <button disabled={!previous} onClick={() => compare(null, which)}>
            Before
          </button>
          <button onClick={() => compare(preview.doc, which)}>Proposed</button>
        </div>
        <p>
          Review every fact and photo before accepting. Locked sections and linked listing fields are
          preserved.
        </p>
        <div className="pub-compare">
          {previous && (
            <small>
              {previous.title} · {previous.body}
            </small>
          )}
          <strong>{proposed.title}</strong>
          {proposed.body}
        </div>
        {preview.doc.sections.map((item, i) => (
          <button
            className="pub-item"
            key={item.id}
            aria-pressed={which === i}
            onClick={() => {
              pick(i);
              compare(preview.doc, i);
            }}
          >
            {i + 1} · {item.title}
            {item.locked && <Lock size={13} />}
          </button>
        ))}
        <div className="pub-row">
          <button
            onClick={() => {
              setPreview(undefined);
              compare();
            }}
          >
            Discard
          </button>
          <button
            className="pub-primary"
            onClick={() => {
              controller.change(preview.doc, preview.proposal.edit_id);
              done(which);
            }}
          >
            Use changes
          </button>
        </div>
      </>
    );
  }
  return (
    <>
      <div className="pub-row">
        <button aria-pressed={!one} onClick={() => setScope('whole')}>
          Whole outline
        </button>
        <button aria-pressed={one} onClick={() => setScope('one')}>
          This section
        </button>
      </div>
      <label>
        Purpose
        <select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
          {['Buyer tour', 'Seller pitch', 'Open house', 'Agent portfolio'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Direction
        <select value={style} onChange={(e) => setStyle(e.target.value)}>
          {['Warm editorial', 'Modern minimal', 'Architectural', 'Bold and playful'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {!one && (
        <label>
          Sections
          <select value={length} onChange={(e) => setLength(+e.target.value)}>
            {(stitched ? [5, 7, 9, 11, 13] : [4, 5, 6, 7, 8, 9, 10]).map((n) => (
              <option value={n} key={n}>
                {n}
                {d.edition === 'book' ? ' · ' + (2 * n - 2) + ' pages' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Brief
        <textarea
          rows={4}
          maxLength={1600}
          placeholder="Lead with the kitchen and end with an invitation to tour."
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
        />
      </label>
      <p>
        {d.listing?.address || 'No linked listing'} · {images(d).length} photos
      </p>
      {allowed ? (
        <button className="pub-primary" onClick={generate}>
          <Sparkles size={15} />
          Propose {one ? 'changes' : 'outline'}
        </button>
      ) : (
        <p>Unlock a section to revise it.</p>
      )}
      <p>
        Only accepted changes are included when you save. Check all descriptions and required disclosures.
      </p>
    </>
  );
}
