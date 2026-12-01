import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ShootData } from '@/types/shoots';
import { CompletedAlbumCard } from './CompletedAlbumCard';
import { CompletedShootListRow } from './CompletedShootListRow';

vi.mock('@/contexts/UserPreferencesContext', () => ({
  useUserPreferences: () => ({ formatDate: () => 'Nov 30, 2026' }),
}));
vi.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light' }) }));

const instruction = '1 complimentary exterior green grass edit';
const deliveredShoot = {
  id: '6022', status: 'delivered', workflowStatus: 'delivered',
  scheduledDate: '2026-11-19', time: '11:00:00',
  location: { address: '432 Washington Avenue', city: 'Cliffside Park', state: 'NJ', zip: '07010' },
  client: { name: 'Assigned Client', email: 'client@example.invalid' },
  photographer: { name: 'Photographer' },
  services: ['25 HDR Photos'],
  payment: { baseQuote: 175, taxRate: 0, taxAmount: 0, totalQuote: 175, totalPaid: 175 },
  notes: { editingNotes: instruction },
} as ShootData;

afterEach(cleanup);

describe.each([
  ['card', CompletedAlbumCard],
  ['list row', CompletedShootListRow],
] as const)('delivered %s editor notes', (_layout, Component) => {
  it.each(['salesRep', 'sales_rep'])('keeps the assigned shoot instruction visible to %s after delivery', (role) => {
    render(<Component shoot={deliveredShoot} viewerRole={role} onSelect={vi.fn()} />);
    expect(screen.getByText(instruction)).toBeVisible();
  });

  it('does not expose the internal instruction to the client', () => {
    render(<Component shoot={deliveredShoot} viewerRole="client" isClient onSelect={vi.fn()} />);
    expect(screen.queryByText(instruction)).not.toBeInTheDocument();
  });
});
