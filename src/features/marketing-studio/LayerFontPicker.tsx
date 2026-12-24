import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ensureFamily, fonts, fontFamily, googleFamilies } from './layers';
import css from './Layers.module.css';

const names = [
  ...fonts.map((name) => [name, 'Local']),
  ...googleFamilies.filter(([name]) => !fonts.includes(name)),
];
const label = (value: string) => (value === 'SocialSerif' ? 'Fraunces (local)' : value);

export function LayerFontPicker({ value, onChange }: { value?: string; onChange: (value: string) => void }) {
  const active = fontFamily(value);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState(80);
  const [pending, setPending] = useState('');
  const [failure, setFailure] = useState('');
  const request = useRef(0);
  const current = useRef(onChange);
  current.current = onChange;
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  const filtered = names.filter(
    ([name, type]) =>
      (!category || category === type) && label(name).toLowerCase().includes(query.trim().toLowerCase()),
  );

  async function apply(name: string) {
    const n = ++request.current;
    setFailure('');
    setPending(name);
    try {
      await ensureFamily(name);
      if (n !== request.current) return;
      current.current(name);
      setOpen(false);
    } catch (e) {
      if (n === request.current) setFailure(e instanceof Error ? e.message : 'Could not load this font.');
    } finally {
      if (n === request.current) setPending('');
    }
  }

  return (
    <>
      <button
        className={css.font}
        aria-label={'Font family · ' + label(active)}
        onClick={() => {
          setQuery('');
          setCategory('');
          setLimit(80);
          setFailure('');
          setOpen(true);
        }}
      >
        <span style={{ fontFamily: active }}>{label(active)}</span>
        <ChevronDown size={15} />
      </button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          request.current++;
          setPending('');
          setOpen(v);
        }}
      >
        <DialogContent className={css.fontDialog}>
          <DialogTitle>Choose a typeface</DialogTitle>
          <DialogDescription>
            {googleFamilies.length.toLocaleString('en-US')} Google Fonts and local families. Google Fonts load
            when selected.
          </DialogDescription>
          <div className={css.filters}>
            <label>
              <Search size={16} />
              <input
                autoFocus
                type="search"
                placeholder="Find a font"
                aria-label="Find a font"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select aria-label="Font category" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All styles</option>
              {[...new Set(names.map(([, type]) => type))].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
          {failure && <p role="alert">{failure}</p>}
          {pending && <p role="status">Loading {pending}…</p>}
          <div className={css.fontList} key={query + category}>
            {filtered.slice(0, limit).map(([name, type]) => (
              <button key={name} aria-pressed={name === active} onClick={() => void apply(name)}>
                <span style={{ fontFamily: name === active || type === 'Local' ? name : undefined }}>
                  {label(name)}
                </span>
                {name === active && <Check size={16} />}
                <small>{type}</small>
              </button>
            ))}
            {filtered.length > limit && (
              <button onClick={() => setLimit(limit + 80)}>
                Show more families · {filtered.length - limit} left
              </button>
            )}
            {!filtered.length && <p>No matching typefaces. Try a shorter name or another style.</p>}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
