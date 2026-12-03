import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Images, Loader2, Sparkles } from 'lucide-react';
import { defaultSettings, editLabels, lightboxAiEdits, type BatchPhotoReceipt, type EditCatalog, type EditJob, type EditRegions, type EditSettings, type EditTool } from '@/services/lightboxAiEdits';
import { normalizeApiError } from '@/services/apiError';
import type { MediaFile } from '@/hooks/useShootFiles';
import type { MediaViewerModel } from '../MediaViewerActions';
import { MediaViewerCanvas } from '../MediaViewerCanvas';
import { EditOptions } from './EditOptions';
import { EditRegionSelector } from './EditRegionSelector';
import { BatchPhotoTile } from './BatchPhotoTile';
import { batchEditPlan, sharedSettings, type BatchSource, type PhotoMark } from './batchEditPlan';

type Props = {
  model: MediaViewerModel; pathFor: (file: MediaFile) => string | null; initialCatalog: EditCatalog;
  initialTool?: EditTool; initialSettings: EditSettings; onExit: () => void;
  onPhoto: (file: MediaFile, job?: EditJob) => void;
  cancelAreaSelection: MutableRefObject<(() => void) | null>;
};
export function BatchEditWorkspace({ model, pathFor, initialCatalog, initialTool, initialSettings, onExit, onPhoto, cancelAreaSelection }: Props) {
  const firstId = model.currentFile.id;
  const [ids, setIds] = useState<string[]>([firstId]);
  const [sources, setSources] = useState<Record<string, BatchSource>>({ [firstId]: { catalog: initialCatalog } });
  const initialPreset = initialTool ?? initialCatalog.scene.suggestions[0] ?? initialCatalog.scene.tools[0];
  const [tool, setTool] = useState<EditTool | undefined>(initialPreset);
  const [settings, setSettings] = useState<EditSettings>(() => initialPreset ? initialTool ? sharedSettings(initialSettings) : defaultSettings(initialPreset) : {});
  const [marks, setMarks] = useState<Record<string, PhotoMark>>(() => {
    const { regions, auto_mask } = initialSettings;
    if (!initialTool || !initialCatalog.source.signature || (!regions?.length && !auto_mask)) return {};
    return { [firstId]: { tool: initialTool, signature: initialCatalog.source.signature,
      settings: { ...(regions?.length ? { regions } : {}), ...(auto_mask ? { auto_mask } : {}) } } };
  });
  const [markId, setMarkId] = useState<string>();
  const [receipts, setReceipts] = useState<BatchPhotoReceipt[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const intent = useRef<{ signature: string; keys: string[] }>();
  const sending = useRef(false);
  const alive = useRef(true);
  const selectedFiles = model.files.filter(file => ids.includes(file.id) && pathFor(file));
  const selected = new Set(selectedFiles.map(file => file.id));
  const stackFor = (id: string) => model.stacksByFile?.get(id) ?? (id === firstId ? model.stackFileIds : undefined);
  const sourceChanged = useCallback((id: string, source: BatchSource) => setSources(old => ({ ...old, [id]: source })), []);
  const endMark = useCallback(() => setMarkId(undefined), []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!markId) return;
    cancelAreaSelection.current = endMark;
    return () => { if (cancelAreaSelection.current === endMark) cancelAreaSelection.current = null; };
  }, [markId, endMark, cancelAreaSelection]);
  const toggled = (id: string) => {
    if (sending.current || receipts.length) return;
    setIds(previous => previous.includes(id) ? previous.filter(key => key !== id) : [...previous, id]);
    setError('');
  };
  const options = Object.keys(editLabels).filter(id => id === tool || selectedFiles.some(file => sources[file.id]?.catalog?.scene.tools.includes(id as EditTool))) as EditTool[];
  const plan = batchEditPlan([...selected], sources, tool, settings, marks);
  const apply = async () => {
    if (sending.current || !tool || receipts.length || plan.reason) return;
    const payload = JSON.stringify([tool, plan.photos]);
    if (intent.current?.signature !== payload) intent.current = { signature: payload, keys: plan.photos.map(() => crypto.randomUUID()) };
    const photos = plan.photos.map((photo, i) => ({ ...photo, stack_file_ids: stackFor(String(photo.file_id)), idempotency_key: intent.current!.keys[i] }));
    sending.current = true; setBusy(true); setError('');
    try {
      const response = await lightboxAiEdits.startBatch(model.shoot?.id ?? model.currentFile.shoot_id!, tool, photos);
      if (alive.current) setReceipts(response);
    } catch (cause) {
      if (alive.current) { setError(normalizeApiError(cause).message); setRevision(n => n + 1); }
    } finally {
      sending.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const markFile = selectedFiles.find(file => file.id === markId);
  const markCatalog = markId ? sources[markId]?.catalog : undefined;
  const savedArea = markId && marks[markId]?.tool === tool && marks[markId]?.signature === markCatalog?.source.signature ? marks[markId].settings : undefined;
  const saveMark = (regions: EditRegions, autoMask?: string) => {
    if (markId && tool && markCatalog?.source.signature) setMarks(old => ({ ...old, [markId]: {
      tool, signature: markCatalog.source.signature!, settings: { ...(regions.length ? { regions } : {}), ...(autoMask ? { auto_mask: autoMask } : {}) },
    } }));
    endMark();
  };
  const drawing = Boolean(markFile && markCatalog && tool && ['declutter', 'virtual-staging', 'green-grass', 'sky-replacement'].includes(tool));
  const preview = <>
    <section className="ai-batch-preview" aria-label="Selected photos" hidden={drawing}>
      <div className="ai-batch-title"><Images aria-hidden /><h3>Selected photos</h3><span>{selected.size}</span></div>
      {selected.size === 0 && <p>Select photos in the filmstrip below.</p>}
      <ul>{selectedFiles.map(file => {
        const mark = marks[file.id];
        return <BatchPhotoTile key={file.id} file={file} path={pathFor(file)!} tool={tool}
          image={model.getImageUrl(file, 'thumb')} stackKey={stackFor(file.id)?.join(',') ?? ''}
          locked={busy} receipt={receipts.find(item => String(item.file_id) === file.id)} refreshKey={revision} onSource={sourceChanged}
          marked={Boolean(mark?.tool === tool && mark?.signature === sources[file.id]?.catalog?.source.signature && Object.keys(mark.settings).length)}
          remove={() => toggled(file.id)} mark={() => setMarkId(file.id)}
          open={job => { onExit(); onPhoto(file, job); }} />;
      })}</ul>
    </section>
    {drawing && markFile && markCatalog && <EditRegionSelector key={markFile.id + tool} tool={tool as 'declutter' | 'virtual-staging' | 'green-grass' | 'sky-replacement'}
      path={pathFor(markFile)!} signature={markCatalog.source.signature} stack={stackFor(markFile.id) ?? []}
      regions={savedArea?.regions ?? []} autoMask={savedArea?.auto_mask}
      required={tool === 'declutter'} onDone={saveMark} onCancel={endMark} onRefresh={() => setRevision(n => n + 1)} />}
  </>;
  return <div className="media-viewer-workspace ai-batch-workspace" data-drawing={drawing || undefined}>
    <MediaViewerCanvas model={model} controlsInHeader reviewing stageOverlay={preview} onVideoDurationChange={() => {}}
      selection={{ active: true, selected, eligible: file => !receipts.length && Boolean(pathFor(file)), locked: busy || drawing, toggle: toggled, changeMode: onExit }} />
    <aside className="ai-batch-panel" aria-label="Apply an edit to selected photos">
      <div className="ai-batch-config">
        <h3><Sparkles aria-hidden /> AI edits</h3>
        <label className="ai-edit-option">Preset<select value={tool ?? ''} disabled={busy || Boolean(receipts.length) || drawing}
          onChange={event => { const next = event.target.value as EditTool; setTool(next); setSettings(defaultSettings(next)); setError(''); }}>
          {!tool && <option value="">Choose a preset</option>}
          {options.map(id => <option key={id} value={id}>{editLabels[id]}</option>)}
        </select></label>
        {tool && <fieldset disabled={busy || Boolean(receipts.length) || drawing}><EditOptions tool={tool} settings={settings} onChange={setSettings} /></fieldset>}
      </div>
      <div className="ai-edit-footer">
        {error && <p role="alert">{error}</p>}
        {receipts.length ? <><p role="status">Private previews requested for {receipts.length} {receipts.length === 1 ? 'photo' : 'photos'}.</p>
          <button type="button" className="ai-primary" onClick={onExit}>Back to photo</button></> :
          <><p role="status">{plan.reason || `${plan.newPreviews} new ${plan.newPreviews === 1 ? 'preview' : 'previews'} · ${plan.remaining} remaining`}</p>
            {selectedFiles.some(file => sources[file.id]?.error) && <button type="button" onClick={() => setRevision(n => n + 1)}>Check photos again</button>}
            <button type="button" className="ai-primary" disabled={busy || drawing || Boolean(plan.reason)} onClick={() => void apply()}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
              {busy ? 'Applying…' : `Apply to all ${selected.size} ${selected.size === 1 ? 'image' : 'images'}`}
            </button></>}
      </div>
    </aside>
  </div>;
}
