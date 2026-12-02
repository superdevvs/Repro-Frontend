import type { EditSettings, EditTool } from '@/services/lightboxAiEdits';

const roomTypes = { living: 'Living room', bed: 'Bedroom', kitchen: 'Kitchen', dining: 'Dining room', home_office: 'Home office', outdoor: 'Outdoor', kids_room: 'Kids’ room' };
const furnitureStyles = { standard: 'Standard', modern: 'Modern', scandinavian: 'Scandinavian', industrial: 'Industrial', midcentury: 'Mid-century', luxury: 'Luxury', farmhouse: 'Farmhouse', coastal: 'Coastal' };
type Option = [Exclude<keyof EditSettings, 'regions'>, string, Record<string, string>];
const options: Partial<Record<EditTool, Option[]>> = {
  'virtual-staging': [['room_type', 'Room', roomTypes], ['style', 'Furniture style', furnitureStyles]],
  'sky-replacement': [['sky', 'Sky', { CLEAR: 'Clear blue', LOW_CLOUD: 'Low clouds', HIGH_CLOUD: 'High clouds' }]],
  'extend-vertically': [['ratio', 'Aspect ratio', { '4:5': '4:5 · Portrait', '9:16': '9:16 · Story' }]],
};
export function EditOptions({ tool, settings, onChange }: { tool: EditTool; settings: EditSettings; onChange: (settings: EditSettings) => void }) {
  return <>{options[tool]?.map(([key, label, choices]) => <label className="ai-edit-option" key={key}>{label}
    <select value={settings[key] ?? ''} onChange={event => onChange({ ...settings, [key]: event.target.value })}>
      {Object.entries(choices).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select>
  </label>)}</>;
}
