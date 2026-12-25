import { loadLayerFonts } from './layers';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { formats, paper, type Artwork } from './printModel';
import { drawPage, getPhotos, loadPrintFonts, type Proof, type PrintHit } from './printRender';

export function PrintPreview({
  art,
  scope,
  back = false,
  guides = false,
  small = false,
  inspect = false,
  children,
  onPick,
  highlight,
}: {
  art: Artwork;
  scope: string;
  back?: boolean;
  guides?: boolean;
  small?: boolean;
  inspect?: boolean;
  children?: ReactNode;
  onPick?: (section: PrintHit['section']) => void;
  highlight?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const photos = useRef<ReturnType<typeof getPhotos>>();
  const photoKey = useRef<string>();
  const [proof, setProof] = useState<Proof>();
  const [failed, setFailed] = useState('');
  const [targets, setTargets] = useState<PrintHit[]>([]);
  const interactive = !!onPick;
  const address = highlight && interactive && !failed ? targets.find((t) => t.address) : undefined;
  const sheet = paper(art);
  useEffect(() => {
    let active = true;
    setFailed('');
    const key = JSON.stringify([scope, art.format, art.hero, art.second, art.logo, back]);
    if (key !== photoKey.current || !photos.current) {
      photoKey.current = key;
      photos.current = getPhotos(scope, art, back ? 'back' : 'front');
    }
    Promise.all([photos.current, loadLayerFonts(back ? art.reverseLayers : art.layers), loadPrintFonts(art)])
      .then(([photos]) => {
        if (!active || !ref.current) return;
        const dpi = (small ? 610 : 1500) / Math.max(sheet.w, sheet.h);
        const hits = interactive ? [] : undefined;
        setProof(drawPage(ref.current, art, photos, back, dpi, guides, hits));
        if (hits) setTargets(hits);
      })
      .catch((error) => {
        if (active) {
          photos.current = undefined;
          setFailed(
            error instanceof Error && /font/i.test(error.message)
              ? error.message
              : 'A local photo could not load. Replace it under Photos.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [art, scope, back, guides, small, sheet.w, sheet.h, interactive]);
  return (
    <div className="ps-proof">
      {failed && <p role="alert">{failed}</p>}
      <div className="ps-paper" style={{ position: 'relative', maxWidth: '100%' }}>
        <canvas
          ref={ref}
          onClick={
            onPick
              ? (event) => {
                  const bounds = event.currentTarget.getBoundingClientRect();
                  const x = (event.clientX - bounds.left) / bounds.width;
                  const y = (event.clientY - bounds.top) / bounds.height;
                  const match = targets
                    .slice()
                    .reverse()
                    .find((t) => x >= t.x && x <= t.x + t.width && y >= t.y && y <= t.y + t.height);
                  if (match) onPick(match.section);
                }
              : undefined
          }
          style={{ aspectRatio: sheet.w + '/' + sheet.h, visibility: failed ? 'hidden' : 'visible' }}
          aria-label={formats[art.format].kind + (back ? ' back' : ' front')}
        />
        {address && (
          <span
            className="pm-highlight"
            aria-hidden="true"
            style={{
              left: address.x * 100 + '%',
              top: address.y * 100 + '%',
              width: address.width * 100 + '%',
              height: address.height * 100 + '%',
            }}
          />
        )}
        {!failed && children}
      </div>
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
