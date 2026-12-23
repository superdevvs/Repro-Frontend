import type { ReactNode } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { V4Media } from '@/components/studio/v4/types';
import AiEditing from './AiEditing';

const fixtures = vi.hoisted(() => ({
  role: 'superadmin',
  capabilities: vi.fn(),
  history: vi.fn(),
  getWorkspace: vi.fn(),
  resolveShoot: vi.fn(),
}));

vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { id: 9, name: 'Editing QA', role: fixtures.role, isActive: true, secondary_roles: [] },
    role: fixtures.role,
    isAuthenticated: true,
    isImpersonating: false,
  }),
}));
vi.mock('@/components/layout/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ can: () => true }) }));
vi.mock('@/services/studioProviderService', () => ({
  studioProviderService: { capabilities: fixtures.capabilities },
  presetAvailability: () => ({ ready: true }),
  presetListed: (id: string) => id !== 'video-editor',
}));
vi.mock('@/services/studioWorkspaceService', () => ({
  studioWorkspaceService: { list: fixtures.history, get: fixtures.getWorkspace },
  workspaceSources: { resolveShoot: fixtures.resolveShoot },
  studioError: (error: Error) => error.message,
}));
vi.mock('@/components/studio/v4/MediaPicker', () => ({
  MediaPicker: ({ open, onSelect, onClose }: { open: boolean; onSelect: (media: V4Media[], label: string) => void; onClose: () => void }) => open ? (
    <button type="button" onClick={() => {
      onSelect([{ id: 'fixture-photo', kind: 'image', name: 'Exterior', url: '/exterior.jpg', thumbnailUrl: '/exterior.jpg' }], 'QA shoot');
      onClose();
    }}>Use exterior photo</button>
  ) : null,
}));

function LocationSearch() {
  return <output aria-label="Search parameters">{useLocation().pathname + useLocation().search}</output>;
}

function open(search = '') {
  render(<MemoryRouter initialEntries={[`/ai-editing${search}`]}><Routes><Route path="/ai-editing" element={<AiEditing />} /><Route path="*" element={null} /></Routes><LocationSearch /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  fixtures.role = 'superadmin';
  fixtures.capabilities.mockResolvedValue({ presets: {} });
  fixtures.history.mockResolvedValue([]);
});
afterEach(cleanup);

describe('AI Editing sections', () => {
  it.each(['image', 'video'])('opens the seasonal %s preset on the listing gallery', async mode => {
    fixtures.capabilities.mockResolvedValue({ presets: {}, holidayUntil: '2099-01-07T05:00:00Z' });
    open('?section=' + mode);
    await userEvent.click(await screen.findByRole('button', { name: 'Christmas weather ' + mode + ' preset' }));
    expect(screen.getByLabelText('Search parameters')).toHaveTextContent('/marketing-studio/listing?tab=listing&preset=holiday&output=' + mode);
  });

  it('does not list a seasonal preset after its server cutoff', async () => {
    fixtures.capabilities.mockResolvedValue({ presets: {}, holidayUntil: '2001-01-01T00:00:00Z' });
    open();
    await screen.findByRole('combobox', { name: 'Editing preset' });
    expect(screen.queryByRole('button', { name: /Christmas weather/ })).not.toBeInTheDocument();
  });

  it('loads a managed Listing Studio deep link without starting any AI workspace requests', async () => {
    open('?section=listing-studio&clientId=42&tab=billing');

    await waitFor(() => expect(screen.getByLabelText('Search parameters')).toHaveTextContent('/marketing-studio/listing/manage/42?tab=billing'));
    expect(fixtures.capabilities).not.toHaveBeenCalled();
    expect(fixtures.history).not.toHaveBeenCalled();
    expect(fixtures.getWorkspace).not.toHaveBeenCalled();
    expect(fixtures.resolveShoot).not.toHaveBeenCalled();
  });

  it('keeps editor-only revision bookmarks on the existing dashboard queue', async () => {
    fixtures.role = 'editor';
    open('?section=listing-studio');
    await waitFor(() => expect(screen.getByLabelText('Search parameters')).toHaveTextContent('/dashboard?requests=editing&editingSource=studio'));
    expect(fixtures.capabilities).not.toHaveBeenCalled();
  });

  it('retains the media and prompt while switching sections', async () => {
    const user = userEvent.setup();
    open();
    await user.type(screen.getByRole('textbox', { name: 'Describe your edit' }), 'Keep the original color');
    await user.click(screen.getByRole('button', { name: /Select shoot/ }));
    await user.click(screen.getByRole('button', { name: 'Use exterior photo' }));

    await user.click(screen.getByRole('tab', { name: 'Video' }));
    expect(screen.getByRole('tab', { name: 'Video', selected: true })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Editing preset' })).toHaveTextContent('Walkthrough');
    expect(screen.getByRole('textbox', { name: 'Describe your edit' })).toHaveValue('Keep the original color');
    expect(screen.getByRole('button', { name: 'View 1 selected files' })).toBeVisible();

    expect(screen.queryByRole('tab', { name: 'Listing Studio' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Image' }));
    expect(screen.getByRole('combobox', { name: 'Editing preset' })).toHaveTextContent('Listing ready');
    expect(screen.getByRole('textbox', { name: 'Describe your edit' })).toHaveValue('Keep the original color');
    expect(screen.getByRole('button', { name: 'View 1 selected files' })).toBeVisible();
    await waitFor(() => expect(screen.getByLabelText('Search parameters')).toHaveTextContent('section=image'));
  });
});
