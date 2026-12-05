import { useRef, useState, type ImgHTMLAttributes, type ReactNode } from 'react';
import { API_BASE_URL } from '@/config/env';
import { requestSignedMediaPreviewRefresh } from '@/utils/signedMediaPreview';

type MediaThumbnailImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  fallback: ReactNode;
  assetRevision?: string | number | null;
};

type SignedRendition = { identity: string; expiresAt: number };

const DERIVED_PHOTO_PATH = /^\/api\/public\/shoot-media\/file\/shoots\/\d+\/(?:grids|thumbnails|web-v2|web|placeholders)\/[^/\\]+\.(?:jpe?g|png|webp|gif|avif)$/i;

function signedRendition(source: string): SignedRendition | null {
  if (typeof window === 'undefined') return null;
  try {
    const { origin } = window.location;
    const applicationOrigin = new URL(API_BASE_URL || origin, origin).origin;
    const url = new URL(source, origin);
    if ((url.origin !== origin && url.origin !== applicationOrigin) || url.username || url.password || url.hash
      || !DERIVED_PHOTO_PATH.test(decodeURIComponent(url.pathname)) || url.searchParams.has('download')) return null;

    const expires = url.searchParams.getAll('expires');
    const signatures = url.searchParams.getAll('signature');
    const expiresAt = Number(expires[0]) * 1000;
    if (expires.length !== 1 || !/^\d+$/.test(expires[0]) || !Number.isSafeInteger(expiresAt) || expiresAt <= 0
      || signatures.length !== 1 || !/^[a-f0-9]{64}$/i.test(signatures[0])) return null;

    url.searchParams.delete('expires');
    url.searchParams.delete('signature');
    return { identity: url.href, expiresAt };
  } catch {
    return null;
  }
}

function thumbnailSource({ src, srcSet, sizes, crossOrigin, referrerPolicy, assetRevision }: MediaThumbnailImageProps) {
  const options = [sizes, crossOrigin, referrerPolicy, assetRevision ?? null];
  const key = JSON.stringify([src, srcSet, ...options]);
  const primary = src ? signedRendition(src) : null;
  if (src && !primary) return { src, srcSet, key, signed: null };

  const renditions = primary ? [[primary.identity, '']] : [];
  let expiresAt = primary?.expiresAt ?? Infinity;
  // The dashboard builds simple URL/width pairs. Keep the full srcset when all
  // candidates can be compared, including the order and each size descriptor.
  for (const candidate of srcSet?.split(',') ?? []) {
    const [url, descriptor = '', ...rest] = candidate.trim().split(/\s+/);
    const rendition = url && signedRendition(url);
    if (!rendition || rest.length) return { src, srcSet, key, signed: null };
    renditions.push([rendition.identity, descriptor]);
    expiresAt = Math.min(expiresAt, rendition.expiresAt);
  }

  const signed = renditions.length ? { identity: JSON.stringify([Boolean(primary), renditions, ...options]), expiresAt } : null;
  return { src, srcSet, key, signed };
}

export function MediaThumbnailImage({ assetRevision, ...props }: MediaThumbnailImageProps) {
  const next = thumbnailSource({ ...props, assetRevision });
  const [request, setRequest] = useState(() => ({ source: next, failed: false }));
  const { source, failed } = request;
  const hasNewSource = source.key !== next.key;
  if (hasNewSource) {
    const now = Date.now();
    const retain = !failed && source.signed && next.signed
      && source.signed.identity === next.signed.identity && source.signed.expiresAt > now
      && source.signed.expiresAt <= next.signed.expiresAt;
    if (!retain) setRequest({ source: next, failed: false });
  }

  return <ThumbnailRequest {...props} key={source.key} src={source.src} srcSet={source.srcSet} failed={failed}
    onFailure={() => {
      if (hasNewSource) {
        setRequest({ source: next, failed: false });
        return true;
      }
      if (!failed) setRequest({ source, failed: true });
      return false;
    }}
    onSuccess={() => {
      if (failed) setRequest({ source, failed: false });
    }} />;
}

type ThumbnailRequestProps = Omit<MediaThumbnailImageProps, 'assetRevision'> & {
  failed: boolean;
  onFailure: () => boolean;
  onSuccess: () => void;
};

function ThumbnailRequest({ fallback, onError, onLoad, style, failed, onFailure, onSuccess, ...props }: ThumbnailRequestProps) {
  const requested = useRef(new Set<string>());

  return <>
    <img {...props} style={failed ? { ...style, display: 'none' } : style}
      onError={event => {
        if (!onFailure()) {
          const source = event.currentTarget.currentSrc || event.currentTarget.src;
          if (!requested.current.has(source)) {
            requested.current.add(source);
            requestSignedMediaPreviewRefresh(source);
          }
        }
        onError?.(event);
      }}
      onLoad={event => {
        onSuccess();
        onLoad?.(event);
      }} />
    {failed && fallback}
  </>;
}
