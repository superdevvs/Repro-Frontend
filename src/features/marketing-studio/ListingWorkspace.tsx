import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePageLoading } from '@/hooks/use-page-loading';
import { canViewStudioPricing } from '@/lib/studioBillingAccess';
import { usePermission } from '@/hooks/usePermission';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { useAuth } from '@/components/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LISTING_STUDIO_CLIENT_PATH, LISTING_STUDIO_EDITOR_SECTION, listingStudioManageHref } from '@/config/listingStudio';
import { canOpenMarketing, canUseListingStudioRevisions, isMarketingStaff } from '@/utils/listingStudio';
import { studioRevisionsDashboardHref } from '@/utils/studioRevisionNavigation';
import { readShootStudioEntry } from '@/components/studio/shootStudioDeepLink';
import { studioError, studioWorkspaceService, workspaceSources, type StudioWorkspaceSummary } from '@/services/studioWorkspaceService';
import type { StudioShootRef } from '@/services/studioService';
import { StudioHome, type HomeView } from '@/components/studio/v4/StudioHome';
import { MediaPicker } from '@/components/studio/v4/MediaPicker';
import { findPreset, initialConfig, reselectedConfig } from '@/components/studio/v4/presets';
import { createWorkspaceRefresh, newestWorkspace } from '@/components/studio/v4/workspaceRefresh';
import type { V4Config, V4Media, V4Preset, V4Workspace, V4WorkspaceProps } from '@/components/studio/v4/types';
import { PhotoWorkspace } from '@/components/ai-editing/v4/PhotoWorkspace';
import { VideoWorkspace } from '@/components/ai-editing/v4/VideoWorkspace';
import { presetAvailability, studioProviderService, type StudioCapabilities } from '@/services/studioProviderService';
import { approveEditingReview } from '@/services/shootMediaService';
import { apiClient, getApiHeaders } from '@/services/api';
import { useStudioMedia } from './media';
import { mediaShoots, shootPhotos } from './media/mediaApi';
import { shootPhoto } from './reels/takePhotos';
import { RepVideoHome } from './RepVideoHome';
import { VideoBetaPill } from '@/features/studio-video/VideoBeta';

const StudioVideoEditor = lazy(() => import('@/features/studio-video/editor/StudioVideoEditor'));


type EditingMode = V4Preset['kind'];
const sectionClass = 'rounded-full px-3 py-2 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:px-6 sm:text-sm';

export default function ListingWorkspace({ videoOnly = false }: { videoOnly?: boolean }) {
  const { user, role, isAuthenticated, isImpersonating } = useAuth();
  const permission = usePermission();
  const [params, setParams] = useSearchParams();
  const ownActiveAccount = Boolean(user && isAuthenticated && !isImpersonating && user.isActive !== false);
  const { hash } = useLocation();
  const selected = params.get('section');
  const shootEntry = readShootStudioEntry(params);
  const mode: EditingMode = videoOnly ? 'video' : shootEntry ? shootEntry.media === 'videos' ? 'video' : 'image' : selected === 'video' ? 'video' : 'image';
  const inWorkspace = Boolean(params.get('workspace'));
  if (selected === LISTING_STUDIO_EDITOR_SECTION && !inWorkspace && ownActiveAccount) {
    if (canViewStudioPricing(user?.role)) {
      const next = new URLSearchParams(params);
      const clientId = next.get('clientId') || undefined;
      next.delete('section');
      next.delete('clientId');
      return <Navigate replace to={listingStudioManageHref({ clientId, search: next.toString(), hash })} />;
    }
    if (permission.can('dashboard', 'view') && canUseListingStudioRevisions(role, user?.secondary_roles))
      return <Navigate replace to={studioRevisionsDashboardHref('')} />;
  }
  const section = mode;
  const changeSection = (next: string) => {
    if (next === section) return;
    setParams(current => {
      const search = new URLSearchParams(current);
      search.set('section', next);
      // A section switch is separate from the shoot or client deep link that opened the page.
      ['rec', 'media', 'preset', 'wf', 'clientId', 'tab'].forEach(key => search.delete(key));
      return search;
    });
  };

  return (
    <section className={inWorkspace ? 'flex h-full min-h-0 flex-col' : 'mx-auto w-full max-w-[1200px] px-4 pb-10'}>
      {!inWorkspace && <div className="flex items-center justify-between gap-3 pt-4 text-sm">
        {canOpenMarketing(user?.role ?? role, isImpersonating, user?.isActive) &&
          <Link className="inline-flex min-h-11 items-center gap-1 font-semibold" to={LISTING_STUDIO_CLIENT_PATH}><ArrowLeft size={16} /> Luxury Listing Studio</Link>}
        <Link className="inline-flex min-h-11 items-center gap-1 text-muted-foreground" to="/dashboard">Back to dashboard</Link>
      </div>}
      <Tabs value={section} onValueChange={changeSection} className={inWorkspace ? 'flex h-full min-h-0 flex-col' : 'min-w-0'}>
        {!inWorkspace && !videoOnly && (
          <div className="flex justify-center pt-4 sm:pt-7">
            <TabsList aria-label="Listing editor modes" className="h-auto max-w-full rounded-full bg-muted/40 p-1">
              <TabsTrigger value="image" className={sectionClass}>
                Image
              </TabsTrigger>
              <TabsTrigger value="video" aria-label="Video" className={sectionClass}>
                Video <VideoBetaPill />
              </TabsTrigger>

            </TabsList>
          </div>
        )}
        <TabsContent
          value={section}
          className={inWorkspace ? 'm-0 flex min-h-0 flex-1 flex-col' : 'm-0'}
          {...(inWorkspace ? { role: 'region', 'aria-label': 'Editing workspace', 'aria-labelledby': undefined, tabIndex: -1 } : {})}
        >
          <MediaEditingWorkflow key={user?.id + ':' + videoOnly} mode={mode} active videoOnly={videoOnly} />
        </TabsContent>
      </Tabs>
    </section>
  );
}

/** Persists the media workspace and draft before running provider jobs. */
function MediaEditingWorkflow({ mode, active: isActive, videoOnly }: { mode: EditingMode; active: boolean; videoOnly: boolean }) {
  const { user, isImpersonating } = useAuth();
  const { openMedia } = useStudioMedia();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const workspaceId = params.get('workspace');
  const entryKey = JSON.stringify(['d', 'rec', 'media', 'preset'].map(key => params.get(key)));
  const resolvedEntry = useRef<string | null>(null);
  const [view, setView] = useState<HomeView>(['projects', 'queue'].includes(params.get('d') || '') ? 'history' : params.get('d') === 'templates' ? 'presets' : 'home');
  const [selectedPreset, setPreset] = useState<V4Preset>(() => findPreset(videoOnly ? 'video-editor' : params.get('preset')));
  const preset = workspaceId || selectedPreset.kind === mode ? selectedPreset : findPreset(mode === 'video' ? 'walkthrough' : 'listing-ready');
  const [media, setMedia] = useState<V4Media[]>([]);
  const [label, setLabel] = useState('Select a shoot');
  const [workspace, setWorkspace] = useState<V4Workspace | null>(null);
  const activeWorkspaceId = workspace?.id;
  const workspaceStatus = workspace?.status;
  const [history, setHistory] = useState<StudioWorkspaceSummary[]>([]);
  const [historySearching, setHistorySearching] = useState(true);
  const historyQuery = useRef('');
  const historySequence = useRef(0);
  const [picker, setPicker] = useState(false);
  const pickerDraft = useRef<V4Config | null>(null);
  const pendingVideo = useRef<{ style?: string; effect?: string; prompt: string } | null>(null);
  const [pickerShoot, setPickerShoot] = useState<(StudioShootRef & { selectedFileIds?: number[] }) | null>(null);
  const [entryLoading, setEntryLoading] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const loading = workspaceId ? workspaceLoading : entryLoading;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<StudioCapabilities | null>(null);
  const [capabilitiesError, setCapabilitiesError] = useState(false);
  const activeTab = useRef(isActive);
  activeTab.current = isActive;
  usePageLoading(isActive && (loading || (!capabilities && !capabilitiesError)));
  const refreshCapabilities = useCallback(async () => { try { setCapabilities(await studioProviderService.capabilities()); setCapabilitiesError(false); } catch { setCapabilitiesError(true); } }, []);
  useEffect(() => {
    if (!isActive) return;
    let active = true;
    void studioProviderService.capabilities().then(next => {
      if (active) { setCapabilities(next); setCapabilitiesError(false); }
    }).catch(() => { if (active) setCapabilitiesError(true); });
    return () => { active = false; };
  }, [isActive]);
  const lock = useRef(false);
  const operationEpoch = useRef(0);
  const requestId = useRef(crypto.randomUUID());
  const currentId = useRef(workspaceId); currentId.current = workspaceId;
  const refreshHistory = useCallback(async (query = historyQuery.current) => {
    if (!activeTab.current) return;
    historyQuery.current = query;
    const sequence = ++historySequence.current;
    setHistorySearching(true);
    try { const next = await studioWorkspaceService.list(query); if (sequence === historySequence.current) { setHistory(next); setHistoryError(null); } }
    catch (e) { if (sequence === historySequence.current) setHistoryError(studioError(e)); }
    finally { if (sequence === historySequence.current) setHistorySearching(false); }
  }, []);
  useEffect(() => {
    if (!isActive) return;
    void refreshHistory();
    return () => { historySequence.current += 1; };
  }, [refreshHistory, isActive]);
  useEffect(() => {
    if (!isActive || currentId.current || videoOnly) return;
    const entry = readShootStudioEntry(params);
    if (!entry || resolvedEntry.current === entryKey) {
      if (!entry) resolvedEntry.current = null;
      setEntryLoading(false);
      return;
    }
    resolvedEntry.current = null;
    let active = true; setEntryLoading(true); setError(null); setMedia([]);
    const chosen = findPreset(entry.presetId || (entry.media === 'videos' ? 'walkthrough' : 'listing-ready'));
    setPreset(chosen);
    void (async () => {
      try {
        const result = await workspaceSources.resolveShoot(entry.shootId);
        if (!result.ok) throw new Error(result.errorMessage || 'This shoot is not available to your account.');
        if (active) {
          resolvedEntry.current = entryKey;
          const record = result.record;
          const address = String(record?.address || record?.label || record?.name || 'Selected shoot');
          setLabel(address);
          setPickerShoot({
            id: Number(entry.shootId), address, label: address, propertyIdentifier: entry.shootId,
            location: null, thumbnailUrl: null, updatedAt: null,
            selectedFileIds: Array.isArray(state?.studioFileIds) ? state.studioFileIds.filter(Number.isSafeInteger) : undefined,
          });
          setPicker(true);
        }
      } catch (e) { if (active) setError(studioError(e)); }
      finally { if (active) setEntryLoading(false); }
    })();
    return () => { active = false; };
    // A new URL entry replaces selection; picker edits do not restart authorization.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryKey, isActive, videoOnly]);
  const loadWorkspace = useCallback(async (id: string) => {
    const next = await studioWorkspaceService.get(id);
    if (videoOnly && next.presetId !== 'video-editor') throw new Error('This video project is unavailable.');
    return next;
  }, [videoOnly]);
  const refreshWorkspace = useMemo(() => createWorkspaceRefresh({
    fetchWorkspace: loadWorkspace,
    currentScope: () => ({ id: currentId.current, epoch: operationEpoch.current }),
    onWorkspace: next => setWorkspace(current => newestWorkspace(current, next)),
    onError: reason => setError(reason ? studioError(reason) : null),
  }), [loadWorkspace]);
  useEffect(() => {
    if (!isActive) return;
    if (!workspaceId) { setWorkspace(null); setWorkspaceLoading(false); return; }
    let active = true; setWorkspaceLoading(true); setError(null); setWorkspace(null);
    void loadWorkspace(workspaceId).then(next => { if (active) { setWorkspace(next); setPreset(findPreset(next.presetId)); setMedia(next.media); setLabel(next.name); } }).catch(e => { if (active) setError(studioError(e)); }).finally(() => { if (active) setWorkspaceLoading(false); });
    return () => { active = false; };
  }, [workspaceId, isActive, loadWorkspace]);
  useEffect(() => {
    if (!isActive || !activeWorkspaceId || !workspaceStatus || !['preparing', 'generating'].includes(workspaceStatus)) return;
    const timer = window.setInterval(() => { if (!lock.current) void refreshWorkspace(activeWorkspaceId); }, 4000);
    return () => window.clearInterval(timer);
  }, [activeWorkspaceId, workspaceStatus, refreshWorkspace, isActive]);
  useEffect(() => {
    if (isActive && workspaceStatus && ['completed', 'failed', 'cancelled', 'ready'].includes(workspaceStatus)) void refreshHistory();
  }, [workspaceStatus, refreshHistory, isActive]);
  const clearVideoIntent = () => setParams(prev => {
    const next = new URLSearchParams(prev);
    next.delete('videoStyle');
    next.delete('videoEffect');
    return next;
  }, { replace: true });
  const openWorkspace = (id: string, intent?: { style?: string; effect?: string }) => {
    if (activeTab.current) setParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('workspace', id);
      if (intent?.style) next.set('videoStyle', intent.style);
      else next.delete('videoStyle');
      if (intent?.effect) next.set('videoEffect', intent.effect);
      else next.delete('videoEffect');
      return next;
    });
  };
  const back = () => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      next.delete('workspace');
      next.delete('videoStyle');
      next.delete('videoEffect');
      if (workspace && !next.has('section') && !readShootStudioEntry(next)) {
        next.set('section', findPreset(workspace.presetId).kind);
      }
      return next;
    });
    setError(null);
    void refreshHistory();
  };
  const mutate = async (operation: () => Promise<V4Workspace>) => {
    if (lock.current) throw new Error('Your previous change is still saving. Please wait a moment.');
    const targetId = currentId.current;
    operationEpoch.current += 1;
    lock.current = true; setBusy(true); setError(null);
    try { const next = await operation(); if (currentId.current === next.id) { setWorkspace(current => newestWorkspace(current, next)); setMedia(next.media); } void refreshHistory(); }
    catch (e) {
      // A failed response may follow a committed save or queued job. Reconcile
      // its version/status before Retry, while useWorkspaceDraft retains edits.
      if (targetId && currentId.current === targetId) await refreshWorkspace(targetId);
      const message = studioError(e); setError(message); throw new Error(message);
    }
    finally { lock.current = false; setBusy(false); }
  };
  const openHoliday = async () => {
    if (lock.current) return;
    const next = new URLSearchParams({ tab: 'listing', preset: 'holiday', output: mode });
    if (media.length) {
      const [photo] = media;
      if (media.length !== 1 || photo.kind !== 'image' || !photo.shootId || !photo.fileId) {
        setError('Choose one exterior photo from a delivered listing to use Christmas weather.');
        return;
      }
      lock.current = true;
      setBusy(true);
      try {
        const { data } = await apiClient.get<{ id: string }>('/marketing-studio/listing-for-photo/' + photo.shootId + '/' + photo.fileId);
        next.set('listing', data.id);
        next.set('file', String(photo.fileId));
      } catch {
        setError('This photo is unavailable in Marketing Studio. Choose a released exterior photo.');
        return;
      } finally {
        lock.current = false;
        setBusy(false);
      }
    }
    navigate(LISTING_STUDIO_CLIENT_PATH + '?' + next);
  };

  const start = async (prompt: string, chosen = preset, sources = media, projectName = label, intent?: { style?: string; effect?: string }) => {
    const availability = presetAvailability(chosen.id, capabilities);
    if (!availability.ready) { setError(availability.reason || 'This edit is not available yet.'); return; }
    if (!sources.length) { setPicker(true); return; }
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(null);
    try {
      const result = await studioWorkspaceService.create({ name: projectName, presetId: chosen.id, media: sources, config: initialConfig(chosen, sources, prompt) }, requestId.current);
      requestId.current = crypto.randomUUID(); openWorkspace(result.id, intent); void refreshHistory();
    } catch (e) { setError(studioError(e)); }
    finally { lock.current = false; setBusy(false); }
  };
  const pickVideoPreset = (intent: { style?: string; effect?: string; prompt: string }) => {
    const editor = findPreset('video-editor');
    setPreset(editor);
    if (media.length) void start(intent.prompt, editor, media, label, intent);
    else { pendingVideo.current = intent; setPicker(true); }
  };
  const saveAndRun = (config: V4Config, action: 'generate' | 'prepare', body?: Record<string, unknown>) => mutate(async () => {
    if (!workspace) throw new Error('Select a project first.');
    const saved = await studioWorkspaceService.update(workspace.id, { config, version: workspace.version });
    // Saving and queueing are separate requests. Retain the committed version even
    // if queueing fails, so Retry cannot overwrite a newer draft or fail as stale.
    if (currentId.current === saved.id) setWorkspace(current => newestWorkspace(current, saved));
    return studioWorkspaceService.run(saved.id, action, body);
  });
  const changeMedia = (draft?: V4Config) => {
    if (!workspace || busy) return;
    if (['preparing', 'generating'].includes(workspace.status)) {
      setError('Wait for this job to finish, or cancel it before changing the source media.');
      return;
    }
    if (videoOnly) {
      // Re-resolve the project's file IDs against the current released listings.
      const shoots = [...new Set(workspace.media.flatMap(item => item.shootId ? [item.shootId] : []))];
      const target = workspace.id;
      void mediaShoots({ shoots }).then(({ listings }) => {
        if (target !== currentId.current) return;
        const photos = listings.flatMap(shootPhotos);
        const selected = workspace.media.flatMap(item => photos.find(photo => photo.fileId === item.fileId && photo.shootId === item.shootId) || []);
        openMedia({ selected, shootsOnly: true, onApply: items => {
          if (target !== currentId.current) return;
          const sources = items.map(shootPhoto);
          const config = reselectedConfig(findPreset('video-editor'), sources, draft ?? workspace.config, workspace.media);
          void mutate(() => studioWorkspaceService.update(target, { media: sources, version: workspace.version, config })).catch(() => undefined);
        } });
      }).catch(e => { if (target === currentId.current) setError(studioError(e)); });
      return;
    }
    pickerDraft.current = draft ?? null;
    setPicker(true);
  };
  const props: V4WorkspaceProps | null = workspace ? {
    workspace, preset: findPreset(workspace.presetId), busy, error, capabilities, onBack: back,
    onChangeMedia: () => changeMedia(), onChangeMediaWithDraft: changeMedia,
    onSave: config => mutate(() => studioWorkspaceService.update(workspace.id, { config, version: workspace.version })),
    onApproveShoot: workspace.shootId && workspace.presetId === 'full-shoot' ? () => mutate(async () => {
      await approveEditingReview(workspace.shootId!, getApiHeaders());
      return studioWorkspaceService.get(workspace.id);
    }) : undefined,
    onGenerate: (config, body) => saveAndRun(config, 'generate', body), onPrepare: config => saveAndRun(config, 'prepare'),
    onRefine: feedback => mutate(() => studioWorkspaceService.revise(workspace.id, feedback)),
    onUpscale: (mediaId, outputId) => mutate(() => studioWorkspaceService.upscale(workspace.id, mediaId, outputId)),
    onApplyEdits: (edits, targets) => mutate(() => studioWorkspaceService.applyEdits(workspace.id, edits, targets)),
    onCancel: () => mutate(() => studioWorkspaceService.run(workspace.id, 'cancel')),
    onRefresh: () => refreshWorkspace(workspace.id), onDetect: mediaId => studioWorkspaceService.detect(workspace.id, mediaId),
  } : null;
  return <>
    <div className={workspaceId ? 'flex h-full min-h-0 flex-col' : 'min-w-0'}>
      {capabilitiesError && <div role="status" className="mx-auto mb-3 flex w-full max-w-[1132px] items-center gap-3 rounded-lg border p-3 text-sm"><span className="flex-1">Additional editing options could not be checked.</span><Button variant="ghost" size="sm" onClick={() => void refreshCapabilities()}>Retry</Button></div>}
      {!videoOnly && workspace?.shootId && findPreset(workspace.presetId).kind === 'video' && <nav aria-label="Shoot editing projects" className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2 text-xs">
        <span className="font-medium">Shoot #{workspace.shootId}</span>
        {history.filter(project => project.shootId === workspace.shootId).sort((a, b) => Number(Boolean(a.parentWorkspaceId)) - Number(Boolean(b.parentWorkspaceId))).map(project => <Button key={project.id} size="sm" variant={project.id === workspace.id ? 'secondary' : 'ghost'} onClick={() => openWorkspace(project.id)}>{project.parentWorkspaceId ? 'Subproject: ' : ''}{findPreset(project.presetId).name} - {project.status}</Button>)}
        <span className="text-muted-foreground">{workspace.presetId === 'full-shoot' && workspace.requiresReview !== false ? 'Full-shoot photos require review and approval.' : "Finished AI photos are saved in the shoot's Edited tab."}</span>
      </nav>}
      {loading ? <div className="flex min-h-64 flex-1 items-center justify-center gap-3 text-muted-foreground" role="status"><Loader2 size={22} className="" />Opening your workspace…</div> : props ? props.preset.id === 'video-editor' ? <Suspense fallback={<div className="flex min-h-64 flex-1 items-center justify-center gap-3 text-muted-foreground" role="status"><Loader2 size={22} />Loading the video editor…</div>}><StudioVideoEditor key={props.workspace.id} {...props}
        initialStyleSlug={params.get('videoStyle')} initialEffectSlug={params.get('videoEffect')} onIntentHandled={clearVideoIntent} /></Suspense> : props.preset.kind === 'video' ? <VideoWorkspace {...props} /> : <PhotoWorkspace {...props} /> : <>
        {(error || historyError) && <div role="alert" className="mx-auto mb-3 flex max-w-[1132px] items-center gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm"><AlertCircle size={17} className="shrink-0 text-destructive" /><span className="flex-1">{error || historyError}</span><Button variant="ghost" size="sm" onClick={() => workspaceId ? void refreshWorkspace(workspaceId) : void refreshHistory()}><RefreshCw size={14} className="mr-1" />Retry</Button>{workspaceId && <Button variant="outline" size="sm" onClick={back}>Back</Button>}</div>}
        {!workspaceId && videoOnly && <RepVideoHome history={history} loading={historySearching} busy={busy}
          availability={capabilities ? presetAvailability('video-editor', capabilities) : null} onResume={openWorkspace}
          onStart={(sources, name) => void start(typeof state?.studioPrompt === 'string' ? state.studioPrompt : '', findPreset('video-editor'), sources, name)} />}
        {!workspaceId && !videoOnly && <StudioHome initialPrompt={typeof state?.studioPrompt === 'string' ? state.studioPrompt : ''} active={isActive} onSearch={isActive ? refreshHistory : undefined} historyLoading={historySearching} historyError={!!historyError} capabilities={capabilities} name={user?.name?.split(' ')[0] || 'there'} view={view} onView={setView} mode={mode} media={media} label={label} preset={preset} onPreset={setPreset} onMedia={() => setPicker(true)} onStart={(prompt, p) => void start(prompt, p)}
          onHoliday={!isImpersonating && isMarketingStaff(user?.role) && capabilities?.holidayUntil && Date.parse(capabilities.holidayUntil) > Date.now() ? openHoliday : undefined}
          onVideoStyle={(style, prompt) => pickVideoPreset({ style, prompt })} onVideoEffect={(effect, prompt) => pickVideoPreset({ effect, prompt })}
          busy={busy} workspaces={history} onResume={openWorkspace} onRefresh={() => void refreshHistory()} />}
      </>}
    </div>
    {!videoOnly && <MediaPicker open={isActive && picker} onClose={() => { pendingVideo.current = null; pickerDraft.current = null; setPicker(false); }} selected={media} preset={preset} reelLimit={workspace?.capabilities?.video?.maxFrames} initialShoot={pickerShoot} onSelect={(items, name) => {
      if (workspace) {
        const config = reselectedConfig(findPreset(workspace.presetId), items, pickerDraft.current ?? workspace.config, workspace.media, workspace.capabilities?.video?.maxFrames);
        void mutate(() => studioWorkspaceService.update(workspace.id, { media: items, name, version: workspace.version, config })).catch(() => undefined);
      } else {
        const intent = pendingVideo.current;
        pendingVideo.current = null;
        setMedia(items); setLabel(name); requestId.current = crypto.randomUUID();
        if (intent && items.length) void start(intent.prompt, findPreset('video-editor'), items, name, intent);
      }
    }} />}
  </>;
}
