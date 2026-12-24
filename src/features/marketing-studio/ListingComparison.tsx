import { useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import s from './Listing.module.css';

export function ListingComparison() {
  const [split, setSplit] = useState(50);
  return <div className={s.feature}>
    <img src="/studio-assets/hero-before.webp" alt="Daylight photo of a modern home" />
    <img src="/studio-assets/hero-after.webp" alt="Example twilight edit" style={{ clipPath: 'inset(0 0 0 ' + split + '%)' }} />
    <span>Before</span><span className={s.after}>Twilight example</span>
    <div className={s.divider} style={{ left: split + '%' }}><MoveHorizontal size={17} /></div>
    <input type="range" min="0" max="100" value={split}
      aria-label="Compare daylight and twilight photos" onChange={e => setSplit(Number(e.target.value))} />
  </div>;
}
