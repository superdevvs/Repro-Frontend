import { useNavigate, useSearchParams } from 'react-router-dom';
import { useIsMobile } from '@/hooks/use-mobile';
import { useQuery } from '@tanstack/react-query';
import { PrintGallery } from './PrintGallery';
import { useStudioMedia } from './media';
import type { StudioProject } from './studioProject';
import { studio } from './social/studioApi';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  FileText,
  ChevronLeft,
  FolderOpen,
  LayoutGrid,
  Mail,
  PanelsTopLeft,
  Presentation,
  Video,
  BookOpen,
  Archive,
  ArchiveRestore,
  ArrowRight,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  createArt,
  formats,
  keys,
  withPrintPhotos,
  withFormat,
  type Library,
  type Format,
  type Project,
} from './printModel';
import { loadLibrary, saveLibrary } from './printStore';
import { PrintConflict } from './printSync';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { PrintPreview } from './PrintPreview';
import { PrintEditor } from './PrintEditor';
import { BrandFields } from './PrintFields';
import PrintBrand from './PrintBrand';
import { StudioSwitcher } from './StudioSwitcher';
import './print.css';

const printTabs = [
  ['Overview', LayoutGrid],
  ['Flyers', FileText],
  ['Postcards', Mail],
  ['Slides', Presentation],
  ['Motion decks', Video],
  ['Property books', BookOpen],
  ['Templates', PanelsTopLeft],
  ['Projects', FolderOpen],
] as const;
export function PrintStudio({
  scope,
  agent,
  project,
}: {
  scope: string;
  agent: string;
  project?: StudioProject;
}) {
  const [params, setParams] = useSearchParams();
  const phone = useIsMobile();
  const go = useNavigate();
  const navigateRef = useRef(setParams);
  navigateRef.current = setParams;
  const [entry] = useState(() => new URLSearchParams(params));
  const [library, setLibrary] = useState<Library>();
  const [conflict, setConflict] = useState(false);
  const [paused, pause] = useState(false);
  const [generation, reopen] = useState(0);
  const baseline = useRef<Library>();
  const incoming = useRef<Project>();
  useEffect(() => {
    if (!paused) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [paused]);
  const [status, setStatus] = useState('Loading projects…');
  const requested = params.get('tab') || 'Overview';
  const tab =
    requested === 'Brand kit' || printTabs.some(([name]) => name === requested) ? requested : 'Overview';
  const { selection, restoring } = useStudioMedia();
  const launchSelection = useRef(selection);
  const listingId = selection[0]?.listingId || params.get('listing') || '';
  const listing = useQuery({
    queryKey: ['print', scope, 'listing', listingId],
    queryFn: () => studio.listing(listingId),
    enabled: !!listingId && !project && !params.has('edit') && !params.has('template'),
    retry: false,
    gcTime: 0,
  });
  const id = params.get('edit') || project?.project_id || '';
  const setId = (edit: string, currentListing?: string) => {
    const route = new URLSearchParams(params);
    route.delete('template');
    if (currentListing) route.set('listing', currentListing);
    route.set('edit', edit);
    setParams(route);
  };
  const [search, setSearch] = useState('');
  const [archived, setArchived] = useState(false);
  const seq = useRef(0);
  const queue = useRef(Promise.resolve());
  const content = useRef<HTMLElement | null>(null);
  // Project changes stay on the same route, so the Dashboard keeps the gallery's scroll position.
  useLayoutEffect(() => {
    const main = content.current?.closest('main');
    if (main) main.scrollTop = 0;
  }, [id, tab]);
  useEffect(() => {
    let active = true;
    loadLibrary(scope)
      .then(async (data) => {
        if (!active) return;
        const original = data;
        if (project) {
          const local = data.projects.find((p) => p.id === project.project_id);
          const art = project.document.art as Project['art'];
          if (!art || !keys.includes(art.format)) {
            setStatus('This design cannot be opened in Print Studio.');
            return;
          }
          if (!local || (local.version ?? 0) < project.version) {
            const cloud: Project = {
              id: project.project_id,
              name: project.title,
              modified: Date.parse(project.updated_at),
              archived: false,
              art,
              version: project.version,
              history: [],
            };
            // Preserve a local working copy if the account has advanced on another device.
            const copy =
              local?.unsynced && !local.art.pendingEdits?.length
                ? [
                    {
                      ...local,
                      id: crypto.randomUUID(),
                      version: undefined,
                      history: [],
                      name: local.name + ' · Local copy',
                    },
                  ]
                : [];
            if (local?.art.pendingEdits?.length) {
              incoming.current = cloud;
              setStatus(
                'This design has a newer saved version. Your pending Robbie changes are still on this device.',
              );
              setLibrary(data);
              baseline.current = data;
              pause(true);
              setConflict(true);
              return;
            }
            data = { ...data, projects: [cloud, ...copy, ...data.projects.filter((p) => p.id !== cloud.id)] };
          }
        }
        const key = entry.get('template') as Format;
        if (!project && keys.includes(key)) {
          const sample = createArt(key, { ...data.brand, agent: data.brand.agent || agent });
          const listingId = entry.get('listing');
          const listing = listingId ? await studio.listing(listingId).catch(() => null) : null;
          if (!active) return;
          if (listingId && !listing) {
            setStatus('This listing is unavailable. Choose another property from Marketing Studio.');
            return;
          }
          const art = withPrintPhotos(sample, listing ?? undefined, launchSelection.current);
          const next = {
            id: crypto.randomUUID(),
            name: listing?.address || formats[key].title,
            modified: Date.now(),
            archived: false,
            art,
            history: [],
          };
          data = { ...data, projects: [next, ...data.projects] };
          await saveLibrary(scope, data, original);
          if (!active) return;
          const route = new URLSearchParams(entry);
          route.delete('template');
          route.set('edit', next.id);
          navigateRef.current(route, { replace: true });
        } else if (original !== data) {
          await saveLibrary(scope, data, original);
          if (!active) return;
        }
        baseline.current = data;
        setLibrary(data);
        setStatus('Saved on this device');
      })
      .catch((e) => {
        if (active)
          setStatus(
            e instanceof PrintConflict
              ? 'A different tab just saved this design. Reopen it to load the latest version.'
              : 'Enable site storage and reload to use Print Studio.',
          );
      });
    return () => {
      active = false;
    };
  }, [scope, entry, project, agent]);
  const persist = (updated: Library) => {
    setLibrary(updated);
    if (paused) return;
    setStatus('Saving…');
    const version = ++seq.current;
    queue.current = queue.current
      .then(async () => {
        await saveLibrary(scope, updated, baseline.current!);
        baseline.current = updated;
        if (seq.current === version) setStatus('Saved on this device');
      })
      .catch((error) => {
        if (seq.current !== version) return;
        if (error instanceof PrintConflict) {
          pause(true);
          setConflict(true);
          setStatus('Local recovery paused. Another tab saved changes.');
        } else setStatus('Not saved. Check available browser storage.');
      });
  };
  if (!library)
    return (
      <>
        <StudioSwitcher />
        <p role="status">{status}</p>
      </>
    );
  const { brand, projects } = library;
  const selected = projects.find((p) => p.id === id);
  const reloadLatest = async () => {
    try {
      const latest = await loadLibrary(scope);
      const cloud = incoming.current;
      let result = latest;
      if (cloud && (latest.projects.find((p) => p.id === cloud.id)?.version ?? 0) < (cloud.version ?? 0)) {
        const original = baseline.current!;
        await saveLibrary(
          scope,
          { ...original, projects: [cloud, ...original.projects.filter((p) => p.id !== cloud.id)] },
          original,
        );
        result = await loadLibrary(scope);
      }
      incoming.current = undefined;
      baseline.current = result;
      setLibrary(result);
      reopen((value) => value + 1);
      setConflict(false);
      pause(false);
      setStatus('Saved on this device');
      if (!result.projects.some((p) => p.id === id)) go('/marketing-studio/print', { replace: true });
    } catch {
      setStatus('Could not reopen the saved version. Check available storage.');
    }
  };
  const navigate = (to: string) => {
    const route = new URLSearchParams();
    if (to !== 'Overview') route.set('tab', to);
    if (listingId) route.set('listing', listingId);
    if (project) go('/marketing-studio/print?' + route);
    else setParams(route);
    setSearch('');
    setArchived(false);
  };
  const save = (p: Project) => {
    const previous = projects.find((other) => other.id === p.id);
    const unsynced =
      previous && p.version === previous.version
        ? previous.unsynced || p.art !== previous.art || p.name !== previous.name
        : false;
    persist({ ...library, projects: [{ ...p, unsynced }, ...projects.filter((other) => other.id !== p.id)] });
  };
  const keepCopy = async () => {
    if (!selected || selected.art.pendingEdits?.length) return;
    try {
      const latest = await loadLibrary(scope);
      const copy = {
        ...selected,
        id: crypto.randomUUID(),
        version: undefined,
        history: [],
        name: selected.name + ' · Local copy',
        modified: Date.now(),
      };
      const incomingProject = incoming.current;
      const original = incomingProject ? baseline.current! : latest;
      const next = {
        ...original,
        projects: [
          copy,
          ...(incomingProject ? [incomingProject] : []),
          ...original.projects.filter((p) => p.id !== incomingProject?.id),
        ],
      };
      await saveLibrary(scope, next, original);
      incoming.current = undefined;
      baseline.current = next;
      setLibrary(next);
      pause(false);
      setConflict(false);
      setStatus('Saved on this device');
      if (project) go('/marketing-studio/print?edit=' + copy.id, { replace: true });
      else setId(copy.id);
    } catch {
      setStatus('Could not save a copy. Check available browser storage.');
    }
  };
  const start = (key: Format, source?: Project) => {
    const art = source
      ? withFormat(source.art, key)
      : withPrintPhotos(createArt(key, { ...brand, agent: brand.agent || agent }), listing.data, selection);
    const next = {
      id: crypto.randomUUID(),
      modified: Date.now(),
      name: source ? source.name + ' / ' + formats[key].kind : formats[key].title,
      art,
      archived: false,
      history: [],
    };
    save(next);
    if (project) void queue.current.then(() => go('/marketing-studio/print?edit=' + next.id));
    else setId(next.id, listingId);
  };
  if (selected)
    return (
      <>
        <Dialog open={conflict} onOpenChange={setConflict}>
          <DialogContent>
            <DialogTitle>Two versions of this design</DialogTitle>
            <DialogDescription>
              Another tab or device saved changes. Your edits are open in this tab and local recovery is
              paused.{' '}
              {selected.art.pendingEdits?.length
                ? 'Undo new Robbie work before keeping a separate copy.'
                : 'Keep both versions by saving this one as a local copy.'}
            </DialogDescription>
            {!selected.art.pendingEdits?.length && (
              <button className="rounded-lg bg-blue-600 text-white p-2" onClick={keepCopy}>
                Keep a local copy
              </button>
            )}
            <button onClick={() => setConflict(false)}>Keep editing here</button>
            <button onClick={reloadLatest}>Discard this tab’s edits and reload</button>
          </DialogContent>
        </Dialog>
        <section className="ps-root" ref={content}>
          <PrintEditor
            project={selected}
            key={id + ':' + generation}
            save={save}
            scope={scope}
            close={() => (paused ? setConflict(true) : navigate(phone && !project ? tab : 'Projects'))}
            resolveConflict={paused ? () => setConflict(true) : undefined}
            copy={(key) => start(key, selected)}
            saveStatus={status}
          />
        </section>
      </>
    );
  const gallery = tab !== 'Brand kit' && tab !== 'Projects';
  const list = projects.filter(
    (p) =>
      p.archived === archived &&
      (p.name + ' ' + p.art.address).toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <StudioSwitcher label="Print Studio">
        {printTabs.map(([name, Icon]) => (
          <button key={name} aria-pressed={tab === name} onClick={() => navigate(name)}>
            <Icon size={17} />
            {name}
          </button>
        ))}
      </StudioSwitcher>
      {paused && (
        <p role="alert">
          Another tab changed your library. Local recovery is paused.{' '}
          <button className="underline" onClick={reloadLatest}>
            Discard local changes and reload
          </button>
        </p>
      )}
      <section
        className={'ps-root' + (phone ? ' ps-library-phone' : '')}
        ref={(node) => {
          content.current = node;
          if (node) node.inert = paused;
        }}
      >
        {gallery ? (
          restoring ? (
            <p role="status">Opening selected photos…</p>
          ) : listingId && listing.isFetching && !listing.data ? (
            <p role="status">Loading listing…</p>
          ) : listingId && listing.isError ? (
            <p role="alert">
              This listing is unavailable.{' '}
              <button onClick={() => setParams({ tab })}>Continue without listing</button>
            </p>
          ) : (
            <PrintGallery key={tab} {...{ scope, brand, projects, tab, start, navigate }} edit={setId} />
          )
        ) : phone && tab === 'Brand kit' ? (
          <PrintBrand
            {...{ scope, agent, brand }}
            save={(patch) => persist({ ...library, brand: { ...brand, ...patch } })}
          />
        ) : (
          <>
            {phone && (
              <button className="ps-return" onClick={() => navigate('Overview')}>
                <ChevronLeft size={18} /> Print Studio
              </button>
            )}
            <header className="ps-heading">
              <div>
                <h1>{tab === 'Brand kit' ? 'Brand kit' : 'Print projects'}</h1>
                <p>
                  {tab === 'Brand kit'
                    ? 'Use your contact details and colors in new designs.'
                    : 'Continue a design saved on this device.'}
                </p>
              </div>
              <button className="ps-blue" onClick={() => navigate('Templates')}>
                <Plus size={17} />
                New project
              </button>
            </header>
            {tab === 'Brand kit' ? (
              <div className="ps-editor">
                <div className="ps-stage">
                  <PrintPreview scope={scope} art={createArt('card', brand)} />
                </div>
                <div className="ps-sheet ps-fields">
                  <h2>Agent profile</h2>
                  <BrandFields
                    brand={brand}
                    scope={scope}
                    save={(patch) => persist({ ...library, brand: { ...brand, ...patch } })}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="ps-heading ps-tools">
                  <label className="ps-search">
                    <Search size={18} />
                    <input
                      type="search"
                      aria-label={'Search ' + tab}
                      value={search}
                      placeholder={'Search ' + tab.toLowerCase()}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                  <div className="ps-flex">
                    <button aria-pressed={!archived} onClick={() => setArchived(false)}>
                      Active ({projects.filter((p) => !p.archived).length})
                    </button>
                    <button aria-pressed={archived} onClick={() => setArchived(true)}>
                      Archived
                    </button>
                  </div>
                </div>
                <div className="ps-gallery">
                  {list.map((p) => (
                    <article className="ps-tile" key={p.id}>
                      <button onClick={() => setId(p.id)} aria-label={'Open ' + p.name}>
                        <div className="ps-sample">
                          <PrintPreview scope={scope} art={p.art} small />
                        </div>
                        <div className="ps-caption">
                          <div>
                            <h2>{p.name || 'Untitled'}</h2>
                            <small>
                              {formats[p.art.format].kind} · {new Date(p.modified).toLocaleDateString()}
                            </small>
                          </div>
                          <ArrowRight size={18} />
                        </div>
                      </button>
                      <div className="ps-flex ps-actions">
                        <button onClick={() => save({ ...p, archived: !p.archived })}>
                          {archived ? (
                            <>
                              <ArchiveRestore size={16} />
                              Restore
                            </>
                          ) : (
                            <>
                              <Archive size={16} />
                              Archive
                            </>
                          )}
                        </button>
                        {archived && (
                          <button
                            onClick={() => {
                              if (window.confirm('Delete this project from this browser?'))
                                persist({
                                  ...library,
                                  projects: projects.filter((item) => p.id !== item.id),
                                });
                            }}
                          >
                            <Trash2 size={16} />
                            Delete
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
                {!list.length && (
                  <div className="ps-empty">
                    <h2>
                      {search
                        ? 'No matching results'
                        : archived
                          ? 'No archived projects'
                          : 'Create your first project'}
                    </h2>
                    <button onClick={() => navigate(search ? tab : 'Templates')}>
                      {search ? 'Clear search' : 'Browse templates'}
                      <ArrowRight size={16} />
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
        <div className="ps-storage" role="status">
          {status} · Stored in this browser profile. Clearing site data removes your local work.
        </div>
      </section>
    </>
  );
}
