import { useEffect, useRef, useState } from 'react';
import { PageLoader } from '@/components/layout/PageLoader';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Presentation,
  Clapperboard,
  ChevronDown,
  FolderOpen,
  Image as ImageIcon,
  RectangleVertical,
  WandSparkles,
  X,
  LayoutGrid,
  ArrowUpRight,
  Sparkles,
  FileText,
  Images,
  Search,
  GalleryHorizontal,
  Mail,
  Plus,
  ArrowRight,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useStudioMedia } from './media';
import { mediaShoots, shootPhotos } from './media/mediaApi';
import sofa from './social/artwork/sofa.jpg';
import courtyard from './social/artwork/courtyard.jpg';
import table from './social/artwork/table.jpg';
import terrace from './social/artwork/terrace.jpg';
import { isMarketingStaff } from '@/utils/listingStudio';
import { useAuth } from '@/components/auth/AuthProvider';
import { MobileHome, MobileHomePreview } from './MobileHome';
import { useIsMobile } from '@/hooks/use-mobile';
import { StudioSwitcher } from './StudioSwitcher';
import { studio, type Listing } from './social/studioApi';
import { MediaThumb } from './social/StudioParts';
import { projectApi } from './studioProject';
import { loadLibrary } from './printStore';
import { PrintPreview } from './PrintPreview';
import type { Artwork } from './printModel';
import css from './StudioHome.module.css';

const root = '/marketing-studio';
// Only resolve media for visible tiles. The private asset endpoint serves full
// originals, so don't preload a whole movie for a library cover.
function Cover({ scope, art, photo }: { scope: string; art?: Artwork; photo?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, show] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') {
      show(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          show(true);
          observer.disconnect();
        }
      },
      { rootMargin: '80px' },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return (
    <span className={css.cover} ref={ref} aria-hidden="true">
      {visible &&
        (art ? <PrintPreview scope={scope} art={art} small /> : photo ? <MediaThumb id={photo} /> : null)}
    </span>
  );
}
const choices = [
  ['Photo', 'listing', WandSparkles, 'Edit listing photos', '/studio-video/verticals/183.jpg'],
  ['Post', 'social?format=post', ImageIcon, 'Square, portrait or custom size', sofa],
  [
    'Reels',
    'social?format=vertical-videos',
    Clapperboard,
    'Music and video templates',
    '/studio-video/verticals/25.jpg',
  ],
  ['Carousel', 'social?format=carousel', Images, 'Swipeable post', courtyard],
  ['Story', 'social?format=story', RectangleVertical, '9:16 portrait', table],
  ['Flyer', 'print?template=heritage', FileText, 'US Letter', terrace],
  ['Postcard', 'print?template=postcard', Mail, '6 × 4 in'],
  ['Presentation', 'presentation', Presentation, 'Static slides'],
  ['Motion deck', 'presentation?motion=1', GalleryHorizontal, 'Animated slides'],
  ['Property book', 'book', BookOpen, 'Print or digital'],
] as const;

const formatIcons: Record<string, typeof FileText> = {
  print: FileText,
  reel: Clapperboard,
  book: BookOpen,
  presentation: Presentation,
  social: Images,
};

function StudioCards({ href }: { href: (route: string) => string }) {
  return (
    <div className={css.studios}>
      <Link to="/marketing-studio/listing">
        <figure>
          <img src="/studio-assets/workflow-twilight.webp" alt="" />
        </figure>
        <b>
          Listing Studio <span>↗</span>
        </b>
        <small>Edit listing photos and create videos.</small>
      </Link>
      <Link to={href('social?view=home')}>
        <figure>
          {[182, 183, 181].map((k) => (
            <img key={k} src={'/studio-video/verticals/' + k + '.jpg'} alt="" />
          ))}
        </figure>
        <b>
          Social Studio <span>↗</span>
        </b>
        <small>Posts, carousels, stories and Verticals.</small>
      </Link>
      <Link to={href('print')}>
        <figure>
          <img src="/studio-assets/hero-after.webp" alt="" />
          <img src="/studio-assets/selected-shoot.webp" alt="" />
        </figure>
        <b>
          Print Studio <span>↗</span>
        </b>
        <small>Flyers, postcards, presentations and books.</small>
      </Link>
    </div>
  );
}

// Keep the preview outside the project, shoot and draft queries on the signed-in home.
export function StudioHomePreview() {
  const mobile = useIsMobile();
  const href = (route: string) => root + '/' + route;
  if (mobile)
    return (
      <MobileHomePreview>
        <StudioCards href={href} />
      </MobileHomePreview>
    );
  return (
    <>
      <StudioSwitcher />
      <section className={css.home}>
        <div className={css.row}>
          <h1>Home</h1>
        </div>
        <div className={css.hero}>
          <div className={css.photo}>
            <img alt="" src="/studio-assets/hero-after.webp" />
          </div>
          <div className={css.copy}>
            <span>Marketing Studio</span>
            <h2>Explore design ideas</h2>
            <p>Browse templates and preview Reels. Private designs stay hidden in this view.</p>
            <div className={css.buttons}>
              <Link to={href('social?view=home')}>
                <Images size={15} /> Social feed
              </Link>
              <Link to={href('print')}>
                <LayoutGrid size={15} /> Print templates
              </Link>
            </div>
          </div>
        </div>
        <h2>Choose a studio</h2>
        <StudioCards href={href} />
      </section>
    </>
  );
}

export function StudioHome({ scope }: { scope: string }) {
  const [params, setParams] = useSearchParams();
  const mobile = useIsMobile();
  const { user, role } = useAuth();
  const { selection, openMedia, clearMedia, restoring } = useStudioMedia();
  const pick = selection[0];
  const [selected, select] = useState<Listing>();
  const [search, query] = useState('');
  const [projectPage, showPage] = useState(1);
  const library = params.get('view') === 'projects';
  const browsing = !mobile || library;
  const [searchOpen, setSearchOpen] = useState(false);
  const page = browsing ? projectPage : 1;
  // Home and Campaign share this route. Never reopen new designs under an old search or page.
  useEffect(() => {
    if (!browsing) {
      showPage(1);
      query('');
    }
  }, [browsing]);
  const [propertyPage, setPropertyPage] = useState(1);
  const [q, filter] = useState('');
  const [dialog, open] = useState<'listing' | 'formats' | 'robbie'>();
  const listings = useQuery({
    queryKey: ['marketing', scope, 'listings', q, propertyPage],
    queryFn: ({ signal }) => studio.listings(q, propertyPage, signal),
    retry: false,
    gcTime: 0,
  });
  const projects = useQuery({
    queryKey: ['marketing', scope, 'projects', page],
    queryFn: ({ signal }) => projectApi.list(page, signal),
    retry: false,
    gcTime: 0,
  });
  const social = useQuery({
    queryKey: ['social', scope, 'drafts', page],
    queryFn: () => studio.designs(page),
    retry: false,
    gcTime: 0,
  });
  const prints = useQuery({
    queryKey: ['marketing', scope, 'prints'],
    queryFn: () => loadLibrary(scope),
    retry: false,
    gcTime: 0,
  });
  const requested = pick?.listingId || params.get('listing');
  const target = useQuery({
    queryKey: ['social', scope, 'selected', requested],
    queryFn: () => studio.listing(requested!),
    enabled: !!requested && (!selected || !!pick),
    gcTime: 0,
    retry: false,
  });
  const listing = pick ? target.data : (selected ?? (requested ? target.data : listings.data?.listings[0]));
  const shootId = listing?.shootId;
  // The listing endpoint exposes original IDs. Use released web renditions for the panoramic strip.
  const gallery = useQuery({
    queryKey: ['marketing', scope, 'home-photos', shootId],
    enabled: !mobile && !library && !pick && !!shootId,
    queryFn: async ({ signal }) => {
      if (!shootId) return [];
      const { listings } = await mediaShoots({ shoots: [shootId] }, signal);
      const shoot = listings.find((item) => item.shootId === shootId);
      return shoot
        ? shootPhotos(shoot)
            .filter((item) => item.url)
            .slice(0, 3)
        : [];
    },
    retry: false,
    gcTime: 0,
  });
  const photos = pick ? selection.slice(0, 3) : (gallery.data ?? []);
  const local = new Map(prints.data?.projects.map((p) => [p.id, p]));
  const cloud = new Map(projects.data?.projects.map((p) => [p.project_id, p]));
  const rows = [
    ...(projects.data?.projects ?? [])
      .filter((p) => p.format !== 'social' && !(p.format === 'print' && local.get(p.project_id)?.archived))
      .map((p) => ({
        title: p.title,
        kind: p.format,
        link: p.format + '/' + p.project_id,
        modified: Date.parse(p.updated_at),
        id: p.project_id,
        art:
          p.format === 'print' && local.get(p.project_id)?.version === p.version
            ? local.get(p.project_id)?.art
            : undefined,
        photo: p.preview_mime?.startsWith('image/') ? p.preview_asset_id : undefined,
        draft: p.mode === 'draft',
        subtitle: p.mode === 'draft' ? 'Draft' : 'Saved',
      })),
    ...(social.data ?? []).map((d) => ({
      title: d.title,
      kind: 'social',
      link: 'social/designs/' + d.id,
      modified: Date.parse(d.updatedAt),
      id: d.id,
      art: undefined,
      photo:
        'scenes' in d.document && d.document.scenes[d.document.cover]?.media?.kind === 'image'
          ? d.document.scenes[d.document.cover].media?.id
          : undefined,
      draft: d.isDraft === true,
      subtitle: d.format,
    })),
    ...(page === 1 ? (prints.data?.projects ?? []) : [])
      .filter(
        (p) =>
          !p.archived &&
          (!cloud.has(p.id) ||
            (cloud.get(p.id)?.version ?? 0) < (p.version ?? 0) ||
            (p.unsynced && cloud.get(p.id)?.version === p.version)),
      )
      .map((p) => ({
        title: p.name,
        kind: 'print',
        link: 'print?edit=' + p.id,
        modified: p.modified,
        id: p.id,
        art: p.art,
        photo: undefined,
        draft: true,
        subtitle: p.unsynced && p.version ? 'Local changes' : 'On this device',
      })),
  ].sort((a, b) => b.modified - a.modified);
  const hasOlder = !!projects.data?.has_more || social.data?.length === 30;
  const term = browsing ? search.trim() : '';
  const visible = rows.filter(
    (p, i) =>
      rows.findIndex((r) => r.kind === p.kind && p.id === r.id) === i &&
      [p.title, p.kind, p.subtitle].join(' ').toLowerCase().includes(term.toLowerCase()),
  );
  const href = (route: string) => {
    const [path, options] = route.split('?');
    const values = new URLSearchParams(options);
    if (listing) values.set('listing', listing.id);
    if (dialog === 'robbie') {
      values.set('robbie', '1');
      if (values.get('format') === 'vertical-videos') {
        values.delete('format');
        return root + '/reel?' + values;
      }
    }
    return root + '/' + path + (values.size ? '?' + values : '');
  };

  const failed = [projects, social, prints].filter((q) => q.isError);
  const address = pick?.address || (pick ? 'Selected media' : listing?.address);
  const changeView = (projects: boolean) => {
    const next = new URLSearchParams(params);
    if (projects) next.set('view', 'projects');
    else next.delete('view');
    if (listing) next.set('listing', listing.id);
    query('');
    showPage(1);
    setSearchOpen(false);
    setParams(next);
  };
  const changeProperty = () => {
    // Keep the current selection intact when the user cancels the picker.
    if (listing && !pick) select(listing);
    filter('');
    setPropertyPage(1);
    open('listing');
  };
  if (mobile)
    return (
      <MobileHome
        key={browsing ? 'projects' : 'home'}
        scope={scope}
        listing={listing}
        href={href}
        staff={isMarketingStaff(user?.role ?? role)}
        rows={visible.map((p) => ({
          ...p,
          cover:
            p.art || p.photo ? <Cover scope={scope} art={p.art} photo={p.photo} /> : <LayoutGrid size={22} />,
        }))}
        search={search}
        onSearch={query}
        page={page}
        changePage={showPage}
        older={hasOlder}
        loading={projects.isLoading || social.isLoading || prints.isLoading}
        retry={failed.length ? () => failed.forEach((q) => void q.refetch()) : undefined}
      />
    );
  return (
    <>
      <StudioSwitcher listingId={listing?.id} />
      <section className={css.home}>
        <header className={css.header}>
          <h1>{library ? 'My designs' : 'Home'}</h1>
          <button
            type="button"
            className={css.property}
            disabled={restoring}
            onClick={changeProperty}
            title={address || 'Choose listing'}
          >
            {photos[0] ? <img alt="" src={photos[0].thumbnail || photos[0].url} /> : <Images size={16} />}
            <span>{restoring ? 'Restoring photos…' : address || 'Choose listing'}</span>
            <ChevronDown size={14} />
          </button>
          <button
            type="button"
            aria-label={searchOpen ? 'Close search' : 'Search designs'}
            aria-expanded={searchOpen}
            onClick={() => {
              setSearchOpen(!searchOpen);
              query('');
            }}
          >
            {searchOpen ? <X size={17} /> : <Search size={17} />}
          </button>
          <button
            type="button"
            className={css.projects}
            aria-label={library ? 'Studio home' : 'My designs'}
            onClick={() => changeView(!library)}
          >
            <FolderOpen size={16} />
            <span>{library ? 'Studio home' : 'My designs'}</span>
          </button>
          <button type="button" className={css.create} onClick={() => open('formats')}>
            <Plus size={16} /> Create
          </button>
        </header>
        {searchOpen && (
          <label className={css.search}>
            <Search size={15} />
            <input
              autoFocus
              type="search"
              aria-label="Search designs"
              value={search}
              onChange={(e) => query(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  query('');
                  setSearchOpen(false);
                }
              }}
              placeholder="Search your designs"
            />
          </label>
        )}
        {!library && !searchOpen && (
          <>
            <div className={css.hero}>
              <div className={css.photo} data-count={photos.length}>
                {photos.length ? (
                  photos.map((item) => <img key={item.id} alt="" src={item.url || item.thumbnail} />)
                ) : listing?.coverId &&
                  !gallery.isLoading &&
                  listing.assets?.some((a) => a.id === listing.coverId && a.mime.startsWith('image/')) ? (
                  <MediaThumb id={listing.coverId} />
                ) : (
                  !listing && <img alt="" src="/studio-assets/workflow-twilight.webp" />
                )}
              </div>
              <div className={css.copy}>
                <span>{pick ? 'Selected media' : listing ? 'Current listing' : 'Marketing Studio'}</span>
                <h2 title={address}>{address || 'Start a new design'}</h2>
                <p>
                  {pick
                    ? selection.length + (selection.length === 1 ? ' photo selected' : ' photos selected')
                    : listing
                      ? [
                          [listing.city, listing.state].filter(Boolean).join(', '),
                          listing.assetCount + (listing.assetCount === 1 ? ' file' : ' files'),
                        ]
                          .filter(Boolean)
                          .join('  ·  ')
                      : listings.isLoading
                        ? 'Loading your listings…'
                        : 'Start with a template or add your own media.'}
                </p>
                <div className={css.buttons}>
                  {listing ? (
                    <Link to={href('listing')}>
                      <Images size={15} /> View photos
                    </Link>
                  ) : (
                    <button type="button" disabled={restoring} onClick={() => openMedia()}>
                      <Images size={15} />{' '}
                      {isMarketingStaff(user?.role ?? role) ? 'Select shoot' : 'My shoots'}
                    </button>
                  )}
                  <button type="button" disabled={restoring} onClick={changeProperty}>
                    {address ? 'Change listing' : 'Choose listing'}
                    <ChevronDown size={14} />
                  </button>
                </div>
              </div>
            </div>
            <div className={css.row}>
              <h2>Create</h2>
              <button onClick={() => open('formats')}>
                All formats <ArrowUpRight size={15} />
              </button>
            </div>
            <div className={css.tiles}>
              {choices.map(
                ([label, route, Icon, detail, image]) =>
                  image && (
                    <Link key={route} to={href(route)} title={detail}>
                      <img alt="" src={image} />
                      <Icon size={16} />
                      {label}
                    </Link>
                  ),
              )}
            </div>
          </>
        )}
        {!library && (
          <div className={css.row}>
            <h2>{searchOpen ? 'Search designs' : 'Continue designing'}</h2>
            <button onClick={() => changeView(true)}>
              My designs <ArrowUpRight size={15} />
            </button>
          </div>
        )}
        {!!failed.length && (
          <button
            className="text-sm underline text-left"
            onClick={() => failed.forEach((q) => void q.refetch())}
          >
            Some projects could not load. Retry
          </button>
        )}
        {!!visible.length && (
          <div className={css.grid}>
            {visible.map((p) => {
              const Icon = formatIcons[p.kind] ?? FileText;
              return (
                <Link key={p.link} to={root + '/' + p.link}>
                  <div className={css.preview} data-kind={p.kind}>
                    <Cover scope={scope} art={p.art} photo={p.photo} />
                    <span className={css.kind}>
                      <Icon size={14} />
                      <span className="sr-only">{p.kind}</span>
                    </span>
                  </div>
                  <div className={css.caption}>
                    <b>{p.title || 'Untitled'}</b>
                    <small>
                      {p.kind === 'social' ? p.subtitle : p.kind} ·{' '}
                      {library
                        ? new Date(p.modified).toLocaleDateString()
                        : p.kind === 'social'
                          ? p.draft
                            ? 'Draft'
                            : 'Saved'
                          : p.subtitle}
                    </small>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
        {!visible.length && !failed.length && (
          projects.isLoading || social.isLoading || prints.isLoading
            ? <PageLoader label="Loading your designs" />
            : <p className="text-sm text-muted-foreground">
                {search ? 'No matches on this page.' : 'Your saved designs and drafts will appear here.'}
              </p>
        )}
        {(page > 1 || hasOlder) && (
          <div className={css.buttons}>
            <button disabled={page === 1} onClick={() => showPage(page - 1)}>
              Newer
            </button>
            <button disabled={!hasOlder} onClick={() => showPage(page + 1)}>
              Older
            </button>
          </div>
        )}
        <Dialog
          open={!!dialog}
          onOpenChange={(v) => {
            if (!v) open(undefined);
          }}
        >
          <DialogContent className="max-h-[90dvh] overflow-auto rounded-xl">
            <DialogTitle>
              {dialog === 'listing'
                ? 'Choose a listing'
                : dialog === 'robbie'
                  ? 'Create with Robbie'
                  : 'Choose a format'}
            </DialogTitle>
            <DialogDescription>
              {dialog === 'listing'
                ? 'Search your delivered properties.'
                : dialog === 'robbie'
                  ? 'Choose a format, then describe the design in the editor. Review any charges before saving.'
                  : listing?.address || 'You can add media in the editor.'}
            </DialogDescription>
            {dialog === 'listing' ? (
              <>
                <label className={css.search}>
                  <Search size={16} />
                  <input
                    type="search"
                    value={q}
                    aria-label="Find a property"
                    placeholder="Street or city"
                    onChange={(e) => {
                      filter(e.target.value);
                      setPropertyPage(1);
                    }}
                  />
                </label>
                {listings.data?.listings.map((l) => (
                  <button
                    className={css.choice}
                    key={l.id}
                    onClick={() => {
                      if (pick) clearMedia();
                      select(l);
                      const next = new URLSearchParams(params);
                      next.set('listing', l.id);
                      setParams(next, { replace: true });
                      open(undefined);
                    }}
                  >
                    {l.address} · {l.city}
                    <ArrowRight size={15} />
                  </button>
                ))}
                {!listings.data?.listings.length && (
                  <p>
                    {listings.isFetching
                      ? 'Loading…'
                      : listings.error
                        ? 'Listings unavailable. Try again later.'
                        : 'No listings found.'}
                  </p>
                )}
                <div className={css.buttons}>
                  <button disabled={propertyPage === 1} onClick={() => setPropertyPage(propertyPage - 1)}>
                    Previous
                  </button>
                  <button
                    disabled={!listings.data?.hasMore}
                    onClick={() => setPropertyPage(propertyPage + 1)}
                  >
                    Next
                  </button>
                </div>
              </>
            ) : (
              <>
                {dialog === 'formats' && (
                  <button type="button" className={css.choice} onClick={() => open('robbie')}>
                    <Sparkles size={18} /> Ask Robbie <ArrowRight size={16} />
                  </button>
                )}
                {choices.map(([label, route, Icon, detail]) => (
                  <Link className={css.choice} key={route} to={href(route)}>
                    <Icon size={18} />
                    {label}
                    <small>{detail}</small>
                  </Link>
                ))}
              </>
            )}
          </DialogContent>
        </Dialog>
      </section>
    </>
  );
}
