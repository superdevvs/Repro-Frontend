import { useEffect, useRef, useState } from 'react';
import { formats, paper, type Artwork } from './printModel';
import { drawPage, getPhotos, type Proof } from './printRender';

export function PrintPreview({
  art,
  scope,
  back = false,
  guides = false,
  small = false,
  inspect = false,
}: {
  art: Artwork;
  scope: string;
  back?: boolean;
  guides?: boolean;
  small?: boolean;
  inspect?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [proof, setProof] = useState<Proof>();
  const [failed, setFailed] = useState(false);
  const sheet = paper(art);
  useEffect(() => {
    let active = true;
    setFailed(false);
    getPhotos(scope, art, back ? 'back' : 'front')
      .then((photos) => {
        if (!active || !ref.current) return;
        const dpi = (small ? 610 : 1500) / Math.max(sheet.w, sheet.h);
        setProof(drawPage(ref.current, art, photos, back, dpi, guides));
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [art, scope, back, guides, small, sheet.w, sheet.h]);
  return (
    <div className="ps-proof">
      {failed && <p role="alert">A local photo could not load. Replace it under Photos.</p>}
      <canvas
        ref={ref}
        style={{ aspectRatio: sheet.w + '/' + sheet.h, visibility: failed ? 'hidden' : 'visible' }}
        aria-label={formats[art.format].kind + (back ? ' back' : ' front')}
      />
      {inspect && proof && !failed && (
        <div className="ps-resolution" role="status">
          {Number.isFinite(proof.dpi) && (
            <span className={proof.dpi < 300 ? 'ps-warning' : ''}>
              {proof.dpi} ppi{proof.dpi < 300 ? ' · Use a larger photo for sharper print' : ''}
            </span>
          )}
          {proof.warnings.map((w) => (
            <span className="ps-warning" key={w}>
              {w}
            </span>
          ))}
          {guides && <span>Blue marks the trim. Keep important details inside the orange guide.</span>}
        </div>
      )}
    </div>
  );
}
