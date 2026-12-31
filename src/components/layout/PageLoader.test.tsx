import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { DashboardRouteSkeleton } from './DashboardRouteSkeleton';
import { PageLoader } from './PageLoader';

afterEach(cleanup);

it.each(['/dashboard', '/shoot-history', '/portal', '/chat-with-reproai', '/accounts', '/reports'])(
  'uses the dashboard artwork with a single status while opening %s',
  pathname => {
    const { container } = render(<DashboardRouteSkeleton pathname={pathname} />);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(container.querySelectorAll('.page-loading-logo')).toHaveLength(1);
    expect(container.querySelector('image[href="/brand/re/options/15/loop.svg"]')).toHaveClass('motion-reduce:hidden');
    expect(container.querySelector('image[href="/brand/re/options/15/static.svg"]')).toHaveClass('motion-reduce:block');
  },
);

it('announces page waits without covering the rest of the app', () => {
  const { container, rerender } = render(<PageLoader label="Opening designs" />);
  expect(screen.getByRole('status', { name: 'Opening designs' })).toBeVisible();
  expect(screen.getByText('Opening designs')).toHaveClass('sr-only');
  expect(container.querySelector('[data-app-preloader]')).toBeNull();
  rerender(<PageLoader label="Confirming payment..." showLabel />);
  expect(screen.getByText('Confirming payment...')).not.toHaveClass('sr-only');
});
