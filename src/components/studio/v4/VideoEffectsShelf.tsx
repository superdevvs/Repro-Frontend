import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Flame, Home, Sofa, Sparkles } from 'lucide-react';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import type { VideoEffectPreset } from '@/features/studio-video/types';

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
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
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
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-y-5 lg:grid-cols-4">
          {ordered.slice(0, limit).map((effect) => {
            const Icon = GROUPS.find((g) => g.id === effect.category)?.icon ?? Sparkles;
            const thumbnail = thumbnails[`/src/features/studio-video/effect-thumbnails/${effect.slug}.jpg`];
            const scene = effect.sceneTypes.length === 1 ? effect.sceneTypes[0] : 'any';
            return (
              <button key={effect.slug} type="button" disabled={busy} onClick={() => onPick(effect.slug)}
                className="v4-effect-card group flex min-w-0 flex-col items-start gap-2 rounded-2xl text-left transition enabled:hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none motion-reduce:enabled:hover:translate-y-0">
                <span className="relative isolate flex aspect-[5/4] min-h-32 w-full flex-col justify-end overflow-hidden rounded-2xl border border-border bg-slate-800 p-3 pt-10 text-white transition-colors group-hover:border-primary/70 group-focus-visible:border-primary motion-reduce:transition-none sm:aspect-[4/3] sm:min-h-40 sm:p-4 sm:pt-10">
                  {thumbnail && (
                    <img src={thumbnail} alt="" loading="lazy" decoding="async"
                      onError={(event) => { event.currentTarget.hidden = true; }}
                      className="absolute inset-0 h-full w-full object-cover" />
                  )}
                  <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/35 to-transparent" />
                  <span title={PHOTO_LABELS[scene]} className="absolute left-2.5 top-2.5 grid size-7 place-items-center rounded-full border border-white/30 bg-black/55 sm:left-3 sm:top-3">
                    <Icon aria-hidden="true" size={14} />
                    <span className="sr-only">{PHOTO_LABELS[scene]}</span>
                  </span>
                  <span aria-hidden="true" className="absolute right-2.5 top-2.5 grid size-7 place-items-center rounded-full border border-white/30 bg-black/55 sm:right-3 sm:top-3">
                    <ArrowRight size={13} />
                  </span>
                  <span className="relative max-w-full break-words text-sm font-semibold leading-tight sm:text-base">{effect.name}</span>
                </span>
                <span className="max-w-full break-words text-xs leading-relaxed text-muted-foreground">{effect.description}</span>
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
