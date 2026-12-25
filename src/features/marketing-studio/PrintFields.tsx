import { useLayoutEffect, useRef, useState } from 'react';
import { PrintRange } from './PrintRange';
import { LayerFontPicker } from './LayerFontPicker';
import { useStudioMedia } from './media';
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
            setStatus(label.endsWith('logo') ? 'Saving logo…' : 'Saving photo…');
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
            key={brand.logo}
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
  back = false,
  section,
  scope,
  save,
}: {
  art: Artwork;
  back?: boolean;
  section: string;
  scope: string;
  save: (value: Partial<Artwork>) => void;
}) {
  const { openMedia, selection } = useStudioMedia();
  const sign = ['sign', 'sale'].includes(art.format);
  const card = art.format === 'card';
  const secondary = formats[art.format].sides === 2 && !card;
  const reverse = back && secondary;
  const crop = reverse ? (art.backCrop ?? { zoom: 1, x: 50, y: 50 }) : art;
  const adjust = (v: Partial<Pick<Artwork, 'zoom' | 'x' | 'y'>>) =>
    save(reverse ? { backCrop: { x: crop.x, y: crop.y, zoom: crop.zoom, ...v } } : v);
  if (section === 'Brand')
    return (
      <BrandFields
        scope={scope}
        brand={art}
        save={save}
        logo={!sign && formats[art.format].kind !== 'Postcard'}
      />
    );
  if (section === 'Photos')
    return (
      <>
        {!back || secondary ? (
          <button
            onClick={() =>
              openMedia({
                min: 1,
                max: 1,
                selected: selection.slice(0, 1),
                onApply: ([item]) => {
                  if (item)
                    save(
                      reverse
                        ? { second: 'asset:' + item.id, backCrop: undefined }
                        : { hero: 'asset:' + item.id, x: 50, y: 50, zoom: 1 },
                    );
                },
              })
            }
          >
            Choose {reverse ? 'back' : 'main'} photo from library
          </button>
        ) : (
          <small>The back of this card uses your logo. Edit it in Brand.</small>
        )}
        <UploadField
          scope={scope}
          label="Replace main photo"
          save={(hero) => save({ hero, zoom: 1, x: 50, y: 50 })}
        />
        {secondary && (
          <UploadField
            scope={scope}
            label="Replace back photo"
            save={(second) => save({ second, backCrop: undefined })}
          />
        )}
        <small>JPEG, PNG or WebP up to 25 MB. Use photos you have permission to print.</small>
        {(!back || secondary) && (
          <>
            <strong>{reverse ? 'Back' : 'Main'} photo crop</strong>
            <label>
              Zoom · {Math.round(crop.zoom * 100)}%
              <PrintRange
                min="1"
                max="3"
                step=".01"
                value={crop.zoom}
                onChange={(e) => adjust({ zoom: Number(e.target.value) })}
              />
            </label>
            {(['x', 'y'] as const).map((k) => (
              <label key={k}>
                {k === 'x' ? 'Horizontal' : 'Vertical'} focus · {crop[k]}%
                <PrintRange
                  min="0"
                  max="100"
                  value={crop[k]}
                  onChange={(e) => adjust({ [k]: Number(e.target.value) })}
                />
              </label>
            ))}
            <button onClick={() => adjust({ zoom: 1, x: 50, y: 50 })}>Reset crop</button>
          </>
        )}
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
          {(secondary ||
            ['folio', 'sunrise', 'terrace'].includes(art.format) ||
            art.format === 'editorial' ||
            art.format === 'heritage') && (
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
            value={art.headingFont ? 'custom' : art.serif ? 'serif' : 'sans'}
            onChange={(e) => save({ serif: e.target.value === 'serif', headingFont: '' })}
          >
            <option value="serif">Georgia</option>
            <option value="sans">Arial</option>
            {art.headingFont && <option value="custom">{art.headingFont}</option>}
          </select>
        </label>
      )}
      <strong>Heading font</strong>
      <LayerFontPicker
        value={art.headingFont || (art.serif ? 'Georgia' : 'Arial')}
        onChange={(headingFont) => save({ headingFont })}
      />
      {(art.bodyFont || art.accentFont) && (
        <button onClick={() => save({ bodyFont: '', accentFont: '' })}>Reset body and accent fonts</button>
      )}
      <label>
        Headline size · {Math.round(art.fontScale * 100)}%
        <PrintRange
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
