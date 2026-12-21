import type { SmsLine } from '@/services/messaging';

export function BusinessLineSelect({ line, lines, disabled, onChange }: {
  line: string;
  lines: SmsLine[];
  disabled?: boolean;
  onChange: (number: string) => void;
}) {
  return (
    <select
      aria-label="Business phone line"
      className="h-10 min-w-0 grow truncate rounded-md border border-input bg-background px-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring"
      style={{ flexBasis: '13.5rem' }}
      value={line}
      disabled={disabled}
      onChange={event => onChange(event.target.value)}
    >
      <option value="">All phone lines</option>
      {line && !lines.some(item => item.number === line) && <option value={line}>Selected line unavailable</option>}
      {lines.map(item => (
        <option key={item.number} value={item.number}>
          {item.label ? item.label + ' ' : ''}{item.number.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3')}
          {item.unanswered != null && ' · ' + item.unanswered + ' unanswered'}
        </option>
      ))}
    </select>
  );
}
