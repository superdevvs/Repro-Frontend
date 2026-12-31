import { useState, type ReactNode } from 'react';
import { PageLoader } from '@/components/layout/PageLoader';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronLeft,
  Images,
  Palette,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { StudioSwitcher } from './StudioSwitcher';
import { DashboardReturn } from './DashboardReturn';
import { useStudioMedia } from './media';
import { MediaThumb } from './social/StudioParts';
import type { Listing } from './social/studioApi';
import { MobileCampaign } from './MobileCampaign';
import s from './MobileHome.module.css';

const create = [
  ['Photo', 'listing', 'hero-after'],
  ['Post', 'social?format=post', 'queue-twilight'],
  ['Reels', 'social?format=vertical-videos', 'workflow-reel-generator'],
  ['Flyer', 'print?template=heritage', 'selected-shoot'],
  ['Carousel', 'social?format=carousel', 'workflow-listing-video'],
  ['Story', 'social?format=story', 'workflow-photo-enhancement'],
  ['Postcard', 'print?template=postcard', 'hero-before'],
  ['Slides', 'presentation', 'workflow-twilight'],
  ['Book', 'book', 'queue-photo-enhancement'],
  ['Motion deck', 'presentation?motion=1', 'workflow-video-cleanup'],
] as const;
const root = '/marketing-studio';
const formats: Record<string, string> = {
  reel: 'Reels',
  print: 'Print',
  book: 'Book',
  presentation: 'Slides',
  image: 'Post',
  carousel: 'Carousel',
  story: 'Story',
};

type Card = {
  title: string;
  kind: string;
  link: string;
  subtitle: string;
  draft: boolean;
  modified: number;
  cover: ReactNode;
};
type Props = {
  scope: string;
  listing?: Listing;
  href: (route: string) => string;
  staff: boolean;
  rows: Card[];
  search: string;
  onSearch: (s: string) => void;
  page: number;
  changePage: (p: number) => void;
  older: boolean;
  loading: boolean;
  retry?: () => void;
};

function MobileFormats({ all, href }: Pick<Props, 'href'> & { all: boolean }) {
  return (
    <div className={all ? s.grid : s.rail}>
      {create.map(([title, route, asset]) => (
        <Link to={href(route)} key={title}>
          <figure className={s.format} data-format={title}>
            <img
              src={
                title === 'Photo' ? '/studio-video/verticals/186.jpg' :
                title === 'Reels' ? '/studio-video/verticals/182.jpg' :
                '/studio-assets/' + asset + '.webp'
              }
              alt=""
            />
            {title !== 'Photo' && title !== 'Reels' && (
              <span>{title === 'Story' ? 'Open house' : 'Just listed'}</span>
            )}
            {title === 'Reels' && <i>▶</i>}
          </figure>
          {title}
        </Link>
      ))}
    </div>
  );
}

const browseRoutes: Record<string, string> = {
  'print?template=heritage': 'print?tab=Flyers',
  'print?template=postcard': 'print?tab=Postcards',
  presentation: 'print?tab=Slides',
  'presentation?motion=1': 'print?tab=Motion+decks',
  book: 'print?tab=Property+books',
};

export function MobileHomePreview({ children }: { children: ReactNode }) {
  return (
    <>
      <StudioSwitcher />
      <div className={s.page}>
        <header className={s.title}>
          <DashboardReturn />
          <h1>Marketing Studio</h1>
        </header>
        <div className={s.hero}>
          <h2>Explore design ideas</h2>
          <div className={s.row + ' ' + s.previewLinks}>
            <Link to={root + '/print?tab=Brand+kit'}>Brand kit <Palette size={15} /></Link>
            <Link to={root + '/social?view=home'}>Social feed <ArrowUpRight size={16} /></Link>
            <Link to={root + '/print'}>Print templates <ArrowUpRight size={16} /></Link>
          </div>
        </div>
        <div className={s.head}><h2>Browse by format</h2></div>
        <MobileFormats all={false} href={route => root + '/' + (browseRoutes[route] ?? route)} />
        <div className={s.head}><h2>Choose a studio</h2></div>
        {children}
      </div>
    </>
  );
}

export function MobileHome({
  scope,
  listing,
  href,
  staff,
  rows,
  search,
  onSearch,
  page,
  changePage,
  older,
  loading,
  retry,
}: Props) {
  const [params] = useSearchParams();
  const { selection, openMedia, restoring } = useStudioMedia();
  const [filter, setFilter] = useState('All');
  const view = params.get('view');
  const projects = view === 'projects';
  const all = view === 'create';
  const photo = selection[0];
  const label = photo?.address || (photo ? 'Your photos' : listing?.address);
  const count = selection.length || listing?.assetCount || 0;
  const sub = projects || all || view === 'campaign';
  const listingId = photo?.listingId || listing?.id;
  const go = (key: string) => {
    const values = new URLSearchParams({
      ...(listingId && { listing: listingId }),
      ...(key && { view: key }),
    });
    return root + (values.size ? '?' + values : '');
  };
  const kind = (p: Card) => formats[p.kind === 'social' ? p.subtitle : p.kind] || p.subtitle;
  const results = projects
    ? rows.filter(
        (p) =>
          filter === 'All' ||
          (filter === 'Drafts'
            ? p.draft
            : filter === 'Social'
              ? ['social', 'reel'].includes(p.kind)
              : !['social', 'reel'].includes(p.kind)),
      )
    : rows;
  return (
    <>
      {!sub && <StudioSwitcher listingId={listing?.id} />}
      <div className={s.page}>
        {sub ? (
          <header className={s.top}>
            <Link to={go('')} aria-label="Back to Marketing Studio">
              <ChevronLeft />
            </Link>
            <h1>{projects ? 'Your projects' : all ? 'Create a design' : 'Create campaign'}</h1>
            <Link
              to={go(projects ? 'create' : 'projects')}
              aria-label={projects ? 'Create design' : 'Search projects'}
            >
              {projects ? <Plus /> : <Search />}
            </Link>
          </header>
        ) : (
          <>
            <header className={s.title}>
              <DashboardReturn />
              <h1>Marketing Studio</h1>
              <Link to={go('projects')} aria-label="Search projects">
                <Search />
              </Link>
              <Link to={root + '/social/calendar'} aria-label="Content calendar">
                <CalendarDays />
              </Link>
            </header>
            <div className={s.hero}>
              {photo ? (
                <img alt="" src={photo.url} />
              ) : listing?.coverId ? (
                <MediaThumb id={listing.coverId} />
              ) : null}
              <div className={s.row}>
                <button disabled={restoring} onClick={() => openMedia()}>
                  <Images size={16} />
                  {restoring
                    ? 'Restoring…'
                    : count
                      ? count + (selection.length ? ' selected' : count === 1 ? ' photo' : ' photos')
                      : staff
                        ? 'Select shoot'
                        : 'My shoots'}{' '}
                  <ChevronDown size={14} />
                </button>
                <Link aria-label="Edit listing photos" to={href('listing')}>
                  <ArrowUpRight size={19} />
                </Link>
              </div>
              <h2>{label || 'Create your first design'}</h2>
              <div className={s.row}>
                <button className={s.location} onClick={() => openMedia()}>
                  {[listing?.city, listing?.state].filter(Boolean).join(', ') ||
                    (photo ? 'Change photos' : 'Choose photos')}
                </button>
                <Link to={go('campaign')}>
                  <Plus size={17} />
                  Campaign
                </Link>
              </div>
            </div>
          </>
        )}
        {view === 'campaign' ? (
          <MobileCampaign scope={scope} listing={listing} projectsPath={go('projects')} />
        ) : (
          <>
            {!projects && (
              <>
                {!all && (
                  <div className={s.head}>
                    <h2>Create</h2>
                    <Link to={go('create')}>View all</Link>
                  </div>
                )}
                <MobileFormats all={all} href={href} />
                {!all && (
                  <div className={s.dashboard}>
                    <Link to={href('print?tab=Brand+kit')}><Palette size={16} /> Brand kit</Link>
                    {staff && <Link to={root + '/insights'}><ChartNoAxesCombined size={16} /> Insights</Link>}
                  </div>
                )}
                {all && (
                  <Link className={s.primary} to={go('campaign')}>
                    <Sparkles size={17} />
                    Create a campaign
                  </Link>
                )}
              </>
            )}
            {!all && (
              <>
                {projects ? (
                  <>
                    <label className={s.search}>
                      <Search size={18} />
                      <input
                        type="search"
                        aria-label="Search projects"
                        placeholder="Search projects or addresses"
                        value={search}
                        onChange={(e) => onSearch(e.target.value)}
                      />
                    </label>
                    <div className={s.filters} role="group" aria-label="Project filters">
                      {['All', 'Drafts', 'Social', 'Print'].map((f) => (
                        <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                          {f}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className={s.head}>
                    <h2>Continue working</h2>
                    <Link to={go('projects')}>See all</Link>
                  </div>
                )}
                {retry && (
                  <button className="text-sm underline" onClick={retry}>
                    Some projects failed to load. Retry
                  </button>
                )}
                <div className={projects ? s.list : s.recent}>
                  {results.map((p) => (
                    <Link to={root + '/' + p.link} key={p.link}>
                      <figure className={s.preview}>{p.cover}</figure>
                      <div>
                        <strong>{p.title || 'Untitled'}</strong>
                        <small>
                          {kind(p)} ·{' '}
                          {p.kind === 'social' && p.draft && 'Draft · '}
                          {p.kind === 'social' ? new Date(p.modified).toLocaleDateString() : p.subtitle}
                        </small>
                      </div>
                    </Link>
                  ))}
                </div>
                {!results.length && !retry && loading && <PageLoader label="Loading your projects" />}
                {!results.length && !retry && !loading && (
                  <div className={s.muted} role="status">
                    {projects && (search.trim() || filter !== 'All' || page > 1)
                        ? 'No matching projects on this page.'
                        : 'Your saved designs and drafts will appear here.'}
                    {projects && (search.trim() || filter !== 'All' || page > 1) && (
                      <button
                        className={s.clear}
                        onClick={() => {
                          onSearch('');
                          setFilter('All');
                          changePage(1);
                        }}
                      >
                        Show all projects
                      </button>
                    )}
                  </div>
                )}
                {projects && (page > 1 || older) && (
                  <div className={s.filters}>
                    <button disabled={page === 1} onClick={() => changePage(page - 1)}>
                      Newer
                    </button>
                    <button disabled={!older} onClick={() => changePage(page + 1)}>
                      Older
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
