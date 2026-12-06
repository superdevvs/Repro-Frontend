import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { MediaThumbnailImage } from './MediaThumbnailImage';

interface ThumbnailViewport {
  observer: IntersectionObserver;
  activate: Map<Element, () => void>;
}

const viewports = new Map<Element | null, ThumbnailViewport>();

function observeThumbnail(marker: HTMLElement, onVisible: () => void, viewportType: 'gallery' | 'filmstrip') {
  const isFilmstrip = viewportType === 'filmstrip';
  const root = marker.closest(isFilmstrip ? '.media-viewer-thumbnails' : '.overflow-y-auto');
  let viewport = viewports.get(root);
  if (!viewport) {
    const activate = new Map<Element, () => void>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) activate.get(entry.target)?.();
      }
    }, { root, rootMargin: isFilmstrip ? '0px 100px' : '160px 0px' });
    viewport = { observer, activate };
    viewports.set(root, viewport);
  }

  const { observer, activate } = viewport;
  activate.set(marker, onVisible);
  observer.observe(marker);
  return () => {
    observer.unobserve(marker);
    activate.delete(marker);
    if (activate.size === 0) {
      observer.disconnect();
      viewports.delete(root);
    }
  };
}

type VisibleMediaThumbnailProps = ComponentProps<typeof MediaThumbnailImage> & {
  active?: boolean;
  viewport?: 'gallery' | 'filmstrip';
};

/** Start image requests near the gallery viewport and keep decoded frames for navigation. */
export function VisibleMediaThumbnail({ active = true, viewport = 'gallery', src, srcSet, loading, style, ...props }: VisibleMediaThumbnailProps) {
  const marker = useRef<HTMLSpanElement>(null);
  const [started, setStarted] = useState(false);
  const supportsObserver = typeof IntersectionObserver !== 'undefined';
  const canRequest = started || (active && !supportsObserver);

  useEffect(() => {
    if (!active || canRequest || !marker.current) return;
    return observeThumbnail(marker.current, () => setStarted(true), viewport);
  }, [active, canRequest, viewport]);

  return <>
    {!canRequest && <span ref={marker} className="pointer-events-none absolute inset-0" aria-hidden="true" />}
    <MediaThumbnailImage {...props}
      src={canRequest ? src : undefined} srcSet={canRequest ? srcSet : undefined}
      loading={supportsObserver ? 'eager' : loading} style={canRequest ? style : { ...style, visibility: 'hidden' }} />
  </>;
}
