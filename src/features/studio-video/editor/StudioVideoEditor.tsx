import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import { Clapperboard, Film, Images, Loader2, Music2, Pause, Play, Plus, Redo2, Settings2, Sparkles, Type, Undo2, Wand2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/auth/AuthProvider';
import { isMarketingRep } from '@/utils/listingStudio';
import { useVideoBeta, VideoBetaNotice, VideoBetaPill } from '../VideoBeta';
import { EditorShell } from '@/components/ai-editing/v4/EditorShell';
import { useStudioImageUrls } from '@/components/studio/v4/StudioImage';
import type { V4WorkspaceProps } from '@/components/studio/v4/types';
import { studioService } from '@/services/studioService';
import { ListingVideo, type ListingVideoProps } from '../compositions/ListingVideo';
import { DIMENSIONS, FPS, planVariant } from '../compositions/plan';
import type { BrandCard } from '../compositions/textStyles';
import { addText, addVariant, removeText, removeVariant } from '../editorOps';
import { pickForMe, scenePhotos } from '../pickForMe';
import { VideoRobbie } from '../../marketing-studio/VideoRobbie';
import { Mark } from '../../marketing-studio/RobbieMark';
import { useVideoRobbie } from '../../marketing-studio/useVideoRobbie';
import { editTimeline } from './robbieTimeline';
import { clipStarts, effectBlockReason, removeClip, totalDuration } from '../timeline';
import { studioVideoService } from '../studioVideoService';
import { applyStartEffect, takeStartEffect } from '../startEffect';
import { needsEffectSetup } from '../effectInputs';
import type { PhotoScene, TimelineVariant, VideoBillingChoice, VideoCatalog, VideoPrice, VideoTimeline } from '../types';
import { CreateCheckout } from './CreateCheckout';
import { TEXT_STYLE_LABELS } from './labels';
import { ClipPanel, EffectsPanel, MusicPanel, PhotosPanel, SeamPanel, TextPanel, VideoPanel, type PanelContext } from './Panels';
import { CreateStatus, VideoResults } from './Results';
import { Timeline, type MediaInfo, type Selection } from './Timeline';
import { useTimelineDraft, type SaveState } from './useTimelineDraft';
import { VideoStyleDialog } from './VideoStyleDialog';
import './editor.css';

type Tab = 'photos' | 'edit' | 'effects' | 'text' | 'music' | 'video';
const TABS: { id: Tab; name: string; icon: typeof Images }[] = [
  { id: 'photos', name: 'Photos', icon: Images },
  { id: 'edit', name: 'Clip', icon: Clapperboard },
  { id: 'effects', name: 'Effects', icon: Sparkles },
  { id: 'text', name: 'Text', icon: Type },
  { id: 'music', name: 'Music', icon: Music2 },
  { id: 'video', name: 'Video', icon: Settings2 },
];
const SAVE_LABEL: Record<SaveState, string> = { saved: 'All changes saved', saving: 'Saving…', unsaved: 'Unsaved changes', error: 'Not saved' };
const fmt = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

function brandFrom(settings: Record<string, unknown> | undefined, user: { name?: string | null; email?: string | null; phone?: string | null } | null): BrandCard {
  const str = (key: string) => (typeof settings?.[key] === 'string' && settings[key] ? String(settings[key]) : null);
  return {
    name: str('companyName') ?? str('brandName') ?? str('name'),
    agentName: str('agentName') ?? user?.name ?? null,
    phone: str('phone') ?? user?.phone ?? null,
    email: str('email') ?? user?.email ?? null,
    website: str('website'),
    logoUrl: str('logo') ?? str('logoUrl'),
    primary: str('primary_color') ?? str('primaryColor'),
    accent: str('secondary_color') ?? str('accentColor'),
  };
}

type Props = V4WorkspaceProps & { initialStyleSlug?: string | null; initialEffectSlug?: string | null; onIntentHandled?: () => void };

export default function StudioVideoEditor({ workspace, busy, error, onBack, onChangeMedia, onSave, onGenerate, onCancel, onRefresh, initialStyleSlug, initialEffectSlug, onIntentHandled }: Props) {
  const { user } = useAuth();
  const draft = useTimelineDraft(workspace, onSave);
  const { timeline, update } = draft;
  const [variantIndex, setVariantIndex] = useState(0);
  const index = Math.min(variantIndex, timeline.variants.length - 1);
  const variant = timeline.variants[index];
  const [selection, setSelection] = useState<Selection>(null);
  const [tab, setTab] = useState<Tab>(variant.clips.length ? 'edit' : 'photos');
  const [catalog, setCatalog] = useState<VideoCatalog | null>(null);
  const stylesReady = (catalog?.libraryVersion ?? 0) >= 1;
  const [catalogError, setCatalogError] = useState(false);
  const [brand, setBrand] = useState<BrandCard | null>(null);
  const [previewBranded, setPreviewBranded] = useState(true);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [setupEffect, setSetupEffect] = useState<string | null>(null);
  const [styleOpen, setStyleOpen] = useState(Boolean(initialStyleSlug));
  const [audioPreview, setAudioPreview] = useState<{ key: string; url: string } | null>(null);
  const [scenes, setScenes] = useState<Record<string, PhotoScene> | null>(null);
  const [checkout, setCheckout] = useState<{ open: boolean; price: Extract<VideoPrice, { required: true }> | null; error: string | null }>({ open: false, price: null, error: null });
  const player = useRef<PlayerRef>(null);
  const generating = workspace.status === 'generating';
  const videoCount = workspace.outputs.filter((o) => o.kind === 'video').length;
  const [view, setView] = useState<'edit' | 'videos'>('edit');
  // Show the finished videos as soon as a Create video run completes.
  const wasGenerating = useRef(generating);
  useEffect(() => {
    if (wasGenerating.current && workspace.status === 'completed') setView('videos');
    wasGenerating.current = generating;
  }, [generating, workspace.status]);

  useEffect(() => {
    let live = true;
    studioVideoService.catalog().then((c) => { if (live) setCatalog(c); }).catch(() => { if (live) setCatalogError(true); });
    if (isMarketingRep(user?.role)) setBrand(brandFrom(undefined, user));
    else studioService.getBrand().then((b) => { if (live) setBrand(brandFrom(b.settings, user)); }).catch(() => { if (live) setBrand(brandFrom(undefined, user)); });
    return () => { live = false; };
  }, [user]);

  const images = useMemo(() => workspace.media.filter((m) => m.kind !== 'video'), [workspace.media]);
  const plan = useMemo(() => planVariant(variant, FPS), [variant]);
  const frame = Math.floor(playhead * FPS);
  const clipAtFrame = plan.cuts.findIndex(cut => frame < cut);
  const currentClipIndex = clipAtFrame < 0 ? variant.clips.length - 1 : clipAtFrame;
  const currentClip = variant.clips[currentClipIndex];
  const previewSources = useMemo(() => {
    // Both sides of transitions need source images. Keep one behind the playhead
    // and prefetch two ahead so normal playback and adjacent seeks stay ready.
    const nearby = new Set(variant.clips.slice(Math.max(0, currentClipIndex - 1), currentClipIndex + 3).flatMap(clip =>
      [clip.mediaId, ...(clip.effect && 'preset' in clip.effect ? clip.effect.referenceMediaIds ?? [] : [])]));
    const sources = images.filter(image => nearby.has(image.id)).map(image => image.url);
    if (tab === 'text' && images[0]) sources.push(images[0].thumbnailUrl || images[0].url);
    return sources;
  }, [currentClipIndex, images, tab, variant.clips]);
  const urls = useStudioImageUrls(previewSources);
  const mediaInfo = useMemo<Record<string, MediaInfo>>(() => Object.fromEntries(images.map((m) => [m.id, { name: m.name, thumb: m.thumbnailUrl || m.url }])), [images]);

  const change = useCallback((updater: (v: TimelineVariant) => TimelineVariant, coalesce = false) =>
    update((t) => ({ ...t, variants: t.variants.map((v, i) => (i === index ? updater(v) : v)) }), coalesce), [update, index]);
  const changeTimeline = useCallback((updater: (t: VideoTimeline) => VideoTimeline, coalesce = false) => update(updater, coalesce), [update]);

  const seek = useCallback((seconds: number) => {
    player.current?.seekTo(Math.round(seconds * FPS));
    setPlayhead(seconds);
  }, []);

  const select = (next: Selection) => {
    setSetupEffect(null);
    setSelection(next);
    // Browsing effects: clicking another photo keeps the library open for that photo.
    if (next?.kind === 'clip') setTab((t) => (t === 'effects' ? 'effects' : 'edit'));
    if (next?.kind === 'seam') setTab('edit');
    if (next?.kind === 'text') setTab('text');
    if (next?.kind === 'audio') setTab('music');
    // Show the chosen photo (or the cut) in the preview.
    const clipId = next?.kind === 'clip' ? next.id : next?.kind === 'seam' ? next.afterClipId : null;
    const at = clipId ? variant.clips.findIndex((c) => c.id === clipId) : -1;
    if (at >= 0 && !playing) {
      const start = clipStarts(variant)[at];
      seek(next?.kind === 'seam' ? Math.max(0, start + variant.clips[at].duration - 0.4) : start + Math.min(0.4, variant.clips[at].duration / 3));
    }
  };

  const addTextAt = (style: string) => {
    const result = addText(variant, playhead, style, TEXT_STYLE_LABELS[style]?.sample ?? 'Your text', style === 'lower-third' || style === 'address-pin' ? 'lower-left' : 'bottom');
    if (!result.id) return;
    change(() => result.variant);
    select({ kind: 'text', id: result.id });
    // Land just past the entrance so the new text is visible in the preview.
    const item = result.variant.text.find((x) => x.id === result.id);
    if (item && !playing) seek(item.start + Math.min(1.2, item.duration / 2));
  };

  // What each photo shows (classified once per photo on the server); null until asked for.
  const loadScenes = useCallback(async () => {
    if (scenes) return scenes;
    try {
      const found = await studioVideoService.scenes(workspace.id);
      setScenes(found);
      return found;
    } catch {
      return null;
    }
  }, [scenes, workspace.id]);
  useEffect(() => { if (stylesReady && styleOpen) void loadScenes(); }, [stylesReady, styleOpen, loadScenes]);

  // An effect picked on the Video home: put it on the first photo it suits, then show the library.
  const startEffect = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!catalog || startEffect.current === null) return;
    if (startEffect.current === undefined) startEffect.current = initialEffectSlug ?? takeStartEffect();
    const preset = catalog.effects.find((e) => e.slug === startEffect.current);
    startEffect.current = null;
    if (!preset || workspace.status !== 'draft' || initialStyleSlug) return;
    void loadScenes().then((found) => {
      const applied = applyStartEffect(variant, preset, found, catalog.effects);
      if (!applied) { setTab('effects'); return; }
      const place = found?.[variant.clips[applied.index].mediaId];
      const blocked = effectBlockReason(preset, place?.place && place.confidence !== 'low' ? place.place : 'unknown');
      if (applied.variant !== variant) change(() => applied.variant);
      if (needsEffectSetup(preset) && !blocked) setSetupEffect(preset.slug);
      setSelection({ kind: 'clip', id: applied.clipId });
      setTab('effects');
      seek(clipStarts(applied.variant)[applied.index] + 0.3);
      if (initialEffectSlug && !needsEffectSetup(preset)) onIntentHandled?.();
      setNotice(blocked ?? (needsEffectSetup(preset) ? `Set up ${preset.name} for clip ${applied.index + 1}.`
        : `${preset.name} added to clip ${applied.index + 1}. Pick another photo on the timeline to move it or add more.`));
    });
    // Runs once, when the effects list arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog]);

  const [picking, setPicking] = useState(false);
  const pick = async () => {
    setPicking(true);
    const found = await loadScenes();
    setPicking(false);
    const presets = catalog?.effects ?? [];
    const picked = pickForMe(scenePhotos(images.map((m) => m.id), found), { presets });
    change((v) => ({ ...picked, name: v.name, text: v.text, audio: v.audio }));
    select(null);
    setNotice(found ? 'Sequence rebuilt in tour order from your photos. Undo to go back.' : 'Sequence rebuilt. Rooms couldn’t be read, so check the order. Undo to go back.');
  };

  // Player wiring: follow its clock for the playhead.
  const hasClips = variant.clips.length > 0;
  useEffect(() => {
    const p = player.current;
    if (!p) return;
    const onFrame = (e: { detail: { frame: number } }) => setPlayhead(e.detail.frame / FPS);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    p.addEventListener('frameupdate', onFrame);
    p.addEventListener('play', onPlay);
    p.addEventListener('pause', onPause);
    p.addEventListener('ended', onPause);
    return () => { p.removeEventListener('frameupdate', onFrame); p.removeEventListener('play', onPlay); p.removeEventListener('pause', onPause); p.removeEventListener('ended', onPause); };
  }, [hasClips, timeline.format]);

  // Keyboard: space plays, ⌘/Ctrl+Z undoes, Delete removes the selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select, [contenteditable=true]')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (generating && e.key !== ' ') return; // Editing is paused while the video is created.
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) draft.redo(); else draft.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); draft.redo(); return; }
      if (e.key === ' ' && !el.closest('button, [role=slider]')) { e.preventDefault(); player.current?.toggle(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
        if (selection.kind === 'clip') { change((v) => removeClip(v, selection.id)); setSelection(null); }
        if (selection.kind === 'text') { change((v) => removeText(v, selection.id)); setSelection(null); }
      }
      if (e.key === 'Escape') setSelection(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [draft, selection, change, generating]);

  const total = totalDuration(variant);
  const branded = timeline.branding === 'branded' || (timeline.branding === 'both' && previewBranded);
  const uploadId = variant.audio?.uploadId;
  const trackId = catalog?.music.find(track => track.slug === variant.audio?.trackId && track.previewUrl)?.slug;
  const audioKey = uploadId ? `upload:${uploadId}` : trackId ? `track:${trackId}` : '';
  useEffect(() => {
    if (!audioKey) return;
    const controller = new AbortController();
    let url: string | undefined;
    studioVideoService.audioPreview(workspace.id, { uploadId, trackId }, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setAudioPreview({ key: audioKey, url });
    }).catch(() => { if (!controller.signal.aborted) setNotice('The selected audio could not play in this preview.'); });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [audioKey, uploadId, trackId, workspace.id]);
  const musicSrc = audioKey && audioPreview?.key === audioKey ? audioPreview.url : null;
  const inputProps = useMemo<ListingVideoProps>(() => ({
    variant,
    format: timeline.format,
    media: Object.fromEntries(images.filter((m) => urls[m.url]).map((m) => [m.id, { src: urls[m.url], kind: 'image' as const }])),
    clipMedia: Object.fromEntries(Object.entries(workspace.videoFiles?.clips ?? {}).map(([clipId, src]) => [clipId, { src, kind: 'video' as const }])),
    musicSrc,
    branded,
    brand,
  }), [variant, timeline.format, images, urls, musicSrc, branded, brand, workspace.videoFiles]);
  const { width, height } = DIMENSIONS[timeline.format];

  // Which clip is under the playhead, for the effect note on the stage.
  const currentGenerated = currentClip ? Boolean(workspace.videoFiles?.clips?.[currentClip.id]) : false;
  const currentPreset = currentClip?.effect && 'preset' in currentClip.effect
    ? catalog?.effects.find(preset => preset.slug === (currentClip.effect as { preset: string }).preset) : null;
  const currentEffect = currentClip?.effect ? currentPreset?.name ?? ('prompt' in currentClip.effect ? 'AI Motion' : 'Effect') : null;
  const musicName = variant.audio?.trackId ? catalog?.music.find((t) => t.slug === variant.audio?.trackId)?.name ?? 'Music' : null;

  const openEffects = (clipId: string) => { setSetupEffect(null); select({ kind: 'clip', id: clipId }); setTab('effects'); };
  const robbie = useVideoRobbie(timeline.format === 'portrait');
  const canEdit = view === 'edit' && hasClips && !timeline.continuousReel;
  const pausedEdits = generating || busy || picking || styleOpen || checkout.open;
  const selectedIndex = selection?.kind === 'clip' ? variant.clips.findIndex(c => c.id === selection.id) : -1;
  const scene = selectedIndex < 0 ? currentClipIndex : selectedIndex;
  const instructionKey = ['video-robbie', user?.id, workspace.id, index].join(':');
  const applyInstruction = (text: string) => {
    const result = editTimeline(timeline, index, scene, text, catalog);
    if (!result) return;
    if ('error' in result) return result;
    const next = result.timeline.variants[index];
    const clip = next.clips[result.index];
    update(result.timeline);
    setSelection({ kind: 'clip', id: clip.id });
    setSetupEffect(null);
    seek(clipStarts(next)[result.index] + Math.min(0.6, clip.duration / 2));
    return { message: result.message, after: result.timeline };
  };

  const effectClipId = selection?.kind === 'clip' ? selection.id : currentClip?.id ?? null;
  const ctx: PanelContext = { timeline, variant, catalog, media: images, urls, brand, selection, select, change, changeTimeline, playhead, addTextAt, onChangeMedia, onAddPhotos: () => setTab('photos'), openEffects, scenes, loadScenes };
  const panel = tab === 'photos' ? <PhotosPanel {...ctx} />
    : tab === 'effects' ? <EffectsPanel key={effectClipId ?? 'empty'} {...ctx} clipId={effectClipId} initialPreset={setupEffect}
      onSetupDone={() => { setSetupEffect(null); if (initialEffectSlug) onIntentHandled?.(); }} />
    : tab === 'text' ? <TextPanel {...ctx} textId={selection?.kind === 'text' ? selection.id : null} />
    : tab === 'music' ? <MusicPanel {...ctx} />
    : tab === 'video' ? <VideoPanel {...ctx} />
    : selection?.kind === 'clip' ? <ClipPanel key={selection.id} {...ctx} clipId={selection.id} />
    : selection?.kind === 'seam' ? <SeamPanel {...ctx} afterClipId={selection.afterClipId} />
    : <section className="sv-panel sv-panel-empty"><Clapperboard /><h2>Select a clip</h2><p>Click a photo on the timeline to change its length, add an effect or link it to the next photo. Click the marker between two photos to choose a transition.</p></section>;

  const inspector = (
    <div className="sv-inspector">
      <div className="sv-tabs" role="tablist" aria-label="Editor panels">
        {TABS.map(({ id, name, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            <Icon aria-hidden="true" /><span>{id === 'edit' && selection?.kind === 'seam' ? 'Transition' : name}</span>
          </button>
        ))}
      </div>
      {catalogError ? <p className="sv-inline-error" role="alert">Effects and music couldn’t load. Your timeline still saves; reopen the project to try again.</p> : null}
      {panel}
    </div>
  );

  const { locked } = useVideoBeta();
  const creationOn = !locked && Boolean(catalog?.creation?.enabled);
  const hasAnyClips = timeline.variants.some((v) => v.clips.length > 0);
  const canCreate = creationOn && hasAnyClips && !generating && !busy;
  // Clients see the price and choose credit or card first; staff renders are free and start at once.
  const run = (body?: { billing: VideoBillingChoice }) => onGenerate(draft.takeConfig(), body);
  const pay = async () => {
    if (locked) return;
    try {
      const url = await studioVideoService.checkout(workspace.id);
      if (url) window.location.assign(url);
      else setNotice('Payment is being confirmed. This updates on its own.');
    } catch {
      setNotice('Card checkout couldn’t open. Try Pay now again, or cancel and pay with credit.');
    }
  };
  const create = async () => {
    if (locked) return;
    setSelection(null);
    player.current?.pause();
    await draft.saveNow();
    let price: VideoPrice;
    try {
      price = await studioVideoService.price(workspace.id);
    } catch {
      setCheckout({ open: true, price: null, error: 'The price couldn’t be loaded. Try again in a moment.' });
      return;
    }
    if (!price.required) {
      void run().catch(() => undefined);
      return;
    }
    setCheckout({ open: true, price, error: null });
  };
  const confirmCheckout = async (billing: VideoBillingChoice) => {
    if (locked) return;
    try {
      await run({ billing });
      setCheckout({ open: false, price: null, error: null });
      if (billing.funding === 'card') await pay();
    } catch (reason) {
      // The price may have changed (for example a clip finished meanwhile): show the new one.
      const fresh = await studioVideoService.price(workspace.id).catch(() => null);
      setCheckout((current) => ({ open: true, price: fresh?.required ? fresh : current.price, error: reason instanceof Error ? reason.message : 'The video couldn’t be started.' }));
    }
  };

  const actions = (
    <>
      <Button variant="ghost" size="icon" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!draft.canUndo || generating} onClick={draft.undo}><Undo2 /></Button>
      <Button variant="ghost" size="icon" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!draft.canRedo || generating} onClick={draft.redo}><Redo2 /></Button>
      <Button data-variant="primary" disabled={!canCreate} onClick={() => void create()}
        title={!creationOn ? 'Video creation switches on soon. Your draft saves automatically.' : !hasAnyClips ? 'Add photos to the timeline first.' : generating ? 'Your video is being created.' : 'Generate AI clips and render every version'}>
        {generating ? <Loader2 className="sv-spin" /> : <Film />}{generating ? 'Creating…' : 'Create video'}
      </Button>
    </>
  );

  const status = draft.saveState === 'error' ? `${SAVE_LABEL.error} · ${draft.saveError ?? ''}` : `${SAVE_LABEL[draft.saveState]} · ${fmt(total)} · ${timeline.variants.length} video${timeline.variants.length > 1 ? 's' : ''}`;

  return (
    <EditorShell
      title="Video editor"
      badge={<VideoBetaPill />}
      notice={<VideoBetaNotice source="video_editor" />}
      subtitle="Listing Studio · Video"
      shootLabel={workspace.name}
      onBack={() => { void draft.saveNow(); onBack(); }}
      onChangeSource={onChangeMedia}
      actions={actions}
      status={busy && draft.saveState !== 'saving' ? 'Working…' : status}
      error={draft.saveState === 'error' ? draft.saveError : error}
      inspector={<div className="sv-lockable" data-locked={generating || undefined} aria-disabled={generating || undefined}>{inspector}</div>}
      assistant={canEdit && (
        <VideoRobbie key={instructionKey} panel={robbie} draftKey={instructionKey}
          seconds={variant.clips[scene].duration} canUndo={draft.canUndo}
          scene={scene} count={variant.clips.length} state={timeline} caption={variant.text[0]?.content}
          pause={() => player.current?.pause()} disabled={pausedEdits}
          edit={applyInstruction} undo={draft.undo} />
      )}
      filmstrip={
        <Timeline variant={variant} presets={catalog?.effects ?? []} media={mediaInfo} selection={selection} playhead={playhead} musicName={musicName}
          onSelect={select} onSeek={seek} onChange={change} onEffect={openEffects}
          onAddText={() => { setSelection(null); setTab('text'); }}
          onAddPhotos={() => setTab('photos')} locked={generating} />
      }
    >
      {stylesReady && styleOpen && <VideoStyleDialog initialSlug={initialStyleSlug} media={images} catalog={catalog} scenes={scenes}
        workspaceId={workspace.id} timeline={timeline} beforeUpload={draft.saveNow} onAudioUploaded={onRefresh}
        onClose={() => { setStyleOpen(false); onIntentHandled?.(); }}
        onApply={planned => {
          player.current?.pause();
          changeTimeline(current => ({ ...current, format: current.variants.length > 1 ? current.format : planned.format,
            variants: current.variants.map((item, i) => i === index ? planned.variants[0] : item) }));
          setSelection(null); setTab('edit'); seek(0);
          setStyleOpen(false); onIntentHandled?.(); setNotice(`${planned.variants[0].name} applied. Review your video before creating it.`);
        }} />}
      <div className="sv-stage">
        <div className="sv-stage-bar">
          <div className="sv-variants" role="tablist" aria-label="Videos">
            {timeline.variants.map((v, i) => (
              <span key={i} className="sv-variant" data-active={i === index || undefined}>
                <button type="button" role="tab" aria-selected={i === index} onClick={() => { setVariantIndex(i); setSelection(null); }}>{v.name}</button>
                {timeline.variants.length > 1 && i === index && !generating ? <button type="button" className="sv-variant-remove" aria-label={`Remove ${v.name}`} onClick={() => { update((t) => removeVariant(t, i)); setVariantIndex(Math.max(0, i - 1)); }}><X /></button> : null}
              </span>
            ))}
            {timeline.variants.length < 3 && !generating ? <button type="button" className="sv-variant-add" aria-label="Add another video" title="Add another video (copies this one)" onClick={() => { const r = addVariant(timeline, index); update(r.timeline); setVariantIndex(r.index); }}><Plus /></button> : null}
          </div>
          <div className="sv-stage-tools">
            {canEdit && <button {...robbie.button} className="sv-robbie-trigger" disabled={pausedEdits}>
              <Mark /><span>Robbie</span>
            </button>}
            {timeline.branding === 'both' && view === 'edit' ? (
              <div className="sv-segmented sv-segmented-small" aria-label="Preview copy">
                <button type="button" aria-pressed={previewBranded} onClick={() => setPreviewBranded(true)}>Branded</button>
                <button type="button" aria-pressed={!previewBranded} onClick={() => setPreviewBranded(false)}>Unbranded</button>
              </div>
            ) : null}
            {view === 'edit' ? <Button variant="outline" size="sm" onClick={() => void pick()} disabled={!images.length || generating || picking}>{picking ? <Loader2 className="sv-spin" /> : <Wand2 />}Pick for me</Button> : null}
            {view === 'edit' && stylesReady && <Button variant="outline" size="sm" onClick={() => { player.current?.pause(); setStyleOpen(true); }} disabled={!images.length || generating}><Clapperboard />Styles</Button>}
            {videoCount ? (
              <div className="sv-segmented sv-segmented-small" aria-label="View">
                <button type="button" aria-pressed={view === 'edit'} onClick={() => setView('edit')}>Edit</button>
                <button type="button" aria-pressed={view === 'videos'} onClick={() => setView('videos')}>Videos ({videoCount})</button>
              </div>
            ) : null}
          </div>
        </div>

        <CreateStatus workspace={workspace} busy={busy} locked={locked} onCancel={() => void onCancel().catch(() => undefined)} onRetry={() => void create()} onPay={() => void pay()} />
        <CreateCheckout open={checkout.open && !locked} price={checkout.price} busy={busy} error={checkout.error}
          onClose={() => setCheckout({ open: false, price: null, error: null })} onConfirm={(choice) => void confirmCheckout(choice)} />

        {view === 'videos' ? <VideoResults workspace={workspace} timeline={timeline} /> : null}

        {view === 'videos' ? null : variant.clips.length ? (
          <div className="sv-player-wrap" data-format={timeline.format}>
            <div className="sv-player" style={{ aspectRatio: `${width} / ${height}` }}>
              <Player
                ref={player}
                component={ListingVideo}
                inputProps={inputProps}
                durationInFrames={Math.max(1, plan.totalFrames)}
                fps={FPS}
                compositionWidth={width}
                compositionHeight={height}
                style={{ width: '100%', height: '100%' }}
                clickToPlay
                doubleClickToFullscreen
                acknowledgeRemotionLicense
              />
              {currentEffect || currentClip?.linkedToNext ? <span className="sv-effect-note"><Sparkles />{currentEffect ?? 'Linked to next photo'} · {currentGenerated ? 'AI clip' : currentPreset?.renderMode === 'render' ? 'Timeline preview' : 'AI motion on export'}</span> : null}
            </div>
            <div className="sv-transport">
              <button type="button" className="sv-play" aria-label={playing ? 'Pause' : 'Play'} onClick={() => player.current?.toggle()}>{playing ? <Pause /> : <Play />}</button>
              <span className="sv-time"><b>{fmt(playhead)}</b> / {fmt(total)}</span>
              {notice ? <span className="sv-notice" role="status">{notice}</span> : null}
            </div>
          </div>
        ) : (
          <div className="sv-stage-empty">
            <Images />
            <h2>Start with your photos</h2>
            <p>Add photos from the Photos panel, or let Pick for me build a tour-ordered sequence.</p>
            <div className="sv-actions-row"><Button onClick={() => setTab('photos')}>Add photos</Button><Button variant="outline" onClick={() => void pick()} disabled={!images.length || picking}>{picking ? <Loader2 className="sv-spin" /> : <Wand2 />}Pick for me</Button></div>
          </div>
        )}
      </div>
    </EditorShell>
  );
}
