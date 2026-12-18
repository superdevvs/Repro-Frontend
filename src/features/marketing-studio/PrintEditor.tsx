import { useState } from 'react';
import { ArrowLeft, Check, Copy, Download, Eye, Image, Palette, Type, Undo2 } from 'lucide-react';
import { formats, keys, dimensions, edit, type Artwork, type Project, type Format } from './printModel';
import { EditFields, TextField } from './PrintFields';
import { PrintPreview } from './PrintPreview';
import { exportArtwork } from './printExport';

export function PrintEditor({
  project,
  scope,
  save,
  close,
  copy,
  saveStatus,
}: {
  project: Project;
  scope: string;
  save: (p: Project) => void;
  close: () => void;
  copy: (f: Format) => void;
  saveStatus: string;
}) {
  const [section, setSection] = useState(project.art.format === 'card' ? 'Brand' : 'Text');
  const [back, setBack] = useState(false);
  const [proof, setProof] = useState(false);
  const [guides, setGuides] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState<Format>(project.art.format);
  const { art } = project;
  const format = formats[art.format];
  const sign = ['sign', 'sale'].includes(art.format);
  const update = (patch: Partial<Artwork>) => {
    save(edit(project, patch));
    setMessage('');
  };
  const undo = () => {
    if (project.history.length)
      save({ ...project, art: project.history[0], history: project.history.slice(1), modified: Date.now() });
  };
  const download = async (kind: 'pdf' | 'png') => {
    setBusy(true);
    setMessage('');
    try {
      await exportArtwork(scope, art, project.name, kind, back);
      setMessage('Download started.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Export failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <header className="ps-heading">
        <div className="ps-flex">
          <button aria-label="Back to projects" onClick={close}>
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1>{proof ? 'Proof and export' : project.name}</h1>
            <small>
              {format.kind} · {dimensions(art.format)} · {saveStatus}
            </small>
          </div>
        </div>
        <div className="ps-flex">
          {!proof && (
            <button onClick={undo} disabled={!project.history.length}>
              <Undo2 size={16} />
              Undo
            </button>
          )}
          <button
            className="ps-blue"
            disabled={busy}
            onClick={() => {
              setProof(!proof);
              setGuides(false);
              setMessage('');
            }}
          >
            {proof ? (
              <>
                <ArrowLeft size={17} />
                Edit design
              </>
            ) : (
              <>
                <Eye size={18} />
                Proof & export
              </>
            )}
          </button>
        </div>
      </header>
      <div className="ps-editor">
        <div className="ps-stage">
          <div className="ps-flex">
            {format.sides === 2 &&
              ['Front', 'Back'].map((n, i) => (
                <button
                  key={n}
                  aria-pressed={back === !!i}
                  onClick={() => {
                    setBack(!!i);
                    setMessage('');
                  }}
                >
                  {n}
                </button>
              ))}
            <button aria-pressed={guides} onClick={() => setGuides(!guides)}>
              Show guides
            </button>
          </div>
          <PrintPreview scope={scope} art={art} back={back} inspect guides={guides} />
        </div>
        <section className="ps-sheet ps-inspector">
          {proof ? (
            <div className="ps-fields">
              <h2>Print settings</h2>
              <p>
                {format.kind} · {dimensions(art.format)} · {format.sides === 1 ? 'One side' : 'Two sides'}
              </p>
              <label className="ps-check">
                <input
                  type="checkbox"
                  checked={art.bleed}
                  onChange={(e) => update({ bleed: e.target.checked })}
                />
                Add ⅛ inch bleed
              </label>
              <small>
                Check the property details, contact information and image quality on each side before
                printing. Replace any sample content.
              </small>
              <div className="ps-note">
                <Check size={17} /> RGB artwork · 300 pixels per inch at export. Confirm color and trim
                requirements with your printer.
              </div>
              <button className="ps-blue" disabled={busy} onClick={() => void download('pdf')}>
                <Download size={16} />
                Download PDF{format.sides === 2 ? ' · Both sides' : ''}
              </button>
              <button disabled={busy} onClick={() => void download('png')}>
                <Download size={16} />
                Download PNG · {back ? 'Back' : 'Front'}
              </button>
              <small role="status">{busy ? 'Preparing artwork…' : message}</small>
              <small>Export only. No order or payment will be submitted.</small>
            </div>
          ) : (
            <>
              <div className="ps-tabs">
                {(
                  [
                    ['Text', Type],
                    ['Photos', Image],
                    ['Brand', Palette],
                  ] as const
                )
                  .filter(([n]) => n !== 'Photos' || !sign)
                  .map(([name, Icon]) => (
                    <button key={name} aria-pressed={section === name} onClick={() => setSection(name)}>
                      <Icon size={16} />
                      {name}
                    </button>
                  ))}
              </div>
              <div className="ps-fields">
                <TextField
                  label="Project name"
                  value={project.name}
                  update={(name) => save({ ...project, name, modified: Date.now() })}
                />
                <EditFields art={art} scope={scope} save={update} section={section} />
                <details>
                  <summary>Make a matching design</summary>
                  <div className="ps-fields">
                    <label>
                      New format
                      <select value={target} onChange={(e) => setTarget(e.target.value as Format)}>
                        {keys.map((k) => (
                          <option key={k} value={k}>
                            {formats[k].title} · {formats[k].kind}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button onClick={() => copy(target)}>
                      <Copy size={15} />
                      Create a copy
                    </button>
                    <small>Use the same listing and branding. Your original stays unchanged.</small>
                  </div>
                </details>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
