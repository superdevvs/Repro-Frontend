import { useEffect, useState } from 'react';
import type { TimelineClip, VideoHost } from '@/features/studio-video/types';
import { studio } from '../social/studioApi';
import type { Casting } from './PresenterControls';
import { verticalById } from './verticals';

function Portrait({ id, file }: { id: string; file?: File }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let src: string | undefined;
    setFailed(false);
    setUrl('');
    void (file ? Promise.resolve(file) : studio.asset(id, controller.signal))
      .then((blob) => {
        if (controller.signal.aborted) return;
        if (!blob.type.startsWith('image/')) throw new Error();
        src = URL.createObjectURL(blob);
        setUrl(src);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [id, file]);
  if (failed) return <small>Portrait preview unavailable</small>;
  return url ? <img alt="Portrait for this order" src={url} onError={() => setFailed(true)} /> : null;
}

function presenterName(host?: VideoHost) {
  if (!host) return 'No presenter';
  if (host.mode === 'portrait') return 'Your portrait';
  if (host.mode === 'character') return verticalById.get(host.character)?.tag || 'Character';
  return host.mode === 'male' ? 'Male host' : 'Female host';
}

export function OrderPresenter({ clips, cast }: { clips: TimelineClip[]; cast: Casting }) {
  const presenters = clips.map(({ effect }) => effect && 'prompt' in effect ? effect.presenter : undefined);
  const host = presenters[0];
  const mixed = presenters.some((item) =>
    item?.mode !== host?.mode || item?.assetId !== host?.assetId || item?.character !== host?.character);
  if (mixed) return <p>Different presenters across shots</p>;
  const details = [host?.wardrobe, host?.delivery, host?.framing].filter(Boolean).join(' · ');
  return (
    <section className="vh-order" aria-label="Order presenter">
      {host?.mode === 'portrait' && host.consent && host.assetId && (
        <Portrait key={host.assetId} id={host.assetId}
          file={cast.host?.assetId === host.assetId ? cast.file : undefined} />
      )}
      <div>
        <strong>{presenterName(host)}</strong>
        {details && <p>{details}</p>}
      </div>
    </section>
  );
}
