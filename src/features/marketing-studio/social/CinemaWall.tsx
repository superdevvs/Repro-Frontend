import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Bookmark, Clapperboard } from 'lucide-react';
import { arrange, type Entry, type WallSize } from './cinemaCatalog';

type Props = {
  entries: Entry[];
  saved: boolean;
  render: (entry: Entry, position: CSSProperties) => ReactNode;
  onStudio: () => void;
  onExplore: () => void;
};

type View = WallSize & { offset: number; height: number };
const initial: View = { width: 0, gap: 12, columns: 3, offset: 0, height: 768 };

function scroller(wall: HTMLElement) {
  for (let node: HTMLElement | null = wall; node; node = node.parentElement) {
    if (/^(auto|scroll)$/.test(getComputedStyle(node).overflowY)) return node;
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement;
}

// Desktop scrolls inside the wall. On phones the whole page, including the
// feature, scrolls together. Keep only a few screens of cards in either DOM.
export function CinemaWall({ entries, saved, render, onExplore, onStudio }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(initial);
  const [passes, setPasses] = useState(1);
  const { width, gap, columns } = view;
  const layout = useMemo(
    () => arrange(entries, { width: width || 900, gap, columns }, !saved),
    [entries, width, gap, columns, saved],
  );
  const previous = useRef({ saved, offset: 0, feed: 0 });
  useLayoutEffect(() => {
    const wall = root.current!;
    const feed = wall.closest('.cf-feed')!;
    let parent = scroller(wall);
    let frame = 0;
    const position = () =>
      parent === wall
        ? wall.scrollTop
        : (parent === document.scrollingElement ? 0 : parent.getBoundingClientRect().top) -
          wall.getBoundingClientRect().top;
    const last = previous.current;
    if (saved !== last.saved) {
      if (saved) last.feed = last.offset;
      const target = saved ? Math.min(0, last.offset) : last.feed;
      parent.scrollTop += target - position();
      last.saved = saved;
    }
    function read() {
      frame = 0;
      const offset = position();
      last.offset = offset;
      const height = parent.clientHeight || window.innerHeight;
      // Update in small bands instead of rerendering on each pixel.
      const band = Math.floor(Math.max(0, offset) / 256) * 256;
      setView((v) => (v.offset === band && v.height === height ? v : { ...v, offset: band, height }));
    }
    const scroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    function resize() {
      parent = scroller(wall);
      const width = wall.clientWidth;
      const gap = parseFloat(getComputedStyle(wall).columnGap) || 12;
      const columns = feed.clientWidth >= 1650 ? 4 : feed.clientWidth >= 990 ? 3 : 2;
      setView((v) =>
        v.width === width && v.columns === columns && v.gap === gap ? v : { ...v, width, columns, gap },
      );
      read();
    }
    resize();
    const resizeObserver = window.ResizeObserver && new ResizeObserver(resize);
    resizeObserver?.observe(wall);
    resizeObserver?.observe(feed);
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', scroll, true);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', scroll, true);
      cancelAnimationFrame(frame);
    };
  }, [saved]);

  const buffer = Math.max(768, view.height);
  const start = Math.max(0, view.offset - buffer);
  const end = view.offset + view.height + buffer + 256;
  const stride = layout.height;
  const first = saved || !stride ? 0 : Math.floor(start / stride);
  const last = saved || !stride ? 0 : Math.floor(end / stride);
  useLayoutEffect(() => {
    if (last >= passes) setPasses(last + 1);
  }, [last, passes]);
  const cards: ReactNode[] = [];
  for (let pass = first; pass <= last; pass++) {
    for (const slot of layout.slots) {
      const top = slot.top + pass * stride;
      if (top + slot.height < start || top > end) continue;
      cards.push(render(slot.item, { top, left: slot.left, width: slot.width, height: slot.height }));
    }
  }
  return (
    <div className="cf-wall" ref={root} aria-label={saved ? 'Saved ideas' : 'Photos and videos'}>
      {!entries.length ? (
        <div className="cf-empty">
          <Bookmark />
          <strong>No saved ideas yet</strong>
          <button onClick={onExplore}>Explore feed</button>
        </div>
      ) : (
        <div className="cf-masonry" style={{ height: stride * (saved ? 1 : Math.max(last + 1, passes)) }}>
          {cards}
        </div>
      )}
      <button className="cf-studio" onClick={onStudio}>
        <Clapperboard size={17} />
        Browse Studio
      </button>
    </div>
  );
}
