import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { V4Media } from '@/components/studio/v4/types';
import ListingWorkspace from '@/features/marketing-studio/ListingWorkspace';

const fixtures = vi.hoisted(() => ({
  role: 'superadmin',
  capabilities: vi.fn(),
  history: vi.fn(),
  getWorkspace: vi.fn(),
  createWorkspace: vi.fn(),
  openMedia: vi.fn(),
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
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ can: () => true }) }));
vi.mock('@/services/studioProviderService', () => ({
  studioProviderService: { capabilities: fixtures.capabilities },
  presetAvailability: () => ({ ready: true }),
  presetListed: (id: string) => id !== 'video-editor',
}));
vi.mock('@/services/studioWorkspaceService', () => ({
  studioWorkspaceService: { list: fixtures.history, get: fixtures.getWorkspace, create: fixtures.createWorkspace },
  workspaceSources: { resolveShoot: fixtures.resolveShoot },
  studioError: (error: Error) => error.message,
}));
vi.mock('./media', () => ({
  useStudioMedia: () => ({
    selection: [
      { id: 'photo', fileId: 8, shootId: 15, listingId: 'lTest', name: 'Front', address: '15 Elm', url: '/photo.jpg' },
      { id: 'upload', name: 'Upload', url: '/upload.jpg' },
    ],
    openMedia: fixtures.openMedia,
  }),
}));
vi.mock('@/features/studio-video/editor/StudioVideoEditor', () => ({
  default: ({ workspace }: { workspace: { id: string } }) => <p>Timeline {workspace.id}</p>,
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

function open(search = '', videoOnly = false) {
  render(<MemoryRouter initialEntries={[`/marketing-studio/listing${search}`]}><Routes><Route path="/marketing-studio/listing" element={<ListingWorkspace videoOnly={videoOnly} />} /><Route path="*" element={null} /></Routes><LocationSearch /></MemoryRouter>);
}

beforeEach(() => {
  vi.clearAllMocks();
  fixtures.role = 'superadmin';
  fixtures.capabilities.mockResolvedValue({ presets: {} });
  fixtures.history.mockResolvedValue([]);
});
afterEach(cleanup);

describe('Listing editor modes', () => {
  it('creates a rep video draft with only released photos and no staff tools', async () => {
    fixtures.role = 'salesrep';
    fixtures.history.mockResolvedValue([{ id: 'other', presetId: 'listing-ready', name: 'Old photo' }]);
    fixtures.createWorkspace.mockResolvedValue({ id: 'new' });
    fixtures.getWorkspace.mockResolvedValue({ id: 'new', presetId: 'video-editor', media: [], status: 'draft' });
    open('?section=video&preset=listing-ready', true);
    await userEvent.click(await screen.findByRole('button', { name: 'Choose photos' }));
    expect(fixtures.openMedia).toHaveBeenCalledWith({ shootsOnly: true });
    expect(screen.queryByText('Old photo')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Image' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create video draft' }));
    expect(await screen.findByText('Timeline new')).toBeVisible();
    expect(fixtures.createWorkspace).toHaveBeenCalledWith(expect.objectContaining({
      presetId: 'video-editor', media: [expect.objectContaining({ fileId: 8, shootId: 15 })],
    }), expect.any(String));
    expect(fixtures.resolveShoot).not.toHaveBeenCalled();
  });

  it.each(['returned', 'cancelled'])('reopens an owned rep video after checkout %s without a section parameter', async status => {
    fixtures.role = 'rep';
    fixtures.getWorkspace.mockResolvedValue({ id: 'mine', presetId: 'video-editor', media: [], status: 'draft' });
    open('?workspace=mine&checkout=' + status, true);
    expect(await screen.findByText('Timeline mine')).toBeVisible();
    expect(fixtures.createWorkspace).not.toHaveBeenCalled();
  });

  it('keeps non-video workspaces out of rep checkout links', async () => {
    fixtures.role = 'representative';
    fixtures.getWorkspace.mockResolvedValue({ id: 'staff', presetId: 'listing-ready', media: [] });
    open('?workspace=staff&section=image', true);
    expect(await screen.findByRole('alert')).toHaveTextContent('This video project is unavailable.');
    expect(screen.queryByText('Timeline staff')).not.toBeInTheDocument();
  });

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
