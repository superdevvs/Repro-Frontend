import { useLayoutEffect, useRef, useState } from 'react';
import type { SmsLine } from '@/services/messaging';

export function BusinessLineSelect({ line, lines, disabled, onChange }: {
  line: string;
  lines: SmsLine[];
  disabled?: boolean;
  onChange: (number: string) => void;
}) {
  const select = useRef<HTMLSelectElement>(null);
  const [available, setAvailable] = useState<{ space: number; measure: (text: string) => number }>();
  useLayoutEffect(() => {
    const node = select.current;
    if (!node || !node.clientWidth || typeof ResizeObserver === 'undefined') return;
    const context = document.createElement('canvas').getContext('2d');
    if (!context) return;
    const update = () => {
      context.font = getComputedStyle(node).font;
      setAvailable({ space: node.clientWidth - 40, measure: text => context.measureText(text).width });
    };
    const observer = new ResizeObserver(update);
    observer.observe(node);
    update();
    return () => observer.disconnect();
  }, []);

  return (
    <select ref={select}
      aria-label="Business phone line"
      className="h-10 min-w-0 grow truncate rounded-md border border-input bg-background px-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring"
      style={{ flexBasis: lines.some(item => item.unanswered != null) ? '20rem' : '13.5rem' }}
      value={line}
      disabled={disabled}
      onChange={event => onChange(event.target.value)}
    >
      <option value="">All phone lines</option>
      {line && !lines.some(item => item.number === line) && <option value={line}>Selected line unavailable</option>}
      {lines.map(item => {
        const number = item.number.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');
        const count = item.unanswered == null ? '' : ' · ' + item.unanswered + ' unanswered';
        const full = (item.label ? item.label + ' ' : '') + number + count;
        const tail = item.number.slice(-4);
        const unique = !lines.some(other => other.number !== item.number && other.number.endsWith(tail));
        const compact = unique && item.label ? item.label + ' · ' + tail + count : full;
        const formats = [full, number + count, compact, ...(unique ? ['…' + tail + count] : [])];
        const text = formats.find(value => !available || available.measure(value) <= available.space) ?? number;
        return <option key={item.number} value={item.number} title={full} aria-label={full}>{text}</option>;
      })}
    </select>
  );
}
