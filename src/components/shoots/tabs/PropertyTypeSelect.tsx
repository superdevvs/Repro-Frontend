import { ChevronDown } from 'lucide-react';

const propertyTypes = [
  'Single Family Residential',
  'Multi-Family Residential',
  'Condominium',
  'Townhouse',
  'Apartment',
  'Cooperative',
  'Manufactured Home',
  'Commercial',
  'Mixed Use',
  'Vacant Land',
];

type PropertyTypeSelectProps = {
  id: string;
  initialType: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

export function PropertyTypeSelect({ id, initialType, value, onChange, disabled }: PropertyTypeSelectProps) {
  const options = [...new Set([...propertyTypes, initialType, value])].filter(Boolean);
  return (
    <div className="relative min-w-0">
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="h-8 w-full min-w-0 cursor-pointer appearance-none rounded-md border border-input bg-background pl-2 pr-8 text-xs disabled:cursor-default disabled:opacity-60"
      >
        {!initialType && <option value="">Not set</option>}
        {options.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}
