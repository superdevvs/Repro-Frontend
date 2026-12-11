import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { StudioImage } from '@/components/studio/v4/StudioImage';
import type { V4Media } from '@/components/studio/v4/types';
import { studioError } from '@/services/studioWorkspaceService';
import { needsEffectSetup } from '../effectInputs';
import { scenePhotos } from '../pickForMe';
import { studioVideoService, type VideoAudioAsset } from '../studioVideoService';
import type { PhotoScene, VideoCatalog, VideoTimeline } from '../types';
import { planVideoStyle, type VideoStylePhoto } from '../videoStylePlanner';
import { findVideoStyle, VIDEO_STYLES, VIDEO_STYLE_FIELDS, VIDEO_STYLE_PHOTO_TAGS, type VideoStyleField, type VideoStylePhotoTag } from '../videoStyles';
import './video-style-dialog.css';

interface Props {
  initialSlug?: string | null;
  media: V4Media[];
  catalog: VideoCatalog | null;
  scenes: Record<string, PhotoScene> | null;
  workspaceId: string;
  timeline: VideoTimeline;
  onClose: () => void;
  onApply: (planned: VideoTimeline) => void;
  beforeUpload: () => Promise<void>;
  onAudioUploaded: () => void | Promise<unknown>;
}

function parseCaptionCues(text: string) {
  const cues: { start: number; content: string }[] = [];
  let invalid = false;
  for (const line of text.split('\n').map(line => line.trim()).filter(Boolean)) {
    const match = /^(\d{1,2}):([0-5]\d)\s+(.+)$/.exec(line);
    if (!match || match[3].length > 120 || cues.length >= 30) { invalid = true; continue; }
    cues.push({ start: Number(match[1]) * 60 + Number(match[2]), content: match[3] });
  }
  return { cues, invalid };
}

export function VideoStyleDialog({ initialSlug, media, catalog, scenes, workspaceId, timeline, onClose, onApply, beforeUpload, onAudioUploaded }: Props) {
  const [slug, setSlug] = useState(() => findVideoStyle(initialSlug ?? '')?.slug ?? VIDEO_STYLES[0].slug);
  const [fields, setFields] = useState<Partial<Record<VideoStyleField, string>>>({});
  const [details, setDetails] = useState<Record<string, Partial<VideoStylePhoto>>>({});
  const [track, setTrack] = useState('');
  const [uploadId, setUploadId] = useState('');
  const [bpm, setBpm] = useState('');
  const [captions, setCaptions] = useState('');
  const [heroSlug, setHeroSlug] = useState('');
  const [audio, setAudio] = useState<VideoAudioAsset[]>([]);
  const [uploading, setUploading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const style = findVideoStyle(slug) ?? VIDEO_STYLES[0];
  const requirements = style.requirements ?? [];
  const needsNarration = requirements.some(input => input.kind === 'narration');
  const needsBeatTrack = requirements.some(input => input.kind === 'soundtrack');
  const neededLevel = requirements.some(input => input.kind === 'level');
  const neededUnit = requirements.some(input => input.kind === 'unit');
  const needsDate = requirements.some(input => input.kind === 'capture-date');
  const plans = media.filter(item => details[item.id]?.tags?.includes('floor-plan'));
  const wantsAudio = needsNarration || needsBeatTrack;
  useEffect(() => {
    if (!wantsAudio) return;
    let active = true;
    studioVideoService.audioLibrary(workspaceId).then(result => {
      if (active) setAudio(result.assets);
    }).catch(reason => { if (active) setAudioError(studioError(reason)); });
    return () => { active = false; };
  }, [workspaceId, wantsAudio]);

  const photos = useMemo(() => scenePhotos(media.map(item => item.id), scenes)
    .map(photo => ({ ...photo, ...details[photo.mediaId] })), [media, scenes, details]);
  const chosenAudio = audio.find(item => item.id === uploadId);
  const selectedTrack = catalog?.music.find(item => item.slug === track);
  const heroEffects = catalog?.effects.filter(effect => !needsEffectSetup(effect)) ?? [];
  const heroEffect = heroEffects.find(effect => effect.slug === heroSlug);
  const captionRows = parseCaptionCues(captions);
  const soundtrack = needsBeatTrack && chosenAudio
    ? { uploadId: chosenAudio.id, bpm: Number(bpm) || undefined }
    : selectedTrack ? { trackId: selectedTrack.slug, bpm: selectedTrack.bpm } : undefined;
  const plan = planVideoStyle(style, photos, {
    fields, soundtrack,
    narration: needsNarration && chosenAudio ? { uploadId: chosenAudio.id, durationSeconds: chosenAudio.durationSeconds, captions: captionRows.cues } : undefined,
    heroEffect,
    effects: catalog?.effects,
  });
  const preview = plan.timeline.variants[0];
  const format = timeline.variants.length > 1 ? timeline.format : plan.timeline.format;
  const requestedFields = [...new Set([...requirements.flatMap(requirement => requirement.kind === 'field' ? [requirement.field] : []), ...(style.optionalFields ?? [])])];
  const mediaById = new Map(media.map(item => [item.id, item]));
  const changePhoto = (id: string, patch: Partial<VideoStylePhoto>) => setDetails(previous => ({ ...previous, [id]: { ...previous[id], ...patch } }));

  const upload = async (file: File) => {
    if (file.size > 20 * 1024 * 1024) { setAudioError('Choose an audio file up to 20 MB.'); return; }
    setUploading(true);
    setAudioError(null);
    try {
      await beforeUpload();
      const library = await studioVideoService.audioLibrary(workspaceId);
      const added = await studioVideoService.uploadAudio(workspaceId, file, library.version);
      await onAudioUploaded();
      setAudio([...library.assets, added]);
      setUploadId(added.id);
      setTrack('');
    } catch (reason) { setAudioError(studioError(reason)); }
    finally { setUploading(false); }
  };

  return <Dialog open onOpenChange={open => { if (!open && !uploading) onClose(); }}>
    <DialogContent className="sv-style-dialog">
      <DialogTitle>Apply a video style</DialogTitle>
      <DialogDescription>Review the sequence before replacing this video’s edit. You can undo the change.</DialogDescription>
      <div className="sv-style-dialog-body">
        <label className="sv-effect-input">Style
          <select value={slug} onChange={event => setSlug(event.currentTarget.value)}>
            {VIDEO_STYLES.map(entry => <option key={entry.slug} value={entry.slug}>{entry.name}</option>)}
          </select>
        </label>
        <p className="sv-muted">{style.description}</p>
        {requestedFields.map(field => <label key={field} className="sv-effect-input">{VIDEO_STYLE_FIELDS[field]}
          <input maxLength={120} value={fields[field] ?? ''} onChange={event => {
            const text = event.currentTarget.value;
            setFields(previous => ({ ...previous, [field]: text }));
          }} />
        </label>)}
        {style.slug === 'motion-hero' && <label className="sv-effect-input">Opening effect
          <select value={heroSlug} onChange={event => setHeroSlug(event.currentTarget.value)}>
            <option value="">Photo motion only</option>
            {heroEffects.map(effect => <option key={effect.slug} value={effect.slug}>{effect.name}{effect.renderMode === 'render' ? '' : ' (one AI clip)'}</option>)}
          </select>
        </label>}
        {needsBeatTrack && <label className="sv-effect-input">Track with beat timing
          <select value={track} onChange={event => { setTrack(event.currentTarget.value); setUploadId(''); }}>
            <option value="">Choose a catalog track</option>
            {catalog?.music.filter(item => (item.bpm ?? 0) > 0 && item.previewUrl !== null).map(item => (
              <option key={item.slug} value={item.slug}>{item.name} · {item.bpm} BPM</option>
            ))}
          </select>
        </label>}
        {wantsAudio && <>
          <label className="sv-effect-input">{needsNarration ? 'Project narration' : 'Uploaded soundtrack'}
            <select value={uploadId} disabled={uploading} onChange={event => { setUploadId(event.currentTarget.value); setTrack(''); }}>
              <option value="">Choose an uploaded file</option>
              {audio.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="sv-effect-input">{uploading ? 'Uploading audio…' : 'Upload audio'}
            <input type="file" accept=".mp3,.m4a,.aac,.wav,.flac" disabled={uploading}
              onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) void upload(file); }} />
          </label>
          {audioError && <p role="alert" className="sv-inline-error">{audioError}</p>}
          {needsBeatTrack && chosenAudio && <label className="sv-effect-input">Track BPM
            <input type="number" min={30} max={300} value={bpm} onChange={event => setBpm(event.currentTarget.value)} />
          </label>}
          {needsNarration && <label className="sv-effect-input">Caption cues (optional)
            <textarea rows={3} placeholder={'0:05 Step into the main living room\n0:12 The kitchen opens to the dining area'} value={captions} onChange={event => setCaptions(event.currentTarget.value)} />
            {captionRows.invalid && <small role="alert">Enter up to 30 cues, each as minutes:seconds followed by up to 120 characters.</small>}
          </label>}
        </>}
        <details className="sv-style-photo-details" open={requirements.some(input => input.kind === 'tag') || neededLevel || neededUnit || needsDate || undefined}>
          <summary>Label project photos</summary>
          {media.map(item => <div key={item.id} className="sv-style-photo-row">
            <StudioImage src={item.thumbnailUrl || item.url} alt="" loading="lazy" />
            <div><strong>{item.name}</strong>
              <label className="sv-effect-input">Photo detail
                <select aria-label={`Photo detail for ${item.name}`} value={details[item.id]?.tags?.[0] ?? ''} onChange={event => {
                  const tag = event.currentTarget.value as VideoStylePhotoTag | '';
                  changePhoto(item.id, { tags: tag ? [tag] : [] });
                }}>
                  <option value="">Automatic or unspecified</option>
                  {Object.entries(VIDEO_STYLE_PHOTO_TAGS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
              {neededLevel && <label className="sv-effect-input">Floor <input maxLength={40} value={details[item.id]?.level ?? ''} onChange={event => changePhoto(item.id, { level: event.currentTarget.value })} /></label>}
              {neededUnit && <label className="sv-effect-input">Unit <input maxLength={40} value={details[item.id]?.unit ?? ''} onChange={event => changePhoto(item.id, { unit: event.currentTarget.value })} /></label>}
              {needsDate && <label className="sv-effect-input">Capture date <input type="date" value={details[item.id]?.capturedAt ?? ''} onChange={event => changePhoto(item.id, { capturedAt: event.currentTarget.value })} /></label>}
              {style.slug === 'floor-plan-tour' && plans.length > 0 && !plans.some(planPhoto => planPhoto.id === item.id) && <FloorPlanMapping
                plans={plans} value={details[item.id]?.floorPlan} onChange={floorPlan => changePhoto(item.id, { floorPlan })} />}
            </div>
          </div>)}
        </details>
        <section aria-label="Shot plan" className="sv-style-storyboard">
          <h3>Shot plan</h3>
          <p className="sv-muted">{preview.clips.length} shots · {format === 'portrait' ? 'Portrait' : 'Landscape'}
            {timeline.variants.length > 1 && format !== plan.timeline.format ? ' · Uses this project’s format' : ''}</p>
          <ol>
            {preview.clips.map(clip => <li key={clip.id}>{mediaById.get(clip.mediaId)?.name ?? 'Photo'} <span>{clip.duration.toFixed(1)}s</span></li>)}
          </ol>
          {plan.missingInputs.length > 0 && <ul aria-label="Required inputs" className="sv-style-requirements">
            {plan.missingInputs.map(input => <li key={input}>{input}</li>)}
          </ul>}
        </section>
      </div>
      <DialogFooter><Button type="button" onClick={() => onApply({ ...plan.timeline, format })}
        disabled={uploading || !!plan.missingInputs.length || (needsNarration && captionRows.invalid)}>Apply to timeline</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function FloorPlanMapping({ plans, value, onChange }: {
  plans: V4Media[];
  value?: VideoStylePhoto['floorPlan'];
  onChange: (value?: VideoStylePhoto['floorPlan']) => void;
}) {
  const plan = plans.find(item => item.id === value?.mediaId);
  return <>
    <label className="sv-effect-input">Room highlight (optional)
      <select value={value?.mediaId ?? ''} onChange={event => {
        const mediaId = event.currentTarget.value;
        onChange(mediaId ? { mediaId } : undefined);
      }}>
        <option value="">No floor-plan highlight</option>
        {plans.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    {value && plan && <>
      <div className="sv-style-plan-image" role="presentation" onClick={event => {
        const size = event.currentTarget.getBoundingClientRect();
        const normalize = (point: number) => Math.max(0, Math.min(1, point));
        onChange({ ...value, anchor: { x: normalize((event.clientX - size.left) / size.width), y: normalize((event.clientY - size.top) / size.height) } });
      }}>
        <StudioImage src={plan.thumbnailUrl || plan.url} alt={plan.name} loading="lazy" />
        {value.anchor && <span aria-hidden="true" className="sv-effect-point-marker" style={{ left: `${value.anchor.x * 100}%`, top: `${value.anchor.y * 100}%` }}>1</span>}
      </div>
      <fieldset className="sv-effect-point-fields">
        <legend>Room position on plan</legend>
        {(['x', 'y'] as const).map(axis => <label key={axis}>{axis.toUpperCase()} %
          <input type="number" min={0} max={100} value={value.anchor ? Math.round(value.anchor[axis] * 100) : ''} onChange={event => {
            const number = event.currentTarget.valueAsNumber;
            if (Number.isFinite(number)) onChange({ ...value, anchor: { ...(value.anchor ?? { x: .5, y: .5 }), [axis]: Math.max(0, Math.min(100, number)) / 100 } });
          }} />
        </label>)}
      </fieldset>
      <label className="sv-effect-input">Room label <input maxLength={80} value={value.label ?? ''}
        onChange={event => onChange({ ...value, label: event.currentTarget.value })} /></label>
    </>}
  </>;
}
