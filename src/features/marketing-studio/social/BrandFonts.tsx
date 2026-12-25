import { useLayoutEffect, useRef, useState } from 'react';
import { ensureFamily } from '../layers';
import type { Brand } from '../printModel';

const brandType = { headingFont: 'Heading', bodyFont: 'Body', accentFont: 'Accent' } as const;
const typeKeys = Object.keys(brandType) as (keyof typeof brandType)[];

// Only apply a font after it loads. A change of layer or panel cancels the selection.
export function BrandFonts({ brand, apply }: { brand: Brand; apply: (name: string) => void }) {
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const current = useRef<typeof apply>();
  useLayoutEffect(() => {
    current.current = apply;
    return () => {
      current.current = undefined;
    };
  }, [apply]);

  async function choose(name: string) {
    setError('');
    setPending(name);
    try {
      await ensureFamily(name);
      current.current?.(name);
    } catch (e) {
      if (current.current) setError(e instanceof Error ? e.message : 'Unable to load this font.');
    } finally {
      if (current.current) setPending('');
    }
  }

  return (
    <>
      <h3>Font for selected text</h3>
      {typeKeys.map((key) => {
        const name = brand[key];
        return name ? (
          <button key={key} className="se-outline" disabled={!!pending} onClick={() => choose(name)}>
            {brandType[key]} · {name}{pending === name && '…'}
          </button>
        ) : null;
      })}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
