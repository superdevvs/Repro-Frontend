import { useStudioProject } from '../studioProject';
import { AppPreloader } from '@/app/AppPreloader';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Editor } from './Editor';
import { bindTemplateText, createDesign, type SocialDesign, type SocialMedia } from './editorModel';
import { describeError, designListing, root, studio, packDesign, type Saved, type Asset } from './studioApi';
import { Review } from './StudioReview';
import { useVideoDownload } from './useVideoDownload';
import { sessionChanged, useStudioSession } from './useStudioSession';

type SaveTarget = 'back' | 'review' | 'stay';

export default function Workspace({ scope }: { scope: string }) {
  const { id } = useParams();
  return <OpenDesign key={scope + ':' + id} id={id!} scope={scope} />;
}
function OpenDesign({ id, scope }: { id: string; scope: string }) {
  const { expired, current, check, run } = useStudioSession(scope);
  const recoveryKey = 'social-edits:' + scope + ':' + id;
  const [saved, setSaved] = useState<Saved>(),
    [listingId, setListingId] = useState<string | null>(null),
    [design, change] = useState<SocialDesign>(),
    [title, rename] = useState('');
  const [media, library] = useState<SocialMedia[]>([]),
    [more, sources] = useState<Asset[]>([]);
  const [conflict, setConflict] = useState<Saved>();
  const [retryTarget, setRetryTarget] = useState<SaveTarget>();
  const [error, fail] = useState(''),
    [saving, busy] = useState(false),
    [review, show] = useState(false),
    [loading, fetching] = useState(false),
    [notice, notify] = useState('');
  const urls = useRef(new Set<string>()),
    dirty = useRef(false),
    listingRemoved = useRef(false),
    savingNow = useRef(false);
  const queries = useQueryClient(),
    nav = useNavigate();
  const socialVersion = useRef(0);
  const robbie = useStudioProject('social', undefined, {
    id,
    // A Robbie save atomically increments the Social revision. A brand new
    // design cannot have a previous Robbie receipt to fetch.
    version: saved?.version === 1 ? 0 : undefined,
    editIds: design?.pendingEdits ?? [],
    onSaved: (r) => {
      socialVersion.current = r.social_version!;
    },
  });
  const videoDownload = useVideoDownload(
    design,
    expired || dirty.current || robbie.pending ? undefined : saved?.version,
    current,
  );
  const attach = (id: string, file: Blob, name: string): SocialMedia => {
    if (!/^(image\/(jpeg|webp|png)|video\/(mp4|webm|quicktime))$/.test(file.type.split(';')[0]))
      throw Error('One of these media files could not be opened.');
    const url = URL.createObjectURL(file);
    urls.current.add(url);
    return { id, name, url, kind: file.type.startsWith('video/') ? 'video' : 'image' };
  };
  useEffect(() => {
    const controller = new AbortController(),
      signal = controller.signal,
      owned = urls.current;
    async function init() {
      check();
      const row = await studio.load(id);
      if (signal.aborted || !current()) return;
      let restored: Saved | undefined;
      try {
        const cached = JSON.parse(sessionStorage.getItem(recoveryKey) || 'null') as
          | (Saved & { baseListingId?: string | null })
          | null;
        if (cached?.id === row.id && cached.document && Array.isArray(cached.assetIds)) {
          const base = 'baseListingId' in cached ? cached.baseListingId : cached.listingId;
          if (cached.version === row.version && base === row.listingId) restored = cached;
          else if (cached.version < row.version) setConflict(cached);
        }
      } catch {
        /* A corrupt recovery record must not prevent opening the saved version. */
      }
      const source = restored ?? row,
        doc = source.document;
      let removed = false;
      const listing = source.listingId
        ? await studio.listing(source.listingId).catch((e: unknown) => {
            const status = (e as { response?: { status?: number } } | null)?.response?.status;
            removed = status === 404 || status === 403;
            return null;
          })
        : null;
      if (signal.aborted || !current()) return;
      const available = listing?.assets ?? [];
      const byId = new Map<string, SocialMedia>();
      const hydrated: SocialMedia[] = [];
      // Overlap independent image reads without opening every file in a large draft at once.
      // Keep the original order for the media rail, including unavailable assets.
      const files = new Map<string, Blob | null>();
      const keys = [...new Set(source.assetIds)];
      // Keep large video downloads sequential on memory-constrained phones.
      const limit = 'scenes' in doc && doc.scenes.some((s) => s.media?.kind === 'video') ? 1 : 3;
      let next = 0;
      const loadNext = async () => {
        while (next < keys.length && !signal.aborted && current()) {
          const key = keys[next++];
          files.set(key, await studio.asset(key, signal).catch(() => null));
        }
      };
      await Promise.all(Array.from({ length: Math.min(limit, keys.length) }, loadNext));
      if (signal.aborted || !current()) return;
      for (const key of keys) {
        const file = files.get(key);
        const name =
          available.find((s) => s.id === key)?.name ||
          ('scenes' in doc ? doc.scenes.find((s) => s.media?.id === key)?.media?.name : null) ||
          'Photo';
        const m: SocialMedia = file
          ? attach(key, file, name)
          : { id: key, url: '', kind: 'image', name: 'Unavailable photo' };
        hydrated.push(m);
        byId.set(key, m);
      }
      if (signal.aborted) return;
      const d =
        'automated' in doc
          ? { ...createDesign(row.format, hydrated, { ...doc, caption: '' }), postCaption: doc.caption }
          : {
              ...doc,
              scenes: doc.scenes.map((s) => {
                return {
                  ...bindTemplateText(s),
                  media: s.media
                    ? {
                        ...(byId.get(s.media.id) ?? {
                          id: s.media.id,
                          kind: s.media.kind,
                          url: '',
                          name: 'Unavailable',
                        }),
                        duration: s.media.duration,
                      }
                    : undefined,
                };
              }),
            };
      // An originally blank design may have acquired its first shoot in the local draft.
      listingRemoved.current = removed;
      setSaved(row);
      setListingId(source.listingId);
      change(d);
      rename(source.title);
      library(hydrated.filter((m) => !!m.url));
      sources(available.filter((a) => !byId.has(a.id)));
      dirty.current = 'automated' in doc || !!restored;
      if (restored) notify('Recovered unsaved changes');
    }
    init().catch((e) => {
      if (!signal.aborted) fail(describeError(e));
    });
    const block = (e: BeforeUnloadEvent) => {
      if (dirty.current || savingNow.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', block);
    return () => {
      controller.abort();
      window.removeEventListener('beforeunload', block);
      owned.forEach((u) => URL.revokeObjectURL(u));
      owned.clear();
    };
  }, [id, recoveryKey, check, current]);
  useEffect(() => {
    if (!conflict && saved && design && dirty.current && current()) {
      try {
        sessionStorage.setItem(
          recoveryKey,
          JSON.stringify({ ...saved, ...packDesign(title, design, listingId), baseListingId: saved.listingId }),
        );
      } catch {
        fail('Save before leaving the editor. This browser could not keep a recovery copy.');
      }
    }
  }, [title, saved, listingId, design, recoveryKey, current, conflict]);
  async function resolveConflict(copy: boolean) {
    if (!conflict || savingNow.current || !current()) return;
    const { document, format, listingId, assetIds, title } = conflict;
    if (copy && 'scenes' in document && document.pendingEdits?.length) return;
    savingNow.current = true;
    busy(true);
    fail('');
    try {
      const draft = copy
        ? await studio.create({
            document,
            format,
            listingId,
            assetIds,
            title: title.slice(0, 148) + ' · Copy',
          })
        : undefined;
      check();
      try {
        sessionStorage.removeItem(recoveryKey);
      } catch {
        /* The saved versions are safe. */
      }
      if (draft) {
        void queries.invalidateQueries({ queryKey: ['social', scope, 'drafts'] });
        nav(root + '/designs/' + draft.id, { replace: true });
      } else setConflict(undefined);
    } catch (e) {
      fail(describeError(e));
    } finally {
      busy(false);
      savingNow.current = false;
    }
  }
  async function loadMore() {
    fetching(true);
    try {
      for (const a of more.slice(0, 5)) {
        const m = attach(a.id, await run((signal) => studio.asset(a.id, signal)), a.name);
        library((prev) => [...prev, m]);
        sources((prev) => prev.filter((x) => x.id !== a.id));
      }
    } catch (e) {
      fail(describeError(e));
    } finally {
      fetching(false);
    }
  }
  function markEdited() {
    dirty.current = true;
    // A new edit cancels the previous navigation request.
    setRetryTarget(undefined);
    notify('Unsaved changes');
  }
  async function save(next: SaveTarget, mode: 'save' | 'draft' = 'save', updated = design) {
    if (!saved || !updated || savingNow.current || !current()) return;
    if (updated.scenes.some((s) => s.media && !s.media.url)) {
      fail('Replace unavailable media before saving, exporting or scheduling.');
      return;
    }
    if (robbie.pending && next !== 'stay') {
      if (next === 'back') {
        // A full or unavailable session store must never silently drop an accepted edit.
        try {
          sessionStorage.setItem(
            recoveryKey,
            JSON.stringify({ ...saved, ...packDesign(title, updated, listingId), baseListingId: saved.listingId }),
          );
          nav(root);
        } catch {
          fail('This browser could not keep a recovery copy. Save your changes before leaving.');
        }
      } else fail('Choose Save or Save draft to review your new Robbie edits first.');
      return;
    }
    savingNow.current = true;
    busy(true);
    setRetryTarget(undefined);
    fail('');
    notify('');
    try {
      if (dirty.current || updated !== design) {
        const clean = { ...updated, pendingEdits: undefined };
        const changes = packDesign(title, clean, listingId);
        // A removed source may be detached only after replacing all listing media.
        if (listingRemoved.current && changes.assetIds.every((key) => /^[a-f\d-]{36}$/i.test(key)))
          changes.listingId = null;
        let s: Saved;
        if (robbie.pending) {
          if (!(await robbie.save(title, { changes, socialVersion: saved.version }, mode))) return;
          s = { ...saved, ...changes, version: socialVersion.current };
        } else s = await studio.save(saved.id, changes, saved.version);
        check();
        setSaved(s);
        setListingId(s.listingId);
        if (!s.listingId) listingRemoved.current = false;
        change(clean);
        dirty.current = false;
        try {
          sessionStorage.removeItem(recoveryKey);
        } catch {
          // The server save already succeeded. The new version invalidates old recovery records.
        }
        await queries.invalidateQueries({ queryKey: ['social', scope, 'drafts'] });
        check();
      }
      if (next === 'back')
        nav(
          root +
            '?view=recent&format=' +
            (updated.format === 'carousel' || updated.format === 'story' ? updated.format : 'post'),
        );
      else if (next === 'review') show(true);
      else notify('Saved to drafts');
    } catch (e) {
      const status = (e as { response?: { status?: number } } | null)?.response?.status;
      // Keep revision conflicts and Robbie approvals on their existing resolution paths.
      if (dirty.current && !robbie.pending && (!status || status >= 500 || status === 408 || status === 429)) {
        setRetryTarget(next);
      } else fail(describeError(e));
    } finally {
      busy(false);
      savingNow.current = false;
    }
  }
  if (expired) return <p role="alert">{sessionChanged}</p>;
  if (conflict && design && saved) {
    const pending = 'scenes' in conflict.document && !!conflict.document.pendingEdits?.length;
    return (
      <section className="ss-page">
        <div className="mx-auto my-8 max-w-lg space-y-4 rounded-2xl border bg-card p-6">
          <h2>A newer version was saved</h2>
          <p>
            This tab has unsaved changes to “{conflict.title}” from version {conflict.version}. The saved
            design is now at version {saved.version}.
          </p>
          {pending ? (
            <p>
              Robbie suggestions belong to the earlier version. Recreate them on the latest version before
              saving.
            </p>
          ) : (
            <button
              className="w-full rounded-lg bg-blue-600 px-3 py-2 text-white"
              disabled={saving}
              onClick={() => resolveConflict(true)}
            >
              Keep my changes as a new draft
            </button>
          )}
          <button
            className="w-full rounded-lg border px-3 py-2"
            disabled={saving}
            onClick={() => resolveConflict(false)}
          >
            Discard local changes and open latest
          </button>
          {error && <p role="alert">{error}</p>}
          <Link to={root} className="inline-block underline">
            Decide later
          </Link>
        </div>
      </section>
    );
  }
  if (!saved || !design) {
    if (!error) return <AppPreloader />;
    return (
      <div className="ss-page">
        <Link to={root}>← All designs</Link>
        <p role="alert">{error}</p>
      </div>
    );
  }
  return (
    <>
      {robbie.dialog}
      {retryTarget && (
        <div className="ss-error ss-save-error" role="alert">
          <span>Couldn’t save changes. Try again.</span>
          <button type="button" onClick={() => save(retryTarget)}>
            {retryTarget === 'back' ? 'Retry & exit' : retryTarget === 'review' ? 'Retry review' : 'Retry save'}
          </button>
        </div>
      )}
      {error && (
        <p className="ss-error" role="alert">
          {error}{' '}
          {!dirty.current && (
            <Link className="underline" to={root}>
              All designs
            </Link>
          )}
        </p>
      )}
      {review ? (
        <Review
          scope={scope}
          design={design}
          row={saved}
          downloadedVideoExpiry={videoDownload?.expiry}
          takeDownloadedVideo={videoDownload?.take}
          onBack={() => show(false)}
        />
      ) : (
        <>
          <div
            className="ss-workspace"
            ref={(node) => {
              if (node) node.inert = saving;
            }}
          >
            <Editor
              scope={scope}
              unavailable={design.scenes.some((s) => !!s.media && !s.media.url)}
              title={title}
              design={design}
              media={media}
              saving={saving}
              savedVersion={saved.version}
              onVideoDownload={videoDownload?.remember}
              status={saving ? 'Saving…' : notice || (dirty.current ? 'Unsaved changes' : '')}
              loadMore={loadMore}
              loadingMore={loading}
              remaining={more.length}
              onTitleChange={(t) => {
                markEdited();
                rename(t.slice(0, 160));
              }}
              onChange={(d) => {
                markEdited();
                change(d);
              }}
              onBack={() => save('back')}
              onSave={(mode) => save('stay', mode)}
              generate={async (brief, context) => {
                check();
                const result = await robbie.generate(brief, context);
                check();
                return result;
              }}
              onReview={() => save('review')}
              isSessionCurrent={current}
              onImportMedia={async (items) => {
                const listing = designListing(items, listingId);
                const available = new Map(media.filter((item) => item.url).map((item) => [item.id, item]));
                const added: SocialMedia[] = [];
                for (const { id, name } of items) {
                  if (available.has(id)) continue;
                  const item = attach(id, await run((signal) => studio.asset(id, signal)), name);
                  available.set(id, item);
                  added.push(item);
                }
                check();
                setListingId(listing);
                if (added.length) library((prev) => [...added, ...prev]);
                return items.map(({ id }) => available.get(id)!);
              }}
              onUpload={async (file) => {
                const a = await run((signal) => studio.upload(file, signal));
                const m = attach(a.id, file, file.name);
                library((prev) => [...prev, m]);
                return m;
              }}
            />
          </div>
        </>
      )}
    </>
  );
}
