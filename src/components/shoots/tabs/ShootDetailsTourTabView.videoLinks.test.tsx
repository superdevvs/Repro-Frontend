import '@testing-library/jest-dom/vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MlsVideoSelection } from '@/services/mlsVideoService';
import { ShootDetailsTourTabView } from './ShootDetailsTourTabView';

const { loadMlsVideo, saveMlsVideo } = vi.hoisted(() => ({ loadMlsVideo: vi.fn(), saveMlsVideo: vi.fn() }));
vi.mock('@/services/mlsVideoService', async importOriginal => ({
  ...await importOriginal<typeof import('@/services/mlsVideoService')>(),
  getMlsVideoSelection: loadMlsVideo,
  saveMlsVideoSelection: saveMlsVideo,
}));
beforeEach(() => {
  loadMlsVideo.mockReset().mockImplementation(() => new Promise(() => {}));
  saveMlsVideo.mockReset();
});
afterEach(cleanup);

const configs = [
  { key: 'video_branded', label: 'Branded Video', placeholder: 'Enter branded link' },
  { key: 'video_mls', label: 'MLS Video', placeholder: 'Enter MLS link' },
  { key: 'video_generic', label: 'Generic Video', placeholder: 'Enter generic link' },
];

function renderVideoLinks(tourLinks: Record<string, string>, canEditVideoLinks = true, unitId?: number) {
  const openLink = vi.fn();
  const startEditVideoLink = vi.fn();
  const onShootUpdate = vi.fn();
  render(<ShootDetailsTourTabView
    shootId={528}
    unitId={unitId}
    onShootUpdate={onShootUpdate}
    videoOnly
    showVideoLinksSection
    showVideoEmbedSection
    canEditVideoLinks={canEditVideoLinks}
    isAdmin={false}
    publicVideoLinkConfigs={configs}
    tourLinks={tourLinks}
    getTourUrl={(key: string) => `https://reprodashboard.com/tour/${key}?shootId=528`}
    copyLink={vi.fn()}
    openLink={openLink}
    shareLink={vi.fn()}
    getQrCode={vi.fn()}
    startEditVideoLink={startEditVideoLink}
    qrCodeDialog={{ open: false, type: 'branded', url: '' }}
  />);
  return { openLink, startEditVideoLink, onShootUpdate };
}

async function openMlsPicker(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'MLS Video actions' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Choose MLS video' }));
}

describe('Video Links availability', () => {
  it.each([true, false])('leaves unsaved video rows empty and disables their public actions (editable: %s)', (canEdit) => {
    renderVideoLinks({ video_branded: ' ', video_link: '  ' }, canEdit);
    for (const { label, placeholder } of configs) {
      expect(screen.getByLabelText(label)).toHaveValue('');
      expect(screen.getByLabelText(label)).toHaveAttribute('placeholder', placeholder);
    }
    expect(screen.getByLabelText('Video embed')).toHaveValue('');
    expect(screen.getByLabelText('Video embed')).toHaveAttribute('placeholder', 'Enter video link');
    expect(screen.queryByText(/Destination:/)).not.toBeInTheDocument();
    for (const button of screen.getAllByTestId('tour-link-desktop-open')) expect(button).toBeDisabled();
    for (const button of screen.getAllByTestId('tour-link-hover-copy')) expect(button).toBeDisabled();
    expect(screen.queryAllByTestId('tour-link-desktop-edit')).toHaveLength(canEdit ? 4 : 0);
  });

  it('shows the public URL only for a saved version, preserves the embed URL, and offers edit on empty rows', () => {
    const { openLink, startEditVideoLink } = renderVideoLinks({
      video_branded: 'https://vimeo.com/123',
      video_link: 'https://vimeo.com/456',
    });
    expect(screen.getByLabelText('Branded Video')).toHaveValue('https://reprodashboard.com/tour/video_branded?shootId=528');
    expect(screen.getByLabelText('MLS Video')).toHaveValue('');
    expect(screen.getByLabelText('Generic Video')).toHaveValue('');
    expect(screen.getByLabelText('Video embed')).toHaveValue('https://vimeo.com/456');
    expect(screen.getByText('Destination: https://vimeo.com/123')).toBeInTheDocument();
    const openButtons = screen.getAllByTestId('tour-link-desktop-open');
    expect(openButtons[0]).toBeEnabled();
    expect(openButtons[1]).toBeDisabled();
    expect(openButtons[2]).toBeDisabled();
    expect(openButtons[3]).toBeEnabled();
    fireEvent.click(openButtons[0]);
    expect(openLink).toHaveBeenCalledWith('video_branded');
    fireEvent.click(screen.getByRole('button', { name: 'Edit MLS Video' }));
    expect(startEditVideoLink).toHaveBeenCalledWith('video_mls');
  });

  it('opens the uploaded video from the MLS row menu, then lets staff use the saved URL again', async () => {
    const user = userEvent.setup();
    const automatic: MlsVideoSelection = {
      selection: { mode: 'automatic', file_id: null },
      candidates: [{ id: 13, name: 'Gail Court.mp4', preview_url: '/video-preview', content_version: 4 }],
      has_mls_video: true,
      show_on_mls: true,
    };
    loadMlsVideo.mockResolvedValue(automatic);
    saveMlsVideo.mockResolvedValueOnce({ ...automatic, selection: { mode: 'file', file_id: 13 } }).mockResolvedValueOnce(automatic);
    const { onShootUpdate } = renderVideoLinks({ video_mls: 'https://vimeo.com/900' }, true, 9);
    expect(document.getElementById('mls-video-links-9')).toHaveAttribute('tabindex', '-1');
    expect(screen.queryByRole('button', { name: 'Choose MLS video' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Gail Court.mp4' })).not.toBeInTheDocument();
    await openMlsPicker(user);
    await waitFor(() => expect(screen.getByRole('group', { name: 'MLS video picker' })).toHaveFocus());
    expect(await screen.findByRole('radio', { name: 'Gail Court.mp4' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Save choice' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Preview video' }));
    expect(screen.getByLabelText('Preview Gail Court.mp4')).toHaveAttribute('src', '/video-preview');
    fireEvent.click(screen.getByRole('checkbox', { name: /no agent or brokerage branding/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Save choice' }));
    await waitFor(() => expect(onShootUpdate).toHaveBeenCalledOnce());
    expect(screen.getByRole('button', { name: 'MLS Video actions' })).toHaveFocus();
    expect(saveMlsVideo).toHaveBeenCalledWith(528, 9, { mode: 'file', file_id: 13, content_version: 4, confirmed: true });
    expect(screen.getByText('Saved URL: https://vimeo.com/900')).toBeInTheDocument();
    await openMlsPicker(user);
    fireEvent.click(screen.getByRole('radio', { name: 'Use the saved MLS link' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save choice' }));
    await waitFor(() => expect(onShootUpdate).toHaveBeenCalledTimes(2));
    expect(saveMlsVideo).toHaveBeenLastCalledWith(528, 9, { mode: 'automatic' });
  });

  it('lists every uploaded filename immediately and requires a new review when the choice changes', async () => {
    const user = userEvent.setup();
    const automatic: MlsVideoSelection = {
      selection: { mode: 'automatic', file_id: null },
      candidates: [
        { id: 13, name: 'Property walkthrough.mp4', preview_url: '/walkthrough-preview', content_version: 4 },
        { id: 14, name: 'Alternate edit.mp4', preview_url: '/alternate-preview', content_version: 2 },
      ],
      has_mls_video: false,
      show_on_mls: true,
    };
    loadMlsVideo.mockResolvedValue(automatic);
    saveMlsVideo.mockResolvedValue({ ...automatic, selection: { mode: 'file', file_id: 14, content_version: 2 } });
    renderVideoLinks({ video_branded: 'https://vimeo.com/800' });
    await openMlsPicker(user);
    const walkthrough = await screen.findByRole('radio', { name: 'Property walkthrough.mp4' });
    const alternate = screen.getByRole('radio', { name: 'Alternate edit.mp4' });
    expect(walkthrough).not.toBeChecked();
    expect(alternate).not.toBeChecked();
    await user.click(walkthrough);
    await user.click(screen.getByRole('button', { name: 'Preview video' }));
    expect(screen.getByLabelText('Preview Property walkthrough.mp4')).toHaveAttribute('src', '/walkthrough-preview');
    await user.click(screen.getByRole('checkbox', { name: /no agent or brokerage branding/i }));
    await user.click(alternate);
    expect(screen.queryByLabelText('Preview Property walkthrough.mp4')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save choice' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /no agent or brokerage branding/i }));
    await user.click(screen.getByRole('button', { name: 'Save choice' }));
    expect(saveMlsVideo).toHaveBeenCalledWith(528, undefined, { mode: 'file', file_id: 14, content_version: 2, confirmed: true });
  });
});
