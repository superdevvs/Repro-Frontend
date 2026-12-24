import type { ComponentProps } from 'react';
import './PrintRange.css';
export function PrintRange({ min = 0, max = 100, value, ...props }: ComponentProps<'input'>) {
  const filled = Math.max(
    0,
    Math.min(100, (100 * (Number(value) - Number(min))) / (Number(max) - Number(min))),
  );
  return (
    <input
      {...props}
      value={value}
      type="range"
      min={min}
      max={max}
      className="ps-fill"
      style={{ backgroundSize: filled + '% 7px,100% 7px' }}
    />
  );
}
