import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { V4Workspace } from '@/components/studio/v4/types';
import { CreateStatus } from './Results';

afterEach(cleanup);

it('blocks checkout and paid retries during the video beta but still lets users cancel', () => {
  const workspace: V4Workspace = {
    id: 'film', name: 'Listing', presetId: 'video-editor', media: [], preparedFrames: [], outputs: [],
    status: 'generating', progress: null, error: null, createdAt: '', updatedAt: '',
    generation: { phase: 'payment', total: 1, submitted: 0, completed: 0 },
    config: {
      prompt: '', ratio: '9:16', duration: 5, transition: 'none', transitionDuration: 0, adjustments: {}, frames: [],
      text: { title: '', subtitle: '', style: 'none', position: 'bottom' },
    },
  };
  const actions = { onCancel: vi.fn(), onPay: vi.fn(), onRetry: vi.fn(), busy: false };
  const { rerender } = render(<CreateStatus workspace={workspace} {...actions} locked />);
  expect(screen.getByRole('button', { name: 'Pay now' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(actions.onCancel).toHaveBeenCalledOnce();
  rerender(<CreateStatus workspace={workspace} {...actions} locked={false} />);
  expect(screen.getByRole('button', { name: 'Pay now' })).toBeEnabled();
  const failed = { ...workspace, status: 'failed' as const, error: 'Render interrupted' };
  rerender(<CreateStatus workspace={failed} {...actions} locked />);
  expect(screen.getByRole('button', { name: 'Retry' })).toBeDisabled();
  rerender(<CreateStatus workspace={failed} {...actions} locked={false} />);
  expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
});
