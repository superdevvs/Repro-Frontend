import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Flame, Home, Sofa, Sparkles } from 'lucide-react';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import type { VideoEffectPreset } from '@/features/studio-video/types';
import './video-effects-shelf.css';

const GROUPS: { id: VideoEffectPreset['category']; name: string; icon: typeof Home }[] = [
  { id: 'exterior_vfx', name: 'Exterior', icon: Home },
  { id: 'interior_vfx', name: 'Interior', icon: Sofa },
  { id: 'motion', name: 'Motion', icon: Flame },
];

const PHOTO_LABELS = { exterior: 'Exterior photos', interior: 'Interior photos', any: 'Any photo' };

const thumbnails = import.meta.glob<string>('/src/features/studio-video/effect-thumbnails/*.jpg', {
  eager: true,
  import: 'default',
  query: '?url',
});

/** One from each group in turn, so a short list is not all exteriors. */
function mixed(effects: VideoEffectPreset[]): VideoEffectPreset[] {
  const queues = GROUPS.map((g) => effects.filter((e) => e.category === g.id));
  const out: VideoEffectPreset[] = [];
  while (queues.some((q) => q.length)) queues.forEach((q) => { const next = q.shift(); if (next) out.push(next); });
  return out;
}

/**
 * The video effects library on the Video home: every effect one click away. Picking one opens the
 * video editor with that effect already on the first photo it suits.
 */
export function VideoEffectsShelf({ search, busy, expanded, onPick }: { search: string; busy: boolean; expanded: boolean; onPick: (slug: string) => void }) {
  const [effects, setEffects] = useState<VideoEffectPreset[]>([]);
  const [group, setGroup] = useState<'all' | VideoEffectPreset['category']>('all');
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    let live = true;
    // Without the catalogue the shelf stays hidden; the editor still offers the effects.
    studioVideoService.catalog().then((c) => { if (live) setEffects(c.effects); }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return effects.filter((e) => (group === 'all' || e.category === group) && (!q || `${e.name} ${e.description}`.toLowerCase().includes(q)));
  }, [effects, group, search]);
  if (!effects.length) return null;
  const collapsed = !(expanded || showAll || search.trim());
  const limit = collapsed ? 8 : shown.length;
  // The short list shows some of every kind; the full list keeps the library's own order.
  const ordered = collapsed && group === 'all' ? mixed(shown) : shown;

  return (
    <section className="mt-7 sm:mt-8" aria-label="Video effects">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="v4-effects-heading">
          <h2 className="text-lg font-medium">Video effects</h2>
          <span className="text-xs text-muted-foreground">{effects.length} effects · pick one to start a video with it</span>
        </div>
        <div className="flex gap-1 overflow-auto" role="tablist" aria-label="Effect type">
          {[{ id: 'all' as const, name: 'All' }, ...GROUPS].map((g) => (
            <button key={g.id} type="button" role="tab" aria-selected={group === g.id} onClick={() => setGroup(g.id)}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] ${group === g.id ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}>{g.name}</button>
          ))}
        </div>
      </div>
      {shown.length ? (
        <div className="v4-effects-grid">
          {ordered.slice(0, limit).map((effect) => {
            const Icon = GROUPS.find((g) => g.id === effect.category)?.icon ?? Sparkles;
            const thumbnail = thumbnails[`/src/features/studio-video/effect-thumbnails/${effect.slug}.jpg`];
            const scene = effect.sceneTypes.length === 1 ? effect.sceneTypes[0] : 'any';
            return (
              <button key={effect.slug} type="button" disabled={busy} onClick={() => onPick(effect.slug)}
                className="v4-effect-card group">
                <span className="v4-effect-preview">
                  {thumbnail && (
                    <img src={thumbnail} alt="" loading="lazy" decoding="async"
                      onError={(event) => { event.currentTarget.hidden = true; }}
                      className="v4-effect-thumbnail" />
                  )}
                  <span aria-hidden="true" className="v4-effect-gradient" />
                  <span title={PHOTO_LABELS[scene]} className="v4-effect-badge v4-effect-photo-type">
                    <Icon aria-hidden="true" size={14} />
                    <span className="sr-only">{PHOTO_LABELS[scene]}</span>
                  </span>
                  <span aria-hidden="true" className="v4-effect-badge v4-effect-arrow">
                    <ArrowRight size={13} />
                  </span>
                  <span className="v4-effect-title">{effect.name}</span>
                </span>
                <span className="v4-effect-description">{effect.description}</span>
              </button>
            );
          })}
        </div>
      ) : <p className="rounded-2xl border border-dashed border-border bg-muted/10 px-6 py-6 text-center text-sm text-muted-foreground">No effects match. Clear the search or choose All.</p>}
      {shown.length > limit ? (
        <button type="button" className="mt-3 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => setShowAll(true)}>Show all {shown.length} effects <ArrowRight size={13} /></button>
      ) : null}
    </section>
  );
}
