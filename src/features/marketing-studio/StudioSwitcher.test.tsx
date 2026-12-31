import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ThemeContext } from '@/hooks/useTheme';
import { MediaContext } from './media/useStudioMedia';
import { DeskHeader } from './DeskHeader';
import { StudioSwitcher } from './StudioSwitcher';

const session = vi.hoisted(() => ({ role: 'client', phone: false, isImpersonating: false }));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ ...session, user: { id: '7', role: session.role, name: 'Casey Agent' }, isAuthenticated: true }),
}));
vi.mock('@/hooks/useStudioAccount', () => ({
  useStudioAccount: () => ({ data: { credits: { availableCents: 4800 }, generationCredits: { sharedRemaining: 20 } } }),
}));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => session.phone }));

afterEach(() => {
  cleanup();
  session.role = 'client';
  session.phone = false;
  session.isImpersonating = false;
});

function setup(path: string, compact = false) {
  const select = vi.fn();
  const change = vi.fn();
  const create = vi.fn();
  const search = vi.fn();
  const shoot = { id: '1', name: 'House', listingId: '17/1', url: '/house.jpg', thumbnail: '/t.jpg', address: '18 Willow Lane' };
  render(
    <ThemeContext.Provider value={{ theme: 'dark', setTheme: change }}>
      <MediaContext.Provider value={{ selection: [shoot], restoring: false, clearMedia: vi.fn(), openMedia: select }}>
        <TooltipProvider><MemoryRouter initialEntries={[path]}>
          <StudioSwitcher compact={compact} />
          {!compact && <DeskHeader title="Social Studio" createLabel="Create" onSearch={search} onCreate={create} />}
        </MemoryRouter></TooltipProvider>
      </MediaContext.Provider>
    </ThemeContext.Provider>,
  );
  return { select, change, create, search };
}

it.each([false, true])('preserves the selected shoot without bypassing galleries, mobile=%s', (phone) => {
  session.phone = phone;
  const actions = setup('/marketing-studio/social');
  const nav = within(screen.getByRole('navigation', { name: 'Marketing Studio' }));
  expect(nav.getByRole('link', { name: 'Social Media Studio' })).toHaveAttribute(
    'href', '/marketing-studio/social?view=home&listing=17%2F1',
  );
  if (!phone) expect(nav.getByRole('link', { name: 'Brand Kit' })).toHaveAttribute(
    'href', '/marketing-studio/print?tab=Brand+kit&listing=17%2F1',
  );
  expect(nav.getByRole('link', { name: 'Listings' })).toHaveAttribute('href', '/marketing-studio/listing');
  expect(screen.queryByRole('link', { name: 'Insights' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /18 Willow Lane/ }));
  expect(actions.select).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Search designs' }));
  fireEvent.click(screen.getByRole('button', { name: 'Create' }));
  expect(actions.search).toHaveBeenCalledOnce();
  expect(actions.create).toHaveBeenCalledOnce();
});

it('marks Brand separately from Print and switches through the global theme provider', () => {
  const { change } = setup('/marketing-studio/print?tab=Brand+kit');
  expect(screen.getByRole('link', { name: 'Brand Kit' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Print Studio' })).not.toHaveAttribute('aria-current');
  fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
  expect(change).toHaveBeenCalledWith('light');
});

it('leaves mobile Listing navigation to the combined Robbie dock', () => {
  session.phone = true;
  setup('/marketing-studio/listing', true);
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
});

it.each(['admin', 'salesRep', 'superadmin', 'editingmanager', 'photographer'])('hides client credit and billing for %s at both widths', role => {
  session.role = role;
  setup('/marketing-studio/listing', true);
  for (const action of ['Expand sidebar', 'Collapse sidebar']) {
    expect(screen.queryByLabelText('Editing credit')).toBeNull();
    expect(screen.queryByRole('link', { name: /credits|plans/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open saved ideas' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: action }));
  }
});

it('keeps the client balance and plan link in the footer and resets width on changing studios', () => {
  setup('/marketing-studio');
  const rail = screen.getByRole('complementary', { name: 'Studio sidebar' });
  const nav = within(rail);
  expect(rail).not.toHaveAttribute('data-compact');
  expect(nav.getByText('$48')).toBeVisible();
  expect(nav.getByText('20 generation credits')).toBeVisible();
  expect(nav.getByRole('link', { name: /editing credit available/ })).toHaveAttribute('href','/marketing-studio/listing?tab=billing');
  fireEvent.click(nav.getByRole('link', { name: 'Social Media Studio' }));
  expect(rail).toHaveAttribute('data-compact');
  expect(nav.getByText('20')).toBeVisible();
  fireEvent.click(nav.getByRole('button', { name: 'Expand sidebar' }));
  expect(rail).not.toHaveAttribute('data-compact');
  fireEvent.click(nav.getByRole('link', { name: 'Listings' }));
  expect(rail).toHaveAttribute('data-compact');
  fireEvent.click(nav.getByRole('link', { name: 'Marketing Studio home' }));
  expect(rail).not.toHaveAttribute('data-compact');
  expect(nav.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href','/dashboard');
  expect(nav.queryByText('Back to dashboard')).toBeNull();
});
