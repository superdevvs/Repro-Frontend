import { useState } from 'react';
import { Check, Copy, Eye, ArrowRight } from 'lucide-react';
import { formats, keys, dimensions, paper, withFormat, type Format, type Artwork } from './printModel';
import { PrintPreview } from './PrintPreview';

type Props = { art: Artwork; scope: string };
export function PrintReview({
  art,
  scope,
  back,
  flip,
  guides,
  toggle,
  panel,
}: Props & {
  back: boolean;
  flip: (back: boolean) => void;
  guides: boolean;
  toggle: () => void;
  panel: (name: string) => void;
}) {
  const f = formats[art.format];
  const card = art.format === 'card',
    photo = !['sign', 'sale'].includes(art.format);
  const usesSample =
    photo &&
    (art.hero.startsWith('/studio-assets/') ||
      (!card && f.sides === 2 && art.second.startsWith('/studio-assets/')));
  const empty = photo && (!art.hero || (!card && f.sides === 2 && !art.second));
  const sheet = paper(art);
  const warning = (text: string, section: string) => (
    <button className="pe-fix" onClick={() => panel(section)}>
      {text}
      <ArrowRight size={15} />
    </button>
  );
  return (
    <>
      <div className="pe-proof-sides">
        {Array.from({ length: f.sides }, (_, n) => (
          <button
            key={n}
            aria-pressed={back === !!n}
            aria-label={'Inspect ' + (n ? 'back' : 'front')}
            onClick={() => flip(!!n)}
          >
            <PrintPreview art={art} scope={scope} back={!!n} small />
            {n ? 'Back' : 'Front'}
          </button>
        ))}
      </div>
      <button onClick={toggle} aria-pressed={guides}>
        <Eye size={15} />
        {guides ? 'Hide' : 'Show'} trim and safe area
      </button>
      <small>
        {Math.round(sheet.w * 300)} × {Math.round(sheet.h * 300)} px ·{' '}
        {art.bleed ? 'With bleed' : 'Trim size'}
      </small>
      <strong>Before printing</strong>
      {empty
        ? warning('Add missing photos', 'Photos')
        : usesSample && warning('Replace sample photos', 'Photos')}
      {!card &&
        (!art.address || art.address === '11700 Old Georgetown Rd' || art.price === '$895,000') &&
        warning('Check listing details', 'Text')}
      {!art.phone && !art.website && warning('Add contact details', 'Brand')}
      <small>Review the crop and image resolution on each side.</small>
      <div className="ps-note">
        <Check size={16} />
        RGB artwork · 300 ppi at export
      </div>
    </>
  );
}
export function PrintTemplatePanel({
  art,
  scope,
  pending,
  copy,
}: Props & { pending: boolean; copy: (key: Format) => void }) {
  const [filter, setFilter] = useState('All');
  const choices = keys.filter((k) => filter === 'All' || formats[k].kind === filter);
  const [key, choose] = useState<Format>(art.format);
  const current = choices.includes(key) ? key : choices[0];
  return (
    <div className="ps-fields">
      <label>
        Format
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          {['All', ...new Set(keys.map((k) => formats[k].kind))].map((k) => (
            <option key={k} value={k}>
              {k === 'All' ? 'All formats' : k}
            </option>
          ))}
        </select>
      </label>
      <label>
        Design
        <select value={current} onChange={(e) => choose(e.target.value as Format)}>
          {choices.map((k) => (
            <option key={k} value={k}>
              {formats[k].title}
            </option>
          ))}
        </select>
      </label>
      <div className="pe-template">
        <PrintPreview scope={scope} art={withFormat(art, current)} small />
      </div>
      <strong>
        {formats[current].kind} · {dimensions(current)}
      </strong>
      <small>
        Copy the listing, brand and layers into this format. Review the crop and spacing before printing.
      </small>
      {pending && <small>Save your Robbie edits before making a copy.</small>}
      <button className="ps-blue" disabled={pending} onClick={() => copy(current)}>
        <Copy size={15} />
        Create a copy
      </button>
    </div>
  );
}
