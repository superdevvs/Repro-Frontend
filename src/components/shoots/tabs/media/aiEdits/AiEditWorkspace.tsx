import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Eye, House, Loader2, Sparkles } from 'lucide-react';
import { canStartEdit, editWorking, editLabels, type EditJob, type EditTool } from '@/services/lightboxAiEdits';
import { aiEditPath } from './aiEditPath';
import type { MediaViewerModel } from '../MediaViewerActions';
import { MediaViewerCanvas } from '../MediaViewerCanvas';
import { MediaViewerInspector } from '../MediaViewerInspector';
import { reviewPhotoFrame } from '../reviewPhotoFrame';
import { EditSidebar } from './EditSidebar';
import { EditReview } from './EditReview';
import type { BatchSeed, BatchView } from './BatchEditWorkspace';
import { EditRegionSelector } from './EditRegionSelector';
import { jobLabel, sceneLabel } from './editLabels';
import { useLightboxAiEdits } from './useLightboxAiEdits';
import { useEditPreview } from './useEditPreview';
import './lightboxAiEdits.css';

type Props = {
  batch?: BatchView; onStartSelecting: (seed: BatchSeed) => void;
  model: MediaViewerModel; controlsInHeader: boolean; enhancementReview: boolean; enhancementLabel?: string; authenticated: boolean; canEditRaw: boolean;
  reviewId: number | null; setReviewId: (id: number | null) => void;
  mobileOpen: boolean; setMobileOpen: (value: boolean) => void;
  cancelAreaSelection: MutableRefObject<(() => void) | null>;
  onVideoDurationChange: (seconds: number) => void;
};
const isCompactViewer = () => window.matchMedia?.('(max-width: 600px), (max-width: 950px) and (max-height: 500px)').matches;


export function AiEditWorkspace({ model, authenticated, canEditRaw, controlsInHeader, enhancementReview, enhancementLabel, reviewId, setReviewId, mobileOpen, setMobileOpen, cancelAreaSelection, onVideoDurationChange, batch, onStartSelecting }: Props) {
  const path = aiEditPath(model, authenticated, canEditRaw);
  const session = useLightboxAiEdits(path, model.stackFileIds, model.currentFile, batch?.mode);
  const { catalog, job: selectedJob, generatingJob } = session;
  const selectedHere = batch?.selection.selected.has(model.currentFile.id);
  const onBatchSource = batch?.onSource;
  useEffect(() => {
    if (!selectedHere) return;
    const error = session.forbidden ? 'Remove photos that are unavailable for this edit.' : session.connectionError;
    onBatchSource?.(model.currentFile.id, error ? { error } : { catalog: catalog ?? undefined });
  }, [selectedHere, catalog, onBatchSource, model.currentFile.id, session.forbidden, session.connectionError]);
  const [aiTab, setAiTab] = useState(Boolean(batch || model.openAiEdits));
  const batchJob = batch?.currentJobId;
  const sourceRevision = batch?.sourceRevision;
  const { refresh, selectJob } = session;
  useEffect(() => { if (batchJob) { selectJob(batchJob); refresh(); } }, [batchJob, refresh, selectJob]);
  useEffect(() => { if (sourceRevision) refresh(); }, [sourceRevision, refresh]);
  const [initiated, setInitiated] = useState(false);
  const [markingKey, setMarkingKey] = useState<string>();
  const [detectItemsOnOpen, setDetectItemsOnOpen] = useState(false);
  const keyForArea = (tool?: EditTool) => JSON.stringify([tool, session.parent?.id, catalog?.source.signature, catalog?.source.version, model.stackFileIds]);
  const selectionKey = keyForArea(session.selection);
  const areaTool = session.selection === 'declutter' || session.selection === 'virtual-staging' || session.selection === 'green-grass' || session.selection === 'sky-replacement' ? session.selection : null;
  const marking = markingKey === selectionKey && aiTab && !reviewId && !enhancementReview
    && Boolean(areaTool);
  const reviewOpener = useRef<HTMLElement | null>(null);
  const stageReviewButton = useRef<HTMLButtonElement>(null);
  const mobileAiButton = useRef<HTMLButtonElement>(null);
  const publishedJob = useRef<string>();
  const parentVisible = Boolean(session.parent && aiTab && !enhancementReview && !reviewId && !marking);
  const parentPreview = useEditPreview(path ?? '', parentVisible ? session.parent!.id : null, 0);
  const tabAvailable = Boolean(path && !session.forbidden && (catalog || session.switching || session.connectionError || session.parent));
  const review = catalog?.jobs.find(item => item.id === reviewId && item.has_preview);
  useEffect(() => {
    if (reviewId !== null && (enhancementReview || (catalog && !review) || session.forbidden)) setReviewId(null);
  }, [reviewId, review, catalog, session.forbidden, enhancementReview, setReviewId]);
  const openTab = useCallback(() => {
    setReviewId(null); setAiTab(true);
    if (isCompactViewer()) {
      reviewOpener.current = null;
      setMobileOpen(true);
    }
  }, [setMobileOpen, setReviewId]);
  const openedFromListing = useRef(false);
  useEffect(() => {
    if (model.openAiEdits && tabAvailable && !openedFromListing.current) {
      openedFromListing.current = true;
      openTab();
    }
  }, [model.openAiEdits, tabAvailable, openTab]);
  const openedPreset = useRef<string>();
  const { select, setSettings, selection } = session;
  useEffect(() => {
    if (!path || openedPreset.current === path || selection || typeof model.openAiEdits !== 'string') return;
    const requested = model.openAiEdits;
    const toolId = requested === 'holiday-image' || requested === 'holiday-video' ? 'holiday' : requested;
    if (!catalog?.scene.tools.includes(toolId) || !catalog.tools.some(tool => tool.id === toolId)) return;
    openedPreset.current = path;
    select(toolId);
    if (model.openAiEdits === 'holiday-video') setSettings(current => ({ ...current, video: true }));
  }, [path, model.openAiEdits, catalog, select, setSettings, selection]);
  const showReview = (selected: EditJob, trigger?: HTMLButtonElement) => {
    const focusedButton = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    reviewOpener.current = trigger ?? (isCompactViewer() && mobileOpen ? mobileAiButton.current : focusedButton) ?? stageReviewButton.current;
    setMobileOpen(false); session.selectJob(selected.id); setReviewId(selected.id);
  };
  useEffect(() => {
    const opener = reviewOpener.current;
    if (reviewId || !opener) return;
    reviewOpener.current = null;
    if (opener.isConnected && !(isCompactViewer() && opener.closest('.media-viewer-inspector[data-mobile-open=false]'))) {
      opener.focus({ preventScroll: true });
      if (document.activeElement === opener) return;
    }
    (stageReviewButton.current ?? mobileAiButton.current)?.focus({ preventScroll: true });
  }, [reviewId]);
  const published = selectedJob?.status === 'published' ? [selectedJob.id, selectedJob.current_version, selectedJob.undone_at].join(':') : undefined;
  const onShootUpdate = model.onShootUpdate;
  useEffect(() => {
    if (published && publishedJob.current === 'pending') onShootUpdate?.();
    publishedJob.current = selectedJob?.status === 'publishing' ? 'pending' : published;
  }, [published, selectedJob?.status, onShootUpdate]);
  const job = generatingJob ?? selectedJob;
  const showJob = job && (!parentVisible || job.id !== session.parent?.id) && (editWorking(job) || ((initiated || aiTab) && (job.has_preview || job.status === 'failed')) || job.status === 'ready');
  const suggestions = catalog?.scene.suggestions.filter(slug => catalog.scene.tools.includes(slug) && catalog.tools.some(tool => tool.id === slug && canStartEdit(tool))).slice(0, 2);
  const markLawn = job?.tool === 'green-grass' && job.status === 'failed' && job.needs_regions && catalog?.scene.tools.includes('green-grass')
    && job.source_version === catalog.source.version && (!catalog.source.signature || job.source_signature === catalog.source.signature)
    && (job.parent_id ?? null) === (session.parent?.id ?? null)
    && catalog.tools.some(tool => tool.id === 'green-grass' && canStartEdit(tool));
  const elapsed = job?.created_at ? Math.max(0, Math.floor((Date.now() - Date.parse(job.created_at)) / 1000)) : 0;
  const elapsedLabel = elapsed >= 60 ? Math.floor(elapsed / 60) + 'm ' + (elapsed % 60) + 's elapsed' : '';
  const activeGeneration = generatingJob && !session.connectionError;
  const isDrawing = marking || Boolean(batch?.drawing);
  const processingLabel = enhancementReview || review || isDrawing ? undefined
    : activeGeneration ? jobLabel(generatingJob) + '…' : parentVisible ? undefined : enhancementLabel;
  const endMarking = useCallback(() => { setMarkingKey(undefined); openTab(); }, [openTab]);
  useEffect(() => {
    if (batch) return;
    cancelAreaSelection.current = marking ? endMarking : null;
    if (!marking && markingKey !== undefined) setMarkingKey(undefined);
    return () => { cancelAreaSelection.current = null; };
  }, [cancelAreaSelection, marking, markingKey, endMarking, batch]);
  const overlay = enhancementReview ? null : marking && catalog && path && areaTool
    ? <EditRegionSelector key={selectionKey} tool={areaTool} path={path} sourceKind={catalog.source.kind} signature={catalog.source.signature} parentId={session.parent?.id} detectItemsOnOpen={detectItemsOnOpen}
      stack={model.stackFileIds ?? []} regions={session.settings.regions ?? []} autoMask={session.settings.auto_mask} required={areaTool === 'declutter' || (areaTool === 'green-grass' && Boolean(markLawn))} onRefresh={session.refresh} onCancel={endMarking}
      onDone={(regions, autoMask) => {
        const settings = { ...session.settings };
        if (regions.length) settings.regions = regions; else delete settings.regions;
        if (autoMask) settings.auto_mask = autoMask; else delete settings.auto_mask;
        session.setSettings(settings); endMarking();
      }} />
    : review && catalog ? <EditReview key={review.id} session={session} job={review}
    original={model.imageUrl || model.previewImageUrl || ''} filename={model.displayFilename}
    close={() => setReviewId(null)} configure={openTab} onUpdated={() => model.onShootUpdate?.()} /> : <>
    {parentVisible && <section className="ai-edit-review ai-parent-preview" aria-label="Source for the next edit">
      {parentPreview.image ? <img src={parentPreview.image} alt={editLabels[session.parent!.tool] + ' source draft'}
        {...reviewPhotoFrame(session.parent?.width && session.parent.height ? session.parent.width / session.parent.height : undefined,
          undefined, session.parent?.tool !== 'extend-vertically')} /> : <p role="status">{parentPreview.error || 'Loading source draft…'}</p>}
    </section>}
    {!activeGeneration && (showJob || markLawn) && job && <div className="ai-stage-progress" data-working={editWorking(job)}>
      {editWorking(job) ? <span role="status"><Loader2 className="animate-spin" aria-hidden />{session.connectionError ? 'Reconnecting…' : jobLabel(job) + '…'}
        {elapsedLabel && <small aria-live="off">{elapsedLabel}</small>}</span> :
        job.has_preview ? <button ref={stageReviewButton} type="button" onClick={event => showReview(job, event.currentTarget)}><Eye aria-hidden />View edited</button> :
        markLawn ? <button type="button" onClick={() => {
          session.select('green-grass'); setAiTab(true); setMobileOpen(false); setMarkingKey(keyForArea('green-grass'));
        }}><Sparkles aria-hidden />Mark lawn to retry</button>
        : <button type="button" onClick={openTab}><Sparkles aria-hidden />{jobLabel(job)} · View details</button>}
    </div>}
    {catalog && !aiTab && !showJob && !markLawn && !processingLabel && <div className="ai-stage-suggestions" aria-label="Suggested photo edits">
      <button type="button" className="ai-stage-scene" onClick={openTab}><House aria-hidden />{sceneLabel(catalog.scene)}</button>
      {suggestions?.map(tool => <button type="button" key={tool} onClick={() => { (batch?.selectTool ?? session.select)(tool); openTab(); }}><Sparkles aria-hidden />{editLabels[tool]}</button>)}
    </div>}
  </>;
  const mobileMode = enhancementReview ? undefined : isDrawing ? 'mark' : review ? 'review' : mobileOpen && aiTab && tabAvailable ? 'picker' : undefined;
  const batchSession = batch && { ...session, selection: batch.tool, settings: batch.settings, setSettings: batch.setSettings,
    select: batch.selectTool, busy: batch.busy || session.busy };
  return <div className="media-viewer-workspace" data-mobile-ai-mode={mobileMode}>
    <MediaViewerCanvas model={model} controlsInHeader={controlsInHeader} reviewing={enhancementReview || Boolean(review) || parentVisible || isDrawing} processingLabel={processingLabel} processingElapsed={activeGeneration ? elapsedLabel : undefined} stageOverlay={batch?.drawing || overlay} onVideoDurationChange={onVideoDurationChange}
      selection={batch?.selection ?? (catalog && tabAvailable && !parentVisible && !enhancementReview && !review && !marking && model.files.length > 1 ? {
        active: false, selected: new Set(), eligible: file => Boolean(aiEditPath(model, authenticated, canEditRaw, file)), toggle: () => {},
        changeMode: () => onStartSelecting({ fileId: model.currentFile.id, catalog, tool: session.selection, settings: session.settings }),
      } : undefined)} />
    <MediaViewerInspector ordered={catalog?.destination === 'review' && !catalog.can_switch_mode} model={model} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} stageOwnsFocus={isDrawing || Boolean(review)} mobileAiButton={mobileAiButton} aiActive={Boolean(tabAvailable || batch) && aiTab} setAiActive={value => { setAiTab(value); setMarkingKey(undefined); }}
      aiPanel={tabAvailable && (!batch || catalog) ? <EditSidebar session={batchSession ?? session} onReview={showReview} marking={isDrawing}
        canMark={batch?.canMark} batchFooter={batch?.footer} reviewing={Boolean(review || enhancementReview)}
        onMark={batch?.mark ?? ((detectItems = false) => { setDetectItemsOnOpen(detectItems); setMarkingKey(selectionKey); setMobileOpen(false); })}
        onStarted={() => { setInitiated(true); setMobileOpen(false); }} /> : batch?.footer} />
  </div>;
}
