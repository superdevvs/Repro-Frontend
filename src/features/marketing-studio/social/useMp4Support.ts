import { useEffect, useState } from 'react';
import { isVideoDesign, type SocialDesign } from './editorModel';

// Download and Review must check the same dimensions and audio requirements.
export function useMp4Support(design: SocialDesign) {
  const video = isVideoDesign(design);
  const [mp4, setMp4] = useState<'checking' | 'available' | 'unavailable' | 'unknown'>('checking');
  const withAudio =
    (!!design.soundtrack && design.soundtrack !== 'none') ||
    (design.muteClips === false && design.scenes.some((s) => s.media?.kind === 'video'));

  useEffect(() => {
    if (!video) return;
    let active = true;
    setMp4('checking');
    void import('./reelEncode')
      .then(({ canExportReel }) =>
        canExportReel(withAudio, undefined, { width: design.width, height: design.height }),
      )
      .then((available) => {
        if (active) setMp4(available ? 'available' : 'unavailable');
      })
      .catch(() => {
        // A failed capability probe must not block a potentially working export.
        if (active) setMp4('unknown');
      });
    return () => {
      active = false;
    };
  }, [video, withAudio, design.width, design.height]);

  return video ? mp4 : 'available';
}
