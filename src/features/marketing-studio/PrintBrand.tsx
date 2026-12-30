import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Check, Eye, FolderOpen, Type, UserRound } from 'lucide-react';
import { BrandFields } from './PrintFields';
import { PrintPreview } from './PrintPreview';
import { LayerFontPicker } from './LayerFontPicker';
import { createArt, inkText, type Brand } from './printModel';
import { ensureFamily, fontFamily } from './layers';

const roles = { headingFont: 'Heading', bodyFont: 'Body', accentFont: 'Accent' } as const;
const proofs = ['All', 'Flyer', 'Card', 'Postcard'] as const;
const palette = ['#103d3d', '#f5efe3', '#ebcfa0', '#c5d5c9', '#795341'];
type View = 'Brand Kit' | 'Logo and agent details' | 'Typography' | 'Brand preview';

export default function PrintBrand({
  brand,
  agent,
  scope,
  save,
}: {
  brand: Brand;
  agent: string;
  scope: string;
  save?: (patch: Partial<Brand>) => void;
}) {
  const [view, open] = useState<View>('Brand Kit');
  const [role, choose] = useState<keyof typeof roles>('headingFont');
  const [proof, setProof] = useState<(typeof proofs)[number]>('All');
  const [front, setFront] = useState(false);
  const [retry, setRetry] = useState(0);
  const [fontError, setFontError] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const previous = useRef(view);
  useLayoutEffect(() => {
    if (previous.current === view) return;
    previous.current = view;
    title.current?.focus({ preventScroll: true });
    title.current?.parentElement?.scrollIntoView?.({ block: 'start' });
  }, [view]);
  const { headingFont, bodyFont, accentFont } = brand;
  useEffect(() => {
    let active = true;
    setFontError('');
    const selected = [headingFont, bodyFont, accentFont].filter(Boolean);
    Promise.all(selected.map((f) => ensureFamily(fontFamily(f)))).catch((error) => {
      if (active) setFontError(error instanceof Error ? error.message : 'Could not load brand fonts.');
    });
    return () => {
      active = false;
    };
  }, [headingFont, bodyFont, accentFont, retry]);
  const navigate = useNavigate();
  const home = view === 'Brand Kit';
  const preview = view === 'Brand preview';
  const typography = view === 'Typography';
  const ink = brand.ink || palette[0];
  const contact = brand.agent || agent;
  const name = brand.firm || contact || (save ? 'Your brand' : 'Sample brand');
  const swatches = palette.includes(ink) ? palette : [ink, ...palette];
  const heading = brand.headingFont || 'Georgia';
  const body = brand.bodyFont || 'Arial';
  const type = (key: keyof typeof roles) => brand[key] || (key === 'headingFont' ? 'Georgia' : 'Arial');
  const theme = { ...brand, agent: brand.agent || agent };
  return (
    <div className="pg pb-brand">
      <header className={'pg-phone-head' + (home ? ' pg-index' : '')}>
        {!home && (
          <button aria-label="Back to Brand Kit" onClick={() => open('Brand Kit')}>
            <ChevronLeft size={22} />
          </button>
        )}
        <h1 tabIndex={-1} ref={title}>{view}</h1>
        {!preview && (
          <button aria-label="Preview brand" onClick={() => open('Brand preview')}>
            <Eye size={20} />
          </button>
        )}
        {save && (home || preview) && (
          <button
            aria-label="All studio projects"
            onClick={() => navigate('/marketing-studio?view=projects')}
          >
            <FolderOpen size={20} />
          </button>
        )}
      </header>
      {!save && <p>Sample artwork. Client brand details are hidden in preview.</p>}
      {fontError && (home || typography) && (
        <div className="ps-recover" role="alert">
          {fontError}
          <button onClick={() => setRetry((n) => n + 1)}>Retry fonts</button>
        </div>
      )}
      {home && (
        <button
          className="pb-hero"
          onClick={() => open('Brand preview')}
          style={{ background: ink, color: inkText(ink) }}
        >
          <span>
            <strong style={{ fontFamily: fontFamily(heading) }}>{name}</strong>
            {contact && contact !== name && (
              <span style={{ fontFamily: fontFamily(body) }}>{contact}</span>
            )}
          </span>
          <img alt="" src="/studio-assets/workflow-photo-enhancement.webp" />
        </button>
      )}
      {preview && (
        <>
          <div className="pg-categories pb-proofs" role="group" aria-label="Brand preview format">
            {proofs.map((option) => (
              <button key={option} aria-pressed={proof === option} onClick={() => setProof(option)}>
                {option}
              </button>
            ))}
          </div>
          <div className={'pb-preview' + (proof === 'All' ? '' : ' pb-single')}>
            {(proof === 'Flyer' || proof === 'All') && (
              <PrintPreview art={createArt('folio', theme)} scope={scope} />
            )}
            {(proof === 'Card' || proof === 'All') && (
              <PrintPreview art={createArt('card', theme)} back={proof === 'All' || !front} scope={scope} />
            )}
            {(proof === 'Postcard' || proof === 'All') && (
              <PrintPreview art={createArt('ribbon', theme)} scope={scope} />
            )}
          </div>
          {proof === 'Card' && (
            <button className="pb-reset" onClick={() => setFront(!front)}>
              Show card {front ? 'back' : 'front'}
            </button>
          )}
          <h2>{name}</h2>
          {save && <p>
            New flyers, postcards, brochures, cards and signs use your brand on this device.
            Existing designs keep their settings.
          </p>}
        </>
      )}
      {(home || preview) && (
        <>
          <div className="pg-phone-caption">
            <h2>Brand color</h2>
            {save && <label className="pb-color">
              Edit
              <input
                aria-label="Custom brand color"
                type="color"
                value={ink}
                onChange={(e) => save({ ink: e.target.value })}
              />
            </label>}
          </div>
          <div className={'pb-swatches' + (swatches.length > palette.length ? ' pb-custom' : '')}>
            {swatches.map((color) => (
              <button
                key={color}
                aria-pressed={brand.ink === color}
                aria-label={save ? 'Use ' + color : color}
                disabled={!save}
                style={{ background: color, color: inkText(color) }}
                onClick={() => save?.({ ink: color })}
              >
                {brand.ink === color && <Check size={21} />}
              </button>
            ))}
          </div>
          {save && brand.ink && (
            <button className="pb-reset" onClick={() => save({ ink: '' })}>
              Use template colors
            </button>
          )}
        </>
      )}
      {home && (
        <>
          <h2>Identity</h2>
          <button className="pb-row" disabled={!save} onClick={() => open('Logo and agent details')}>
            <UserRound size={21} />
            <span>
              Logo and agent details
              <small>
                {save ? [brand.agent || agent, brand.firm].filter(Boolean).join(' · ') || 'Add your details' : 'Private'}
              </small>
            </span>
            {save && <ChevronRight size={17} />}
          </button>
          <button className="pb-row" disabled={!save} onClick={() => open('Typography')}>
            <Type size={21} />
            <span>
              Typography
              <small>
                {[...new Set([headingFont, bodyFont, accentFont].filter(Boolean))].join(' + ') || 'Use template fonts'}
              </small>
            </span>
            {save && <ChevronRight size={17} />}
          </button>
        </>
      )}
      {save && typography && (
        <>
          <div className="pb-sample">
            <strong style={{ fontFamily: fontFamily(heading) }}>18 Willow Lane</strong>
            <span style={{ fontFamily: fontFamily(body) }}>An invitation to explore</span>
            <span style={{ fontFamily: fontFamily(type('accentFont')) }}>OPEN HOUSE</span>
          </div>
          <div className="pg-categories">
            {(Object.keys(roles) as (keyof typeof roles)[]).map((key) => (
              <button key={key} aria-pressed={role === key} onClick={() => choose(key)}>
                {roles[key]}
              </button>
            ))}
          </div>
          <LayerFontPicker key={role} value={type(role)} onChange={(value) => save({ [role]: value })} />
          <p>Choose a local font or search Google Fonts for your {roles[role].toLowerCase()} style.</p>
          {brand[role] && (
            <button className="pb-reset" onClick={() => save({ [role]: '' })}>
              Use template font
            </button>
          )}
        </>
      )}
      {save && view === 'Logo and agent details' && (
        <div className="ps-sheet ps-fields">
          <div className="ps-stage">
            <PrintPreview scope={scope} art={createArt('card', theme)} back={!!theme.logo} />
          </div>
          <BrandFields brand={brand} scope={scope} save={save} />
        </div>
      )}
      <button className="ps-blue pb-action" onClick={() => open(preview ? 'Brand Kit' : 'Brand preview')}>
        {preview ? (
          <>
            <Check size={18} />
            Done
          </>
        ) : (
          <>
            <Eye size={18} />
            Preview brand
          </>
        )}
      </button>
    </div>
  );
}
