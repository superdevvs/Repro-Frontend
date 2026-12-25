import { useId } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUp, Bookmark, House, Layers, Palette, Printer, SlidersHorizontal } from 'lucide-react';
import { briefKey, useReelBrief } from './reelBriefDraft';
import { root } from '../social/studioApi';

export function Mark() {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      className="cine-robbie"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      width="100"
      height="100"
    >
      <defs>
        <linearGradient id={id} x1="41.3887" y1="7.25" x2="41.3887" y2="79.75" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1C48E9" />
          <stop offset="1" stopColor="#92AAFF" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        transform="translate(8.6113 6.5)"
        d="M74.0137 30.8125V79.75H8.76367V30.8125L41.3887 7.25L74.0137 30.8125Z"
      />
      <g fill="#fff">
        <rect x="31.05" y="51" width="14.4" height="15" rx="1.55" />
        <rect x="54.55" y="51" width="14.4" height="15" rx="1.55" />
      </g>
      <g fill="var(--glint)">
        <path
          transform="translate(88 8) scale(1.33)"
          d="M0 -10 C1.5 -3.1 2.8 -1.7 10 0 C2.8 1.7 1.5 3.1 0 10 C-1.5 3.1 -2.8 1.7 -10 0 C-2.8 -1.7 -1.5 -3.1 0 -10Z"
        />
        <path
          transform="translate(101 29) scale(.68)"
          d="M0 -10 C1.5 -3.1 2.8 -1.7 10 0 C2.8 1.7 1.5 3.1 0 10 C-1.5 3.1 -2.8 1.7 -10 0 C-2.8 -1.7 -1.5 -3.1 0 -10Z"
        />
        <path
          transform="translate(0 78) scale(.84)"
          d="M0 -10 C1.5 -3.1 2.8 -1.7 10 0 C2.8 1.7 1.5 3.1 0 10 C-1.5 3.1 -2.8 1.7 -10 0 C-2.8 -1.7 -1.5 -3.1 0 -10Z"
        />
      </g>
    </svg>
  );
}
type Props = {
  scope: string;
  listing?: string;
  mobile: boolean;
  group: string;
  filter: (key: string) => void;
  saved: boolean;
  toggleSaved: () => void;
};
export function ReelDock({ scope, listing, mobile, group, filter, saved, toggleSaved }: Props) {
  const navigate = useNavigate();
  const [draft, type] = useReelBrief(briefKey(scope, listing));
  const suffix = listing ? '?listing=' + encodeURIComponent(listing) : '';
  function tab(key: string, title: string) {
    return (
      <button aria-pressed={group === key && !saved} onClick={() => filter(key)}>
        {!key && <SlidersHorizontal size={15} />}
        {title}
      </button>
    );
  }
  return (
    <nav className="cine-dock" aria-label="Reel tools">
      {mobile ? (
        <>
          <Link to={'/marketing-studio' + suffix}>
            <House />
            Home
          </Link>
          <Link aria-current="page" to={root + suffix}>
            <Layers />
            Social
          </Link>
        </>
      ) : (
        <>
          {tab('', 'Explore')}
          {tab('House', 'Tours')}
          {tab('Stories', 'Stories')}
        </>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          navigate('/marketing-studio/reel?robbie=1' + (suffix ? '&' + suffix.slice(1) : ''));
        }}
      >
        <Mark />
        <input
          aria-label="Your Reel idea"
          placeholder="Edit with Robbie..."
          value={draft}
          onChange={(e) => type(e.target.value)}
          maxLength={1800}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.currentTarget.blur();
          }}
        />
        <button type="submit" aria-label="Start with Robbie">
          <ArrowUp size={18} />
        </button>
      </form>
      {mobile ? (
        <>
          <Link to={'/marketing-studio/print' + suffix}>
            <Printer />
            Print
          </Link>
          <Link to={'/marketing-studio/print?tab=Brand+kit' + (suffix ? '&' + suffix.slice(1) : '')}>
            <Palette />
            Brand
          </Link>
        </>
      ) : (
        <>
          {tab('Cinema', 'Cinematic')}
          {tab('pets', 'Pet POV')}
          <button aria-pressed={saved} onClick={toggleSaved}>
            <Bookmark size={15} />
            Saved
          </button>
        </>
      )}
    </nav>
  );
}
