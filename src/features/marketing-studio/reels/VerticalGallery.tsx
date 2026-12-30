import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Film,
  FolderOpen,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/components/auth/AuthProvider';
import { VideoBetaNotice, VideoBetaPill } from '@/features/studio-video/VideoBeta';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useStudioMedia } from '../media';
import { root } from '../social/studioApi';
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

const pilots = ['1003', '1015', '1014', '1016', '1047'];
const labels = ['Pet tour', 'Light', 'Time', 'Pool', 'Tracing'];
const formats = [
  ['post', 'Posts'],
  ['carousel', 'Carousels'],
  ['story', 'Stories'],
];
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
  const listing = params.get('listing') || selection[0]?.listingId;
  return <Gallery key={user.id} scope={String(user.id)} listing={listing} />;
}
function Gallery({ scope, listing }: { scope: string; listing?: string }) {
  const mobile = useMediaQuery('(max-width: 767px)');
  const navigate = useNavigate();
  const top = useRef<HTMLElement>(null);
  const [favorites, setFavorites] = useState(() => readStudioBookmarks(scope));
  const saved = useMemo(() => reelBookmarkKeys(favorites), [favorites]);
  const [query, search] = useState(''),
    [group, setGroup] = useState(''),
    [savedOnly, only] = useState(false);
  const [params] = useSearchParams();
  const [active, select] = useState<VerticalCard | undefined>(() =>
    videoGallery.find((card) => card.key === params.get('preview')),
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [filters, setFilters] = useState(false);
  const items = useMemo(
    () =>
      catalog.filter(
        (c) =>
          (!group || (group === 'pets' ? isPet(c) : group === c.group)) &&
          (!savedOnly || saved.includes(c.key)) &&
            [c.recipe.name, c.recipe.brief, c.tag, previewTag(c), series[c.group], c.host, labels[pilots.indexOf(c.key)]]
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

  function route(query: string, path = '/marketing-studio/reel') {
    const next = new URLSearchParams(query);
    if (listing) next.set('listing', listing);
    return path + (next.size ? '?' + next : '');
  }
  const browse = (key: string) => {
    setGroup(key);
    only(false);
    search('');
    setSearchOpen(false);
    setFilters(false);
    top.current?.scrollTo?.(0, 0);
  };
  function toggleSaved() {
    only(!savedOnly);
    setGroup('');
    search('');
    setFilters(false);
    top.current?.scrollTo?.(0, 0);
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
                <>{duration(card.recipe)}s loop <i>/</i> 9:16</>
              ) : (
                <>
                  {mobile && hero && card.key === '1047' ? 'Light tracing' :
                    preview?.previewSeconds ? preview.previewSeconds + ' sec preview' : duration(card.recipe) + ' sec'}{' '}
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
      {(!mobile || searchOpen) && <span>Saved{saved.length ? ' · ' + saved.length : ''}</span>}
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
      {mobile && (savedOnly ? 'Bookmarks' : group === 'pets' ? 'Pet POV' : series[group] || 'All videos')}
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
    <section className="cine-gallery" aria-label="Vertical videos" ref={top}>
      {!mobile && <StudioSwitcher compact listingId={listing} />}
      <div className="cine-page">
        <header className="cine-top">
          {mobile && (
            <Link aria-label="Back to Social Studio" to={route('', root)}>
              <img alt="" src="/REPRO-HQ-icon.png" />
            </Link>
          )}
          <h1>Social Studio {mobile && <VideoBetaPill />}</h1>
          {!mobile && <ReelProperty listing={listing} />}
          <button
            aria-label="Search and video tools"
            aria-expanded={searchOpen}
            onClick={() => {
              if (searchOpen) search('');
              setSearchOpen(!searchOpen);
            }}
          >
            {searchOpen ? <X /> : <Search />}
          </button>
          <Link className="cine-projects" to={designsPath} aria-label="My designs">
            <FolderOpen />
            {!mobile && 'My designs'}
          </Link>
          <Link className="cine-new" to={route('robbie=1')} aria-label="Create a Reel">
            <Plus />
            {!mobile && 'Create'}
          </Link>
        </header>
        <nav className="cine-tabs" aria-label="Social formats">
          {mobile ? (
            <ReelProperty listing={listing} />
          ) : (
            <>
              <Link to={route(listing ? 'view=home' : '', root)}>For you</Link>
              {formats.map(([format, name]) => (
                <Link key={format} to={route('format=' + format, root)}>
                  {name}
                </Link>
              ))}
              <button aria-current="page" onClick={() => browse('')}>
                Videos <VideoBetaPill />
              </button>
            </>
          )}
          {mobile && category}
          {book}
          {!mobile && category}
        </nav>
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
                : series[group] || (query ? 'Search results' : 'Explore all videos')}
          </h2>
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
            <button onClick={() => browse('')}>Browse all videos</button>
          </div>
        )}
        <div className="cine-grid">
          {(merged ? items : items.slice(stories.length)).map((card) => tile(card))}
        </div>
        <ReelDock
          key={listing || 'new'}
          scope={scope}
          listing={listing}
          mobile={mobile}
          group={group}
          filter={browse}
          saved={savedOnly}
          toggleSaved={toggleSaved}
        />
      </div>
      {active && (
        <ReelShowcase
          card={active}
          onClose={() => select(undefined)}
          saved={saved.includes(active.key)}
          onBookmark={() => bookmark(active.key)}
          route={reelRoute(active.recipe.id, listing)}
          onUse={(film) => navigate(reelRoute(active.recipe.id, listing, { film, generate: true }))}
        />
      )}
    </section>
  );
}
