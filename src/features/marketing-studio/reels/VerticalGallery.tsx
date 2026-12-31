import { useMemo, useState } from 'react';
import { ArrowRight, Bookmark, Film, Play, Search, SlidersHorizontal, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { VideoBetaNotice, VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { useIsMobile } from '@/hooks/use-mobile';
import { DeskHeader } from '../DeskHeader';
import styles from '../StudioSwitcher.module.css';
import { SocialFormats, SocialViews } from '../social/SocialNavigation';
import { useStudioMedia } from '../media';
import { useSocialNavigation } from '../social/useSocialNavigation';
import { ReelShowcase } from './ReelShowcase';
import { readStudioBookmarks, reelBookmarkId, reelBookmarkKeys, writeStudioBookmarks } from './reelBookmarks';
import { reelRoute } from './reelRoute';
import { showcasePoster, showcaseTitle } from './reelShowcaseMedia';
import { StudioSwitcher } from '../StudioSwitcher';
import { ReelDock } from './ReelDock';
import { designsPath, ReelLibrary, ReelProperty } from './ReelLibrary';
import { series, allVerticalCards, previewTag, templateClips, type VerticalCard } from './verticals';
import { duration } from './reelModel';
import './cinematic.css';

const pilots = ['9001', '1003', '1015', '1014', '1047'];
const labels = ['120 BPM', 'Pet tour', 'Light', 'Time', 'Tracing'];
const mobileSeries = {
  Hosts: 'Characters',
  Wild: 'Wild guests',
  House: 'Full tours',
  Drone: 'Drone',
  Camera: 'Camera tricks',
  ...Object.fromEntries(
    Object.entries(series).filter(([k]) => !['Hosts', 'Wild', 'House', 'Drone', 'Camera'].includes(k)),
  ),
};

const videoGallery = allVerticalCards;

const stories = pilots.map((id) => videoGallery.find((c) => c.key === id)!);
const catalog = [...stories, ...videoGallery.filter((c) => !pilots.includes(c.key))];
function isPet(card: VerticalCard) {
  return /\b(dog|pup|puppy|pet|cat|kitten|retriever|corgi|crocodile|gus)\b/i.test(
    [card.recipe.name, card.host, card.recipe.brief].join(' '),
  );
}
export function VerticalGallery() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const { selection } = useStudioMedia();
  const listing = selection.find((item) => item.listingId)?.listingId || params.get('listing') || undefined;
  return <Gallery key={user.id} scope={String(user.id)} listing={listing} />;
}
function Gallery({ scope, listing }: { scope: string; listing?: string }) {
  const mobile = useIsMobile();
  const navigate = useNavigate();
  const [favorites, setFavorites] = useState(() => readStudioBookmarks(scope));
  const saved = useMemo(() => reelBookmarkKeys(favorites), [favorites]);
  const [params, updateParams] = useSearchParams();
  const [query, search] = useState(() => params.get('q') || '');
  const [group, setGroup] = useState('');
  const [selected, select] = useState<VerticalCard>();
  const previewId = params.get('preview');
  const active = selected ?? (previewId ? videoGallery.find((card) => card.key === previewId) : undefined);
  function closePreview() {
    select(undefined);
    if (!previewId) return;
    const next = new URLSearchParams(params);
    next.delete('preview');
    updateParams(next, { replace: true });
  }
  const [searchOpen, setSearchOpen] = useState(() => !!params.get('q'));
  const [filters, setFilters] = useState(false);
  const {
    saved: savedOnly,
    showSaved,
    panel,
    switchView,
    swipe,
    path,
  } = useSocialNavigation(listing, false, mobile && !active);
  const items = useMemo(
    () =>
      catalog.filter(
        (c) =>
          (!group || (group === 'pets' ? isPet(c) : group === c.group)) &&
          (!savedOnly || saved.includes(c.key)) &&
          [
            c.recipe.name,
            c.recipe.brief,
            c.tag,
            previewTag(c),
            series[c.group],
            c.host,
            labels[pilots.indexOf(c.key)],
          ]
            .join(' ')
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    [group, saved, savedOnly, query],
  );
  function bookmark(key: string) {
    const id = reelBookmarkId(key);
    const next = favorites.includes(id) ? favorites.filter((k) => k !== id) : [...favorites, id];
    setFavorites(next);
    writeStudioBookmarks(scope, next);
  }

  function route(query: string, base = '/marketing-studio/reel') {
    const next = new URLSearchParams(query);
    if (listing) next.set('listing', listing);
    return base + (next.size ? '?' + next : '');
  }
  const browse = (key: string) => {
    setGroup(key);
    showSaved(false);
    search('');
    setSearchOpen(false);
    setFilters(false);
    panel.current?.closest('main')?.scrollTo?.(0, 0);
  };
  function toggleSaved() {
    showSaved(!savedOnly);
    setGroup('');
    search('');
    setFilters(false);
    panel.current?.closest('main')?.scrollTo?.(0, 0);
  }
  const merged = Boolean(query.trim() || group || savedOnly);
  function tile(card: VerticalCard, hero = false) {
    const id = card.recipe.id;
    const title = showcaseTitle(id) || card.recipe.name;
    const preview = templateClips(id)[0];
    const label = labels[pilots.indexOf(card.key)] || previewTag(card);
    const marked = saved.includes(card.key);
    return (
      <article key={card.key} className="cine-tile">
        <button
          className={'cine-view' + (card.key === '1001' ? ' vg-feature' : '')}
          aria-label={'Preview ' + title}
          aria-description={preview?.loop ? duration(card.recipe) + 's full loop' : undefined}
          onClick={() => select(card)}
        >
          <img
            alt=""
            decoding="async"
            loading={hero ? 'eager' : 'lazy'}
            src={showcasePoster(id) || card.cover}
          />
          <span className="cine-type">
            <Film size={12} />
            {label}
          </span>
          <span className="cine-play">
            <Play size={20} strokeWidth={1} fill="currentColor" />
          </span>
          <span className="cine-caption">
            <strong>{hero ? title.replace(/^The /, '') : title}</strong>
            <small>
              {preview?.loop ? (
                <>
                  {duration(card.recipe)}s loop <i>/</i> 9:16
                </>
              ) : (
                <>
                  {mobile && hero && card.key === '1047'
                    ? 'Light tracing'
                    : preview?.previewSeconds
                      ? preview.previewSeconds + ' sec preview'
                      : duration(card.recipe) + ' sec'}{' '}
                  <i>/</i> {mobile && hero && card.key === '1047' ? '30 sec' : '9:16'}
                </>
              )}
            </small>
          </span>
          {hero && card.key === '1047' && mobile && <ArrowRight size={18} />}
        </button>
        <button
          className="cine-save"
          aria-label={'Save ' + title}
          aria-pressed={marked}
          onClick={() => bookmark(card.key)}
        >
          <Bookmark size={15} fill={marked ? 'currentColor' : 'none'} />
        </button>
      </article>
    );
  }
  const book = (
    <button className="cine-saved" aria-label="Saved videos" aria-pressed={savedOnly} onClick={toggleSaved}>
      <Bookmark size={17} fill={savedOnly ? 'currentColor' : 'none'} />
      {!mobile && <span>Saved{saved.length ? ' · ' + saved.length : ''}</span>}
    </button>
  );
  const category = (
    <button
      className="cine-filter"
      aria-label="Filter video categories"
      aria-expanded={filters}
      onClick={() => setFilters(!filters)}
    >
      <SlidersHorizontal size={17} />
    </button>
  );
  const categories = (
    <div className="cine-categories">
      <button aria-pressed={!merged} onClick={() => browse('')}>
        {mobile ? 'For you' : 'All ideas'}
      </button>
      {Object.entries(mobileSeries).map(([k, v]) => (
        <button key={k} aria-pressed={group === k} onClick={() => browse(k)}>
          {String(v)}
        </button>
      ))}
      <button aria-pressed={group === 'pets'} onClick={() => browse('pets')}>
        Pet POV
      </button>
      <Link to={route('library=personal')}>
        <Film size={14} /> My templates
      </Link>
    </div>
  );
  return (
    <div className={styles.page}>
      <StudioSwitcher compact={!mobile} listingId={listing} />
      <div className="social-desk">
        <DeskHeader
          title="Social Studio"
          createLabel="Create"
          onCreate={() => navigate(route('robbie=1'))}
          property={<ReelProperty listing={listing} />}
          onProjects={() => navigate(designsPath)}
          onSearch={() => {
            if (searchOpen) search('');
            setSearchOpen(!searchOpen);
          }}
          switcher={<SocialViews feed={false} change={switchView} />}
        />
        <div className="sd-bar">
          <SocialFormats format="vertical-videos" path={path} reset={() => browse('')} />
          <div className="sd-actions">
            {book}
            {category}
          </div>
        </div>
        <section className="cine-gallery" aria-label="Reels" {...swipe}>
          <div className="cine-page" ref={panel}>
            <VideoBetaNotice source="reels" />
            {searchOpen && (
              <div className="cine-search">
                <Search size={17} />
                <input
                  autoFocus
                  placeholder="Search ideas or characters"
                  type="search"
                  aria-label="Search video ideas"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <Link to={route('library=personal')}>My templates</Link>
              </div>
            )}
            {filters && categories}
            {!merged && (
              <>
                <div className="cine-hero">{stories.map((c) => tile(c, true))}</div>
                <ReelLibrary />
              </>
            )}
            <div className="cine-title">
              <h2>
                {savedOnly
                  ? 'Your bookmarks'
                  : group === 'pets'
                    ? 'Pet tours'
                    : series[group] || (query ? 'Search results' : 'Explore Verticals')}
              </h2>
              <VideoBetaPill />
              {merged ? (
                <button onClick={() => browse('')}>
                  Clear <X size={15} />
                </button>
              ) : (
                <span>{catalog.length} ideas</span>
              )}
            </div>
            {!filters && categories}
            {!items.length && (
              <div className="cine-empty">
                <h2>{savedOnly ? 'No saved ideas here' : 'No matching ideas'}</h2>
                <button onClick={() => browse('')}>Browse Verticals</button>
              </div>
            )}
            <div className="cine-grid">
              {(merged ? items : items.slice(stories.length)).map((card) => tile(card))}
            </div>
            {!mobile && (
              <ReelDock
                key={listing || 'new'}
                scope={scope}
                listing={listing}
                group={group}
                filter={browse}
                saved={savedOnly}
                toggleSaved={toggleSaved}
              />
            )}
          </div>
          {active && (
            <ReelShowcase
              card={active}
              onClose={closePreview}
              saved={saved.includes(active.key)}
              onBookmark={() => bookmark(active.key)}
              route={reelRoute(active.recipe.id, listing)}
              onUse={(film) => navigate(reelRoute(active.recipe.id, listing, { film, generate: true }))}
            />
          )}
        </section>
      </div>
    </div>
  );
}
