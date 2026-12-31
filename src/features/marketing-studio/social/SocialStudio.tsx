import { useIsMobile } from '@/hooks/use-mobile';
import { AppPreloader } from '@/app/AppPreloader';
import { PageLoader } from '@/components/layout/PageLoader';
import { MobileSocialBack } from './SocialMobile';
import { canOpenMarketing } from '@/utils/listingStudio';
import { lazy, Suspense, useState } from 'react';
import { Link, Navigate, Routes, Route, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/components/auth/AuthProvider';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { createDesign, type SocialFormat } from './editorModel';
import { SocialGallery, SocialPreviewGallery } from './SocialGallery';
import { useStudioPreview } from '../StudioPreview';
import { socialFormats } from './templateArt';
import { useStudioMedia } from '../media';
import { Icon, MediaThumb } from './StudioParts';
import {
  root,
  studio,
  describeError,
  packDesign,
  type Listing,
  type Saved,
  type Post,
  postStatus,
} from './studioApi';
import { Accounts, Calendar, Automations } from './StudioManage';
import { StudioSwitcher } from '../StudioSwitcher';
import styles from '../StudioSwitcher.module.css';
import './studio.css';
import './socialMobile.css';

const Workspace = lazy(() => import('./StudioWorkspace'));
const Videos = lazy(() =>
  import('../reels/VerticalGallery').then(({ VerticalGallery }) => ({ default: VerticalGallery })),
);
const sections = { calendar: 'Calendar', automations: 'Automations', accounts: 'Accounts' };
export default function SocialStudio() {
  const { user, role, isImpersonating } = useAuth();
  const preview = useStudioPreview();
  if (preview && user?.id) return <PreviewPages key={user.id} scope={String(user.id)} />;
  if (!user?.id || !canOpenMarketing(user.role ?? role, isImpersonating, user.isActive))
    return <Navigate to="/dashboard" replace />;
  return <StudioShell key={user.id} scope={String(user.id)} />;
}

// Mount the public template gallery directly. The regular shell also opens editors
// and starts private posts, drafts and account queries on the client's behalf.
function PreviewPages({ scope }: { scope: string }) {
  const mobile = useIsMobile();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const format = socialFormats.find((id) => id === params.get('format'));
  if (
    pathname.replace(/\/$/, '') !== root ||
    (params.has('format') && !format) ||
    (params.has('view') && !['home', 'ideas'].includes(params.get('view')!)) ||
    [...params.keys()].some((key) => !['view', 'tab', 'format', 'q'].includes(key))
  ) return <Navigate to={root} replace />;

  return (
    <div className="ss-shell">
      <div className={styles.page}>
        {!mobile && <StudioSwitcher compact />}
        <div className="social-desk">
          <SocialPreviewGallery key={format ?? 'home'} scope={scope} format={format ?? 'home'} />
        </div>
      </div>
    </div>
  );
}

export function StudioShell({ scope }: { scope: string }) {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  if (params.get('format') === 'vertical-videos' && pathname.replace(/\/$/, '') === root)
    return (
      <div className="sg-video-page">
        <Suspense fallback={<AppPreloader />}>
          <Videos />
        </Suspense>
      </div>
    );
  return <SocialPages scope={scope} />;
}

function socialView(params: URLSearchParams) {
  return (
    params.get('view') ||
    (params.has('create')
      ? 'listing'
      : socialFormats.some((k) => k === params.get('format'))
        ? 'ideas'
        : 'home')
  );
}

function SocialPages({ scope }: { scope: string }) {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const gallery = pathname.replace(/\/$/, '') === root && !['listing', 'recent'].includes(socialView(params));
  const mobile = useIsMobile();
  const { data, hasNextPage, fetchNextPage, isFetching, error, refetch } = useInfiniteQuery({
    queryKey: ['social', scope, 'posts'],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => studio.posts(pageParam, signal),
    getNextPageParam: (last, _all, page) => (last.length === 100 ? page + 1 : undefined),
    refetchInterval: 45000,
    retry: 1,
    gcTime: 0,
  });
  const posts = [...new Map((data?.pages.flat() ?? []).map((post) => [post.id, post])).values()];
  return (
    <div className="ss-shell">
      <Routes>
        <Route
          path="designs/:id/*"
          element={
            <Suspense fallback={<AppPreloader />}>
              <Workspace scope={scope} />
            </Suspense>
          }
        />
        <Route
          path="*"
          element={
            <div className={styles.page}>
              {(!mobile || !gallery) && <StudioSwitcher compact={gallery} />}
              {mobile && (
                <Routes>
                  {Object.entries(sections).map(([path, title]) => (
                    <Route key={path} path={path} element={<MobileSocialBack title={title} />} />
                  ))}
                  <Route path="*" element={null} />
                </Routes>
              )}
              {error && (
                <button className="ss-error" onClick={() => refetch()}>
                  Calendar unavailable. Retry
                </button>
              )}
              <Routes>
                <Route
                  index
                  element={
                    <Home
                      scope={scope}
                      posts={posts}
                      calendarLoading={!data && !error}
                      calendarFailed={!!error}
                    />
                  }
                />
                <Route
                  path="calendar"
                  element={
                    <Calendar
                      posts={posts}
                      refresh={refetch}
                      busyLoading={isFetching}
                      loadOlder={hasNextPage ? () => fetchNextPage() : undefined}
                    />
                  }
                />
                <Route path="automations" element={<Automations scope={scope} />} />
                <Route path="accounts" element={<Accounts scope={scope} />} />
                <Route path="*" element={<Navigate to={root} replace />} />
              </Routes>
            </div>
          }
        />
      </Routes>
    </div>
  );
}

function Home({
  scope,
  posts,
  calendarLoading,
  calendarFailed,
}: {
  scope: string;
  posts: Post[];
  calendarLoading: boolean;
  calendarFailed: boolean;
}) {
  const mobile = useIsMobile();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const { selection } = useStudioMedia();
  const chosen = socialFormats.find((k) => k === params.get('format'));
  const format =
    chosen && chosen !== 'vertical-videos'
      ? chosen
      : params.get('create') === 'carousel'
        ? 'carousel'
        : 'post';
  const screen = socialView(params);
  const hub = screen === 'home';
  const requested = params.get('listing');
  function showView(view: string) {
    const next = new URLSearchParams(params);
    if (!hub) next.set('format', format);
    const shoot = selection.find((item) => item.listingId)?.listingId;
    if (shoot) next.set('listing', shoot);
    next.set('view', view);
    next.delete('create');
    setParams(next);
  }
  const target = useQuery({
    queryKey: ['social', scope, 'selected', requested],
    queryFn: () => studio.listing(requested!),
    enabled: !!requested && screen === 'listing',
    gcTime: 0,
    retry: false,
  });
  const [q, search] = useState(''),
    [page, setPage] = useState(1);
  const [picker, openPicker] = useState(false),
    [blank, openBlank] = useState(false);
  const [selected, choose] = useState<Listing>();
  const [photo, move] = useState(0),
    [kind, setKind] = useState('Just listed'),
    [brief, write] = useState('');
  const [saving, setSaving] = useState(false),
    [error, setError] = useState('');
  const results = useQuery({
    queryKey: ['social', scope, 'listings', q, page],
    queryFn: ({ signal }) => studio.listings(q, page, signal),
    enabled: screen === 'listing',
    retry: 1,
    gcTime: 0,
  });
  const [draftPage, setDraftPage] = useState(1);
  const drafts = useQuery({
    queryKey: ['social', scope, 'drafts', hub ? 1 : draftPage],
    queryFn: () => studio.designs(hub ? 1 : draftPage),
    enabled: hub || screen === 'recent' || screen === 'listing',
    retry: 1,
    gcTime: 0,
  });
  const list = results.data?.listings ?? [],
    listing = selected ?? (requested ? target.data : list[0]);
  const sources = listing?.assets.filter((a) => a.mime.startsWith('image/')) ?? [];
  const index = photo % sources.length || 0;
  const address = listing ? [listing.address, listing.city].filter(Boolean).join(', ') : '';
  const headline =
    kind === 'Custom'
      ? brief.trim().split('\n')[0].slice(0, 60) || 'Your story'
      : kind === 'Open house'
        ? 'Open House'
        : kind === 'Just listed'
          ? 'Just Listed'
          : 'Sold';
  async function start(format: SocialFormat, fromListing = false) {
    if (saving) return;
    setSaving(true);
    setError('');
    openBlank(false);
    try {
      if (fromListing && (!listing || !sources.length))
        throw Error('Choose a listing with available photos.');
      const picks = fromListing
        ? [...sources.slice(index), ...sources.slice(0, index)].slice(0, format === 'image' ? 1 : 5)
        : [];
      const caption = fromListing
        ? [headline + ' · ' + address, brief.trim()].filter(Boolean).join('\n\n')
        : '';
      const design = createDesign(
        format,
        picks.map((s) => ({ id: s.id, url: '', kind: 'image', name: s.name })),
        fromListing ? { headline, subtitle: address } : undefined,
      );
      design.postCaption = caption;
      const title = fromListing
        ? listing.address + ' · ' + kind
        : 'Untitled ' + (format === 'custom' ? 'design' : format);
      const draft = await studio.create(
        packDesign(title.slice(0, 160), design, fromListing ? listing.id : null),
      );
      nav(root + '/designs/' + draft.id + (params.has('robbie') ? '?robbie=1' : ''));
    } catch (e) {
      setError(describeError(e));
    } finally {
      setSaving(false);
    }
  }
  const gallery = screen !== 'listing' && screen !== 'recent';
  return (
    <div className={gallery ? 'social-desk' : 'ss-page sg-page'}>
      {gallery && (
        <SocialGallery
          key={hub ? 'home' : format}
          scope={scope}
          format={hub ? 'home' : format}
          recent={() => {
            setDraftPage(1);
            showView('recent');
          }}
          listing={() => showView('listing')}
          blank={() => openBlank(true)}
          desk={{
            posts,
            drafts: drafts.data || [],
            loading: drafts.isLoading,
            failed: drafts.isError,
            retry: drafts.refetch,
            calendarLoading,
            calendarFailed,
          }}
        />
      )}
      {!gallery &&
        (mobile ? (
          <MobileSocialBack title={screen === 'recent' ? 'My designs' : 'From a listing'} />
        ) : (
          <button className="ss-btn sg-back" onClick={() => showView(chosen ? 'ideas' : 'home')}>
            <Icon name="ArrowLeft" />
            Back to ideas
          </button>
        ))}
      {error && (
        <p className="ss-error" role="alert">
          {error}
        </p>
      )}
      {screen === 'listing' && (
        <>
          <div className="ss-lead">
            <div>
              <h1>Create a post</h1>
              {params.get('create') === 'carousel' && (
                <button
                  className="ss-btn primary"
                  disabled={saving || target.isFetching}
                  onClick={() => start('carousel', !!sources.length)}
                >
                  {params.has('robbie') ? 'Create carousel with Robbie' : 'Start carousel'}
                </button>
              )}
              <p>Turn a listing into a social post, or make something of your own.</p>
            </div>
            <div className="ss-flex ss-actions">
              <button disabled={saving} className="ss-btn" onClick={() => openBlank(true)}>
                <Icon name="Plus1" />
                Start from scratch
              </button>
            </div>
          </div>
          <div className="ss-card ss-hero">
            <div className="ss-photo">
              {sources[index] ? (
                <>
                  <MediaThumb key={sources[index].id} id={sources[index].id} alt={address} />
                  <span className="ss-count">
                    <Icon name="Images" />
                    {sources.length} listing photos
                  </span>
                  <div className="ss-poster">
                    <strong>{headline}</strong>
                    <small>{brief.slice(0, 60)}</small>
                    <span>{address}</span>
                  </div>
                  <div className="ss-arrows">
                    {[-1, 1].map((n) => (
                      <button
                        key={n}
                        aria-label={n === 1 ? 'Next photo' : 'Previous photo'}
                        onClick={() => move((index + n + sources.length) % sources.length)}
                      >
                        <Icon name={n === 1 ? 'ChevronRight1' : 'ChevronLeft'} />
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="ss-empty">
                  <Icon name="Images" />
                  <h2>{results.isLoading ? 'Loading photos…' : 'Start with your own media'}</h2>
                  <p>Choose a blank canvas and add photos, video or text.</p>
                  <button className="ss-btn" disabled={saving} onClick={() => openBlank(true)}>
                    Choose a format
                  </button>
                </div>
              )}
            </div>
            <div className="ss-form">
              <div>
                <strong>Listing</strong>
                <button
                  className="ss-listing"
                  onClick={() => {
                    if (listing) choose(listing);
                    openPicker(true);
                  }}
                >
                  <span className="ss-tile">
                    <MediaThumb id={sources[index]?.id} />
                  </span>
                  <span>
                    {listing?.address || 'Choose a listing'}
                    <small>
                      {listing
                        ? [listing.city, listing.state, listing.zip].filter(Boolean).join(' ')
                        : 'Delivered photos'}
                    </small>
                  </span>
                  <Icon name="ChevronsUpDown" />
                </button>
                {results.error && (
                  <button className="ss-error" onClick={() => results.refetch()}>
                    Listings unavailable. Retry
                  </button>
                )}
              </div>
              <div>
                <strong>What are you sharing?</strong>
                <div className="ss-kinds">
                  {['Just listed', 'Open house', 'Sold', 'Custom'].map((s) => (
                    <button key={s} aria-pressed={kind === s} onClick={() => setKind(s)}>
                      {kind === s && <Icon name="Check" />}
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <label>
                What should the post highlight?
                <textarea
                  maxLength={500}
                  rows={3}
                  placeholder="Add details for the caption, such as an open house date and time."
                  value={brief}
                  onChange={(e) => write(e.target.value)}
                />
                <small>{brief.length} / 500</small>
              </label>
              <div>
                <button
                  className="ss-btn primary wide"
                  disabled={saving}
                  onClick={() =>
                    start(
                      format === 'story'
                        ? 'story'
                        : format === 'carousel' || (!params.has('format') && sources.length > 1)
                          ? 'carousel'
                          : 'image',
                      !!sources.length,
                    )
                  }
                >
                  <Icon name="Sparkles" />
                  {saving
                    ? 'Preparing design…'
                    : sources.length
                      ? 'Create from listing'
                      : 'Create blank post'}
                </button>
                <small className="ss-center">Review the design and caption before anything goes live.</small>
              </div>
            </div>
          </div>
        </>
      )}
      {(screen === 'listing' || screen === 'recent') && (
        <>
          <div className="ss-between">
            <h2>Recent designs</h2>
            <Link to={root + '/calendar'}>
              <Icon name="CalendarDays" />
              View calendar
            </Link>
          </div>
          {drafts.isLoading ? (
            <PageLoader label="Loading designs" />
          ) : drafts.error ? (
            <button className="ss-btn" onClick={() => drafts.refetch()}>
              Retry loading designs
            </button>
          ) : drafts.data?.length ? (
            <div className="ss-grid">
              {drafts.data.map((d) => (
                <DesignCard
                  key={d.id}
                  draft={d}
                  post={posts.find((p) => p.designId === d.id && p.version === d.version)}
                />
              ))}
            </div>
          ) : (
            <p>Your saved designs and automated drafts will appear here.</p>
          )}
          {(draftPage > 1 || drafts.data?.length === 30) && (
            <div className="ss-flex">
              <button
                className="ss-btn"
                disabled={draftPage === 1}
                onClick={() => setDraftPage(draftPage - 1)}
              >
                Newer designs
              </button>
              <button
                className="ss-btn"
                disabled={drafts.data?.length !== 30}
                onClick={() => setDraftPage(draftPage + 1)}
              >
                Older designs
              </button>
            </div>
          )}
        </>
      )}
      <Dialog open={blank} onOpenChange={openBlank}>
        <DialogContent className="ss-shell">
          <DialogTitle>Create a design</DialogTitle>
          <DialogDescription>Choose a format. Add your own text and media in the editor.</DialogDescription>
          <div className="ss-stack">
            <button
              className="ss-btn"
              onClick={() => {
                openBlank(false);
                showView('listing');
              }}
            >
              <Icon name="Images" /> From a listing
            </button>
            <p>Start from scratch</p>
            {Object.entries({
              image: 'Square post · 1080 × 1080',
              carousel: 'Carousel · 1080 × 1350',
              story: 'Story · 1080 × 1920',
              reel: 'Verticals · 1080 × 1920',
              custom: 'Custom design',
            }).map(([key, label]) => (
              <button className="ss-btn" key={key} onClick={() => start(key as SocialFormat)}>
                {label}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={picker} onOpenChange={openPicker}>
        <DialogContent className="ss-shell">
          <DialogTitle>Choose a listing</DialogTitle>
          <DialogDescription>Search your delivered listings.</DialogDescription>
          <input
            aria-label="Search listings"
            placeholder="Street or city"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              setPage(1);
            }}
          />
          <div className="ss-scroll">
            {list.map((l) => (
              <button
                className="ss-listing"
                key={l.id}
                onClick={() => {
                  choose(l);
                  move(0);
                  openPicker(false);
                }}
              >
                <span className="ss-tile">
                  <MediaThumb id={l.coverId} />
                </span>
                <span>
                  {l.address}
                  <small>
                    {l.city} · {l.assetCount} files
                  </small>
                </span>
              </button>
            ))}
            {!list.length && (
              <p>
                {results.isFetching
                  ? 'Searching…'
                  : results.error
                    ? 'Try searching again.'
                    : 'No matching listings.'}
              </p>
            )}
          </div>
          <div className="ss-between">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            <button disabled={!results.data?.hasMore} onClick={() => setPage(page + 1)}>
              Next
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
function DesignCard({ draft, post }: { draft: Saved; post?: Post }) {
  const d = draft.document;
  const scene = 'scenes' in d ? d.scenes[d.cover] : undefined;
  return (
    <Link className="ss-card ss-draft" to={root + '/designs/' + draft.id}>
      <div className="ss-art">
        <MediaThumb id={scene?.media?.id || draft.assetIds[0]} video={scene?.media?.kind === 'video'} />
        <b className="ss-tag">{post ? postStatus(post) : 'automated' in d ? 'Needs review' : 'Draft'}</b>
        <span>{scene?.headline || draft.title}</span>
      </div>
      <strong>{draft.title}</strong>
      <small>
        {draft.format} · {new Date(draft.updatedAt).toLocaleString()}
      </small>
    </Link>
  );
}
