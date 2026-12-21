import { countLeaves, trims, type Publication } from './publication';

export function BindingSettings({
  d,
  patch,
  bookWarnings,
  onOutline,
}: {
  d: Publication;
  patch: (changes: Partial<Publication>) => void;
  bookWarnings: string[];
  onOutline: () => void;
}) {
  return (
    <>
      <label>
        Binding
        <select
          value={d.binding}
          onChange={(e) => patch({ binding: e.target.value as Publication['binding'] })}
        >
          {['Saddle stitch', 'Perfect bound', 'Half fold'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Finished page
        <select value={d.trim} onChange={(e) => patch({ trim: e.target.value as Publication['trim'] })}>
          {Object.keys(trims).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {d.binding === 'Perfect bound' && (
        <label>
          Printer’s spine width in inches
          <input
            type="number"
            min={0}
            step={0.001}
            max={3}
            value={d.spine || ''}
            onChange={(e) => patch({ spine: +e.target.value })}
          />
        </label>
      )}
      <p>
        {countLeaves(d)} pages including covers. A new trim, binding or page count resets the spine width.
      </p>
      {bookWarnings.map((v) => (
        <p className="pub-note" key={v}>
          {v}
        </p>
      ))}
      <button onClick={onOutline}>Check page order</button>
    </>
  );
}
