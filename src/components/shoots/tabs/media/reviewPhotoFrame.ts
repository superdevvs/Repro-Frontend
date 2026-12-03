import type { CSSProperties } from 'react';
import { canFillPhotoFrame } from './mediaViewerPresentation';
import './reviewPhotoFrame.css';

/** Keep unlike photo shapes, including portrait extensions, fully visible when comparing them. */
export function reviewPhotoFrame(aspect?: number, originalAspect = aspect, allowFill = true) {
  // The rendering pipeline accepts up to 2% aspect drift when registering a provider result.
  const compatible = aspect && originalAspect && Math.abs(aspect / originalAspect - 1) <= 0.02;
  return {
    'data-review-fill': Boolean(allowFill && compatible && canFillPhotoFrame(aspect)),
    style: aspect ? { '--review-aspect': aspect } as CSSProperties : undefined,
  };
}
