import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { MediaViewerModel } from './MediaViewerActions';
import { MediaViewerCanvas, type FilmstripSelection } from './MediaViewerCanvas';

afterEach(cleanup);

function setup() {
  const files = [
    { id: '1', filename: 'Front.CR3', thumbnail_path: 'private/front.jpg' },
    { id: '2', filename: 'Kitchen.jpg' },
    { id: '3', filename: 'Walkthrough.mp4' },
  ];
  const model = {
    files, currentFile: files[0], currentIndex: 0, imageElement: new Image(), displayFilename: files[0].filename,
    zoom: 1, isImg: true, isVid: false, fitMediaClassName: '', setZoom: vi.fn(), handleZoomIn: vi.fn(),
    onIndexChange: vi.fn(), handleNext: vi.fn(), getImageUrl: vi.fn((file: typeof files[number]) => '/protected/thumb/' + file.id),
    isVideoFile: (file: typeof files[number]) => file.id === '3', isImageFile: (file: typeof files[number]) => file.id !== '3',
  };
  const props = { model: model as unknown as MediaViewerModel, onVideoDurationChange: vi.fn() };
  const selection: FilmstripSelection = {
    active: true, selected: new Set(['2']), toggle: vi.fn(), changeMode: vi.fn(), eligible: file => file.id !== '3',
  };
  return { props, model, selection };
}

it('keeps the current RAW photo, zoom, navigation and explicit selection independent', async () => {
  const { props, model, selection } = setup();
  const user = userEvent.setup();
  render(<MediaViewerCanvas {...props} selection={selection} />);
  const view = screen.getByRole('button', { name: 'View Front.CR3' });
  const check = screen.getByRole('button', { name: 'Select Front.CR3' });
  expect(view).toHaveAttribute('aria-current', 'true');
  expect(check).toHaveAttribute('aria-pressed', 'false');
  expect(check.parentElement).toBe(view.parentElement);
  expect(model.getImageUrl).toHaveBeenCalledWith(model.files[0], 'thumb');
  expect(view.querySelector('img')).toHaveAttribute('src', '/protected/thumb/1');
  expect(screen.getByRole('img', { name: 'Front.CR3' })).toBe(model.imageElement);
  expect(screen.getByText('1 selected')).toBeVisible();
  check.focus();
  await user.keyboard(' ');
  expect(selection.toggle).toHaveBeenCalledExactlyOnceWith('1');
  expect(model.onIndexChange).not.toHaveBeenCalled();
  const kitchen = screen.getByRole('button', { name: 'View Kitchen.jpg' });
  expect(kitchen).not.toHaveAttribute('aria-current');
  expect(screen.getByRole('button', { name: 'Select Kitchen.jpg' })).toHaveAttribute('aria-pressed', 'true');
  await user.click(kitchen);
  expect(model.onIndexChange).toHaveBeenCalledExactlyOnceWith(1);
  expect(model.setZoom).toHaveBeenCalledExactlyOnceWith(1);
  expect(selection.toggle).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('button', { name: '+' }));
  expect(model.handleZoomIn).toHaveBeenCalledOnce();
  await user.click(screen.getByRole('button', { name: 'Next photo' }));
  const stage = model.imageElement.closest('.media-viewer-stage')!;
  fireEvent.touchStart(stage, { touches: [{ clientX: 200, clientY: 25 }] });
  fireEvent.touchEnd(stage, { touches: [], changedTouches: [{ clientX: 65, clientY: 30 }] });
  expect(model.handleNext).toHaveBeenCalledTimes(2);
});

it('keeps video playback and thumbnail navigation available after submission and allows exiting', async () => {
  const { props, model, selection } = setup();
  const user = userEvent.setup();
  const video = { ...props.model, currentFile: props.model.files[2], currentIndex: 2, isImg: false, isVid: true, videoUrl: '/protected/tour.mp4' };
  const opened = render(<MediaViewerCanvas {...props} model={video} selection={{ ...selection, checksLocked: true }} />);
  expect(opened.container.querySelector('video[controls]')).toHaveAttribute('src', '/protected/tour.mp4');
  const rail = within(screen.getByRole('group', { name: 'Choose media' }));
  expect(rail.queryByRole('button', { name: 'Select Walkthrough.mp4' })).toBeNull();
  expect(rail.getByRole('button', { name: 'Select Kitchen.jpg' })).toBeDisabled();
  expect(rail.getByRole('button', { name: 'View Walkthrough.mp4' })).toHaveAttribute('aria-current', 'true');
  await user.click(rail.getByRole('button', { name: 'View Kitchen.jpg' }));
  expect(model.onIndexChange).toHaveBeenCalledExactlyOnceWith(1);
  await user.click(screen.getByRole('button', { name: 'Exit selection' }));
  expect(selection.changeMode).toHaveBeenCalledOnce();
  opened.rerender(<MediaViewerCanvas {...props} selection={{ ...selection, locked: true }} />);
  expect(screen.getByRole('button', { name: 'Exit selection' })).toBeDisabled();
  expect(rail.getByRole('button', { name: 'Select Kitchen.jpg' })).toBeDisabled();
  opened.rerender(<MediaViewerCanvas {...props} selection={{ ...selection, active: false }} />);
  expect(rail.queryByRole('button', { name: 'Select Kitchen.jpg' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Select' })).toBeEnabled();
});

it('shows a still poster or placeholder without requesting filmstrip videos', async () => {
  const { props, model } = setup();
  const original = 'https://media.test/playback/1';
  const poster = 'https://media.test/frame.jpg';
  const files = [
    ...props.model.files.slice(0, 2),
    { ...props.model.files[2], shoot_id: 23, original_url: original },
    { id: '4', filename: 'Posted video.mov', shoot_id: 23, original_url: original, thumb_url: poster },
  ];
  const stage = { ...props.model, files, isVideoFile: (file: typeof files[number]) => file.id === '3' || file.id === '4' };
  const { container } = render(<MediaViewerCanvas {...props} model={stage} />);
  const unposted = screen.getByRole('button', { name: 'View Walkthrough.mp4' });
  expect(unposted.querySelector('img')).toBeNull();
  expect(container.querySelector('video')).toBeNull();
  expect(screen.getByRole('button', { name: 'View Posted video.mov' }).querySelector('img')).toHaveAttribute('src', poster);
  await userEvent.click(unposted);
  expect(model.onIndexChange).toHaveBeenCalledExactlyOnceWith(2);
});
