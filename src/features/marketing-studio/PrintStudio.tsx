import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { BookOpen, Presentation } from 'lucide-react';
import type { StudioProject } from './studioProject';
import { studio } from './social/studioApi';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  FolderOpen,
  LayoutGrid,
  Palette,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  createArt,
  formats,
  dimensions,
  keys,
  withFormat,
  type Library,
  type Format,
  type Project,
} from './printModel';
import { loadLibrary, saveLibrary } from './printStore';
import { PrintPreview } from './PrintPreview';
import { PrintEditor } from './PrintEditor';
import { BrandFields } from './PrintFields';
import { StudioSwitcher } from './StudioSwitcher';
import './print.css';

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
  const go = useNavigate();
  const navigateRef = useRef(setParams);
  navigateRef.current = setParams;
  const [entry] = useState(() => new URLSearchParams(params));
  const [library, setLibrary] = useState<Library>();
  const [status, setStatus] = useState('Loading projects…');
  const [tab, setTab] = useState(
    ['Brand kit', 'Templates'].includes(entry.get('tab')!) ? entry.get('tab')! : 'Projects',
  );
  const id = params.get('edit') || project?.project_id || '';
  const setId = (edit: string) => setParams(edit ? { edit } : {});
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All formats');
  const [archived, setArchived] = useState(false);
  const seq = useRef(0);
  const queue = useRef(Promise.resolve());
  const content = useRef<HTMLElement>(null);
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
            data.projects = [cloud, ...data.projects.filter((p) => p.id !== cloud.id)];
          }
        }
        const key = entry.get('template') as Format;
        if (keys.includes(key)) {
          const art = createArt(key, { ...data.brand, agent: data.brand.agent || agent });
          const listingId = entry.get('listing');
          const listing = listingId ? await studio.listing(listingId).catch(() => null) : null;
          if (!active) return;
          if (listingId && !listing) {
            setStatus('This listing is unavailable. Choose another property from Marketing Studio.');
            return;
          }
          if (listing) {
            const images = listing.assets.filter((a) => a.mime.startsWith('image/'));
            art.address = [listing.address, listing.city].filter(Boolean).join(', ');
            art.price = '';
            art.details = '';
            art.description = '';
            art.hero = images[0] ? 'asset:' + images[0].id : '';
            art.second = images[1] ? 'asset:' + images[1].id : art.hero;
          }
          const next = {
            id: crypto.randomUUID(),
            name: listing?.address || formats[key].title,
            modified: Date.now(),
            archived: false,
            art,
            history: [],
          };
          data.projects = [next, ...data.projects];
          await saveLibrary(scope, data);
          if (!active) return;
          const route = new URLSearchParams(entry);
          route.delete('template');
          route.set('edit', next.id);
          navigateRef.current(route, { replace: true });
        }
        setLibrary(data);
        setStatus('Saved on this device');
        if (!data.projects.length && !entry.has('tab')) setTab('Templates');
      })
      .catch(() => {
        if (active) setStatus('Enable site storage and reload to use Print Studio.');
      });
    return () => {
      active = false;
    };
  }, [scope, entry, project, agent]);
  const persist = (updated: Library) => {
    setLibrary(updated);
    setStatus('Saving…');
    const version = ++seq.current;
    queue.current = queue.current
      .then(async () => {
        await saveLibrary(scope, updated);
        if (seq.current === version) setStatus('Saved on this device');
      })
      .catch(() => {
        if (seq.current === version) setStatus('Not saved. Check available browser storage.');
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
  const navigate = (to: string) => {
    setTab(to);
    setSearch('');
    setCategory('All formats');
    if (project) go('/marketing-studio/print');
    else if (id) setId('');
    setArchived(false);
  };
  const save = (p: Project) =>
    persist({ ...library, projects: [p, ...projects.filter((other) => other.id !== p.id)] });
  const start = (key: Format, source?: Project) => {
    const art = source
      ? withFormat(source.art, key)
      : createArt(key, { ...brand, agent: brand.agent || agent });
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
    else setId(next.id);
  };
  if (selected)
    return (
      <>
        <section className="ps-root" ref={content}>
          <PrintEditor
            project={selected}
            key={id}
            save={save}
            scope={scope}
            close={() => navigate('Projects')}
            copy={(key) => start(key, selected)}
            saveStatus={status}
          />
        </section>
      </>
    );
  const templates = tab === 'Templates';
  const list = projects.filter(
    (p) =>
      p.archived === archived &&
      (p.name + ' ' + p.art.address).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const collection = keys.filter(
    (k) =>
      (category === 'All formats' || formats[k].kind === category) &&
      (formats[k].title + ' ' + formats[k].kind).toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <StudioSwitcher label="Print Studio">
        {(
          [
            ['Projects', FolderOpen],
            ['Templates', LayoutGrid],
            ['Brand kit', Palette],
          ] as const
        ).map(([name, Icon]) => (
          <button key={name} aria-pressed={tab === name} onClick={() => navigate(name)}>
            <Icon size={17} />
            {name}
          </button>
        ))}
      </StudioSwitcher>
      <div className="ps-editions">
        <Link to="/marketing-studio/presentation">
          <Presentation size={16} /> Presentation
        </Link>
        <Link to="/marketing-studio/presentation?motion=1">
          <Presentation size={16} /> Animated slides
        </Link>
        <Link to="/marketing-studio/book">
          <BookOpen size={16} /> Property book
        </Link>
      </div>
      <section className="ps-root" ref={content}>
        <header className="ps-heading">
          <div>
            <h1>
              {templates ? 'Real estate collection' : tab === 'Brand kit' ? 'Brand kit' : 'Print projects'}
            </h1>
            <p>
              {templates
                ? 'Choose a template, then replace the sample photos and details.'
                : tab === 'Brand kit'
                  ? 'New projects start with your contact details and colors.'
                  : 'Pick up where you left off on this device.'}
            </p>
          </div>
          {!templates && (
            <button className="ps-blue" onClick={() => navigate('Templates')}>
              <Plus size={18} />
              New project
            </button>
          )}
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
              {templates ? (
                <select aria-label="Format" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {['All formats', ...new Set(keys.map((k) => formats[k].kind))].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              ) : (
                <div className="ps-flex">
                  <button aria-pressed={!archived} onClick={() => setArchived(false)}>
                    Active ({projects.filter((p) => !p.archived).length})
                  </button>
                  <button aria-pressed={archived} onClick={() => setArchived(true)}>
                    Archived
                  </button>
                </div>
              )}
            </div>
            <div className="ps-gallery">
              {templates
                ? collection.map((k) => (
                    <button key={k} className="ps-tile" onClick={() => start(k)}>
                      <div className="ps-sample">
                        <PrintPreview
                          scope={scope}
                          small
                          art={createArt(k, {
                            ...brand,
                            agent: brand.agent || 'Alex Morgan',
                            firm: brand.firm || 'Westfield Realty',
                            website: brand.website || 'example.com',
                            phone: brand.phone || '202 555 0148',
                          })}
                        />
                      </div>
                      <div className="ps-caption">
                        <div>
                          <h2>{formats[k].title}</h2>
                          <small>
                            {formats[k].kind} · {dimensions(k)}
                            {formats[k].sides === 2 ? ' · 2 sides' : ''}
                          </small>
                        </div>
                        <ArrowRight size={18} />
                      </div>
                    </button>
                  ))
                : list.map((p) => (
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
            {!(templates ? collection : list).length && (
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
        <div className="ps-storage" role="status">
          {status} · Stored in this browser profile. Clearing site data removes your local work.
        </div>
      </section>
    </>
  );
}
