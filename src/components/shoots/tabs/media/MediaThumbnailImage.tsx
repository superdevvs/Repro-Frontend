import { useRef, useState, type ImgHTMLAttributes, type ReactNode } from 'react';
import { requestSignedMediaPreviewRefresh } from '@/utils/signedMediaPreview';

type MediaThumbnailImageProps = ImgHTMLAttributes<HTMLImageElement> & { fallback: ReactNode };

/** A renewed source gets a fresh image state, including after a signed URL expires. */
export function MediaThumbnailImage(props: MediaThumbnailImageProps) {
  return <ThumbnailRequest key={JSON.stringify([props.src, props.srcSet, props.sizes])} {...props} />;
}

function ThumbnailRequest({ fallback, onError, onLoad, style, ...props }: MediaThumbnailImageProps) {
  const [failed, setFailed] = useState(false);
  const requested = useRef(new Set<string>());

  return <>
    <img {...props} style={failed ? { ...style, display: 'none' } : style}
      onError={event => {
        setFailed(true);
        const source = event.currentTarget.currentSrc || event.currentTarget.src;
        if (!requested.current.has(source)) {
          requested.current.add(source);
          requestSignedMediaPreviewRefresh(source);
        }
        onError?.(event);
      }}
      onLoad={event => {
        setFailed(false);
        onLoad?.(event);
      }} />
    {failed && fallback}
  </>;
}
