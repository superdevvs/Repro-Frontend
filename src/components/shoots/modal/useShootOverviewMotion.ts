import { useCallback, useRef } from 'react';
import type { ShootOverviewOrigin } from './shootOverviewOrigin';

const duration = 440;
const easing = 'cubic-bezier(0.22, 0.8, 0.24, 1)';
const cardCornerRadius = 12;

type OverviewMotion = {
  element: HTMLDivElement;
  origin: ShootOverviewOrigin;
  cancel: () => void;
};

export function useShootOverviewMotion({ open, origin }: {
  open: boolean;
  origin?: ShootOverviewOrigin;
}) {
  const previewRef = useRef<HTMLImageElement>(null);
  const activeMotion = useRef<OverviewMotion | null>(null);

  const contentRef = useCallback((element: HTMLDivElement | null) => {
    const previous = activeMotion.current;
    if (!element) {
      // Radix may reattach composed refs to the same dialog as its children update.
      if (previous) queueMicrotask(() => {
        if (activeMotion.current !== previous || previous.element.isConnected) return;
        previous.cancel();
        activeMotion.current = null;
      });
      return;
    }
    if (open && previous?.element === element && previous.origin === origin) return;
    previous?.cancel();
    activeMotion.current = null;
    if (!element?.animate || !open || !origin?.trigger.isConnected) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const source = origin.rect;
    const target = element.getBoundingClientRect();
    if (!source.width || !source.height || !target.width || !target.height) return;

    const scaleX = source.width / target.width;
    const scaleY = source.height / target.height;
    const offsetX = source.left - target.left;
    const offsetY = source.top - target.top;
    const preview = previewRef.current;

    const panelMotion = element.animate([
      {
        transform: `translate(${offsetX}px, ${offsetY}px) scale(${scaleX}, ${scaleY})`,
        borderRadius: `${cardCornerRadius / scaleX}px / ${cardCornerRadius / scaleY}px`,
        opacity: preview ? 1 : 0.65,
      },
      {
        transform: 'translate(0px, 0px) scale(1, 1)',
        borderRadius: window.getComputedStyle(element).borderRadius,
        opacity: 1,
      },
    ], { duration, easing });

    // Match the original photo crop on the first frame, before the overview takes over.
    const previewFrame = {
      width: `${source.width}px`,
      height: `${source.height}px`,
      transform: `scale(${1 / scaleX}, ${1 / scaleY})`,
    };
    const previewMotion = preview?.animate([
      { ...previewFrame, opacity: 1, offset: 0 },
      { ...previewFrame, opacity: 1, offset: 0.12 },
      { ...previewFrame, opacity: 0, offset: 0.82 },
      { ...previewFrame, opacity: 0, offset: 1 },
    ], { duration, easing: 'linear' });

    activeMotion.current = {
      element,
      origin,
      cancel: () => {
        panelMotion.cancel();
        previewMotion?.cancel();
      },
    };
  }, [open, origin]);

  return { contentRef, previewRef };
}
