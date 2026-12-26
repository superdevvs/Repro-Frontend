import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { useVideoBeta, VideoBetaNotice, VideoBetaPill } from './VideoBeta';

const VIDEO_LAUNCH = Date.parse('2027-01-01T05:00:00Z');

const session = vi.hoisted(() => ({ user: { role: 'client' }, role: 'superadmin', isImpersonating: false }));
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => session }));

function Example() {
  const { locked } = useVideoBeta();
  return <><VideoBetaPill /><VideoBetaNotice /><button disabled={locked}>Generate</button></>;
}
describe('Video generation beta', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(VIDEO_LAUNCH - 2000);
    session.isImpersonating = false;
    session.user.role = 'client';
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it.each(['client', 'editor', 'salesRep', 'admin', 'photographer', 'unknown'])('keeps %s in preview', role => {
    session.user.role = role;
    render(<Example />);
    expect(screen.getByRole('button')).toBeDisabled();
    expect(screen.getByRole('timer')).toHaveTextContent('0d 00:00:02');
    expect(screen.getByText('Beta')).toBeVisible();
  });
  it.each(['superadmin','editing_manager'])('allows %s to test', role => {
    session.user.role = role;
    render(<Example />);
    expect(screen.getByRole('button')).toBeEnabled();
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.getByText('Beta')).toBeVisible();
  });
  it('does not apply test access in an impersonated session', () => {
    session.isImpersonating = true;
    session.user.role = 'superadmin';
    render(<Example />);
    expect(screen.getByRole('button')).toBeDisabled();
  });
  it('unlocks at midnight Eastern and retires the pill without a reload', () => {
    render(<Example />);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole('timer')).toHaveTextContent('0d 00:00:01');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.queryByText('Beta')).toBeNull();
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.getByRole('button')).toBeEnabled();
  });
});
