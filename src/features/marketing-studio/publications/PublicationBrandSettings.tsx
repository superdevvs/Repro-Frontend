import { Check } from 'lucide-react';
import { collections, treatments } from './collections';
import type { Publication } from './publication';
import { PublicationBrandKit } from './PublicationBrandKit';

type Props = {
  scope: string;
  d: Publication;
  patch: (values: Partial<Publication>) => void;
};

export function PublicationBrandSettings({ scope, d, patch }: Props) {
  return (
    <>
      <PublicationBrandKit scope={scope} apply={patch} />
      <label>
        Brand or section line
        <input value={d.brand} maxLength={65} onChange={(e) => patch({ brand: e.target.value })} />
      </label>
      <label>
        Contact or disclosure
        <textarea
          rows={3}
          maxLength={135}
          value={d.contact}
          onChange={(e) => patch({ contact: e.target.value })}
        />
      </label>
      <label>
        Page style
        <select
          value={d.designId || d.style || 'Classic'}
          onChange={(e) => {
            const selected = collections.find((c) => c.id === e.target.value);
            patch({
              designId: selected?.id,
              style: selected?.style ?? (e.target.value as Publication['style']),
            });
          }}
        >
          <optgroup label="Collections">
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </optgroup>
          <optgroup label="Simple layouts">
            {treatments.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </optgroup>
        </select>
      </label>
      <label>
        Heading font
        <select value={d.font} onChange={(e) => patch({ font: e.target.value as Publication['font'] })}>
          <option value="serif">Marcellus</option>
          <option value="sans">Jost</option>
        </select>
      </label>
      <div className="pub-row">
        {['#113c36', '#23345a', '#292321', '#6b312a', '#302746', '#414939'].map((c) => (
          <button
            key={c}
            aria-label={'Ink ' + c}
            style={{ backgroundColor: c, color: 'white' }}
            onClick={() => patch({ ink: c })}
          >
            {d.ink === c && <Check size={14} />}
          </button>
        ))}
      </div>
      <label className="pub-check">
        <input type="checkbox" checked={d.folios} onChange={(e) => patch({ folios: e.target.checked })} />
        Book page numbers
      </label>
    </>
  );
}
