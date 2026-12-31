import { Link } from 'react-router-dom';
import type { GalleryFormat } from './templateArt';
import './socialDesk.css';

const tabs = [
  ['home', 'All'],
  ['post', 'Posts'],
  ['carousel', 'Carousels'],
  ['story', 'Stories'],
  ['vertical-videos', 'Reels'],
] as const;

export function SocialViews({ feed, change }: { feed: boolean; change: (feed: boolean) => void }) {
  return (
    <div className="sd-views" role="group" aria-label="Social Studio views">
      <button type="button" aria-pressed={feed} onClick={() => change(true)}>
        Feed
      </button>
      <button type="button" aria-pressed={!feed} onClick={() => change(false)}>
        Studio
      </button>
    </div>
  );
}

type Format = GalleryFormat | 'home';

export function SocialFormats({
  format,
  path,
  reset,
}: {
  format: Format;
  path: (id: Format) => string;
  reset: () => void;
}) {
  return (
    <nav aria-label="Social formats">
      {tabs.map(([id, label]) => (
        <Link key={id} to={path(id)} aria-current={id === format ? 'page' : undefined} onClick={reset}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
