import { stagingFurnitureStyles, type EditSettings, type EditTool, type ToolAllowance } from '@/services/lightboxAiEdits';
import { useId } from 'react';
import { HolidayControls } from '@/components/listing-studio/client/HolidayControls';
import { holidaySettings } from '@/lib/studioHoliday';

const roomTypes = { living: 'Living room', bed: 'Bedroom', kitchen: 'Kitchen', dining: 'Dining room', home_office: 'Home office', outdoor: 'Outdoor', kids_room: 'Kids’ room' };
type Option = ['room_type' | 'style' | 'sky' | 'ratio', string, Record<string, string>];
const options: Partial<Record<EditTool, Option[]>> = {
  'virtual-staging': [['room_type', 'Room', roomTypes]],
  'sky-replacement': [['sky', 'Sky', { CLEAR: 'Clear blue', LOW_CLOUD: 'Low clouds', HIGH_CLOUD: 'High clouds' }]],
  'extend-vertically': [['ratio', 'Aspect ratio', { '4:5': '4:5 · Portrait', '9:16': '9:16 · Story' }]],
};

export function EditOptions({ tool, settings, onChange, busy }: { tool: ToolAllowance; settings: EditSettings; onChange: (settings: EditSettings) => void; busy?: boolean }) {
  const styles = tool.styles ?? [];
  const descriptionId = useId();
  if (tool.id === 'holiday') return <HolidayControls value={holidaySettings(settings)} onChange={onChange}
    availableUntil={tool.availableUntil} disabled={busy} />;
  const field = tool.id === 'sky-replacement' ? 'sky' : 'style';
  const staging = tool.id === 'virtual-staging';
  const controls = (options[tool.id] ?? []).filter(([key]) => !styles.length || key !== field);
  if (staging && !styles.length) controls.push(['style', 'Furniture style', stagingFurnitureStyles]);
  const featured = styles.map(({ value, label }) => <option key={value} value={value}>{label}</option>);
  const selectedValue = settings[field] ?? styles[0]?.value;
  const description = styles.find(style => style.value === selectedValue)?.description;
  const more = staging && Object.entries(stagingFurnitureStyles).filter(([value]) => !styles.some(style => style.value === value));
  return <>
    {controls.map(([key, label, choices]) => <label className="ai-edit-option" key={key}>{label}
      <select value={settings[key] ?? ''} onChange={event => onChange({ ...settings, [key]: event.target.value })}>
        {Object.entries(choices).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>)}
    {styles.length > 0 && <label className="ai-edit-option">{staging ? 'Furniture style' : field === 'sky' ? 'Sky style' : 'Style'}
      <select value={selectedValue} aria-describedby={description ? descriptionId : undefined} onChange={event => {
        const next = { ...settings, [field]: event.target.value };
        // Default grass and lighting edits predate explicit styles and store no override.
        if (!staging && field === 'style' && next.style === styles[0].value) delete next.style;
        onChange(next);
      }}>
        {more && more.length ? <>
          <optgroup label="Featured styles">{featured}</optgroup>
          <optgroup label="More styles">{more.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</optgroup>
        </> : featured}
      </select>
    </label>}
    {description && <p className="ai-edit-note" id={descriptionId}>{description}</p>}
  </>;
}
