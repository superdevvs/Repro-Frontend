import { useEffect, useState } from 'react';
import { Thumbnail } from '@remotion/player';
import { AbsoluteFill, Img } from 'remotion';
import { ArrowLeft, ArrowRight, Copy, Link2, Plus, Sparkles, Trash2, Unlink2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StudioImage } from '@/components/studio/v4/StudioImage';
import type { V4Media } from '@/components/studio/v4/types';
import { addClips, duplicateClip, effectBlockReason, linkBlockReason, moveClip, removeClip, setClipDuration, setEffect, setLinked, setTransition, snapToBeats } from '../timeline';
import { EffectThumb } from '../EffectThumb';
import { removeText, setAudio, updateText } from '../editorOps';
import { TextItem, type BrandCard } from '../compositions/textStyles';
import type { MusicTrack, PhotoScene, TimelineVariant, VideoBranding, VideoCatalog, VideoFormat, VideoResolution, VideoTimeline } from '../types';
import { EFFECT_CATEGORIES, FULL_FRAME_STYLES, TEXT_POSITIONS, TEXT_STYLE_LABELS, TRANSITION_LABELS } from './labels';
import type { Selection } from './Timeline';
import { EffectSetup } from './EffectSetup';

export interface PanelContext {
  timeline: VideoTimeline;
  variant: TimelineVariant;
  catalog: VideoCatalog | null;
  media: V4Media[];
  urls: Record<string, string>;
  brand: BrandCard | null;
  selection: Selection;
  select: (selection: Selection) => void;
  change: (updater: (variant: TimelineVariant) => TimelineVariant, coalesce?: boolean) => void;
  changeTimeline: (updater: (timeline: VideoTimeline) => VideoTimeline, coalesce?: boolean) => void;
  playhead: number;
  addTextAt: (style: string) => void;
  onChangeMedia: () => void;
  onAddPhotos: () => void;
  /** Open the effects library for one clip. */
  openEffects: (clipId: string) => void;
  /** What each photo shows, once loaded; effects that need the other kind of shot are disabled. */
  scenes: Record<string, PhotoScene> | null;
  loadScenes: () => Promise<unknown>;
}

const placeOf = (ctx: PanelContext, mediaId: string): 'interior' | 'exterior' | 'unknown' => {
  const found = ctx.scenes?.[mediaId];
  return found?.place && found.confidence !== 'low' ? found.place : 'unknown';
};

const presetsOf = (ctx: PanelContext) => ctx.catalog?.effects ?? [];

const effectNameOf = (clip: TimelineVariant['clips'][number], presets: VideoCatalog['effects']): string | null => {
  if (!clip.effect) return null;
  if ('prompt' in clip.effect) return 'AI Motion';
  const slug = clip.effect.preset;
  return presets.find((p) => p.slug === slug)?.name ?? 'Effect';
};

/* ---------- Photos ---------- */

export function PhotosPanel(ctx: PanelContext) {
  const images = ctx.media.filter((m) => m.kind !== 'video');
  const used = new Map<string, number>();
  ctx.variant.clips.forEach((c) => used.set(c.mediaId, (used.get(c.mediaId) ?? 0) + 1));
  const selection = ctx.selection;
  const selectedIndex = selection?.kind === 'clip' ? ctx.variant.clips.findIndex((c) => c.id === selection.id) : -1;
  const add = (id: string) => ctx.change((v) => addClips(v, [id], selectedIndex >= 0 ? selectedIndex + 1 : v.clips.length));
  return (
    <section className="sv-panel">
      <header className="sv-panel-head">
        <h2>Photos</h2>
        <p>{selectedIndex >= 0 ? `Adds after clip ${selectedIndex + 1}.` : 'Adds to the end of the video.'} A photo can appear more than once.</p>
      </header>
      <div className="sv-photo-grid">
        {images.map((m) => (
          <button key={m.id} type="button" className="sv-photo" onClick={() => add(m.id)} aria-label={`Add ${m.name}`}>
            <StudioImage src={m.thumbnailUrl || m.url} alt="" loading="lazy" />
            {used.get(m.id) ? <span className="sv-photo-used">{used.get(m.id)}×</span> : null}
            <span className="sv-photo-add" aria-hidden="true"><Plus /></span>
          </button>
        ))}
      </div>
      <Button variant="outline" onClick={ctx.onChangeMedia}>Choose different photos</Button>
    </section>
  );
}

/* ---------- Clip ---------- */

export function ClipPanel(ctx: PanelContext & { clipId: string }) {
  const index = ctx.variant.clips.findIndex((c) => c.id === ctx.clipId);
  const clip = ctx.variant.clips[index];
  const presets = presetsOf(ctx);
  const [notice, setNotice] = useState<string | null>(null);
  if (!clip) return null;
  const media = ctx.media.find((m) => m.id === clip.mediaId);
  const linkReason = linkBlockReason(ctx.variant, index, presets);
  const effectName = effectNameOf(clip, presets);

  return (
    <section className="sv-panel">
      <header className="sv-panel-head sv-clip-head">
        <StudioImage src={media?.thumbnailUrl || media?.url} alt="" />
        <div><h2>Clip {index + 1}</h2><p>{media?.name}</p></div>
      </header>

      <div className="sv-field">
        <label htmlFor="sv-clip-length">Length <output>{clip.duration.toFixed(1)}s</output></label>
        <input id="sv-clip-length" type="range" min={1.5} max={15} step={0.1} value={clip.duration}
          onChange={(e) => ctx.change((v) => setClipDuration(v, clip.id, Number(e.target.value)), true)} />
        {ctx.variant.audio?.beatSync && ctx.variant.audio.trackId ? (
          <button type="button" className="sv-link-button" onClick={() => {
            const beats = ctx.catalog?.music.find((t) => t.slug === ctx.variant.audio?.trackId);
            if (!beats?.bpm) return;
            const grid = Array.from({ length: 400 }, (_, i) => (i * 60) / beats.bpm!);
            ctx.change((v) => { const snapped = snapToBeats(v.clips.map((x) => x.duration), grid); return { ...v, clips: v.clips.map((c, i) => ({ ...c, duration: snapped[i] })) }; });
          }}>Snap every cut to the beat</button>
        ) : null}
      </div>

      <div className="sv-actions-row">
        <Button variant="outline" size="sm" disabled={index === 0} onClick={() => ctx.change((v) => moveClip(v, index, index - 1))} aria-label="Move earlier"><ArrowLeft /></Button>
        <Button variant="outline" size="sm" disabled={index === ctx.variant.clips.length - 1} onClick={() => ctx.change((v) => moveClip(v, index, index + 1))} aria-label="Move later"><ArrowRight /></Button>
        <Button variant="outline" size="sm" onClick={() => ctx.change((v) => duplicateClip(v, clip.id))}><Copy />Duplicate</Button>
        <Button variant="outline" size="sm" onClick={() => { ctx.change((v) => removeClip(v, clip.id)); ctx.select(null); }}><Trash2 />Remove</Button>
      </div>

      <div className="sv-field">
        <span className="sv-field-label">Link to next photo</span>
        <button type="button" className="sv-toggle-row" aria-pressed={clip.linkedToNext} disabled={!clip.linkedToNext && Boolean(linkReason)}
          onClick={() => { const r = setLinked(ctx.variant, clip.id, !clip.linkedToNext, presets); if (r.error) setNotice(r.error); else { setNotice(null); ctx.change(() => r.variant); } }}>
          {clip.linkedToNext ? <Link2 /> : <Unlink2 />}
          <span><b>{clip.linkedToNext ? 'Linked' : 'Not linked'}</b><small>{linkReason && !clip.linkedToNext ? linkReason : 'The camera moves continuously into the next photo, with no visible cut.'}</small></span>
        </button>
        {notice ? <p className="sv-inline-error" role="alert">{notice}</p> : null}
      </div>

      <div className="sv-field">
        <span className="sv-field-label">Effect</span>
        <button type="button" className="sv-toggle-row" onClick={() => ctx.openEffects(clip.id)}>
          <Sparkles />
          <span><b>{effectName ?? 'No effect'}</b><small>{effectName ? 'Change or remove the effect' : 'Choose from the effects library or describe your own motion'}</small></span>
        </button>
      </div>
    </section>
  );
}

/* ---------- Effects ---------- */

/** The whole effects library in one place, applied to the clip that is selected or playing. */
export function EffectsPanel(ctx: PanelContext & { clipId: string | null; initialPreset?: string | null; onSetupDone?: () => void }) {
  const presets = presetsOf(ctx);
  const index = ctx.variant.clips.findIndex((c) => c.id === ctx.clipId);
  const clip = ctx.variant.clips[index];
  const [setupSlug, setSetupSlug] = useState(ctx.initialPreset ?? null);
  const [search, setSearch] = useState('');
  const { loadScenes } = ctx;
  useEffect(() => { void loadScenes(); }, [loadScenes]);
  if (!clip) {
    return (
      <section className="sv-panel sv-panel-empty">
        <Sparkles /><h2>Effects</h2>
        <p>Add photos to the timeline first. Then pick a photo and choose how it comes alive: a reveal, a moving detail, or your own motion.</p>
        <Button size="sm" onClick={ctx.onAddPhotos}><Plus />Add photos</Button>
      </section>
    );
  }
  const media = ctx.media.find((m) => m.id === clip.mediaId);
  const place = placeOf(ctx, clip.mediaId);
  const current = clip.effect && 'preset' in clip.effect ? clip.effect.preset : null;
  const setup = presets.find(preset => preset.slug === setupSlug && preset.input && !effectBlockReason(preset, place));
  const prompt = clip.effect && 'prompt' in clip.effect ? clip.effect.prompt : '';
  const styles = presets.find((p) => p.slug === current)?.styles ?? [];
  const style = (clip.effect && 'preset' in clip.effect ? clip.effect.style : undefined) ?? styles[0]?.id;
  const limit = ctx.catalog?.limits.motion_prompt_chars ?? 300;
  const step = (by: number) => { const next = ctx.variant.clips[index + by]; if (next) ctx.openEffects(next.id); };

  return (
    <section className="sv-panel">
      <header className="sv-panel-head sv-clip-head">
        <StudioImage src={media?.thumbnailUrl || media?.url} alt="" />
        <div><h2>Effect for clip {index + 1}</h2><p>{effectNameOf(clip, presets) ?? 'No effect yet'}</p></div>
        <div className="sv-clip-step">
          <button type="button" aria-label="Previous clip" disabled={index === 0} onClick={() => step(-1)}><ArrowLeft /></button>
          <button type="button" aria-label="Next clip" disabled={index === ctx.variant.clips.length - 1} onClick={() => step(1)}><ArrowRight /></button>
        </div>
      </header>

      {current && styles.length > 1 ? (
        <div className="sv-field">
          <span className="sv-field-label">Style</span>
          <div className="sv-style-row" role="radiogroup" aria-label="Effect style">
            {styles.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={style === s.id} className="sv-style"
                onClick={() => ctx.change((v) => setEffect(v, clip.id, { ...(clip.effect && 'preset' in clip.effect ? clip.effect : { preset: current }), style: s.id }, presets))}>
                <img src={`${import.meta.env.BASE_URL}studio-video/effects/style-${s.id}.jpg`} alt="" loading="lazy" />
                <b>{s.name}</b>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {setup && media && <EffectSetup key={`${clip.id}:${setup.slug}`} preset={setup} media={ctx.media} source={media} format={ctx.timeline.format} crop={clip.crop}
        initial={clip.effect && 'preset' in clip.effect && clip.effect.preset === setup.slug ? clip.effect : undefined}
        onApply={effect => { ctx.change(v => setEffect(v, clip.id, effect, presets)); setSetupSlug(null); ctx.onSetupDone?.(); }}
        onCancel={() => { setSetupSlug(null); ctx.onSetupDone?.(); }} />}

      <label className="sv-effect-input">Search effects
        <input type="search" value={search} onChange={event => setSearch(event.currentTarget.value)} />
      </label>
      {EFFECT_CATEGORIES.filter((c) => c.id !== 'custom').map((category) => {
        const query = search.trim().toLowerCase();
        const group = presets.filter((p) => p.category === category.id && `${p.name} ${p.description} ${p.collection ?? ''}`.toLowerCase().includes(query));
        if (!group.length) return null;
        return (
          <div className="sv-field" key={category.id}>
            <span className="sv-field-label">{category.name}</span>
            <div className="sv-effect-grid">
              {group.map((p) => {
                const reason = effectBlockReason(p, place);
                const active = current === p.slug;
                return (
                  <button key={p.slug} type="button" className="sv-effect" aria-pressed={active} disabled={Boolean(reason)} title={reason ?? p.description}
                    onClick={() => {
                      if (p.input) { setSetupSlug(p.slug); return; }
                      setSetupSlug(null);
                      ctx.change(v => setEffect(v, clip.id, active ? null : { preset: p.slug }, presets));
                    }}>
                    <EffectThumb slug={p.slug} className="sv-effect-thumb" fallback={<span className="sv-effect-art" aria-hidden="true"><Sparkles /></span>} />
                    <b>{p.name}</b>
                    <small>{reason ?? p.description}</small>
                    {!reason && <i>{p.renderMode === 'render' ? 'Timeline preview' : 'AI motion on export'}{p.illustrative ? ' · Illustrative' : ''}</i>}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {!presets.length ? <p className="sv-muted">Effects couldn’t load. Reopen the project to try again.</p> : null}

      <div className="sv-field">
        <span className="sv-field-label">AI Motion</span>
        <div className="sv-motion-prompt">
          <textarea rows={3} maxLength={limit} placeholder="Describe how this photo should move. For example: slow push toward the front door as the porch lights glow." value={prompt}
            onChange={(e) => ctx.change((v) => setEffect(v, clip.id, e.target.value.trim() ? { prompt: e.target.value } : null, presets), true)} />
          <small>{prompt.length}/{limit} · Replaces any effect on this clip</small>
        </div>
      </div>

      {clip.effect ? <button type="button" className="sv-link-button" onClick={() => ctx.change((v) => setEffect(v, clip.id, null, presets))}>Remove effect</button> : null}
      <p className="sv-muted">Timeline effects play in the editor. AI motion is generated when you create the video.</p>
    </section>
  );
}

/* ---------- Transition ---------- */

export function SeamPanel(ctx: PanelContext & { afterClipId: string }) {
  const index = ctx.variant.clips.findIndex((c) => c.id === ctx.afterClipId);
  const clip = ctx.variant.clips[index];
  if (!clip) return null;
  const t = ctx.variant.transitions.find((x) => x.afterClipId === clip.id);
  const type = t?.type ?? 'cut';
  const limits = ctx.catalog?.limits.transition_seconds ?? { min: 0.2, max: 2 };
  const types = ctx.catalog?.transitions ?? Object.keys(TRANSITION_LABELS);
  return (
    <section className="sv-panel">
      <header className="sv-panel-head"><h2>Between clips {index + 1} and {index + 2}</h2><p>Transitions are centred on the cut, so the beat timing stays put.</p></header>
      {clip.linkedToNext ? (
        <div className="sv-callout">
          <Link2 /><p>These clips are linked: the camera flows from one photo into the next, so there’s no transition. Unlink them to choose one.</p>
          <Button variant="outline" size="sm" onClick={() => ctx.change((v) => setLinked(v, clip.id, false, presetsOf(ctx)).variant)}>Unlink</Button>
        </div>
      ) : (
        <>
          <div className="sv-transition-grid">
            {types.map((id) => (
              <button key={id} type="button" className="sv-transition" data-kind={id} aria-pressed={type === id}
                onClick={() => ctx.change((v) => setTransition(v, clip.id, id, id === 'cut' ? 0 : Math.max(limits.min, t?.duration || 0.6)))}>
                <span className="sv-transition-art" aria-hidden="true"><i /><i /></span>
                {TRANSITION_LABELS[id] ?? id}
              </button>
            ))}
          </div>
          {type !== 'cut' ? (
            <div className="sv-field">
              <label htmlFor="sv-transition-length">Length <output>{(t?.duration ?? 0.6).toFixed(1)}s</output></label>
              <input id="sv-transition-length" type="range" min={limits.min} max={limits.max} step={0.1} value={t?.duration ?? 0.6}
                onChange={(e) => ctx.change((v) => setTransition(v, clip.id, type, Number(e.target.value)), true)} />
            </div>
          ) : null}
          <Button variant="outline" size="sm" onClick={() => ctx.change((v) => {
            const others = v.clips.slice(0, -1).map((c) => c.id).filter((id) => !v.clips.find((c) => c.id === id)?.linkedToNext);
            return others.reduce((acc, id) => setTransition(acc, id, type, t?.duration ?? 0.6), v);
          })}>Use {TRANSITION_LABELS[type] ?? type} everywhere</Button>
        </>
      )}
    </section>
  );
}

/* ---------- Text ---------- */

function StyleThumb({ style, image, brand }: { style: string; image?: string; brand: BrandCard | null }) {
  const sample = TEXT_STYLE_LABELS[style]?.sample ?? 'Sample';
  return (
    <Thumbnail
      component={() => (
        <AbsoluteFill style={{ backgroundColor: '#1d232b' }}>
          {image ? <Img src={image} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'brightness(0.82)' }} /> : null}
          <TextItem style={style} content={sample} position={FULL_FRAME_STYLES.has(style) ? 'center' : 'bottom'} durationInFrames={200} brand={brand} />
        </AbsoluteFill>
      )}
      compositionWidth={1280} compositionHeight={720} durationInFrames={200} fps={30} frameToDisplay={60}
      style={{ width: '100%', aspectRatio: '16 / 9', display: 'block' }}
    />
  );
}

export function TextPanel(ctx: PanelContext & { textId: string | null }) {
  const item = ctx.variant.text.find((t) => t.id === ctx.textId);
  const firstImage = ctx.media.find((m) => m.kind !== 'video');
  const image = firstImage ? ctx.urls[firstImage.thumbnailUrl || firstImage.url] : undefined;
  const styles = ctx.catalog?.textStyles ?? Object.keys(TEXT_STYLE_LABELS);
  const limit = ctx.catalog?.limits.text_chars ?? 120;

  if (!item) {
    return (
      <section className="sv-panel">
        <header className="sv-panel-head"><h2>Add text</h2><p>Pick a style. It’s placed at the playhead and you can drag it on the timeline.</p></header>
        <div className="sv-style-grid">
          {styles.map((s) => (
            <button key={s} type="button" className="sv-style" onClick={() => ctx.addTextAt(s)}>
              <StyleThumb style={s} image={image} brand={ctx.brand} />
              <b>{TEXT_STYLE_LABELS[s]?.name ?? s}</b>
              <small>{TEXT_STYLE_LABELS[s]?.hint}</small>
            </button>
          ))}
        </div>
      </section>
    );
  }

  const multiline = ['listing-intro', 'lower-third', 'address-pin'].includes(item.style);
  return (
    <section className="sv-panel">
      <header className="sv-panel-head"><h2>{TEXT_STYLE_LABELS[item.style]?.name ?? 'Text'}</h2><p>{TEXT_STYLE_LABELS[item.style]?.hint}</p></header>
      <div className="sv-field">
        <label htmlFor="sv-text-content">Text <output>{item.content.length}/{limit}</output></label>
        {multiline
          ? <textarea id="sv-text-content" rows={3} maxLength={limit} value={item.content} onChange={(e) => ctx.change((v) => updateText(v, item.id, { content: e.target.value }), true)} />
          : <input id="sv-text-content" maxLength={limit} value={item.content} onChange={(e) => ctx.change((v) => updateText(v, item.id, { content: e.target.value }), true)} />}
        {multiline ? <small className="sv-muted">Each line becomes its own line in the animation.</small> : null}
      </div>
      <div className="sv-field">
        <span className="sv-field-label">Style</span>
        <select className="sv-select" value={item.style} onChange={(e) => ctx.change((v) => updateText(v, item.id, { style: e.target.value }))}>
          {styles.map((s) => <option key={s} value={s}>{TEXT_STYLE_LABELS[s]?.name ?? s}</option>)}
        </select>
      </div>
      {!FULL_FRAME_STYLES.has(item.style) ? (
        <div className="sv-field">
          <span className="sv-field-label">Position</span>
          <div className="sv-position-grid" role="radiogroup" aria-label="Text position">
            {TEXT_POSITIONS.map((p) => <button key={p.id} type="button" role="radio" aria-checked={item.position === p.id} data-pos={p.id} onClick={() => ctx.change((v) => updateText(v, item.id, { position: p.id }))}><i />{p.name}</button>)}
          </div>
        </div>
      ) : null}
      <div className="sv-field sv-two">
        <label>Starts <input type="number" min={0} step={0.1} value={item.start} onChange={(e) => ctx.change((v) => updateText(v, item.id, { start: Number(e.target.value) }))} /></label>
        <label>Lasts <input type="number" min={0.8} step={0.1} value={item.duration} onChange={(e) => ctx.change((v) => updateText(v, item.id, { duration: Number(e.target.value) }))} /></label>
      </div>
      <div className="sv-actions-row">
        <Button variant="outline" size="sm" onClick={() => ctx.change((v) => updateText(v, item.id, { start: ctx.playhead }))}>Move to playhead</Button>
        <Button variant="outline" size="sm" onClick={() => { ctx.change((v) => removeText(v, item.id)); ctx.select(null); }}><Trash2 />Delete</Button>
      </div>
      <button type="button" className="sv-link-button" onClick={() => ctx.select(null)}>Add another text</button>
    </section>
  );
}

/* ---------- Music ---------- */

export function MusicPanel(ctx: PanelContext) {
  const tracks: MusicTrack[] = ctx.catalog?.music ?? [];
  const audio = ctx.variant.audio;
  return (
    <section className="sv-panel">
      <header className="sv-panel-head"><h2>Music</h2><p>Licensed tracks made for listing videos. Each video tab can use a different one.</p></header>
      {tracks.length ? (
        <div className="sv-track-list" role="radiogroup" aria-label="Music track">
          <button type="button" role="radio" aria-checked={!audio?.trackId} className="sv-track" onClick={() => ctx.change((v) => setAudio(v, null))}><b>No music</b></button>
          {tracks.map((t) => (
            <button key={t.slug} type="button" role="radio" aria-checked={audio?.trackId === t.slug} className="sv-track" onClick={() => ctx.change((v) => setAudio(v, { trackId: t.slug, uploadId: null }))}>
              <b>{t.name}</b><small>{t.mood} · {Math.round(t.durationSeconds)}s{t.bpm ? ` · ${t.bpm} BPM` : ''}</small>
            </button>
          ))}
        </div>
      ) : (
        <div className="sv-callout"><p>The music library is being produced and approved track by track. Tracks appear here as soon as they’re released.</p></div>
      )}
      {audio?.trackId ? (
        <>
          <div className="sv-field">
            <label htmlFor="sv-volume">Volume <output>{Math.round(audio.volume * 100)}%</output></label>
            <input id="sv-volume" type="range" min={0} max={1} step={0.05} value={audio.volume} onChange={(e) => ctx.change((v) => setAudio(v, { volume: Number(e.target.value) }), true)} />
          </div>
          {(['fadeIn', 'fadeOut', 'beatSync'] as const).map((key) => (
            <label key={key} className="sv-check"><input type="checkbox" checked={audio[key]} onChange={(e) => ctx.change((v) => setAudio(v, { [key]: e.target.checked }))} />{{ fadeIn: 'Fade in', fadeOut: 'Fade out at the end', beatSync: 'Cut on the beat' }[key]}</label>
          ))}
        </>
      ) : null}
    </section>
  );
}

/* ---------- Video settings ---------- */

const FORMATS: { id: VideoFormat; name: string; hint: string }[] = [
  { id: 'landscape', name: 'Landscape', hint: '16:9 · MLS, YouTube, websites' },
  { id: 'portrait', name: 'Portrait', hint: '9:16 · Reels, TikTok, Shorts' },
];
const BRANDING: { id: VideoBranding; name: string; hint: string }[] = [
  { id: 'unbranded', name: 'Unbranded', hint: 'MLS-safe, no logo or agent card' },
  { id: 'branded', name: 'Branded', hint: 'Logo and agent card' },
  { id: 'both', name: 'Both', hint: 'One of each from the same clips' },
];

const FRAMINGS: { id: 'full' | 'fill'; name: string; hint: string }[] = [
  { id: 'full', name: 'Full width', hint: 'Whole photo, extended above and below' },
  { id: 'fill', name: 'Fill frame', hint: 'Centre of the photo, sides cut off' },
];

export function VideoPanel(ctx: PanelContext) {
  const t = ctx.timeline;
  const resolutions = ctx.catalog?.resolutions ?? ['720p', '1080p', '4K'];
  return (
    <section className="sv-panel">
      <header className="sv-panel-head"><h2>Video settings</h2><p>Applies to every video tab.</p></header>
      <div className="sv-field">
        <span className="sv-field-label">Format</span>
        <div className="sv-format-row">
          {FORMATS.map((f) => (
            <button key={f.id} type="button" aria-pressed={t.format === f.id} className="sv-format" onClick={() => ctx.changeTimeline((x) => ({ ...x, format: f.id }))}>
              <i data-format={f.id} aria-hidden="true" /><b>{f.name}</b><small>{f.hint}</small>
            </button>
          ))}
        </div>
      </div>
      {t.format === 'portrait' ? (
        <div className="sv-field">
          <span className="sv-field-label">Photo framing</span>
          <div className="sv-format-row">
            {FRAMINGS.map((f) => (
              <button key={f.id} type="button" aria-pressed={(t.framing ?? 'full') === f.id} className="sv-format" onClick={() => ctx.changeTimeline((x) => ({ ...x, framing: f.id }))}>
                <b>{f.name}</b><small>{f.hint}</small>
              </button>
            ))}
          </div>
          <small className="sv-field-note">Full width asks AI to add sky and ground, or ceiling and floor, that are not in the photo. You see it in the finished video; the preview shows the middle of each photo. A photo that does not extend well is cut to the frame instead, and clips you crop yourself are never extended.</small>
        </div>
      ) : null}
      <div className="sv-field">
        <span className="sv-field-label">Branding</span>
        <div className="sv-option-list" role="radiogroup" aria-label="Branding">
          {BRANDING.map((b) => <button key={b.id} type="button" role="radio" aria-checked={t.branding === b.id} onClick={() => ctx.changeTimeline((x) => ({ ...x, branding: b.id }))}><b>{b.name}</b><small>{b.hint}</small></button>)}
        </div>
        {t.branding !== 'unbranded' && !ctx.brand?.logoUrl ? <p className="sv-muted">No logo on file yet: the agent card uses your name and contact details.</p> : null}
      </div>
      <div className="sv-field">
        <span className="sv-field-label">Resolution</span>
        <div className="sv-segmented">
          {resolutions.map((r) => <button key={r} type="button" aria-pressed={t.resolution === r} onClick={() => ctx.changeTimeline((x) => ({ ...x, resolution: r as VideoResolution }))}>{r}</button>)}
        </div>
      </div>
    </section>
  );
}
