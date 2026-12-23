import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { defaultSettings, editLabels, editStyleLabel, type EditTool, type ToolAllowance } from '@/services/lightboxAiEdits';
import { EditOptions } from './EditOptions';

afterEach(cleanup);

const styles = {
  'green-grass': ['natural', 'spring', 'deep', 'sunlit'],
  twilight: ['classic', 'blue-hour', 'rose', 'indigo'],
  'golden-hour': ['classic', 'honey', 'peach', 'soft'],
  'sky-replacement': ['CLEAR', 'LOW_CLOUD', 'HIGH_CLOUD', 'LOW_CLOUD_LOW_SAT'],
} as const;

function allowance(id: EditTool): ToolAllowance {
  return { id, label: editLabels[id], remaining: 3, limit: 3, enabled: true, resets_at: null };
}

it('keeps Santa in the edit history description after the seasonal tool leaves the catalog', () => {
  const settings = { ...defaultSettings('holiday'), santa: true } as const;
  expect(editStyleLabel(allowance('holiday'), settings)).toBe('Less snow · Medium decorations · Classic · Santa · 5s video');
  expect(editStyleLabel(undefined, settings)).toBe('Less snow · Medium decorations · Classic · Santa · 5s video');
  expect(defaultSettings('holiday')).not.toHaveProperty('santa');
});

it.each(Object.entries(styles))('sends the selected %s style and preserves the photo selection', async (id, choices) => {
  const tool = { ...allowance(id as EditTool), styles: choices.map(value => ({ value, label: 'Look ' + value })) };
  const field = id === 'sky-replacement' ? 'sky' : 'style';
  const defaults = { ...defaultSettings(tool.id), auto_mask: 'mask-token' };
  const change = vi.fn();
  const { rerender } = render(<EditOptions tool={tool} settings={defaults} onChange={change} />);
  const select = screen.getByRole('combobox');
  expect(select).toHaveValue(choices[0]);
  expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(tool.styles.map(style => style.label));
  for (const choice of choices.slice(1)) {
    await userEvent.selectOptions(select, choice);
    const expected = { ...defaults, [field]: choice };
    expect(change).toHaveBeenLastCalledWith(expected);
    expect(editStyleLabel(tool, expected)).toBe('Look ' + choice);
    rerender(<EditOptions tool={tool} settings={expected} onChange={change} />);
  }
  await userEvent.selectOptions(select, choices[0]);
  expect(change).toHaveBeenLastCalledWith(defaults);
});

it('keeps the existing ratio options for Extend and offers the original sky choices with an older catalog', () => {
  const { rerender } = render(<EditOptions tool={allowance('extend-vertically')} settings={defaultSettings('extend-vertically')} onChange={vi.fn()} />);
  expect(screen.getByRole('combobox', { name: 'Aspect ratio' })).toHaveValue('4:5');
  expect(screen.getAllByRole('option')).toHaveLength(2);
  rerender(<EditOptions tool={allowance('sky-replacement')} settings={defaultSettings('sky-replacement')} onChange={vi.fn()} />);
  expect(screen.getByRole('combobox', { name: 'Sky' })).toHaveValue('CLEAR');
  expect(screen.getAllByRole('option')).toHaveLength(3);
});

it('features the four staging styles while keeping the previous styles and room settings selectable', async () => {
  const choices = ['modern', 'scandinavian', 'midcentury', 'coastal'];
  const tool = { ...allowance('virtual-staging'), styles: choices.map(value => ({ value, label: value, description: value + ' furniture' })) };
  const change = vi.fn();
  const { rerender } = render(<EditOptions tool={tool} settings={{ room_type: 'dining', style: 'luxury' }} onChange={change} />);
  expect(screen.getAllByRole('combobox')).toHaveLength(2);
  expect(screen.getByRole('combobox', { name: 'Room' })).toHaveValue('dining');
  const furniture = screen.getByRole('combobox', { name: 'Furniture style' });
  expect(furniture).toHaveValue('luxury');
  expect(editStyleLabel(tool, { style: 'luxury' })).toBe('Luxury');
  expect(furniture.querySelectorAll('optgroup[label="Featured styles"] option')).toHaveLength(4);
  expect(furniture.querySelectorAll('optgroup[label="More styles"] option')).toHaveLength(4);
  for (const style of [...choices, 'farmhouse']) {
    await userEvent.selectOptions(furniture, style);
    expect(change).toHaveBeenLastCalledWith({ room_type: 'dining', style });
    rerender(<EditOptions tool={tool} settings={{ room_type: 'dining', style }} onChange={change} />);
    if (style !== 'farmhouse') expect(furniture).toHaveAccessibleDescription(style + ' furniture');
  }
});
