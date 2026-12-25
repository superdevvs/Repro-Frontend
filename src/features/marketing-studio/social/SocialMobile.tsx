import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, FolderOpen, Layers, Play, Search, Smartphone, Square, X } from 'lucide-react';
import { StudioShootPill } from '../StudioSwitcher';
import { useStudioMedia } from '../media';
import { root, type Saved, type Post, postStatus } from './studioApi';
import { IdeaCanvas } from './SocialGallery';
import { ideas, samplePhoto } from './templateArt';
import { MediaThumb } from './StudioParts';

const formats = [
  ['post', 'Post', Square, 'dusk'],
  ['carousel', 'Carousel', Layers, 'living'],
  ['story', 'Story', Smartphone, 'dining'],
  ['vertical-videos', 'Vertical video', Play, 'aerial'],
] as const;

export function MobileSocialBack({ title, to = root }: { title: string; to?: string }) {
  return (
    <div className="sg-mobile-heading">
      <Link to={to} aria-label="Back to Social Studio">
        <ChevronLeft />
      </Link>
      <h1>{title}</h1>
    </div>
  );
}

export function MobileSocialHub({
  drafts,
  posts,
  loading,
  failed,
  retry,
  recent,
}: {
  drafts: Saved[];
  posts: Post[];
  loading: boolean;
  failed: boolean;
  retry: () => void;
  recent: () => void;
}) {
  const [params] = useSearchParams();
  const { selection } = useStudioMedia();
  const [searching, toggle] = useState(false);
  const [query, search] = useState('');
  const listing = selection.find((item) => item.listingId)?.listingId || params.get('listing');
  const suffix = listing ? '&listing=' + encodeURIComponent(listing) : '';
  const term = query.trim().toLowerCase();
  const visible = drafts.filter((d) => d.title.toLowerCase().includes(term)).slice(0, 6);
  const matching = formats.filter(
    ([id, label]) =>
      label.toLowerCase().includes(term) ||
      ideas.some(
        (idea) =>
          idea.format === id &&
          [idea.title, idea.group, idea.description].join(' ').toLowerCase().includes(term),
      ),
  );

  return (
    <section className="sg-hub">
      <div className="sg-hub-title">
        <h1>Social Studio</h1>
        <button
          aria-label={searching ? 'Close search' : 'Search social designs'}
          aria-expanded={searching}
          onClick={() => {
            toggle(!searching);
            search('');
          }}
        >
          {searching ? <X /> : <Search />}
        </button>
        <button aria-label="My designs" onClick={recent}>
          <FolderOpen />
        </button>
      </div>
      {searching && (
        <input
          type="search"
          autoFocus
          aria-label="Search templates and recent designs"
          placeholder="Search templates and recent designs"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <StudioShootPill />
      <div className="sg-hub-row">
        <h2>Create</h2>
        <Link to={'/marketing-studio/print?tab=Brand+kit' + suffix}>Brand kit</Link>
      </div>
      <div className="sg-tiles">
        {matching.map(([format, label, Icon, photo]) => (
          <Link
            key={format}
            to={
              root +
              '?format=' +
              format +
              suffix +
              (term && !label.toLowerCase().includes(term) ? '&q=' + encodeURIComponent(query.trim()) : '')
            }
          >
            <img alt="" src={samplePhoto(photo)?.url} />
            <Icon aria-hidden />
            <span>{label}</span>
          </Link>
        ))}
      </div>
      {!matching.length && <p>No matching templates. Try another search.</p>}
      <div className="sg-hub-row">
        <h2>Continue working</h2>
        <button onClick={recent}>See all</button>
      </div>
      {loading ? (
        <p role="status">Loading designs…</p>
      ) : failed ? (
        <button className="ss-btn" onClick={retry}>
          Retry loading designs
        </button>
      ) : visible.length ? (
        <div className="sg-continue">
          {visible.map((draft) => {
            const doc = draft.document;
            const cover = 'scenes' in doc ? doc.scenes[doc.cover] : undefined;
            const post = posts.find((p) => p.designId === draft.id && p.version === draft.version);
            return (
              <Link key={draft.id} to={root + '/designs/' + draft.id}>
                <div>
                  {'scenes' in doc && !cover?.media ? (
                    <IdeaCanvas design={doc} index={doc.cover} />
                  ) : (
                    <MediaThumb
                      id={cover?.media?.id || draft.assetIds[0]}
                      video={cover?.media?.kind === 'video'}
                    />
                  )}
                </div>
                <strong>{draft.title}</strong>
                <small>
                  {draft.format === 'image'
                    ? 'Post'
                    : draft.format === 'reel'
                      ? 'Vertical video'
                      : draft.format}{' '}
                  · {post ? postStatus(post) : 'automated' in doc ? 'Needs review' : 'Draft'}
                </small>
              </Link>
            );
          })}
        </div>
      ) : (
        <p className="sg-no-drafts">
          {term
            ? 'No recent designs match this search.'
            : 'Choose a format above to start your first design.'}
        </p>
      )}
    </section>
  );
}
