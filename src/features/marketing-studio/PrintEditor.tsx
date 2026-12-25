import { useStudioSession } from './social/useStudioSession';
import { useIsMobile } from '@/hooks/use-mobile';
import { PrintMobileHeader, PrintMobileView, PrintMobileTools } from './PrintMobile';
import { styleAccent } from './studioProject';
import { useLayers } from './useLayers';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Download,
  Eye,
  Image,
  Palette,
  Type,
  Undo2,
  Redo2,
  Layers,
  LayoutTemplate,
  Sparkles,
  House,
  Minus,
  Plus,
  BookOpen,
  History,
  Printer,
  Pencil,
  Square,
} from 'lucide-react';
import {
  formats,
  keys,
  dimensions,
  edit,
  paper,
  placePrintLayer,
  type Artwork,
  type Project,
  type Format,
} from './printModel';
import { EditFields, TextField } from './PrintFields';
import { PrintTemplatePanel, PrintReview } from './PrintTools';
import { PrintPreview } from './PrintPreview';
import { ShareExport } from './ShareExport';
import { exportArtwork } from './printExport';
import { sharePrintAssets } from './printStore';
import { savedHistory } from './printSync';
import { LayerHandles, LayerPanel } from './LayerEditor';
import { RobbiePanel } from './RobbiePanel';
import { useStudioProject, projectApi } from './studioProject';
import { studio } from './social/studioApi';
import { MediaThumb } from './social/StudioParts';
import './PrintEditor.css';

const tabs = [
  ['Templates', LayoutTemplate],
  ['Listing', House],
  ['Text', Type],
  ['Elements', Layers],
  ['Photos', Image],
  ['Brand', Palette],
  ['History', History],
  ['Robbie', Sparkles],
] as const;

export function PrintEditor({
  project,
  scope,
  save,
  close,
  copy,
  saveStatus,
  retrySave,
  resolveConflict,
}: {
  project: Project;
  scope: string;
  save: (p: Project) => void;
  close: () => void;
  copy: (f: Format) => void;
  saveStatus: string;
  retrySave?: () => void;
  resolveConflict?: () => void;
}) {
  const [params] = useSearchParams();
  const phone = useIsMobile();
  const [full, setFull] = useState(false);
  const [marks, setMarks] = useState(false);
  const inspector = useRef<HTMLElement>(null);
  const { expired, check } = useStudioSession(scope);
  const [section, show] = useState(
    params.has('robbie') ? 'Robbie' : project.art.format === 'card' ? 'Brand' : 'Text',
  );
  const [back, flip] = useState(false);
  const [guides, setGuides] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File>();
  const [exporting, setExporting] = useState('');
  const [message, notify] = useState('');
  const [zoom, scale] = useState(1);
  const [future, redo] = useState<Artwork[]>([]);
  const [q, search] = useState('');
  const [listing, choose] = useState(params.get('listing') || '');
  const [page, setPage] = useState(1);
  const [version, selectVersion] = useState(project.version || 1);
  const [mobile, expand] = useState(params.has('robbie'));
  useEffect(() => {
    if (phone && mobile && inspector.current) inspector.current.scrollTop = 0;
  }, [phone, mobile, section]);
  const { art } = project;
  const format = formats[art.format],
    sheet = paper(art),
    proof = section === 'Proof' && (!phone || mobile);
  // Invalidate a share as soon as the proof, project or export settings change.
  useEffect(() => setFile(undefined), [proof, art, back, marks, project.name, scope]);
  useEffect(() => {
    // The phone proof panel scrolls independently. Keep the result and share control
    // beside the buttons instead of leaving errors above the visible area.
    if (phone && proof && message && inspector.current) {
      inspector.current.scrollTop = inspector.current.scrollHeight;
    }
  }, [phone, proof, message, file]);
  const sign = ['sign', 'sale'].includes(art.format);
  const { data: listings, isFetching } = useQuery({
    queryKey: ['print', scope, q, page],
    queryFn: ({ signal }) => studio.listings(q, page, signal),
    gcTime: 0,
    enabled: section === 'Listing',
    retry: false,
  });
  const detail = useQuery({
    queryKey: ['print', scope, 'listing', listing],
    queryFn: () => studio.listing(listing),
    gcTime: 0,
    enabled: !!listing,
    retry: false,
  });
  const images = detail.data?.assets.filter((a) => a.mime.startsWith('image/')) || [];
  const group = useRef({ key: '', time: 0 });
  const held = useRef(0);
  const client = useStudioProject('print', undefined, {
    id: project.id,
    version: project.version ?? 0,
    editIds: art.pendingEdits ?? [],
    onSaved: (r) => {
      held.current = r.version;
    },
  });
  const disabled = busy || client.busy;
  const update = (patch: Partial<Artwork>, force = false, gesture = '') => {
    const key = Object.keys(patch).join(',') + gesture;
    const now = Date.now();
    const snapshot = force || key !== group.current.key || now - group.current.time > 550;
    group.current = { key, time: now };
    redo([]);
    notify('');
    save(edit(project, patch, snapshot));
  };
  const tools = useLayers(back ? art.reverseLayers : art.layers, (layers, gesture) =>
    update(back ? { reverseLayers: layers } : { layers }, !gesture, gesture),
  );
  const history = (forward = false) => {
    if (disabled) return;
    const source = forward ? future : project.history;
    if (!source.length) return;
    group.current.key = '';
    redo(forward ? future.slice(1) : [art, ...future]);
    save({
      ...project,
      art: source[0],
      history: forward ? [art, ...project.history] : project.history.slice(1),
      modified: Date.now(),
    });
  };
  function panel(name: string) {
    setFull(false);
    show(name);
    expand(true);
    notify('');
    tools.draw(false);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.matches('input,textarea,select,[contenteditable]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        history(e.shiftKey);
      }
      if (e.key === 'Escape') expand(false);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const saveCloud = async (mode: 'save' | 'draft') => {
    if (resolveConflict) {
      resolveConflict();
      return;
    }
    if (disabled) return;
    setBusy(true);
    notify('');
    try {
      const next = await sharePrintAssets(scope, { ...art, pendingEdits: undefined }, check);
      check();
      if (!(await client.save(project.name, { art: next }, mode))) return;
      redo(savedHistory(future, art.pendingEdits));
      group.current.key = '';
      selectVersion(held.current);
      save({
        ...project,
        version: held.current,
        modified: Date.now(),
        art: next,
        history: savedHistory(project.history, art.pendingEdits),
      });
      notify(mode === 'draft' ? 'Draft saved to Marketing Studio.' : 'Saved to Marketing Studio.');
    } catch {
      notify('Check your photo files and connection before trying again.');
    } finally {
      setBusy(false);
    }
  };
  async function restore() {
    setBusy(true);
    try {
      const previous = await projectApi.open(project.id, undefined, version);
      const old = previous.document.art as Artwork;
      if (!keys.includes(old?.format)) throw Error();
      update(
        {
          ...old,
          backCrop: old.backCrop,
          layers: old.layers,
          reverseLayers: old.reverseLayers,
          pendingEdits: undefined,
        },
        true,
      );
      flip(false);
      notify('Previous version restored locally. Save to keep a new version.');
    } catch {
      notify('Could not open that version.');
    } finally {
      setBusy(false);
    }
  }
  const download = async (kind: 'pdf' | 'png') => {
    if (client.pending || disabled) return;
    setBusy(true);
    notify('');
    setFile(undefined);
    setExporting(kind.toUpperCase());
    try {
      const output = await exportArtwork(scope, art, project.name, kind, back, marks);
      check();
      const url = URL.createObjectURL(output);
      const link = document.createElement('a');
      link.href = url;
      link.download = output.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      if (phone) setFile(output);
      notify('Download started.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Export failed. Please try again.');
    } finally {
      setExporting('');
      setBusy(false);
    }
  };
  if (expired) return <p role="alert">Your sign-in changed. Reopen Print Studio to continue.</p>;
  const edgeX = (100 * sheet.edge) / sheet.w,
    edgeY = (100 * sheet.edge) / sheet.h;
  const side = (reverse: boolean) => {
    flip(reverse);
    tools.select('');
    tools.draw(false);
  };
  const title = section === 'Elements' ? 'Elements & layers' : section === 'Proof' ? 'Print check' : section;
  const status = (
    <small role="status">
      {message || (client.pending ? 'Save to review new Robbie edits.' : saveStatus)}
    </small>
  );
  const projectTools = (
    <div className="ps-fields">
      <TextField
        label="Project name"
        length={150}
        value={project.name}
        update={(name) => save({ ...project, name, modified: Date.now() })}
      />
      {status}
      <div className="ps-flex">
        <button onClick={() => saveCloud('draft')}>Save draft</button>
        <button className="ps-blue" onClick={() => saveCloud('save')}>
          Save
        </button>
      </div>
      {tabs
        .filter(([name]) => ['Listing', 'History', 'Robbie'].includes(name))
        .map(([name, Icon]) => (
          <button key={name} onClick={() => panel(name)}>
            <Icon size={18} />
            {name}
          </button>
        ))}
      <button aria-pressed={guides} onClick={() => setGuides(!guides)}>
        <Eye size={16} /> Show guides
      </button>
      <button onClick={() => panel('Proof')}>
        <Printer size={17} />
        Proof &amp; export
      </button>
    </div>
  );
  return (
    <>
      {client.dialog}
      {exporting && (
        <div className="pe-export-status" role="status">Preparing {exporting}…</div>
      )}
      <fieldset
        disabled={disabled}
        ref={(node) => {
          if (node) node.inert = disabled;
        }}
        className={'pe-shell' + (mobile ? ' pe-expanded' : '') + (phone ? ' pm-phone' : '')}
        data-expanded={full}
        data-panel={phone && mobile}
      >
        {phone ? (
          <PrintMobileHeader
            format={mobile ? title : format.kind}
            name={project.name}
            onBack={close}
            retrySave={retrySave}
            backLabel="Back to Print Studio"
            editing={mobile}
            onDone={() => expand(false)}
            onProject={() => panel('Project')}
            onExport={() => panel('Proof')}
          />
        ) : (
          <>
            <header>
              <button aria-label="Back to projects" onClick={close}>
                <ArrowLeft size={17} />
              </button>
              <input
                aria-label="Project name"
                maxLength={150}
                value={project.name}
                onChange={(e) => save({ ...project, name: e.target.value, modified: Date.now() })}
              />
              <button aria-label="Undo" disabled={!project.history.length} onClick={() => history()}>
                <Undo2 size={16} />
              </button>
              <button aria-label="Redo" disabled={!future.length} onClick={() => history(true)}>
                <Redo2 size={16} />
              </button>
              {retrySave ? (
                <button className="ps-retry" onClick={retrySave}>Retry save</button>
              ) : (
                <small>{client.pending ? 'Unsaved Robbie edits' : saveStatus}</small>
              )}
              <Link to="/marketing-studio/print?tab=Slides">
                <BookOpen size={15} /> Slides &amp; books
              </Link>
              <button className="pe-draft" onClick={() => saveCloud('draft')}>
                Save draft
              </button>
              <button onClick={() => saveCloud('save')}>{disabled ? 'Working…' : 'Save'}</button>
              <button
                className="ps-blue"
                aria-label={proof ? 'Edit' : 'Proof & export'}
                onClick={() => panel(proof ? 'Text' : 'Proof')}
              >
                <Printer size={15} />
                <span>{proof ? 'Edit' : 'Proof & export'}</span>
              </button>
            </header>
            <nav aria-label="Print tools">
              {tabs
                .filter(([name]) => name !== 'Photos' || !sign)
                .map(([name, Icon]) => (
                  <button key={name} aria-pressed={section === name} onClick={() => panel(name)}>
                    <Icon size={18} />
                    {name}
                  </button>
                ))}
            </nav>
          </>
        )}
        <aside ref={inspector} hidden={phone && !mobile}>
          <div className="pe-panel-title">
            <h2>{title}</h2>
            {phone ? (
              <button onClick={() => panel('Project')}>Project &amp; save</button>
            ) : (
              <button onClick={() => expand(false)}>Done</button>
            )}
          </div>
          {phone && message && !proof && section !== 'Project' && status}
          {section === 'Project' ? (
            projectTools
          ) : proof ? (
            <div className="ps-fields">
              <strong>
                {format.kind} · {dimensions(art.format)} · {format.sides === 2 ? 'Two sides' : 'One side'}
              </strong>
              <label className="ps-check">
                <input
                  type="checkbox"
                  checked={art.bleed}
                  onChange={(e) => update({ bleed: e.target.checked })}
                />{' '}
                Add ⅛ inch bleed
              </label>
              <label className="ps-check">
                <input type="checkbox" checked={marks} onChange={(e) => setMarks(e.target.checked)} />
                Crop marks for PDF
              </label>
              <PrintReview
                {...{ art, scope, back, guides, panel }}
                flip={side}
                toggle={() => setGuides(!guides)}
              />
              {client.pending && <small>Save your Robbie edits before exporting.</small>}
              {phone && message && status}
              <button className="ps-blue" disabled={client.pending} onClick={() => download('pdf')}>
                <Download size={15} />
                PDF{format.sides === 2 ? ' · Both sides' : ''}
              </button>
              <button disabled={client.pending} onClick={() => download('png')}>
                <Download size={15} />
                PNG · {back ? 'Back' : 'Front'}
              </button>
              {file && !client.pending && <ShareExport file={file} check={check} />}
              <small>No print order will be submitted.</small>
            </div>
          ) : section === 'Robbie' ? (
            <RobbiePanel
              key={project.version}
              generate={client.generate}
              pending={client.pending}
              initial={
                'Design an elegant ' +
                format.kind.toLowerCase() +
                ' with a brief headline and one invitation to tour. Keep all listing facts unchanged.'
              }
              context={{
                format: format.kind,
                address: art.address,
                details: art.details,
                price: art.price,
                title: art.title,
                description: art.description,
                ink: art.ink,
                assets: images.slice(0, 60).map((m) => m.name.slice(0, 80)),
              }}
              apply={(result, style) => {
                const [front, reverse] = result.plan.pages;
                const hero = images[front.assetIndex],
                  second = images[reverse?.assetIndex];
                update(
                  {
                    title: front.title.slice(0, 40),
                    description: (reverse?.body || front.body).slice(0, 230),
                    hero: hero ? 'asset:' + hero.id : art.hero,
                    second: second ? 'asset:' + second.id : art.second,
                    ink: styleAccent(result, style),
                    serif: style !== 1,
                    fontScale: front.title.length > 18 ? 0.8 : 1,
                    pendingEdits: [...(art.pendingEdits || []), result.edit_id],
                  },
                  true,
                );
                panel('Text');
              }}
            />
          ) : section === 'History' ? (
            <div className="ps-fields">
              <strong>Saved versions</strong>
              {project.version ? (
                <>
                  <label>
                    Version
                    <input
                      type="number"
                      value={version}
                      min={1}
                      max={project.version}
                      onChange={(e) => selectVersion(Number(e.target.value))}
                    />
                  </label>
                  <button disabled={version < 1 || version > project.version} onClick={restore}>
                    Restore version {version}
                  </button>
                </>
              ) : (
                <small>Save to Marketing Studio to create your first version.</small>
              )}
              <strong>Recent local edits</strong>
              {project.history.map((a, i) => (
                <button
                  key={i}
                  onClick={() =>
                    update(
                      {
                        ...a,
                        layers: a.layers,
                        backCrop: a.backCrop,
                        reverseLayers: a.reverseLayers,
                        pendingEdits: a.pendingEdits,
                      },
                      true,
                    )
                  }
                >
                  {i + 1} · {a.title || formats[a.format].kind}
                </button>
              ))}
            </div>
          ) : section === 'Templates' ? (
            <PrintTemplatePanel {...{ art, scope, copy }} pending={client.pending} />
          ) : section === 'Listing' ? (
            <div className="ps-fields">
              <TextField
                label="Find a listing"
                value={q}
                update={(v) => {
                  search(v);
                  setPage(1);
                }}
              />
              <select aria-label="Choose property" value={listing} onChange={(e) => choose(e.target.value)}>
                <option value="">Choose property</option>
                {listings?.listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.address}
                  </option>
                ))}
              </select>
              <div className="ps-flex">
                <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                  Previous
                </button>
                <button disabled={!listings?.hasMore} onClick={() => setPage(page + 1)}>
                  Next
                </button>
              </div>
              {(isFetching || detail.isLoading) && <small>Loading…</small>}
              {detail.isError && <small>This listing is unavailable.</small>}
              {detail.data && (
                <>
                  <button
                    onClick={() =>
                      update(
                        {
                          address: [detail.data.address, detail.data.city].filter(Boolean).join(', '),
                          price: '',
                          details: '',
                          description: '',
                          hero: images[0] ? 'asset:' + images[0].id : '',
                          second: images[1]
                            ? 'asset:' + images[1].id
                            : images[0]
                              ? 'asset:' + images[0].id
                              : '',
                        },
                        true,
                      )
                    }
                  >
                    Use {detail.data.address}
                  </button>
                  {!sign && (
                    <>
                      <small>Pick a photo for the {back ? 'back' : 'front'}.</small>
                      <div className="pe-photos">
                        {images.map((a) => (
                          <button
                            key={a.id}
                            aria-label={a.name}
                            onClick={() =>
                              update(
                                back
                                  ? { second: 'asset:' + a.id, backCrop: undefined }
                                  : { hero: 'asset:' + a.id, x: 50, y: 50, zoom: 1 },
                              )
                            }
                          >
                            <MediaThumb id={a.id} />
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          ) : section === 'Elements' ? (
            <LayerPanel
              tools={{ ...tools, add: (layer) => tools.add(placePrintLayer(art, back, layer)) }}
            />
          ) : (
            <div className="ps-fields">
              <EditFields {...{ art, scope, section, back }} save={(patch) => update(patch)} />
              <button onClick={() => panel('Elements')}>
                <Layers size={15} />
                Add text or elements
              </button>
            </div>
          )}
        </aside>
        <div className="pe-desktop">
          {phone ? (
            <PrintMobileView
              undo={() => history()}
              redo={() => history(true)}
              canUndo={!!project.history.length}
              canRedo={!!future.length}
              zoom={zoom}
              scale={scale}
              expanded={full}
              toggle={() => {
                expand(false);
                setFull(!full);
              }}
              layers={() => panel('Elements')}
              label="Layers"
            />
          ) : (
            <div className="pe-options">
              <strong>
                {format.kind} · {dimensions(art.format)}
              </strong>
              {format.sides === 2 &&
                ['Front', 'Back'].map((label, i) => (
                  <button
                    key={label}
                    aria-pressed={back === !!i}
                    onClick={() => {
                      flip(!!i);
                      tools.select('');
                    }}
                  >
                    {label}
                  </button>
                ))}
              <button aria-pressed={guides} onClick={() => setGuides(!guides)}>
                <Eye size={14} /> Guides
              </button>
              <button onClick={() => panel('Elements')}>
                <Layers size={14} />
                Layers
              </button>
            </div>
          )}
          <div className="pe-scroll">
            <div
              className="pe-surface"
              style={
                {
                  width: zoom * 100 + '%',
                  height: zoom * 100 + '%',
                  '--pe-scale': zoom,
                } as React.CSSProperties
              }
            >
              <PrintPreview
                scope={scope}
                art={art}
                back={back}
                inspect={proof}
                guides={guides}
                onPick={phone && !proof && !tools.drawing ? panel : undefined}
                highlight={phone && !mobile && !full && section === 'Text' && !tools.item}
              >
                {!proof && (
                  <LayerHandles
                    tools={tools}
                    activate={() => {
                      if (phone) show('Elements');
                      else if (section !== 'Elements') panel('Elements');
                    }}
                    inset={edgeY + '% ' + edgeX + '%'}
                  />
                )}
              </PrintPreview>
            </div>
          </div>
          {phone ? (
            !mobile &&
            !full && (
              <div className="pm-selection">
                {resolveConflict ? (
                  <button onClick={resolveConflict}>Resolve conflict</button>
                ) : (
                  (client.pending || message) && status
                )}
                {format.sides === 2 ? (
                  <div className="pm-sides">
                    {['Front', 'Back'].map((label, i) => (
                      <button key={label} aria-label={label} aria-pressed={back === !!i} onClick={() => side(!!i)}>
                        <PrintPreview art={art} scope={scope} back={!!i} small />
                        {label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <button className="pm-edit" onClick={() => panel(tools.item ? 'Elements' : 'Text')}>
                    {tools.item ? <Layers size={20} /> : <Type size={20} />}
                    <span>
                      <strong>
                        {tools.item?.text || tools.item?.kind || art.address || art.title || 'Edit text'}
                      </strong>
                      <small>
                        {tools.item
                          ? 'Edit layer'
                          : (art.headingFont || (art.serif ? 'Georgia' : 'Arial')) +
                            ' · ' +
                            Math.round(art.fontScale * 100) +
                            '%'}
                      </small>
                    </span>
                    <Pencil size={18} />
                  </button>
                )}
              </div>
            )
          ) : (
            <footer>
              {resolveConflict ? (
                <button className="ps-blue" onClick={resolveConflict}>
                  Resolve conflict
                </button>
              ) : retrySave ? (
                <small role="alert">{saveStatus}</small>
              ) : (
                <small role="status">
                  {message ||
                    (client.pending
                      ? 'Save to review new Robbie edits.'
                      : guides
                        ? 'Blue marks the trim. Keep text inside orange.'
                        : 'Local recovery on this device · Save to sync photos and design.')}
                </small>
              )}
              <button aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => scale(zoom - 0.25)}>
                <Minus size={14} />
              </button>
              <button onClick={() => scale(1)}>{zoom === 1 ? 'Fit' : zoom * 100 + '%'}</button>
              <button aria-label="Zoom in" disabled={zoom >= 3} onClick={() => scale(zoom + 0.25)}>
                <Plus size={14} />
              </button>
            </footer>
          )}
        </div>
        {phone && !mobile && !full && (
          <PrintMobileTools
            tools={[
              ['Layouts', LayoutTemplate, () => panel('Templates'), section === 'Templates'],
              ['Text', Type, () => panel('Text'), section === 'Text'],
              sign
                ? ['Listing', House, () => panel('Listing'), section === 'Listing']
                : ['Photos', Image, () => panel('Photos'), section === 'Photos'],
              ['Elements', Square, () => panel('Elements'), section === 'Elements'],
              ['Brand', Palette, () => panel('Brand'), section === 'Brand'],
            ]}
          />
        )}
      </fieldset>
    </>
  );
}
