import { useMemo, useState } from 'react';
import { ArrowRight, Building2, Clapperboard, Film, Megaphone } from 'lucide-react';
import { VIDEO_STYLES, type VideoStyle, type VideoStyleCategory } from '@/features/studio-video/videoStyles';
import { VideoLibraryCard } from './VideoLibraryCard';
import { VideoPresetPreviewDialog } from './VideoPresetPreviewDialog';
import { stylePoster } from './videoLibrarySamples';

const categories = {
  tour: { label: 'Listing films', icon: Film },
  property: { label: 'Property types', icon: Building2 },
  social: { label: 'Social', icon: Clapperboard },
  campaign: { label: 'Campaigns', icon: Megaphone },
} as const;

const featured = ['clean-listing-tour', '15-second-feature-hook', 'luxury-editorial', 'one-room-feature', 'just-listed-bulletin', 'open-house-invite'];

export function VideoStylesShelf({ search, busy, expanded, photoCount, onPick }: { search: string; busy: boolean; expanded: boolean; photoCount: number; onPick: (slug: string) => void }) {
  const [category, setCategory] = useState<VideoStyleCategory | 'all'>('all');
  const [showAll, setShowAll] = useState(false);
  const [preview, setPreview] = useState<VideoStyle | null>(null);
  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    return VIDEO_STYLES.filter(style => (category === 'all' || style.category === category)
      && `${style.name} ${style.description}`.toLowerCase().includes(query));
  }, [category, search]);
  const collapsed = category === 'all' && !(expanded || showAll || search.trim());
  const shortlist = collapsed ? featured.flatMap(slug => matches.find(style => style.slug === slug) ?? []) : matches;
  const displayed = photoCount ? [...shortlist].sort((a, b) => Number(b.minPhotos <= photoCount) - Number(a.minPhotos <= photoCount)) : shortlist;

  return <section className="v4-video-styles" aria-label="Video styles">
    <div className="v4-video-styles-header">
      <div className="v4-effects-heading">
        <h2>Start with a style</h2>
        <span>{VIDEO_STYLES.length} editable video styles</span>
      </div>
      <div className="v4-video-style-filters" aria-label="Style category">
        <button type="button" aria-pressed={category === 'all'} onClick={() => setCategory('all')}>All</button>
        {(Object.keys(categories) as VideoStyleCategory[]).map(id => (
          <button key={id} type="button" aria-pressed={category === id} onClick={() => setCategory(id)}>{categories[id].label}</button>
        ))}
      </div>
    </div>
    {displayed.length ? <div className="v4-effects-grid">
      {displayed.map(style => <VideoLibraryCard key={style.slug} name={style.name} description={style.description}
        poster={stylePoster(style)} Icon={categories[style.category].icon} iconLabel={categories[style.category].label}
        disabled={busy} onPick={() => onPick(style.slug)} onPreview={() => setPreview(style)} />)}
    </div> : <p className="v4-video-style-empty">No styles match this search.</p>}
    {collapsed && matches.length > displayed.length && <button type="button" className="v4-video-style-more" onClick={() => setShowAll(true)}>
      Show all {matches.length} styles <ArrowRight size={13} />
    </button>}
    {preview && <VideoPresetPreviewDialog style={preview} busy={busy} onClose={() => setPreview(null)}
      onPick={() => { onPick(preview.slug); setPreview(null); }} />}
  </section>;
}
