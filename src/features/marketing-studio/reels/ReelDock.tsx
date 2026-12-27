import { Mark } from '../RobbieMark';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUp, Bookmark, House, Layers, Palette, Printer, SlidersHorizontal } from 'lucide-react';
import { briefKey, useReelBrief } from './reelBriefDraft';
import { root } from '../social/studioApi';

export { Mark };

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
