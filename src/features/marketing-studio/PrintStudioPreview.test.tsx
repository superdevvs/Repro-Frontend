import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { PrintStudioPreview } from './PrintStudio';
import type { Artwork } from './printModel';

const privateAction = vi.hoisted(() => vi.fn());
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { id: 9, role: 'client' }, originalUser: { id: 1, role: 'superadmin' }, isImpersonating: true,
  }),
}));
vi.mock('./media', () => ({
  useStudioMedia: () => ({
    selection: [{ address: 'Private address', url: '/private-photo', listingId: 'previous' }],
    openMedia: privateAction,
  }),
}));
vi.mock('./printStore', () => ({ loadLibrary: privateAction, saveLibrary: privateAction, importImage: privateAction }));
vi.mock('./printExport', () => ({ exportArtwork: privateAction }));
vi.mock('./PrintEditor', () => ({ PrintEditor: privateAction }));
vi.mock('./PrintPreview', () => ({
  PrintPreview: ({ art, back }: { art: Artwork; back?: boolean }) =>
    <img src={back ? art.second : art.hero} alt={back ? 'Back artwork' : 'Front artwork'} />,
}));

function open(query: string) {
  vi.spyOn(Storage.prototype, 'getItem');
  vi.spyOn(Storage.prototype, 'setItem');
  vi.stubGlobal('fetch', privateAction);
  render(
    <MemoryRouter initialEntries={['/marketing-studio/print?' + query]}>
      <PrintStudioPreview />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  expect(privateAction).not.toHaveBeenCalled();
});

it('routes project links to sample designs without opening local data, media, exports or the editor', () => {
  open('tab=Projects&edit=private&listing=previous&template=folio');
  expect(screen.getByText('Sample flyer')).toBeVisible();
  expect(screen.queryByText('Private address')).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Projects' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Save|Choose|Customize|New design|PDF|Projects/ })).toBeNull();
  expect(screen.getByRole('img', { name: 'Front artwork' })).toHaveAttribute('src', expect.stringMatching(/^\/studio-assets\//));
  fireEvent.click(screen.getByRole('button', { name: 'Preview design' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Sample photos');
  fireEvent.click(screen.getByText('Done'));
  fireEvent.click(screen.getByRole('button', { name: 'Postcards' }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'weekend' } });
  fireEvent.click(screen.getByText('The weekend tour'));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.click(dialog.getByLabelText('Next page'));
  expect(dialog.getByAltText('Back artwork')).toBeVisible();
  expect(dialog.queryByText('Use design')).toBeNull();
  expect(Storage.prototype.getItem).not.toHaveBeenCalled();
  expect(Storage.prototype.setItem).not.toHaveBeenCalled();
});

it('plays a motion template in place and keeps the listing out of navigation', () => {
  open('tab=Motion+decks&listing=previous');
  expect(screen.getByRole('link', { name: 'Print Studio' })).toHaveAttribute('href', '/marketing-studio/print');
  fireEvent.click(screen.getByText('The residence in motion'));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.click(dialog.getByLabelText('Play'));
  expect(dialog.getByLabelText('Pause')).toBeVisible();
  expect(dialog.queryByText('Use design')).toBeNull();
});

it('shows a blank, disabled brand profile with no logo upload', () => {
  open('tab=Brand+kit');
  expect(screen.getByLabelText('Agent name')).toBeDisabled();
  expect(screen.getByLabelText('Agent name')).toHaveValue('');
  expect(screen.getByLabelText('Brand color')).toBeDisabled();
  expect(document.querySelector('input[type="file"]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Print Studio' }));
  expect(screen.getByText('Sample flyer')).toBeVisible();
});

it('lets phone users preview brand formats without selecting colors or editing identity', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  open('tab=Brand+kit');
  expect(screen.getByRole('button', { name: /Logo and agent details/ })).toBeDisabled();
  expect(screen.queryByLabelText('Custom brand color')).toBeNull();
  expect(screen.queryByLabelText('All studio projects')).toBeNull();
  fireEvent.click(screen.getByText('Sample brand'));
  fireEvent.click(screen.getByText('Card'));
  fireEvent.click(screen.getByText('Show card front'));
  expect(screen.getByAltText('Front artwork')).toBeVisible();
  fireEvent.click(screen.getByText('Done'));
  expect(screen.getByText('Sample brand')).toBeVisible();
});
