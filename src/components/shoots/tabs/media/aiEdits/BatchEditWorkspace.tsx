import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { defaultSettings, editLabels, lightboxAiEdits, sceneWorking, type BatchPhotoReceipt, type EditCatalog, type EditRegions, type EditSettings, type EditSourceMode, type EditTool } from '@/services/lightboxAiEdits';
import { useHolidayVideoLock } from '@/components/listing-studio/client/useHolidayVideoLock';
import { normalizeApiError } from '@/services/apiError';
import type { MediaFile } from '@/hooks/useShootFiles';
import type { MediaViewerModel } from '../MediaViewerActions';
import type { FilmstripSelection } from '../MediaViewerCanvas';
import { EditRegionSelector } from './EditRegionSelector';
import { BatchSourceObserver } from './BatchSourceObserver';
import { batchEditPlan, sharedSettings, type BatchSource, type PhotoMark } from './batchEditPlan';
import { isFreeGenerationLimit, useGenerationLimit } from './useGenerationLimit';
import { useEditActivity, useEditTask } from './useEditActivity';

export type BatchSeed = { fileId: string; catalog: EditCatalog; tool?: EditTool; settings: EditSettings };
export type BatchView = {
  mode: EditSourceMode;
  selection: FilmstripSelection; tool?: EditTool; settings: EditSettings; selectTool: (tool: EditTool) => void;
  setSettings: (settings: EditSettings) => void; mark: (detectItems?: boolean) => void; canMark: boolean; drawing?: ReactNode;
  footer: ReactNode; busy: boolean; currentJobId?: number; sourceRevision: number; onSource: (id: string, source: BatchSource) => void;
};

type Props = {
  seed: BatchSeed; model: MediaViewerModel; pathFor: (file: MediaFile) => string | null;
  onExit: () => void; children: (view: BatchView) => ReactNode;
  cancelAreaSelection: MutableRefObject<(() => void) | null>; closePanel: () => void; returnToPanel: () => void;
};

export function BatchEditWorkspace({ seed, model, pathFor, onExit, children, cancelAreaSelection, closePanel, returnToPanel }: Props) {
  const mode = seed.catalog.source.kind;
  const firstPreset = seed.tool ?? seed.catalog.scene.suggestions[0] ?? seed.catalog.scene.tools[0];
  const [ids, setIds] = useState<string[]>([]);
  const [sources, setSources] = useState<Record<string, BatchSource>>({});
  const [tool, setTool] = useState(firstPreset);
  const [settings, setSettings] = useState<EditSettings>(() => seed.tool ? sharedSettings(seed.settings) : firstPreset ? defaultSettings(firstPreset) : {});
  const [marks, setMarks] = useState<Record<string, PhotoMark>>(() => {
    const { regions, auto_mask } = seed.settings;
    if (!seed.tool || !seed.catalog.source.signature || (!regions?.length && !auto_mask)) return {};
    return { [seed.fileId]: { tool: seed.tool, signature: seed.catalog.source.signature,
      settings: { ...(regions?.length ? { regions } : {}), ...(auto_mask ? { auto_mask } : {}) } } };
  });
  const [markId, setMarkId] = useState<string>();
  const [detectItemsOnOpen, setDetectItemsOnOpen] = useState(false);
  const [receipts, setReceipts] = useState<BatchPhotoReceipt[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const intent = useRef<{ payload: string; keys: string[] }>();
  const sending = useRef(false);
  const alive = useRef(true);
  const selectedFiles = model.files.filter(file => ids.includes(file.id) && pathFor(file));
  const selected = new Set(selectedFiles.map(file => file.id));
  const currentId = model.currentFile.id;
  const reportJobs = useEditActivity()?.reportJobs;
  useEditTask(busy || selectedFiles.some(file => file.id !== currentId && sceneWorking(sources[file.id]?.catalog?.scene)));
  const stackFor = (id: string) => model.stacksByFile?.get(id) ?? (id === currentId ? model.stackFileIds : undefined);
  const sourceChanged = useCallback((id: string, source: BatchSource) => setSources(old => ({ ...old, [id]: source })), []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const closeMark = useCallback(() => { setMarkId(undefined); returnToPanel(); }, [returnToPanel]);
  const current = sources[currentId]?.catalog;
  const markCatalog = current?.destination === seed.catalog.destination ? current : undefined;
  const area = marks[currentId];
  const saved = area && area.tool === tool && area.signature === markCatalog?.source.signature ? area.settings : {};
  const areaTool = tool === 'declutter' || tool === 'virtual-staging' || tool === 'green-grass' || tool === 'sky-replacement' ? tool : undefined;
  const drawing = markId === currentId && selected.has(currentId) && areaTool && markCatalog;
  useEffect(() => {
    if (!drawing) return;
    cancelAreaSelection.current = closeMark;
    return () => { if (cancelAreaSelection.current === closeMark) cancelAreaSelection.current = null; };
  }, [drawing, closeMark, cancelAreaSelection]);
  useEffect(() => { setMarkId(undefined); }, [currentId]);
  const saveMark = (regions: EditRegions, autoMask?: string) => {
    if (drawing && markCatalog?.source.signature) setMarks(previous => ({ ...previous, [currentId]: {
      tool, signature: markCatalog.source.signature!, settings: { ...(regions.length ? { regions } : {}), ...(autoMask ? { auto_mask: autoMask } : {}) },
    } }));
    closeMark();
  };
  const toggle = (id: string) => {
    if (sending.current || receipts.length) return;
    setIds(previous => previous.includes(id) ? previous.filter(key => key !== id) : [...previous, id]);
    setError('');
  };
  const videoLocked = useHolidayVideoLock(tool, settings);
  const plan = batchEditPlan([...selected], sources, tool, settings, marks, seed.catalog.destination);
  const showLimit = useGenerationLimit();
  const showOptions = plan.quotaShortfall && seed.catalog.billing?.plan === 'free' && showLimit;
  const offer = (remaining = 0) => {
    if (!showLimit || !tool) return;
    showLimit({ feature: tool, needed: plan.newPreviews, remaining, settings, sources: selectedFiles.flatMap(file => {
      const path = pathFor(file);
      const catalog = sources[file.id]?.catalog;
      return plan.needsPreview.has(file.id) && path && file.can_download !== false && catalog?.source.kind === 'delivered'
        ? [{ fileId: file.id, name: file.filename, path, signature: catalog.source.signature, width: catalog.source.width, height: catalog.source.height, stack: stackFor(file.id) }] : [];
    }) });
  };
  const apply = async () => {
    if (videoLocked || sending.current || !tool || receipts.length || plan.reason) return;
    const inputs = plan.photos.map(photo => ({ ...photo, stack_file_ids: stackFor(String(photo.file_id)) }));
    const payload = JSON.stringify([tool, inputs]);
    if (intent.current?.payload !== payload) intent.current = { payload, keys: inputs.map(() => crypto.randomUUID()) };
    const photos = inputs.map((photo, i) => ({ ...photo, idempotency_key: intent.current!.keys[i] }));
    sending.current = true; setBusy(true); setError('');
    try {
      const result = await lightboxAiEdits.startBatch(model.shoot?.id ?? model.currentFile.shoot_id!, tool, photos);
      for (const receipt of result) {
        const file = selectedFiles.find(item => item.id === String(receipt.file_id));
        const path = file && pathFor(file);
        if (path) reportJobs?.(path, [{ id: receipt.job_id, status: receipt.status }]);
      }
      if (alive.current) setReceipts(result);
    } catch (cause) {
      if (alive.current) { if (isFreeGenerationLimit(cause)) offer(); setError(normalizeApiError(cause).message); setRevision(n => n + 1); }
    } finally {
      sending.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const footer = <div className="ai-edit-footer">
    {error && <p role="alert">{error}</p>}
    {receipts.length ? <><p role="status">Private previews requested for {receipts.length} {receipts.length === 1 ? 'photo' : 'photos'}.</p>
      <button className="ai-primary" type="button" onClick={onExit}>Done</button></> :
      <><p role="status">{(tool && selected.size ? editLabels[tool] + ' · ' : '') + (plan.reason || plan.newPreviews + ' new ' + (plan.newPreviews === 1 ? 'preview' : 'previews') + ' · ' + (Number.isFinite(plan.remaining) ? plan.remaining + ' remaining' : 'Unlimited edits'))}</p>
      {selectedFiles.some(file => sources[file.id]?.error) && <button type="button" onClick={() => setRevision(n => n + 1)}>Check photos again</button>}
      <button type="button" className="ai-primary" disabled={videoLocked || busy || Boolean(drawing) || (Boolean(plan.reason) && !showOptions)} onClick={() => showOptions ? offer(plan.remaining) : void apply()}>
        {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
        {busy ? 'Applying…' : showOptions ? 'See generation options' : 'Apply to all ' + selected.size + (selected.size === 1 ? ' image' : ' images')}
      </button></>}
  </div>;
  return <>
    {selectedFiles.filter(file => file.id !== currentId).map(file => <BatchSourceObserver key={file.id} id={file.id} version={file.content_version} path={pathFor(file)!}
      mode={mode} stack={stackFor(file.id)?.join(',') ?? ''} revision={revision} onSource={sourceChanged} />)}
    {children({
      mode,
      selection: { active: true, selected, eligible: file => Boolean(pathFor(file)), toggle, locked: busy || Boolean(drawing), checksLocked: Boolean(receipts.length), changeMode: onExit },
      tool, settings: { ...settings, ...saved }, selectTool: next => {
        if (next !== tool) { setTool(next); setSettings(defaultSettings(next)); setError(''); }
      }, setSettings: next => setSettings(sharedSettings(next)),
      canMark: selected.has(currentId) && Boolean(markCatalog?.scene.tools.includes(tool)),
      currentJobId: receipts.find(item => String(item.file_id) === currentId)?.job_id,
      sourceRevision: revision,
      onSource: sourceChanged,
      mark: (detectItems = false) => { setDetectItemsOnOpen(detectItems); setMarkId(currentId); closePanel(); }, busy: busy || Boolean(receipts.length),
      drawing: drawing && <EditRegionSelector key={JSON.stringify([currentId, tool, markCatalog!.source.signature])} tool={areaTool!} path={pathFor(model.currentFile)!} sourceKind={mode} signature={markCatalog!.source.signature} detectItemsOnOpen={detectItemsOnOpen}
        stack={stackFor(currentId) ?? []} regions={saved.regions ?? []} autoMask={saved.auto_mask} required={tool === 'declutter'} onDone={saveMark}
        onCancel={closeMark} onRefresh={() => setRevision(n => n + 1)} />, footer,
    })}
  </>;
}
