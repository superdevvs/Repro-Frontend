import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Clock, Film, Image, Images, Layers, Play, Square } from 'lucide-react';
import { useStudioMedia } from '../media';
import { Badge, MediaThumb } from './StudioParts';
import { names, postStatus, root, weekDates, type Post, type Saved } from './studioApi';
import { samplePhoto, type SocialIdea } from './templateArt';
import { IdeaCanvas } from './IdeaCanvas';
import './socialDesk.css';

export type SocialOverview = {
  posts: Post[];
  drafts: (Saved & { isDraft?: boolean })[];
  loading: boolean;
  failed: boolean;
  retry: () => void;
  calendarLoading: boolean;
  calendarFailed: boolean;
};

type DeskActions = {
  recent: () => void;
  open: (idea: SocialIdea) => void;
  bookmark: (id: string, name: string) => ReactNode;
  videos: string;
};

function calendar(day: Date) {
  return root + '/calendar?date=' + encodeURIComponent(day.toISOString());
}

function ThisWeek({ desk, recent }: { desk: SocialOverview; recent: () => void }) {
  const { posts, drafts } = desk;
  const today = new Date();
  const days = weekDates(today);
  const week = posts
    .filter(
      (post) =>
        post.status !== 'cancelled' &&
        days.some((day) => day.toDateString() === new Date(post.scheduledAt).toDateString()),
    )
    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const upcoming = week.filter((post) => Date.parse(post.scheduledAt) >= today.getTime());
  const events = upcoming.length ? upcoming : [...week].reverse();
  const ready = posts.filter((post) => post.status === 'manual_ready').length;
  const review = drafts.filter((d) => d.isDraft === true || 'automated' in d.document).length;
  return (
    <section className="sd-panel sd-calendar">
      <div className="sd-heading">
        <h2>This week</h2>
        <Link to={root + '/calendar'}>
          Calendar{ready > 0 && ' · ' + ready + ' ready'} <ArrowUpRight size={14} />
        </Link>
      </div>
      <div className="sd-days">
        {days.map((day) => {
          const date = day.toDateString();
          const count = week.filter((p) => new Date(p.scheduledAt).toDateString() === date).length;
          return (
            <Link
              key={date}
              to={calendar(day)}
              aria-label={date + (count ? ' · ' + count + ' posts' : '')}
              aria-current={today.toDateString() === date ? 'date' : undefined}
            >
              <span>{day.toLocaleDateString('en-US', { weekday: 'narrow' })}</span>
              <strong>{day.getDate()}</strong>
              {count > 0 && <i />}
            </Link>
          );
        })}
      </div>
      {events.length ? (
        <div className="sd-posts">
          {events.slice(0, 3).map((post) => {
            const when = new Date(post.scheduledAt);
            const channel = names[post.channel] || post.channel;
            const day =
              when.toDateString() === today.toDateString()
                ? 'Today'
                : when.toLocaleDateString('en-US', { weekday: 'short' });
            const time = when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
            return (
              <Link key={post.id} to={calendar(when)} title={postStatus(post) + ' · ' + channel}>
                <span className="sd-thumb">
                  {post.assetIds[0] && post.format !== 'reel' ? (
                    <MediaThumb id={post.assetIds[0]} />
                  ) : post.format === 'reel' ? (
                    <Film size={17} />
                  ) : (
                    <Image size={17} />
                  )}
                </span>
                <span>
                  <strong>{post.title}</strong>
                  <small>
                    {day} · {time}
                    {post.status !== 'scheduled' && ' · ' + postStatus(post)}
                  </small>
                </span>
                <span aria-label={channel} role="img">
                  <Badge code={post.channel} />
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <p>
          {desk.calendarLoading
            ? 'Loading calendar…'
            : desk.calendarFailed
              ? 'Calendar unavailable.'
              : 'No posts scheduled this week.'}
        </p>
      )}
      <button type="button" className="sd-review" onClick={recent}>
        <Clock size={16} />
        {review
          ? review + (drafts.length === 30 ? '+' : '') + (review === 1 ? ' draft' : ' drafts') + ' to review'
          : 'My designs'}
        <ArrowRight size={16} />
      </button>
    </section>
  );
}

function ShootPhotos() {
  const { selection, openMedia, restoring } = useStudioMedia();
  const pick = () => openMedia();
  return (
    <section className="sd-panel sd-photos">
      <div className="sd-heading">
        <h2>{selection.some((item) => !item.shootId) ? 'Selected photos' : 'Shoot photos'}</h2>
        {selection.length > 0 && (
          <button disabled={restoring} onClick={pick}>
            View {selection.length} <ArrowUpRight size={14} />
          </button>
        )}
      </div>
      {selection.length > 0 ? (
        <button className="sd-picks" disabled={restoring} onClick={pick} aria-label="Review selected photos">
          {selection.slice(0, 6).map((photo) => (
            <img key={photo.id} src={photo.thumbnail || photo.url} alt={photo.name} />
          ))}
        </button>
      ) : (
        <p>
          {restoring
            ? 'Restoring photos…'
            : 'Choose a shoot or upload your own photos to personalize a design.'}
        </p>
      )}
      <button className="sd-choose" disabled={restoring} onClick={pick}>
        <Images size={16} /> Choose photos
      </button>
    </section>
  );
}

export function FeaturedReel({ videos, bookmark }: Pick<DeskActions, 'videos' | 'bookmark'>) {
  const { selection } = useStudioMedia();
  return (
    <article className="sd-feature sd-film">
      <Link to={videos} aria-label="Step inside · Browse vertical videos">
        <img alt="" src={samplePhoto('sofa').url} />
        <span className="sd-chip">
          <Film size={13} />
          Reel
        </span>
        <span className="sd-play">
          <Play size={19} />
        </span>
        <span className="sd-cover">
          <span>A private tour</span>
          <em>Step inside</em>
          <span>{selection.length ? selection[0].address || 'A closer look' : '18 Willow Lane'}</span>
        </span>
      </Link>
      {bookmark('private-tour', 'Step inside')}
    </article>
  );
}

function Featured({
  post,
  carousel,
  open,
  bookmark,
  videos,
}: DeskActions & { post: SocialIdea; carousel: SocialIdea }) {
  const { selection } = useStudioMedia();
  const photo = selection[0];
  return (
    <section className="sd-featured" aria-label="Featured designs">
      <article className="sd-feature sd-lead">
        <h2 className="sr-only">Create a post</h2>
        <button onClick={() => open(post)}>
          <img alt="" src={photo?.thumbnail || photo?.url || samplePhoto('villa').url} />
          <span className="sd-chip">
            <Square size={13} />
            Post
          </span>
          <span className="sd-cover">
            <span>Just listed</span>
            <em>{photo ? photo.address || 'A closer look' : post.pages[0].headline}</em>
          </span>
          <span className="sd-use">
            <ArrowUpRight size={13} /> Use design
          </span>
        </button>
        {bookmark(post.id, post.title)}
      </article>
      <FeaturedReel videos={videos} bookmark={bookmark} />
      <article className="sd-feature sd-tour">
        <button onClick={() => open(carousel)}>
          <img alt="" src={photo?.thumbnail || photo?.url || samplePhoto('courtyard').url} />
          <span className="sd-chip">
            <Layers size={13} />
            Carousel
          </span>
          <span className="sd-cover">
            <span>{photo ? 'You’re invited' : 'This Sunday'}</span>
            <em>Open house</em>
            <span>{photo ? 'Ask for tour times' : '11 AM – 1 PM   /   Bethesda'}</span>
          </span>
        </button>
        {bookmark(carousel.id, carousel.title)}
      </article>
    </section>
  );
}

function Draft({ draft, post }: { draft: Saved; post?: Post }) {
  const doc = draft.document;
  const cover = 'scenes' in doc ? doc.scenes[doc.cover] : undefined;
  const date = new Date(draft.updatedAt);
  return (
    <Link to={root + '/designs/' + draft.id} className="sd-draft">
      <span className="sd-art">
        {'scenes' in doc && cover && !cover.media ? (
          <IdeaCanvas design={doc} index={doc.cover} />
        ) : (
          <MediaThumb id={cover?.media?.id || draft.assetIds[0]} video={cover?.media?.kind === 'video'} />
        )}
      </span>
      <strong>{draft.title}</strong>
      <small>
        {post ? postStatus(post) : 'automated' in doc ? 'Needs review' : 'Draft'} ·{' '}
        {date.toLocaleDateString([], { month: 'short', day: 'numeric' })}
      </small>
    </Link>
  );
}

export function RecentDesigns({
  desk,
  recent,
  query = '',
}: {
  desk: SocialOverview;
  recent: () => void;
  query?: string;
}) {
  const list = desk.drafts
    .filter((d) => d.title.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 3);
  if (!list.length && !desk.failed && !desk.loading) return null;
  return (
    <section className="sd-recent">
      <div className="sd-heading">
        <h2>Continue editing</h2>
        <button onClick={recent}>
          My designs <ArrowUpRight size={14} />
        </button>
      </div>
      {desk.loading ? (
        <p role="status">Loading designs…</p>
      ) : desk.failed ? (
        <button onClick={desk.retry}>Retry loading designs</button>
      ) : (
        <div className="sd-resume">
          {list.map((d) => (
            <Draft
              key={d.id}
              draft={d}
              post={desk.posts.find((p) => p.designId === d.id && p.version === d.version)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function SocialDesk({
  desk,
  children,
  post,
  carousel,
  postsPath,
  ...actions
}: DeskActions & {
  desk: SocialOverview;
  children: ReactNode;
  post: SocialIdea;
  carousel: SocialIdea;
  postsPath: string;
}) {
  return (
    <div className="sd-board">
      <div className="sd-designs">
        <Featured post={post} carousel={carousel} {...actions} />
        <RecentDesigns desk={desk} recent={actions.recent} />
        <section className="sd-more">
          <div className="sd-heading">
            <h2>More post ideas</h2>
            <Link to={postsPath}>
              View all <ArrowUpRight size={14} />
            </Link>
          </div>
          {children}
        </section>
      </div>
      <div className="sd-panels">
        <ThisWeek desk={desk} recent={actions.recent} />
        <ShootPhotos />
      </div>
    </div>
  );
}
