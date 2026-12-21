import { useLayoutEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { formats, type Artwork, type Brand } from './printModel';
import { importImage } from './printStore';

export function TextField({
  label,
  value,
  update,
  length = 72,
  multi = false,
}: {
  label: string;
  value: string;
  update: (s: string) => void;
  length?: number;
  multi?: boolean;
}) {
  return (
    <label>
      {label}
      {multi ? (
        <textarea rows={4} maxLength={length} value={value} onChange={(e) => update(e.target.value)} />
      ) : (
        <input maxLength={length} value={value} onChange={(e) => update(e.target.value)} />
      )}
    </label>
  );
}
function UploadField({ label, scope, save }: { label: string; scope: string; save: (key: string) => void }) {
  const [status, setStatus] = useState('');
  const latest = useRef(save);
  const selection = useRef<symbol | null>(null);
  useLayoutEffect(() => {
    latest.current = save;
  }, [save]);
  // An import may finish after a different project or inspector has replaced this field.
  useLayoutEffect(() => {
    return () => {
      selection.current = null;
    };
  }, [scope]);
  return (
    <div>
      <label className="ps-upload">
        <Upload size={16} />
        {label}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const request = Symbol();
            selection.current = request;
            setStatus('Saving photo…');
            try {
              const key = await importImage(scope, file);
              if (request !== selection.current) return;
              latest.current(key);
              setStatus('Photo saved on this device.');
            } catch (error) {
              if (request !== selection.current) return;
              setStatus(error instanceof Error ? error.message : 'Unable to save photo.');
            }
          }}
        />
      </label>
      {status && <small role="status">{status}</small>}
    </div>
  );
}
export function BrandFields({
  brand,
  scope,
  save,
  logo = true,
}: {
  brand: Brand;
  scope: string;
  save: (value: Partial<Brand>) => void;
  logo?: boolean;
}) {
  return (
    <>
      <TextField label="Agent name" value={brand.agent} update={(agent) => save({ agent })} />
      <TextField label="Brokerage" value={brand.firm} update={(firm) => save({ firm })} />
      <TextField label="Phone" value={brand.phone} update={(phone) => save({ phone })} length={32} />
      <TextField label="Website or email" value={brand.website} update={(website) => save({ website })} />
      <label>
        Brand color
        <input type="color" value={brand.ink || '#194a47'} onChange={(e) => save({ ink: e.target.value })} />
      </label>
      {logo && (
        <>
          <UploadField
            label={brand.logo ? 'Replace logo' : 'Add logo'}
            scope={scope}
            save={(id) => save({ logo: id })}
          />
          {brand.logo && <button onClick={() => save({ logo: '' })}>Remove logo</button>}
        </>
      )}
    </>
  );
}
export function EditFields({
  art,
  section,
  scope,
  save,
}: {
  art: Artwork;
  section: string;
  scope: string;
  save: (value: Partial<Artwork>) => void;
}) {
  const sign = ['sign', 'sale'].includes(art.format);
  const card = art.format === 'card';
  const secondary = formats[art.format].sides === 2 && !card;
  if (section === 'Brand')
    return (
      <BrandFields
        scope={scope}
        brand={art}
        save={save}
        logo={!sign && art.format !== 'postcard' && art.format !== 'signature'}
      />
    );
  if (section === 'Photos')
    return (
      <>
        <UploadField
          scope={scope}
          label="Replace main photo"
          save={(hero) => save({ hero, zoom: 1, x: 50, y: 50 })}
        />
        {secondary && (
          <UploadField scope={scope} label="Replace back photo" save={(second) => save({ second })} />
        )}
        <small>JPEG, PNG or WebP up to 25 MB. Use photos you have permission to print.</small>
        <label>
          Zoom · {Math.round(art.zoom * 100)}%
          <input
            type="range"
            min="1"
            max="3"
            step=".01"
            value={art.zoom}
            onChange={(e) => save({ zoom: Number(e.target.value) })}
          />
        </label>
        {(['x', 'y'] as const).map((k) => (
          <label key={k}>
            {k === 'x' ? 'Horizontal' : 'Vertical'} focus
            <input
              type="range"
              min="0"
              max="100"
              value={art[k]}
              onChange={(e) => save({ [k]: Number(e.target.value) })}
            />
          </label>
        ))}
        <button onClick={() => save({ zoom: 1, x: 50, y: 50 })}>Reset crop</button>
      </>
    );
  return (
    <>
      {!card && (
        <>
          <TextField label="Headline" value={art.title} update={(title) => save({ title })} length={40} />
          <TextField label="Property address" value={art.address} update={(address) => save({ address })} />
          {!sign && (
            <TextField
              label="Asking price"
              value={art.price}
              update={(price) => save({ price })}
              length={22}
            />
          )}
          <TextField label="Listing details" value={art.details} update={(details) => save({ details })} />
          {(secondary || art.format === 'editorial' || art.format === 'heritage') && (
            <TextField
              label="Description"
              length={230}
              multi
              value={art.description}
              update={(description) => save({ description })}
            />
          )}
        </>
      )}
      {!sign && (
        <label>
          Display type
          <select
            value={art.serif ? 'serif' : 'sans'}
            onChange={(e) => save({ serif: e.target.value === 'serif' })}
          >
            <option value="serif">Georgia</option>
            <option value="sans">Arial</option>
          </select>
        </label>
      )}
      <label>
        Headline size · {Math.round(art.fontScale * 100)}%
        <input
          type="range"
          min=".7"
          max="1.18"
          step=".01"
          value={art.fontScale}
          onChange={(e) => save({ fontScale: Number(e.target.value) })}
        />
      </label>
    </>
  );
}
