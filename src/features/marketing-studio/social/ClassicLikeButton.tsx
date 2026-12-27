import { useId, useState } from 'react';
import styles from './ClassicLikeButton.module.css';

type Props = {
  count: number;
  liked: boolean;
  title: string;
  onToggle: () => void;
  pending?: boolean;
  className?: string;
  tone?: 'light' | 'dark';
};

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const heart = 'M0 11C-1 11-12 3.5-12-4C-12-10.6-4.2-12.7 0-7C4.2-12.7 12-10.6 12-4C12 3.5 1 11 0 11Z';
const star = 'M0-6Q.6-.7 5.6 0Q.7.6 0 6Q-.8.6-5.6 0Q-.7-.8 0-6Z';
const clamp = (value: number) => Math.max(0, Math.min(1, value));

// The three strokes are drawn in sequence. Each five-like pose blends into the next.
const poses = [
  .68, .77, .87, .96, 1.1, 1.19, 1.03, .86, .92, 1.06, 1.12,
  .91, .76, .88, 1.02, 1.14, .95, .81, .94, 1.12, 1.14,
];
const sparks = [
  { x: -14, y: -11, start: 0, size: 1 },
  { x: -17, y: 0, start: 26, size: .55 },
  { x: 15, y: 6, start: 54, size: .65 },
];

export function ClassicLikeButton({
  count, liked, title, onToggle, pending, className, tone = 'light',
}: Props) {
  const gradient = useId();
  const [burst, setBurst] = useState(0);
  const popular = count > 100;
  const progress = Math.min(count, 100) / 5;
  const index = Math.min(poses.length - 2, Math.floor(progress));
  const pulse = poses[index] + (poses[index + 1] - poses[index]) * (progress - index);

  return (
    <button
      className={`${styles.button} ${className ?? ''}`}
      data-tone={tone}
      data-popular={popular}
      type="button"
      aria-label={`Like ${title}, ${count} ${count === 1 ? 'like' : 'likes'}`}
      aria-pressed={liked}
      aria-busy={pending}
      disabled={pending}
      onClick={(event) => {
        event.stopPropagation();
        // A click owns its flourish. Fetching a count or remounting a virtual card never does.
        const animate = !liked && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        setBurst((previous) => (animate ? previous + 1 : 0));
        onToggle();
      }}
    >
      <svg className={styles.icon} viewBox="-22 -19 44 34" fill="none" aria-hidden="true">
        {!popular && <path d={heart} stroke="var(--like-edge, transparent)" strokeWidth="3" />}
        <path className={styles.outline} d={heart} stroke="currentColor" strokeWidth="1.55" />
        {popular && (
          <g>
            <defs>
              <linearGradient id={gradient} x1="20%" x2="74%" y1="0%" y2="100%">
                <stop stopColor="#ffab91" />
                <stop offset=".34" stopColor="#ff425a" />
                <stop offset=".67" stopColor="#fe1549" />
                <stop offset="1" stopColor="#bd0034" />
              </linearGradient>
            </defs>
            <path d={heart} fill={`url(#${gradient})`} />
            <path d="M-10-4Q-9-10-3-7Q-7-7-8.5-4Q-9-2-10-4Z" fill="#fff" opacity=".73" />
            <path d="M8 2Q5 7 1 9Q6 5 8 2Z" fill="#ffddd2" />
          </g>
        )}
        <path className={styles.check} d="M-4 0l2.7 2.7L4.6-3.3" pathLength="1" strokeDasharray="1" />
        <g className={styles.sparks}>
          {sparks.map(({ x, y, start, size }) => {
            const stage = count - start;
            const scale = size * pulse * clamp(stage / 6);
            return (
              <path
                key={start}
                className={styles.star}
                d={star}
                pathLength="1"
                strokeDasharray="1"
                strokeDashoffset={1 - clamp(stage / 18)}
                fillOpacity={clamp((stage - 18) / 12)}
                style={{
                  transform: `translate(${x}px, ${y}px) rotate(${8 * Math.sin(stage / 6)}deg) scale(${scale})`,
                }}
              />
            );
          })}
        </g>
        {burst > 0 && (
          <g key={burst} className={styles.burst}>
            <path d={star} pathLength="1" />
            <path d={star} pathLength="1" onAnimationEnd={() => setBurst(0)} />
          </g>
        )}
      </svg>
      <span className={styles.count}>{count >= 10000 ? compact.format(count) : count}</span>
    </button>
  );
}
