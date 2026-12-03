import type { CSSProperties } from 'react';
import type { useMediaViewerController } from './useMediaViewerController';
import { DecodedViewerImage } from './DecodedViewerImage';
export function MediaViewerPhoto({ model, aspect }: { model: NonNullable<ReturnType<typeof useMediaViewerController>>; aspect: number }) {
  const { imageElement, displayFilename, fitMediaClassName, zoom } = model;
  const photo = <DecodedViewerImage image={imageElement} filename={displayFilename} className={fitMediaClassName} />;
  return <div className="media-viewer-photo" data-framing={zoom === 1 ? 'default' : zoom > 1 ? 'zoom' : 'fit'}
    style={{ '--photo-zoom': zoom, '--photo-aspect': aspect, aspectRatio: aspect } as CSSProperties}>{photo}</div>;
}
