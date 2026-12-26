import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { V4WorkspaceProps } from '@/components/studio/v4/types';
import { VideoWorkspace } from './VideoWorkspace';

const auth = vi.hoisted(() => ({ role: 'editing_manager' }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => auth }));

const makeProps = (): V4WorkspaceProps => ({
  workspace: { id: 'draft', version: 4, name: 'Georgetown', presetId: 'walkthrough',
    media: ['a', 'b'].map(id => ({ id, name: `Photo ${id}`, kind: 'image', url: `https://media.test/${id}.jpg`, thumbnailUrl: `https://media.test/${id}.jpg` })),
    config: { prompt: 'Keep the architecture', ratio: '9:16', duration: 10, transition: 'none', transitionDuration: .5,
      text: { title: '', subtitle: '', style: 'none', position: 'bottom' }, adjustments: {},
      frames: ['a', 'b'].map(mediaId => ({ mediaId, method: 'extend', duration: 5 })) },
    status: 'failed', progress: 45, error: 'The provider could not finish preparation.', outputs: [],
    preparedFrames: [{ mediaId: 'a', method: 'extend', ratio: '9:16', url: 'https://media.test/a-ready.jpg', status: 'completed', version: 1 }], createdAt: '', updatedAt: '' },
  preset: { id: 'walkthrough', name: 'Walkthrough', description: '', kind: 'video', tag: '', icon: '', color: '', workflow: 'reel-generator' }, busy: false, error: null,
  onBack: vi.fn(), onChangeMedia: vi.fn(), onSave: vi.fn().mockResolvedValue(undefined), onGenerate: vi.fn().mockResolvedValue(undefined),
  onPrepare: vi.fn().mockResolvedValue(undefined), onRefine: vi.fn(), onCancel: vi.fn(), onRefresh: vi.fn(), onDetect: vi.fn(),
});
beforeEach(() => {
  auth.role = 'editing_manager';
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-27T12:00:00Z'));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('story selection', () => {
  function openStory(count = 25, maxFrames?: number) {
    const props = makeProps();
    const media = Array.from({ length: count }, (_, index) => ({
      ...props.workspace.media[0], id: String(index), name: `Room ${index}`,
    }));
    const frames = media.slice(0, 6).map(item => ({ mediaId: item.id, method: 'crop' as const, duration: 5 }));
    props.workspace = { ...props.workspace, status: 'draft', error: null, preparedFrames: [], media,
      capabilities: maxFrames ? { video: { maxFrames } } : undefined,
      config: { ...props.workspace.config, frames, duration: 30 } };
    const { container } = render(<VideoWorkspace {...props} />);
    const actions = within(container.querySelector('.v4-editor-desktop-actions') as HTMLElement);
    const choices = () => [...container.querySelectorAll<HTMLButtonElement>('.v4-scene-choice')];
    return { props, choices, actions };
  }

  it('selects the full shoot in a saved six-scene draft while retaining crop choices', async () => {
    const { props, choices, actions } = openStory(52);
    fireEvent.click(actions.getByRole('button', { name: 'Choose 6 scenes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select all scenes' }));
    expect(choices().filter(item => item.getAttribute('aria-pressed') === 'true')).toHaveLength(52);
    fireEvent.click(actions.getByRole('button', { name: 'Use 52 scenes' }));
    const prepare = await actions.findByRole('button', { name: 'Prepare 52 frames' });
    expect(props.onSave).toHaveBeenCalledOnce();
    const saved = vi.mocked(props.onSave).mock.calls[0][0];
    expect(saved.frames.map(frame => frame.mediaId)).toEqual(props.workspace.media.map(item => item.id));
    expect(saved.frames.slice(0, 6)).toEqual(props.workspace.config.frames);
    expect(saved.duration).toBe(260);
    expect(props.onPrepare).not.toHaveBeenCalled();
    fireEvent.click(prepare);
    await waitFor(() => expect(props.onPrepare).toHaveBeenCalledExactlyOnceWith(saved));
    expect(props.onGenerate).not.toHaveBeenCalled();
  });

  it('keeps five seconds per scene, supports swapping at a server limit of 24 and blocks an empty story', () => {
    const { props, choices, actions } = openStory(25, 24);
    fireEvent.click(actions.getByRole('button', { name: 'Choose 6 scenes' }));
    for (let i = 6; i < 24; i++) {
      fireEvent.click(choices()[i]);
      expect(actions.getByRole('button', { name: `Use ${i + 1} scenes` })).toBeEnabled();
      expect(screen.getByText(`${(i + 1) * 5} seconds`)).toBeVisible();
    }
    expect(choices()[24]).toBeDisabled();
    fireEvent.click(choices()[1]);
    expect(choices()[24]).toBeEnabled();
    fireEvent.click(choices()[24]);
    expect(choices()[24]).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Add media' }));
    expect(props.onChangeMedia).toHaveBeenCalledOnce();
    for (const choice of choices().filter(item => item.getAttribute('aria-pressed') === 'true')) fireEvent.click(choice);
    expect(actions.getByRole('button', { name: 'Use 0 scenes' })).toBeDisabled();
    expect(props.onPrepare).not.toHaveBeenCalled();
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('honors the workspace limit when an older server still advertises twelve', () => {
    const props = makeProps();
    const media = Array.from({ length: 13 }, (_, i) => ({ ...props.workspace.media[0], id: String(i) }));
    props.workspace = { ...props.workspace, status: 'draft', preparedFrames: [], media, error: null,
      capabilities: { video: { maxFrames: 12 } }, config: { ...props.workspace.config, frames: [], duration: 5 } };
    const { container } = render(<VideoWorkspace {...props} />);
    fireEvent.click(screen.getByRole('button', { name: '60s' }));
    fireEvent.click(within(container.querySelector('.v4-editor-desktop-actions') as HTMLElement).getByRole('button', { name: 'Choose 12 scenes' }));
    expect(container.querySelectorAll('.v4-scene-choice')[12]).toBeDisabled();
    expect(screen.getByText(/This reel fits 12 photos/)).toBeVisible();
  });

  it('persists an eight-scene sequence after using a length shortcut and refining the selection', async () => {
    const { props, choices, actions } = openStory();
    fireEvent.click(screen.getByRole('button', { name: '45s' }));
    fireEvent.click(actions.getByRole('button', { name: 'Choose 9 scenes' }));
    fireEvent.click(choices()[2]);
    fireEvent.click(actions.getByRole('button', { name: 'Use 8 scenes' }));
    await waitFor(() => expect(actions.getByRole('button', { name: 'Prepare 8 frames' })).toBeEnabled());
    expect(props.onSave).toHaveBeenCalledWith(expect.objectContaining({ duration: 40 }));
    const saved = vi.mocked(props.onSave).mock.calls[0][0];
    expect(saved.frames.map(frame => frame.mediaId)).toEqual(['0', '1', '3', '4', '5', '6', '7', '8']);
    expect(props.onPrepare).not.toHaveBeenCalled();
    expect(props.onGenerate).not.toHaveBeenCalled();
  });
});

describe('video beta', () => {
  it('allows a client to edit a draft and blocks preparation, retries and frame revisions', async () => {
    auth.role = 'client';
    const props = makeProps();
    const { container } = render(<VideoWorkspace {...props} />);
    const actions = within(container.querySelector('.v4-editor-desktop-actions') as HTMLElement);
    expect(screen.getByText('Beta')).toBeVisible();
    expect(screen.getByRole('timer')).toBeVisible();
    expect(actions.getByRole('button', { name: 'Retry frame preparation' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Refine this frame' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Change scenes' }));
    fireEvent.click(actions.getByRole('button', { name: 'Use 2 scenes' }));
    expect(await actions.findByRole('button', { name: 'Prepare 2 frames' })).toBeDisabled();
    expect(props.onPrepare).not.toHaveBeenCalled();
    expect(props.onRefine).not.toHaveBeenCalled();
  });

  it('keeps completed versions available for admins while blocking new renders', () => {
    auth.role = 'admin';
    const props = makeProps();
    props.workspace.status = 'completed';
    props.workspace.error = null;
    props.workspace.outputs = [{ id: 'film', mediaId: 'reel', kind: 'video', status: 'completed', version: 1, url: 'https://media.test/film.mp4' }];
    props.workspace.preparedFrames.push({ ...props.workspace.preparedFrames[0], mediaId: 'b' });
    props.workspace.config.reviewedFrameIds = ['a:1:extend:9:16', 'b:1:extend:9:16'];
    const { container, rerender } = render(<VideoWorkspace {...props} />);
    const actions = within(container.querySelector('.v4-editor-desktop-actions') as HTMLElement);
    expect(actions.getByRole('button', { name: 'Download reel' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Edit styling' }));
    expect(actions.getByRole('button', { name: /Generate .* reel/ })).toBeDisabled();
    expect(props.onGenerate).not.toHaveBeenCalled();
    auth.role = 'superadmin';
    rerender(<VideoWorkspace {...props} />);
    expect(actions.getByRole('button', { name: /Generate .* reel/ })).toBeEnabled();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });
});

describe('video job recovery and live progress', () => {
  it('overlays progress on the video preview and removes the animation when the job completes', () => {
    const props = makeProps();
    props.workspace = { ...props.workspace, status: 'generating', error: null, progress: 45, outputs: [{ id: 'video-1', mediaId: 'reel', kind: 'video', status: 'completed', version: 1, url: 'https://media.test/reel.mp4' }] };
    const { container, rerender } = render(<VideoWorkspace {...props} />);
    const progress = screen.getByRole('progressbar', { name: 'Generating video' });
    const preview = container.querySelector('.v4-video-generation-preview');
    expect(preview).toContainElement(progress);
    expect(preview?.querySelector('video')).toHaveAttribute('src', 'https://media.test/reel.mp4');
    expect(progress).toHaveAttribute('aria-valuenow', '45');
    expect(container.querySelector('.v4-generating-indicator')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh progress' }));
    expect(props.onRefresh).toHaveBeenCalledOnce();
    rerender(<VideoWorkspace {...props} workspace={{ ...props.workspace, status: 'completed', progress: 100 }} />);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows preparation progress on the source frame without inventing a percentage', () => {
    const props = makeProps();
    props.workspace = { ...props.workspace, status: 'preparing', error: null, progress: null };
    const { container } = render(<VideoWorkspace {...props} />);
    const progress = screen.getByRole('progressbar', { name: 'Preparing frames' });
    expect(container.querySelector('.v4-video-generation-preview')).toContainElement(progress);
    expect(container.querySelector('.v4-video-generation-preview img')).toHaveAttribute('src', props.workspace.media[0].url);
    expect(progress).not.toHaveAttribute('aria-valuenow');
    expect(screen.queryByText('0%')).not.toBeInTheDocument();
  });
  it('offers one explicit retry for failed preparation and keeps the original scope and completed frames', async () => {
    const props = makeProps();
    const { container } = render(<VideoWorkspace {...props} />);
    const actions = within(container.querySelector('.v4-editor-desktop-actions') as HTMLElement);
    expect(screen.getByText('Frame preparation stopped')).toBeVisible();
    expect(screen.getByText(/1 of 2 frames are ready/)).toBeVisible();
    expect(props.onPrepare).not.toHaveBeenCalled();
    expect(props.onGenerate).not.toHaveBeenCalled();
    fireEvent.click(actions.getByRole('button', { name: 'Retry frame preparation' }));
    await waitFor(() => expect(props.onPrepare).toHaveBeenCalledExactlyOnceWith(props.workspace.config));
    expect(props.workspace.preparedFrames).toHaveLength(1);
    expect(props.onGenerate).not.toHaveBeenCalled();
  });

  it('keeps queued and in-progress clips in processing without offering retry or starting another paid job', () => {
    const props = makeProps();
    props.workspace = { ...props.workspace, status: 'generating', error: null, progress: 10,
      generation: { phase: 'generating', total: 12, submitted: 12, completed: 0 } };
    render(<VideoWorkspace {...props} />);
    expect(screen.getByText(/0 of 12 clips ready · 12 submitted/)).toBeVisible();
    expect(screen.queryByText('Frame preparation stopped')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Retry/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(props.onPrepare).not.toHaveBeenCalled();
    expect(props.onGenerate).not.toHaveBeenCalled();
  });

  it('does not resume or offer failed-preparation retry for a cancelled job', () => {
    const props = makeProps();
    props.workspace = { ...props.workspace, status: 'cancelled', error: null };
    render(<VideoWorkspace {...props} />);
    expect(screen.queryByRole('button', { name: 'Retry frame preparation' })).not.toBeInTheDocument();
    expect(props.onPrepare).not.toHaveBeenCalled();
    expect(props.onGenerate).not.toHaveBeenCalled();
  });

  it('distinguishes final rendering from clips waiting in the provider queue', () => {
    const props = makeProps();
    props.workspace = { ...props.workspace, status: 'generating', error: null,
      generation: { phase: 'rendering', total: 12, submitted: 12, completed: 12 } };
    render(<VideoWorkspace {...props} />);
    expect(screen.getByRole('progressbar', { name: 'Rendering video' })).toBeVisible();
    expect(screen.getByText('12 of 12 clips ready')).toBeVisible();
    expect(screen.queryByText(/Queued clips will start/)).not.toBeInTheDocument();
  });
});
