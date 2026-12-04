import { useCallback, useEffect, useRef, useState } from 'react';
import type { V4Config, V4Workspace } from '@/components/studio/v4/types';
import { configFields, newTimeline, pruneTimeline } from '../editorOps';
import type { VideoTimeline } from '../types';

export type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';

const HISTORY_LIMIT = 80;
const AUTOSAVE_MS = 1200;

/**
 * The editor's working copy of the timeline: undo/redo history plus debounced autosave to the
 * Studio workspace. Saves never overlap; edits made during a save are saved right after it.
 */
export function useTimelineDraft(workspace: V4Workspace, onSave: (config: V4Config) => Promise<void>) {
  const imageIds = workspace.media.filter((m) => m.kind !== 'video').map((m) => m.id);
  const initial = useRef<VideoTimeline | null>(null);
  if (initial.current === null) {
    const saved = workspace.config.timeline;
    initial.current = saved ? pruneTimeline(saved, imageIds) : newTimeline(imageIds);
  }
  const [timeline, setTimelineState] = useState<VideoTimeline>(initial.current);
  // Undo history lives in refs so updates never run side effects inside state updaters.
  const past = useRef<VideoTimeline[]>([]);
  const future = useRef<VideoTimeline[]>([]);
  const [, setHistoryVersion] = useState(0);
  const lastCoalesced = useRef(0);
  const [saveState, setSaveState] = useState<SaveState>(workspace.config.timeline ? 'saved' : 'unsaved');
  const [saveError, setSaveError] = useState<string | null>(null);

  const latest = useRef(timeline);
  const savedJson = useRef(workspace.config.timeline ? JSON.stringify(initial.current) : '');
  const inFlight = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const config = useRef(workspace.config);
  config.current = workspace.config;
  const save = useRef(onSave);
  save.current = onSave;

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (inFlight.current) return;
    const snapshot = latest.current;
    const json = JSON.stringify(snapshot);
    if (json === savedJson.current) { setSaveState('saved'); return; }
    inFlight.current = true;
    setSaveState('saving');
    try {
      await save.current({ ...config.current, ...configFields(snapshot), timeline: snapshot });
      savedJson.current = json;
      setSaveError(null);
      setSaveState(JSON.stringify(latest.current) === json ? 'saved' : 'unsaved');
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : 'Your changes could not be saved.');
      setSaveState('error');
    } finally {
      inFlight.current = false;
      // Anything edited while saving goes out next.
      if (JSON.stringify(latest.current) !== savedJson.current && !timer.current) schedule();
    }
    // schedule is stable (declared below with refs only)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function schedule() {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { timer.current = undefined; void flush(); }, AUTOSAVE_MS);
  }

  const commit = (value: VideoTimeline) => {
    latest.current = value;
    setTimelineState(value);
    setHistoryVersion((n) => n + 1);
    setSaveState('unsaved');
    schedule();
  };

  /** Apply an edit. `coalesce` merges a rapid burst (slider drag, typing) into one undo step. */
  const update = useCallback((next: VideoTimeline | ((current: VideoTimeline) => VideoTimeline), coalesce = false) => {
    const current = latest.current;
    const value = typeof next === 'function' ? next(current) : next;
    if (value === current) return;
    // A burst of coalesced edits (slider drag, typing) is one undo step: snapshot at its start.
    const now = Date.now();
    const continuing = coalesce && now - lastCoalesced.current < 900;
    lastCoalesced.current = coalesce ? now : 0;
    if (!continuing) past.current = [...past.current.slice(-HISTORY_LIMIT + 1), current];
    future.current = [];
    commit(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const undo = useCallback(() => {
    const previous = past.current[past.current.length - 1];
    if (!previous) return;
    past.current = past.current.slice(0, -1);
    future.current = [latest.current, ...future.current];
    commit(previous);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const redo = useCallback(() => {
    const [next, ...rest] = future.current;
    if (!next) return;
    future.current = rest;
    past.current = [...past.current, latest.current];
    commit(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A brand-new project saves its generated first draft straight away.
  useEffect(() => {
    if (!workspace.config.timeline) void flush();
    return () => window.clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Photos changed from the source picker: drop clips whose photo is gone.
  const mediaKey = imageIds.join('|');
  const firstMediaKey = useRef(mediaKey);
  useEffect(() => {
    if (mediaKey === firstMediaKey.current) return;
    firstMediaKey.current = mediaKey;
    update((current) => pruneTimeline(current, mediaKey ? mediaKey.split('|') : []));
  }, [mediaKey, update]);

  // Leaving with unsaved work: try once more, and ask the browser to warn.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (JSON.stringify(latest.current) !== savedJson.current) { event.preventDefault(); void flush(); }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [flush]);

  /** Hand the current draft to an action that saves it itself (Create video): no autosave races it. */
  const takeConfig = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const snapshot = latest.current;
    savedJson.current = JSON.stringify(snapshot);
    setSaveState('saved');
    return { ...config.current, ...configFields(snapshot), timeline: snapshot };
  }, []);

  return { timeline, update, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0, saveState, saveError, saveNow: flush, takeConfig, saving: inFlight };
}
