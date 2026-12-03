import type { CSSProperties } from 'react';
import { ReproAiIcon } from '@/components/icons/ReproAiIcon';
import './photoProcessingAnimation.css';

const stars = [
  { x: 65, y: 25, size: 12, delay: 0, lead: true },
  { x: 18, y: 46, size: 5, delay: -1.6 },
  { x: 33, y: 20, size: 4, delay: -3.1 },
  { x: 80, y: 54, size: 5.5, delay: -0.8 },
  { x: 60, y: 82, size: 4, delay: -2.6 },
  { x: 31, y: 73, size: 6, delay: -4.2 },
];

export function PhotoProcessingAnimation() {
  return <div className="photo-processing-animation" aria-hidden="true">
    <div className="photo-processing-constellation">
      <ReproAiIcon className="photo-processing-robbie" useSolid />
      {stars.map(({ x, y, size, delay, lead }) => (
        <svg key={x} viewBox="0 0 24 24" focusable="false"
          className={`photo-processing-star${lead ? ' photo-processing-star-lead' : ''}`}
          style={{ left: `${x}%`, top: `${y}%`, width: `${size}%`, '--twinkle-delay': `${delay}s` } as CSSProperties}>
          <path fill="currentColor" d="M12 1.5C13.3 8 16 10.7 22.5 12 16 13.3 13.3 16 12 22.5 10.7 16 8 13.3 1.5 12 8 10.7 10.7 8 12 1.5Z" />
        </svg>
      ))}
    </div>
  </div>;
}
