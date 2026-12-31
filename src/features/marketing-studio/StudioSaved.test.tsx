import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { StudioSaved } from './StudioSaved';

const session = vi.hoisted(() => ({ preview: false }));
vi.mock('./StudioPreview', () => ({ useStudioPreview: () => session.preview }));

afterEach(() => { cleanup(); session.preview = false; });

it('opens saved designs in each studio without launching a photo picker', () => {
  render(<MemoryRouter><StudioSaved listingId="17/1" /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Open saved ideas' }));
  const panel = within(screen.getByRole('dialog', { name: 'Saved' }));
  expect(panel.getByRole('link', { name: /Social Studio/ })).toHaveAttribute(
    'href', '/marketing-studio/social?view=home&tab=studio&saved=1&listing=17%2F1',
  );
  expect(panel.getByRole('link', { name: /Print Studio/ })).toHaveAttribute(
    'href', '/marketing-studio/print?tab=Templates&saved=1&listing=17%2F1',
  );
  const listing = panel.getByRole('link', { name: /Listing Studio/ });
  expect(listing).toHaveAttribute('href', '/marketing-studio/listing?saved=1');
  fireEvent.click(listing);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('never offers local bookmarks in client preview', () => {
  session.preview = true;
  render(<MemoryRouter><StudioSaved /></MemoryRouter>);
  expect(screen.queryByRole('button')).toBeNull();
});
