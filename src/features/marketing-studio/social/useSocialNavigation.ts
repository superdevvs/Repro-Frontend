import { useRef, type Touch, type TouchEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { root } from './studioApi';
import type { GalleryFormat } from './templateArt';

export function useSocialNavigation(
  selectedListing: string | null | undefined,
  home: boolean,
  enableSwipe: boolean,
  readOnly = false,
) {
  const [params, updateParams] = useSearchParams();
  const navigate = useNavigate();
  const saved = !readOnly && params.get('saved') === '1';
  function showSaved(enable: boolean) {
    if (readOnly || enable === saved) return;
    const next = new URLSearchParams(params);
    if (enable) next.set('saved', '1');
    else next.delete('saved');
    updateParams(next, { replace: true });
  }
  const feed = home && !saved && params.get('tab') !== 'studio' && !params.get('q');
  const swipeStart = useRef<Touch>();
  const panel = useRef<HTMLDivElement>(null);
  function path(id: GalleryFormat | 'home', showFeed = false) {
    const next = new URLSearchParams();
    if (id !== 'home') next.set('format', id);
    else {
      if (!showFeed) next.set('tab', 'studio');
      next.set('view', 'home');
    }
    if (selectedListing) next.set('listing', selectedListing);
    return root + (next.size ? '?' + next : '');
  }
  function switchView(toFeed: boolean) {
    if (toFeed === feed) return;
    const scroller = panel.current?.closest('main');
    if (scroller) scroller.scrollTop = 0;
    navigate(path('home', toFeed), { replace: true });
  }
  // Keep vertical pull-to-refresh and the Up next rail independent of page swipes.
  const swipe = enableSwipe
    ? {
        onTouchStart(event: TouchEvent) {
          const target = event.target as Element;
          const touch = event.touches[0];
          swipeStart.current =
            event.touches.length === 1 &&
            touch.clientX > 20 &&
            touch.clientX < window.innerWidth - 20 &&
            !target.closest(
              '[data-cinema-rail], [data-cinema-no-swipe], [role="dialog"], [role="slider"], form, input, select, textarea, [contenteditable], .sd-bar, .sg-options, .cf-tools, .cf-next, .cf-corner, .cf-bookmark, .cf-use, .cine-categories, .cine-search, .cine-recent, .cine-dock',
            )
              ? touch
              : undefined;
        },
        onTouchCancel() {
          swipeStart.current = undefined;
        },
        onTouchEnd(event: TouchEvent) {
          const start = swipeStart.current;
          swipeStart.current = undefined;
          const end = event.changedTouches[0];
          if (!start || !end || event.touches.length || start.identifier !== end.identifier) return;
          const dx = end.clientX - start.clientX;
          const dy = end.clientY - start.clientY;
          if (Math.abs(dx) >= 58 && Math.abs(dx) > Math.abs(dy) * 1.6) switchView(dx > 0);
        },
      }
    : {};
  return { saved, showSaved, feed, panel, switchView, swipe, path };
}
