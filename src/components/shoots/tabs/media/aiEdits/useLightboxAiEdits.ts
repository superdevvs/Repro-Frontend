import { useCallback, useEffect, useRef, useState } from 'react';
import { useHolidayVideoLock } from '@/components/listing-studio/client/useHolidayVideoLock';
import { normalizeApiError } from '@/services/apiError';
import { currentRecipe, defaultSettings, editWorking, lightboxAiEdits, sceneWorking, type EditCatalog, type EditJob, type EditSignal, type EditSourceMode, type EditTool } from '@/services/lightboxAiEdits';
import { isFreeGenerationLimit, useGenerationLimit } from './useGenerationLimit';
import type { MediaFile } from '@/hooks/useShootFiles';
import { useEditActivity, useEditTask } from './useEditActivity';

export function useLightboxAiEdits(path: string | null, stackIds: number[] = [], file?: MediaFile, initialMode?: EditSourceMode) {
  const [catalog, setCatalog] = useState<EditCatalog | null>(null);
  // This hook is mounted per photo. Keep the chosen mode through polling, retries and chained edits.
  const mode = useRef(initialMode);
  const [switching, setSwitching] = useState(false);
  const [parent, setParent] = useState<EditJob>();
  const [selection, setSelection] = useState<EditTool>();
  const [settings, setSettings] = useState<EditJob['settings']>({});
  const videoLocked = useHolidayVideoLock(selection, settings);
  const [variation, setVariation] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<number>();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const mounted = useRef(false);
  const actionLock = useRef(false);
  const request = useRef<AbortController>();
  const intent = useRef<{ payload: string; key: string }>();
  const sourceIdentity = useRef('');
  const stackKey = stackIds.join(',');
  const reportJobs = useEditActivity()?.reportJobs;
  useEditTask(busy || sceneWorking(catalog?.scene));
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    request.current = controller;
    const read = async () => {
      try {
        const next = await lightboxAiEdits.catalog(path, parent?.id, stackKey ? stackKey.split(',').map(Number) : [], controller.signal, mode.current);
        if (controller.signal.aborted) return;
        setSwitching(false);
        if (!next?.source || !Array.isArray(next.tools) || !next.scene) { reportJobs?.(path, [], true); setCatalog(null); return; }
        if (mode.current && next.source.kind !== mode.current) {
          setCatalog(null); setConnectionError('The edit options changed. Reopen the photo to check available edits.'); return;
        }
        mode.current = next.source.kind;
        const identity = JSON.stringify([parent?.id, next.source.version, next.source.signature, stackKey]);
        if (sourceIdentity.current && sourceIdentity.current !== identity) {
          setSettings(previous => {
            if (!previous.regions && !previous.auto_mask) return previous;
            const clean = { ...previous }; delete clean.regions; delete clean.auto_mask; return clean;
          });
        }
        sourceIdentity.current = identity;
        setCatalog(next);
        reportJobs?.(path, next.jobs, true);
        setForbidden(false);
        setConnectionError('');
        if (next.jobs.some(editWorking) || sceneWorking(next.scene)) timer = setTimeout(read, 4000);
        else if (next.jobs.some(job => job.videoStatus === 'queued' || job.videoStatus === 'processing')) {
          // Motion renders independently. Keep the delivered photo usable while the clip finishes.
          timer = setTimeout(read, 8000);
        }
      } catch (cause) {
        if (controller.signal.aborted) return;
        setSwitching(false);
        const failure = normalizeApiError(cause);
        if (parent && [404, 409, 410].includes(failure.status ?? 0)) {
          setParent(undefined); setSelection(undefined); setError(failure.message); setCatalog(null); return;
        }
        if (failure.status === 409 && mode.current) {
          reportJobs?.(path, [], true); setCatalog(null); setConnectionError(failure.message); return;
        }
        if ([401, 403, 404, 410, 422].includes(failure.status ?? 0)) { reportJobs?.(path, [], true); setCatalog(null); setForbidden(true); return; }
        setConnectionError(failure.message);
        timer = setTimeout(read, 10000);
      }
    };
    void read();
    const wake = () => { if (!document.hidden && !actionLock.current) refresh(); };
    window.addEventListener('online', wake);
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      clearTimeout(timer); controller.abort();
      window.removeEventListener('online', wake); window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [path, parent, revision, refresh, stackKey, reportJobs]);

  const perform = async (action: () => Promise<void>) => {
    if (!path || actionLock.current) return false;
    actionLock.current = true;
    request.current?.abort(); setBusy(true); setError('');
    try { await action(); return true; }
    catch (cause) { if (mounted.current) setError(normalizeApiError(cause).message); return false; }
    finally { actionLock.current = false; if (mounted.current) { setBusy(false); refresh(); } }
  };
  const select = (tool: EditTool) => {
    if (selection === tool) return;
    setSelection(tool); setSettings(defaultSettings(tool)); setVariation(false); setError('');
  };
  const rememberJob = (job: EditJob) => {
    if (path) reportJobs?.(path, [job]);
    if (!mounted.current) return;
    setSelectedJobId(job.id);
    setCatalog(previous => previous && ({ ...previous, jobs: [job, ...previous.jobs.filter(item => item.id !== job.id)] }));
  };
  const showLimit = useGenerationLimit();
  const offer = (feature: EditTool, parentId: number | null = parent?.id ?? null, options = settings) => {
    if (!showLimit || !file || !path) return;
    const dimensions = parentId ? catalog?.jobs.find(candidate => candidate.id === parentId) : catalog?.source;
    const sources = catalog?.source.kind === 'delivered' && file.can_download !== false ? [{
      fileId: file.id, name: file.filename, path, parentId: parentId ?? undefined, signature: catalog.source.signature,
      width: dimensions?.width, height: dimensions?.height, stack: stackIds,
    }] : [];
    showLimit({ feature, settings: options, sources });
  };
  const start = async () => {
    if (videoLocked || !catalog || !selection || !path || (selection === 'declutter' && !settings.regions?.length)) return false;
    const data = { tool: selection, settings, parent_id: parent?.id, source_kind: catalog.source.kind, source_version: catalog.source.version, source_signature: catalog.source.signature, variation };
    const payload = JSON.stringify(data);
    // A timeout can arrive after a paid submission. Retrying that intent must reuse its key.
    if (intent.current?.payload !== payload) intent.current = { payload, key: crypto.randomUUID() };
    const key = intent.current.key;
    return perform(async () => {
      try {
        const job = await lightboxAiEdits.start(path, { ...data, idempotency_key: key }, stackIds);
        rememberJob(job);
      } catch (cause) {
        if (mounted.current && isFreeGenerationLimit(cause)) offer(selection);
        throw cause;
      }
      if (mounted.current) { intent.current = undefined; setVariation(false); }
    });
  };
  const changeParent = (next: EditJob | undefined) => {
    sourceIdentity.current = '';
    setParent(next); setCatalog(null); setSelection(undefined); setSettings({}); setSelectedJobId(undefined);
    setVariation(false); setError(''); intent.current = undefined;
  };
  const switchMode = (next: 'review' | 'ordered') => {
    if (!catalog?.can_switch_mode || actionLock.current || mode.current === next) return;
    request.current?.abort();
    mode.current = next;
    changeParent(undefined);
    setConnectionError('');
    setSwitching(true);
    refresh();
  };
  const prepareVariation = (job: EditJob) => {
    const targetParent = job.parent_id ? catalog?.jobs.find(candidate => candidate.id === job.parent_id) ?? parent : undefined;
    if (job.parent_id && targetParent?.id !== job.parent_id) return false;
    if (targetParent?.id !== parent?.id) changeParent(targetParent);
    setSelection(job.tool); setSettings(job.settings); setVariation(true); setError('');
    return true;
  };
  const correct = (scene: 'interior' | 'exterior', signals: Partial<Record<EditSignal, boolean>>) => perform(async () => {
    const next = await lightboxAiEdits.correct(path!, scene, signals, parent?.id, stackIds, catalog?.source.signature, catalog?.source.kind);
    if (mounted.current) { if (next?.source) setCatalog(next); setSelection(undefined); }
  });
  const update = (job: EditJob, action: 'publish' | 'undo', confirmed?: boolean) => perform(async () => {
    rememberJob(await lightboxAiEdits.update(path!, job, action, confirmed));
  });
  const jobs = catalog?.jobs ?? [];
  const sourceJobs = jobs.filter(item => catalog && (item.parent_id ?? null) === (parent?.id ?? null)
    && item.source_version === catalog.source.version && (!catalog.source.signature || catalog.source.signature === item.source_signature));
  const currentJobs = sourceJobs.filter(item => catalog && currentRecipe(item, catalog.tools.find(tool => tool.id === item.tool), catalog.scene));
  const job = jobs.find(item => item.id === selectedJobId) ?? currentJobs.find(editWorking) ?? currentJobs[0];
  const generatingJob = path ? sourceJobs.find(item => item.status === 'queued' || item.status === 'processing') : undefined;
  return { path, catalog, videoLocked, offer: showLimit && catalog?.billing?.plan === 'free' ? offer : undefined, parent, changeParent, prepareVariation, selection, select, settings, setSettings, variation, start,
    job, generatingJob, selectJob: setSelectedJobId, busy, error, connectionError, forbidden, refresh, correct, update, switching, switchMode };
}
export type LightboxAiSession = ReturnType<typeof useLightboxAiEdits>;
