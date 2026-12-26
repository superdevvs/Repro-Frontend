import { useVideoBeta, VideoBetaNotice, VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { EmptyState } from '@/components/ui/empty-state';
import { StudioImage } from '@/components/studio/v4/StudioImage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronLeft, Download, Play, RefreshCw, Settings2, Share2, Sparkles } from 'lucide-react';
import { InlineSpinner as Loader2 } from '@/components/ui/inline-spinner';
import { Button } from '@/components/ui/button';
import type { StudioRatio, V4Frame, V4Media, V4WorkspaceProps } from '@/components/studio/v4/types';
import { EditorShell, InspectorFact, InspectorSection, MediaFilmstrip } from './EditorShell';
import { FramePreparation, FramePreview } from './FramePreparation';
import { FeedbackEditor } from './FeedbackEditor';
import { VideoStyling } from './VideoStyling';
import { DEFAULT_REEL_LIMIT, FRAME_SECONDS, reelDuration } from '@/components/studio/v4/reelSelection';
import { currentPreparedFrame, isWorkspaceRunning, methodLabel, prepareMethod, RATIO_VALUES, selectedFrames } from './workspaceLogic';
import { useWorkspaceDraft } from './useWorkspaceDraft';
import { shareOutputs } from './shareOutput';
import { downloadWorkspaceOutput } from './downloadOutput';
import { MediaGenerationOverlay } from './MediaGenerationOverlay';

type Step = 'setup' | 'media' | 'prepare' | 'review' | 'style' | 'result';
const TITLES: Record<Step, string> = { setup: 'Output', media: 'Choose your story', prepare: 'Extend & crop frames', review: 'Prepared frames', style: 'Style your reel', result: 'Final review' };
const formatTime = (value: number) => `${Math.floor(value / 60).toString().padStart(2, '0')}:${Math.floor(value % 60).toString().padStart(2, '0')}`;

export function VideoWorkspace({ workspace, preset, busy, error, capabilities, onBack, onChangeMedia, onChangeMediaWithDraft, onSave, onPrepare, onGenerate, onRefine, onCancel, onRefresh, onDetect }: V4WorkspaceProps) {
  const { locked } = useVideoBeta();
  const media = workspace.media.filter(item => item.kind !== 'video');
  const { config, setConfig, dirty } = useWorkspaceDraft(workspace);
  const [step, setStep] = useState<Step>(workspace.outputs.some(output => output.kind === 'video' && output.url) ? 'result' : workspace.preparedFrames.length ? 'review' : 'setup');
  const [activeId, setActiveId] = useState(media[0]?.id || '');
  const [feedback, setFeedback] = useState<V4Media | null>(null);
  const [reviewed, setReviewed] = useState<Set<string>>(new Set(workspace.config.reviewedFrameIds || []));
  const [dimensions, setDimensions] = useState<Record<string, { width: number; height: number }>>({});
  const [selectedOutputId, setSelectedOutputId] = useState<string | null>(null);
  const [localError, setLocalError] = useState('');
  const [notice, setNotice] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [playback, setPlayback] = useState(0);
  const previousStatus = useRef(workspace.status);
  const video = useRef<HTMLVideoElement>(null);
  const running = isWorkspaceRunning(workspace.status);
  const frames = selectedFrames(config, media);
  const selectedIds = new Set(frames.map(frame => frame.mediaId));
  const active = media.find(item => item.id === activeId) || media[0];
  const activeFrame = frames.find(frame => frame.mediaId === active?.id);
  const maxScenes = Math.min(media.length, workspace.capabilities?.video?.maxFrames ?? DEFAULT_REEL_LIMIT);
  const validSelection = frames.length > 0 && frames.length <= maxScenes;
  const atLimit = frames.length >= maxScenes;
  const allSelected = frames.length === media.length;
  const sourceKey = JSON.stringify(workspace.media.map(item => item.id));
  const previousSources = useRef(sourceKey);
  useEffect(() => {
    if (previousSources.current !== sourceKey) {
      previousSources.current = sourceKey;
      setReviewed(new Set());
      setStep('media');
    }
  }, [sourceKey]);
  const prepared = useMemo(() => new Map(frames.map(frame => [frame.mediaId, config.ratio === workspace.config.ratio ? currentPreparedFrame(workspace.preparedFrames, frame.mediaId, frame.method, config.ratio) : undefined])), [workspace.preparedFrames, workspace.config.ratio, config.ratio, frames]);
  const readyFrames = frames.filter(frame => prepared.get(frame.mediaId));
  const reviewKey = (frame: V4Frame) => `${frame.mediaId}:${prepared.get(frame.mediaId)?.version}:${frame.method}:${config.ratio}`;
  const reviewedCount = frames.filter(frame => reviewed.has(reviewKey(frame))).length;
  const allPrepared = validSelection && readyFrames.length === frames.length;
  const allReviewed = allPrepared && reviewedCount === frames.length;
  const failedPreparation = workspace.status === 'failed' && !allPrepared;
  const generation = workspace.generation;
  const generationLabel = workspace.status === 'preparing' ? 'Preparing frames' : generation?.phase === 'rendering' ? 'Rendering video' : 'Generating video';
  const generationCopy = workspace.status === 'preparing' ? `${readyFrames.length} of ${frames.length} frames ready`
    : generation ? `${generation.completed} of ${generation.total} clips ready${generation.phase === 'rendering' ? '' : ` · ${generation.submitted} submitted`}` : undefined;
  const videoOutputs = workspace.outputs.filter(output => output.kind === 'video' && output.url && ['completed', 'ready'].includes(output.status)).sort((a, b) => b.version - a.version);
  const output = videoOutputs.find(item => item.id === selectedOutputId) || videoOutputs[0];
  const block = busy || running;
  const canPrepare = capabilities?.outpaint.ready !== false || !frames.some(frame => frame.method === 'extend');
  const canGenerate = capabilities?.presets[preset.id]?.ready !== false;

  useEffect(() => {
    if (workspace.status === 'completed' && previousStatus.current === 'generating') setStep('result');
    if (workspace.status === 'ready' && previousStatus.current === 'preparing') setStep('review');
    previousStatus.current = workspace.status;
  }, [workspace.status]);

  const perform = async (action: () => Promise<void>, after?: () => void) => {
    setLocalError(''); setNotice('');
    try { await action(); after?.(); } catch (reason) { setLocalError(reason instanceof Error ? reason.message : 'The job could not be started. Your choices are still saved here.'); }
  };
  const shareVideo = async () => {
    if (!output) return;
    const result = await shareOutputs(`${workspace.name} · Version ${output.version}`, [{ name: `${preset.name} · Version ${output.version}`, url: output.url }]);
    if (result !== 'cancelled') setNotice(result === 'shared' ? `Version ${output.version} shared.` : `Version ${output.version} link copied.`);
  };
  const downloadVideo = async () => {
    if (!output || downloading) return;
    setDownloading(true);
    try { await downloadWorkspaceOutput(workspace.id, output, `${workspace.name} ${preset.name}`); setNotice(`Download started for version ${output.version}.`); }
    finally { setDownloading(false); }
  };
  const changeMedia = () => onChangeMediaWithDraft ? onChangeMediaWithDraft(config) : onChangeMedia();
  const newFrame = (item: V4Media): V4Frame => ({
    mediaId: item.id, duration: FRAME_SECONDS,
    method: prepareMethod(dimensions[item.id]?.width || 0, dimensions[item.id]?.height || 0, config.ratio),
  });
  const changeScenes = (next: V4Frame[]) => {
    setConfig(current => ({ ...current, frames: next, duration: reelDuration(next.length), reviewedFrameIds: [] }));
    setReviewed(new Set());
  };
  const selectMedia = (item: V4Media) => {
    if (selectedIds.has(item.id)) {
      const next = frames.filter(frame => frame.mediaId !== item.id);
      changeScenes(next);
      setActiveId(next[0]?.mediaId ?? item.id);
    } else if (!atLimit) {
      changeScenes([...frames, newFrame(item)]);
      setActiveId(item.id);
    }
  };
  const chooseLength = (count: number) => {
    if (count > media.length || count > maxScenes || count === frames.length) return;
    const extra = media.filter(item => !selectedIds.has(item.id)).slice(0, Math.max(0, count - frames.length));
    const next = [...frames.slice(0, count), ...extra.map(newFrame)];
    changeScenes(next);
    if (!next.some(frame => frame.mediaId === activeId)) setActiveId(next[0].mediaId);
  };
  const changeRatio = (ratio: StudioRatio) => {
    setConfig(current => ({ ...current, ratio, reviewedFrameIds: [], frames: selectedFrames(current, media).map(frame => ({ ...frame, method: prepareMethod(dimensions[frame.mediaId]?.width || 0, dimensions[frame.mediaId]?.height || 0, ratio) })) }));
    setReviewed(new Set());
  };
  const move = (index: number, by: number) => {
    const next = [...frames]; const to = index + by; if (to < 0 || to >= next.length) return;
    [next[index], next[to]] = [next[to], next[index]]; setConfig(current => ({ ...current, frames: next }));
  };
  const focusScene = (id: string) => {
    setActiveId(id);
    if (step === 'result' && video.current) { const index = frames.findIndex(frame => frame.mediaId === id); if (index >= 0) video.current.currentTime = index * FRAME_SECONDS; }
  };
  const markReviewed = (frame: V4Frame) => { if (prepared.get(frame.mediaId)) setReviewed(previous => new Set([...previous, reviewKey(frame)])); };
  const goBack = () => {
    const previous: Record<Step, Step | null> = { setup: null, media: 'setup', prepare: 'media', review: 'prepare', style: 'review', result: 'review' };
    if (previous[step]) setStep(previous[step]!); else onBack();
  };
  const hasText = config.text.style !== 'none';
  const validStyle = !hasText || Boolean(config.text.title.trim() || config.text.subtitle.trim());

  const primary = failedPreparation && step === 'review' ? <Button data-variant="primary" disabled={locked || !validSelection || block || !canPrepare} onClick={() => void perform(() => onPrepare({ ...config, frames }), () => setStep('review'))}><RefreshCw />Retry frame preparation</Button> : step === 'setup' ? <Button data-variant="primary" disabled={!media.length || block} onClick={() => setStep('media')}>{frames.length ? `Choose ${frames.length} scenes` : 'Choose scenes'}</Button> : step === 'media' ? <Button data-variant="primary" disabled={!validSelection || block} onClick={() => void perform(async () => { if (dirty) await onSave(config); setStep('prepare'); })}>Use {frames.length} scenes</Button> : step === 'prepare' ? <Button data-variant="primary" disabled={locked || !validSelection || block || !canPrepare} onClick={() => void perform(() => onPrepare({ ...config, frames }), () => setStep('review'))}><Sparkles />Prepare {frames.length} frames</Button> : step === 'review' ? <Button data-variant="primary" disabled={!allReviewed || block} onClick={() => void perform(async () => { const next = { ...config, reviewedFrameIds: [...reviewed] }; await onSave(next); setConfig(next); setStep('style'); })}>Use {frames.length} frames</Button> : step === 'style' ? <Button data-variant="primary" disabled={locked || !allReviewed || !validStyle || block || !canGenerate} onClick={() => void perform(() => onGenerate({ ...config, frames }))}><Play />Generate {config.duration}s reel</Button> : output ? <Button data-variant="primary" disabled={downloading || block} onClick={() => void perform(downloadVideo)}>{downloading ? <Loader2 aria-hidden="true" className="" /> : <Download />}{downloading ? 'Preparing download…' : 'Download reel'}</Button> : <Button data-variant="primary" disabled>No output yet</Button>;
  const actions = running ? <><Button variant="outline" disabled={busy} onClick={() => void perform(onCancel)}>Cancel job</Button><Button data-variant="primary" disabled><Loader2 aria-hidden="true" className="" />{workspace.status === 'preparing' ? 'Preparing frames' : 'Generating reel'}</Button></> : <>{step !== 'setup' && step !== 'result' && <Button variant="outline" disabled={busy} onClick={goBack}><ChevronLeft />Back</Button>}{step === 'result' && output && <Button variant="outline" onClick={() => void perform(shareVideo)}><Share2 />Share reel</Button>}{primary}</>;

  const inspector = <>
    <InspectorSection title={step === 'result' ? 'Walkthrough review' : 'Selected preset'}>{step !== 'result' && <><StudioImage className="v4-inspector-preview" src={media[0]?.thumbnailUrl || media[0]?.url} alt="" /><strong className="v4-inspector-preset-name">{preset.name}</strong><p>{preset.description}</p></>}<InspectorFact label="Duration" value={`${config.duration} seconds`} /><InspectorFact label="Format" value={config.ratio} /><InspectorFact label="Story scenes" value={step === 'result' ? String(frames.length) : `${frames.length} / ${maxScenes}`} />{step === 'result' && <InspectorFact label="Playback" value={`${formatTime(playback)} / ${formatTime(config.duration)}`} />}</InspectorSection>
    {['result', 'review', 'prepare', 'style'].includes(step) && <Button variant="outline" disabled={block} onClick={() => setStep('media')}>Change scenes</Button>}
    {active && <InspectorSection title={active.name}>{activeFrame && <InspectorFact label="Preparation" value={methodLabel(activeFrame.method)} />}{['review', 'style', 'result'].includes(step) && <><StudioImage className="v4-inspector-preview" src={prepared.get(active.id)?.url || active.thumbnailUrl || active.url} alt={active.name} /><Button variant="outline" disabled={locked || block || !prepared.get(active.id)} onClick={() => setFeedback(active)}>Refine this frame</Button><Button variant="outline" disabled={block} onClick={() => setStep('prepare')}>Change preparation</Button>{step === 'review' && activeFrame && <Button variant="outline" disabled={!prepared.get(active.id) || reviewed.has(reviewKey(activeFrame)) || block} onClick={() => markReviewed(activeFrame)}><Check />{reviewed.has(reviewKey(activeFrame)) ? 'Reviewed' : 'Use this frame'}</Button>}</>}</InspectorSection>}
    {step === 'review' && <InspectorSection title="Frame review"><div className="v4-review-count">{reviewedCount}<span> / {frames.length}</span></div><p>Check every frame before generating motion.</p>{!allPrepared && <Button variant="outline" onClick={onRefresh}><RefreshCw />Refresh prepared frames</Button>}</InspectorSection>}
    {step === 'style' && <InspectorSection title="Composition"><InspectorFact label="Transitions" value={config.transition === 'none' ? 'No effect' : config.transition} /><InspectorFact label="Text" value={config.text.style === 'none' ? 'No text' : config.text.style} /><Button variant="outline" disabled={block} onClick={() => void perform(async () => { await onSave(config); setNotice('Styling saved.'); })}>Save styling</Button><div className="v4-inspector-note"><strong>Review before generating</strong>Generating creates a new video version from your selected frames and styling.</div></InspectorSection>}
    {step === 'result' && <><InspectorSection title="Versions">{videoOutputs.map(item => <button type="button" key={item.id} className="v4-version-row" aria-pressed={output?.id === item.id} onClick={() => setSelectedOutputId(item.id)}>{item.thumbnailUrl ? <StudioImage src={item.thumbnailUrl} alt="" /> : <Play size={20} />}<span>Version {item.version}</span>{output?.id === item.id && <Check size={14} />}</button>)}</InspectorSection><Button variant="outline" disabled={block} onClick={() => setStep('style')}><Settings2 />Edit styling</Button></>}
    <div className="v4-inspector-note"><strong>Originals stay intact</strong>Prepared images and generated videos are separate versions of your source media.</div>
  </>;

  if (!active) return <div className="v4-workspace-empty"><VideoBetaPill /><VideoBetaNotice source="video_editor" /><EmptyState icon="videos" title={<>Choose images for your video</>} size="compact" /><p>Start with property photos from a shoot or your uploads.</p><Button onClick={changeMedia}>Select media</Button></div>;

  const stripItems = (frames.length ? frames.map(frame => media.find(item => item.id === frame.mediaId)!).filter(Boolean) : media).map(item => ({ id: item.id, name: item.name, url: prepared.get(item.id)?.url || item.thumbnailUrl || item.url, detail: '0:05' }));
  return <><EditorShell badge={<VideoBetaPill />} notice={<VideoBetaNotice source="video_editor" />} title={TITLES[step]} subtitle={step === 'media' ? `${frames.length} of ${maxScenes} scenes · ${frames.length * FRAME_SECONDS}s` : `${preset.name} · ${['setup', 'prepare'].includes(step) ? 'Create' : step === 'result' ? 'Deliver' : 'Refine'}`} shootLabel={workspace.name} onBack={goBack} onChangeSource={changeMedia} actions={actions} status={running ? workspace.status : notice || (step === 'media' ? preset.name : `${frames.length} scenes · ${config.duration}s`)} error={localError || error || workspace.error} inspector={inspector} filmstrip={<MediaFilmstrip items={stripItems} selectedId={active.id} onSelect={focusScene} label={frames.length ? 'Story scenes' : 'Source images'} />}>
    {notice && <p className="v4-workspace-notice" role="status">{notice}</p>}
    {!running && step === 'prepare' && frames.length > 12 && <div className="v4-prep-note">
      <strong>{frames.length} photos · {formatTime(config.duration)} total</strong>
      <p>Each scene can use AI credits for framing and motion. Review your selection before preparing the reel.</p>
    </div>}
    {failedPreparation && <div className="v4-prep-note" role="status"><strong>Frame preparation stopped</strong><p>{readyFrames.length} of {frames.length} frames are ready. Retry to finish preparation; completed frames stay saved.</p></div>}
    {!canPrepare && (step === 'prepare' || failedPreparation) && <p className="v4-prep-note">AI Extend is not available right now. Choose Crop or Fit for these frames, or try again after the service is configured.</p>}
    {running ? <div className="v4-video-generation"><div className="v4-video-generation-preview" style={{ aspectRatio: RATIO_VALUES[config.ratio], maxWidth: `${RATIO_VALUES[config.ratio] * 65}dvh` }}>
      {workspace.status === 'generating' && output ? <video src={output.url} poster={output.thumbnailUrl || prepared.get(active.id)?.url || active.thumbnailUrl} aria-label="Previous video version" muted playsInline preload="metadata" /> : <StudioImage src={(workspace.status === 'generating' ? prepared.get(active.id)?.url : undefined) || active.url} alt={`${active.name}, generation preview`} />}
      <MediaGenerationOverlay progress={workspace.progress} label={generationLabel} detail={generationCopy} onRefresh={onRefresh} />
    </div></div> :
    step === 'setup' ? <div className="v4-video-setup"><FramePreview media={active} method="crop" ratio={config.ratio} /><div className="v4-video-setup-controls"><h2>How will you share it?</h2><div className="v4-field">
      <strong>{frames.length} scenes · {frames.length * FRAME_SECONDS}s</strong>
      <p className="v4-muted">Choose any of your {media.length} photos. Each adds {FRAME_SECONDS} seconds to your reel.</p>
      {media.length > maxScenes && <p className="v4-muted">This workspace supports {maxScenes} scenes per reel. Swap scenes on the next step.</p>}
      {media.length >= 3 && <div className="v4-choice-row" role="group" aria-label="Quick lengths">
        {[3, 6, 9, 12, 18, 24].filter(count => count <= maxScenes && count <= media.length).map(count =>
          <Button key={count} variant="outline" aria-pressed={frames.length === count} onClick={() => chooseLength(count)}>{count * FRAME_SECONDS}s</Button>)}
      </div>}
    </div><div className="v4-field">Format<div className="v4-format-grid">{(Object.keys(RATIO_VALUES) as StudioRatio[]).map(ratio => <button key={ratio} type="button" aria-pressed={config.ratio === ratio} onClick={() => changeRatio(ratio)}><span style={{ aspectRatio: RATIO_VALUES[ratio] }} /><strong>{ratio}</strong><small>{{ '9:16': 'Reels / Shorts', '16:9': 'YouTube / MLS', '1:1': 'Social', '4:5': 'Instagram' }[ratio]}</small></button>)}</div></div><div className="v4-prep-note"><strong>Review framing before generation</strong><p>Choose the story, prepare each crop or extension, then review the results.</p></div></div></div> : step === 'media' ? <>
      <div className="v4-gallery-toolbar">
        <div>
          <h2 aria-live="polite">{frames.length} of {maxScenes} scenes selected · {frames.length * FRAME_SECONDS}s</h2>
          <p className="v4-muted">{allSelected ? 'All photos are selected. Deselect any you want to leave out.' : atLimit ? `This reel fits ${maxScenes} photos. Deselect a scene to swap it.` : `Select photos in story order. Each adds ${FRAME_SECONDS} seconds.`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {frames.length > 0 && <Button variant="ghost" disabled={block} onClick={() => changeScenes([])}>Clear scenes</Button>}
          {!atLimit && <Button variant="outline" disabled={block} onClick={() => chooseLength(maxScenes)}>
            {maxScenes === media.length ? 'Select all scenes' : `Select ${maxScenes} scenes`}
          </Button>}
          <Button variant="outline" disabled={block} onClick={changeMedia}>Add media</Button>
        </div>
      </div>
      <div className="v4-scene-selection">{media.map(item =>
        <button type="button" className="v4-scene-choice disabled:opacity-50" aria-pressed={selectedIds.has(item.id)} key={item.id}
          disabled={block || (atLimit && !selectedIds.has(item.id))} onClick={() => selectMedia(item)}>
          <StudioImage src={item.thumbnailUrl || item.url} alt={item.name} loading="lazy" onLoad={event => { const width = event.currentTarget.naturalWidth, height = event.currentTarget.naturalHeight; setDimensions(current => current[item.id]?.width === width && current[item.id]?.height === height ? current : { ...current, [item.id]: { width, height } }); }} /><span>{item.name}</span><i>{selectedIds.has(item.id) ? frames.findIndex(frame => frame.mediaId === item.id) + 1 : atLimit ? '–' : '+'}</i>
        </button>)}
      </div>{frames.length > 0 && <div className="v4-story-order"><h2>Your sequence · {frames.length * FRAME_SECONDS}s</h2>{frames.map((frame, index) => <div key={frame.mediaId}><span>{String(index + 1).padStart(2, '0')}</span><strong>{media.find(item => item.id === frame.mediaId)?.name}</strong><small>{formatTime(index * FRAME_SECONDS)}–{formatTime((index + 1) * FRAME_SECONDS)}</small><Button variant="ghost" size="icon" aria-label={`Move scene ${index + 1} earlier`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp /></Button><Button variant="ghost" size="icon" aria-label={`Move scene ${index + 1} later`} disabled={index === frames.length - 1} onClick={() => move(index, 1)}><ArrowDown /></Button></div>)}</div>}</> : step === 'prepare' ? <FramePreparation media={media} frames={frames} ratio={config.ratio} onChange={next => { setConfig(current => ({ ...current, frames: next, reviewedFrameIds: [] })); setReviewed(new Set()); }} /> : step === 'review' ? <><div className="v4-gallery-toolbar"><div><h2>{readyFrames.length} prepared frames</h2><p className="v4-muted">Review every image. Select a frame to refine or use it.</p></div><span className="v4-muted">{config.ratio} · {config.duration}s</span></div><div className="v4-prepared-row">{frames.map((frame, index) => { const item = media.find(source => source.id === frame.mediaId)!; const result = prepared.get(item.id); return <article key={item.id} className="v4-prepared-card" data-active={active.id === item.id}><button type="button" className="v4-prepared-image-button" onClick={() => setActiveId(item.id)}>{result ? <FramePreview media={item} method={frame.method} ratio={config.ratio} resultUrl={result.url} /> : <div className="v4-frame-pending" style={{ aspectRatio: RATIO_VALUES[config.ratio] }}><RefreshCw /><span>Waiting for prepared frame</span></div>}</button><div className="v4-card-caption"><strong>{String(index + 1).padStart(2, '0')} {item.name}</strong><small>0:05</small></div><p>{methodLabel(frame.method)}{result ? ` · V${result.version}` : ''}</p><div className="v4-prepared-actions"><Button variant="outline" disabled={locked || !result || block} onClick={() => setFeedback(item)}>Refine</Button><Button variant="outline" aria-pressed={reviewed.has(reviewKey(frame))} disabled={!result || block} onClick={() => markReviewed(frame)}><Check />{reviewed.has(reviewKey(frame)) ? 'Reviewed' : 'Use frame'}</Button></div></article>; })}</div></> : step === 'style' ? <VideoStyling config={config} onChange={setConfig} media={active} preparedUrl={prepared.get(active.id)?.url} /> :
    <div className="v4-video-result">{output ? <><video ref={video} key={output.id} src={output.url} poster={output.thumbnailUrl} controls playsInline preload="metadata" style={{ aspectRatio: RATIO_VALUES[config.ratio] }} onTimeUpdate={event => setPlayback(event.currentTarget.currentTime)} /><div className="v4-video-result-caption"><span>Version {output.version}</span><span>{config.ratio} · {config.duration}s</span></div></> : <div className="v4-workspace-empty"><EmptyState icon="videos" title={<>No video output yet</>} size="compact" /><p>Generate the reel after reviewing every prepared frame.</p><Button onClick={() => setStep('review')}>Review frames</Button></div>}</div>}
  </EditorShell>{!locked && feedback && <FeedbackEditor key={feedback.id} mediaId={feedback.id} name={feedback.name} imageUrl={prepared.get(feedback.id)?.url || feedback.url} busy={block} referenceMedia={media} referenceImagesEnabled={capabilities?.revision.referenceImages} revisionReady={capabilities?.revision.ready ?? true} unavailableReason={capabilities?.revision.reason} onClose={() => setFeedback(null)} onSubmit={async value => { await onRefine(value); setReviewed(current => new Set([...current].filter(key => !key.startsWith(`${feedback.id}:`)))); setStep('review'); }} onDetect={onDetect} />}</>;
}
