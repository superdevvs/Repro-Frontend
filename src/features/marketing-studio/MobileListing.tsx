import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUp,
  ArrowUpRight,
  History,
  Image,
  Layers,
  Play,
  Plus,
  Sparkles,
  Video,
  Wallet,
} from 'lucide-react';
import { usePermission } from '@/hooks/usePermission';
import { buildShootStudioHref } from '@/components/studio/shootStudioDeepLink';
import { studioRevisionsDashboardHref } from '@/utils/studioRevisionNavigation';
import { LISTING_STUDIO_CLIENT_PATH as root } from '@/config/listingStudio';
import type { StudioService } from '@/types/listingStudioClient';
import { ListingComparison } from './ListingComparison';
import { StudioShootPill } from './StudioSwitcher';
import { useStudioMedia, type StudioMediaItem } from './media';
import s from './MobileListing.module.css';

const ideas = [
  ['staging', 'Staging', 'listing-studio/staging-bedroom-v2.webp', 'virtual-staging'],
  ['grass', 'Green grass', 'listing-studio/grass-farmhouse-v2.webp', 'green-grass'],
  ['decluttering', 'Declutter', 'listing-studio/declutter-kitchen-v2.webp', 'declutter'],
] as const;
type Props = { onReview?: (photo: StudioMediaItem, service: StudioService) => void; children?: ReactNode };

export function MobileListing({ onReview, children }: Props) {
  const { selection, openMedia, restoring } = useStudioMedia();
  const { can } = usePermission();
  const navigate = useNavigate();
  const staff = !onReview;
  const editor = staff && can('ai-editing', 'view');
  const [prompt, setPrompt] = useState('');
  const photo = selection.find((p) => (p.fileId && p.listingId) || (!staff && p.file));
  const videos =
    '/marketing-studio/social?format=vertical-videos' +
    (photo?.listingId ? '&listing=' + encodeURIComponent(photo.listingId) : '');
  const review = (service: StudioService, preset: string) => {
    const apply = (item: StudioMediaItem) => {
      if (onReview) {
        onReview(item, service);
        return;
      }
      if (item.fileId && item.listingId)
        navigate(
          root +
            '?' +
            new URLSearchParams({
              tab: 'listing',
              listing: item.listingId,
              file: String(item.fileId),
              preset,
            }),
        );
    };
    if (photo) apply(photo);
    else openMedia({ max: 1, shootsOnly: staff, onApply: (items) => apply(items[0]) });
  };
  const edit = (video: boolean) => {
    if (!editor) {
      if (prompt.trim())
        navigate('/chat-with-reproai', {
          state: {
            initialMessage: prompt.trim(),
            context: { source: 'listing_studio', targetShootId: photo?.shootId },
          },
        });
      else if (video) navigate(videos);
      else navigate(root + '?tab=listing');
      return;
    }
    const href =
      photo?.shootId && buildShootStudioHref({ shootId: photo.shootId, media: video ? 'videos' : 'images' });
    navigate(href || root + '?section=' + (video ? 'video' : 'image'), {
      state: { studioPrompt: prompt.trim() },
    });
  };
  return (
    <div className={s.page}>
      <header>
        <h1>Luxury Listing Studio</h1>
        {(!staff || editor) && (
          <Link aria-label="Editing history" to={root + (staff ? '?d=projects' : '?tab=photos')}>
            <History size={20} />
          </Link>
        )}
      </header>
      <StudioShootPill />
      <div className={s.example}>
        <ListingComparison />
        <button disabled={restoring} onClick={() => review('twilight', 'twilight')}>
          <Sparkles size={16} />
          Edit with Robbie
        </button>
        <button disabled={restoring} onClick={() => review('twilight', 'twilight')}>
          Day to twilight <ArrowUpRight />
        </button>
      </div>
      <header>
        <h2>Ideas for this shoot</h2>
        <Link to={root + '?tab=listing'}>See all</Link>
      </header>
      <div className={s.rail}>
        <Link to={videos}>
          <img src="/studio-assets/workflow-listing-video.webp" alt="" />
          <Play />
          Home tour
        </Link>
        {ideas.map(([service, label, image, preset]) => (
          <button disabled={restoring} key={service} onClick={() => review(service, preset)}>
            <img src={'/studio-assets/' + image} alt="" />
            <Layers />
            {label}
          </button>
        ))}
      </div>
      <form
        className={s.ask}
        onSubmit={(e) => {
          e.preventDefault();
          if (prompt.trim()) edit(false);
        }}
      >
        <input
          aria-label="Ask Robbie about this listing"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask Robbie about this listing…"
          maxLength={1200}
        />
        <div>
          <button type="button" aria-label="Choose media" onClick={() => openMedia()}>
            <Plus size={19} />
          </button>
          <button type="button" onClick={() => (editor ? edit(false) : navigate(root + '?tab=listing'))}>
            <Image size={16} />
            Photo
          </button>
          <button type="button" onClick={() => (editor ? edit(true) : navigate(videos))}>
            <Video size={16} />
            Video
          </button>
          <button type="submit" aria-label="Send to Robbie" disabled={!prompt.trim()}>
            <ArrowUp size={20} />
          </button>
        </div>
      </form>
      <div className={s.tools}>
        <Link to={root + (staff ? '/manage' : '?tab=billing')}>
          <Wallet size={16} />
          {staff ? 'Plans & accounts' : 'Credits & plans'}
        </Link>
        {staff && can('dashboard', 'view') && (
          <Link to={studioRevisionsDashboardHref('')}>Studio revisions</Link>
        )}
      </div>
      {children}
    </div>
  );
}
