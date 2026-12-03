import type { CSSProperties } from 'react';
import type { useMediaViewerController } from './useMediaViewerController';
import { DecodedViewerImage } from './DecodedViewerImage';
import { MediaViewerImageStatus } from './MediaViewerImageStatus';
export function MediaViewerPhoto({ model, aspect }: { model: NonNullable<ReturnType<typeof useMediaViewerController>>; aspect: number }) {
  const { imageElement, imageStatus, imageLoading, displayFilename, fitMediaClassName, zoom } = model;
  const photo = <DecodedViewerImage image={imageElement} filename={displayFilename} className={fitMediaClassName} />;
  return <>
    <MediaViewerImageStatus message={imageStatus} loading={imageLoading} />
    <div className="media-viewer-photo" data-framing={zoom === 1 ? 'default' : zoom > 1 ? 'zoom' : 'fit'}
      style={{ '--photo-zoom': zoom, '--photo-aspect': aspect, aspectRatio: aspect } as CSSProperties}>{photo}</div>
  </>;
}
