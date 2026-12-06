import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Flame, Home, Sofa, Sparkles } from 'lucide-react';
import { studioVideoService } from '@/features/studio-video/studioVideoService';
import type { VideoEffectPreset } from '@/features/studio-video/types';
import { EffectThumb } from '@/features/studio-video/EffectThumb';
import { hasEffectSample } from '@/features/studio-video/effectSamples';

const GROUPS: { id: VideoEffectPreset['category']; name: string; icon: typeof Home }[] = [
  { id: 'exterior_vfx', name: 'Exterior', icon: Home },
  { id: 'interior_vfx', name: 'Interior', icon: Sofa },
  { id: 'motion', name: 'Motion', icon: Flame },
];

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
        <div className="flex items-center gap-3">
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
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {ordered.slice(0, limit).map((effect) => {
            const Icon = GROUPS.find((g) => g.id === effect.category)?.icon ?? Sparkles;
            const groupName = GROUPS.find((g) => g.id === effect.category)?.name ?? 'Effect';
            if (hasEffectSample(effect.slug)) return (
              <button key={effect.slug} type="button" disabled={busy} onClick={() => onPick(effect.slug)} title={effect.description}
                style={{ aspectRatio: '4 / 5' }}
                className="v4-effect-card group relative block overflow-hidden rounded-2xl border border-border/60 bg-card text-left transition hover:-translate-y-0.5 hover:border-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                <EffectThumb slug={effect.slug} className="absolute inset-0 h-full w-full" />
                <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/10" />
                <span className="absolute left-3 top-3 flex items-center gap-1 rounded-md bg-black/60 px-2 py-1 text-[10px] font-medium text-white"><Icon size={11} />{groupName}</span>
                <span className="absolute right-3 top-3 rounded-full bg-white/90 p-2 text-slate-900 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"><ArrowRight size={12} /></span>
                <span className="absolute bottom-3 left-3 right-3 block">
                  <span className="block text-sm font-medium leading-snug text-white">{effect.name}</span>
                  <span className="mt-1 block text-[11px] leading-snug text-white" style={{ opacity: 0.82 }}>{effect.description}</span>
                </span>
              </button>
            );
            return (
              <button key={effect.slug} type="button" disabled={busy} onClick={() => onPick(effect.slug)}
                className="v4-effect-card group flex min-h-[104px] flex-col rounded-2xl border border-border/60 bg-card p-3.5 text-left transition hover:-translate-y-0.5 hover:border-primary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
                <span className="flex items-center gap-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-amber-400/15 text-amber-600 dark:text-amber-300"><Icon size={14} /></span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{effect.name}</span>
                  <ArrowRight size={14} className="shrink-0 text-muted-foreground opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" />
                </span>
                <span className="mt-2 text-xs leading-relaxed text-muted-foreground">{effect.description}</span>
                <span className="mt-auto pt-2 text-[10px] text-muted-foreground">{GROUPS.find((g) => g.id === effect.category)?.name ?? 'Effect'} photos{effect.sceneTypes.includes('any') ? ' · any room' : ''}</span>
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
