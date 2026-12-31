import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, within, cleanup } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { PrintGallery } from './PrintGallery';
import { blankBrand } from './printModel';

const api = vi.hoisted(() => ({
  exportArtwork: vi.fn(),
  openMedia: vi.fn(),
}));
vi.mock('./printExport', () => ({ exportArtwork: api.exportArtwork }));
vi.mock('./PrintPreview', () => ({
  PrintPreview: ({ back }: { back: boolean }) => <span>{back ? 'Reverse artwork' : 'Front artwork'}</span>,
}));
vi.mock('./media', () => ({ useStudioMedia: () => ({ selection: [], openMedia: api.openMedia }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.clear();
});
function Path() {
  const location = useLocation();
  return <output data-testid="path">{location.pathname + location.search}</output>;
}
function open(tab: string, scope = "1", path = '/marketing-studio/print?listing=abc') {
  const start = vi.fn(),
    navigate = vi.fn();
  render(
    <MemoryRouter initialEntries={[path]}>
      <PrintGallery
        scope={scope}
        brand={blankBrand}
        projects={[]}
        tab={tab}
        navigate={navigate}
        start={start}
        edit={vi.fn()}
      />
      <Path />
    </MemoryRouter>,
  );
  return { start, navigate };
}
it('keeps all five home formats accessible through Print Studio', () => {
  const { navigate } = open('Overview');
  for (const group of ['Flyers', 'Postcards', 'Slides', 'Motion decks', 'Property books']) {
    fireEvent.click(screen.getByText(group));
    expect(navigate).toHaveBeenLastCalledWith(group);
  }
});
it('searches and previews both sides of a postcard without creating a project', () => {
  const { start } = open('Postcards');
  expect(screen.getAllByRole('article')).toHaveLength(12);
  const query = screen.getByRole('searchbox');
  fireEvent.change(query, { target: { value: 'weekend' } });
  fireEvent.click(screen.getByLabelText('Preview The weekend tour'));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.click(dialog.getByLabelText('Next page'));
  expect(dialog.getByText('Reverse artwork')).toBeInTheDocument();
  expect(start).not.toHaveBeenCalled();
  fireEvent.click(dialog.getByText('Use design'));
  expect(start).toHaveBeenCalledWith('weekend');
});
it('opens the selected motion design with the linked listing', () => {
  open('Motion decks');
  fireEvent.click(screen.getByText('The residence in motion'));
  expect(screen.getByTestId('path')).toHaveTextContent(
    '/marketing-studio/presentation?design=residence&motion=1&listing=abc',
  );
});

it('names phone formats without sample text from the artwork', () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  open('Overview');
  for (const name of ['Slides Presentation', 'Books Property book']) {
    expect(screen.getByRole('button', { name })).toBeVisible();
  }
});

it('saves specific templates across visits, scoped to an individual account', () => {
  const home = open('Overview');
  fireEvent.click(screen.getByRole('button', { name: 'Save The private showing' }));
  expect(home.start).not.toHaveBeenCalled();
  cleanup();
  const { start } = open('Overview');
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  expect(screen.getAllByRole('article')).toHaveLength(1);
  fireEvent.click(screen.getByText('The private showing'));
  expect(start).toHaveBeenCalledWith('folio');
  cleanup();
  open('Overview', '2');
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  expect(screen.getByText('No saved designs here')).toBeVisible();
});

it('respects the saved shortcut and keeps the selected listing when clearing it', () => {
  open('Templates', '1', '/marketing-studio/print?tab=Templates&saved=1&listing=abc');
  expect(screen.getByText('No saved designs here')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(screen.getByTestId('path')).toHaveTextContent('/marketing-studio/print?tab=Templates&listing=abc');
  expect(screen.getByText('All templates')).toBeVisible();
});

it('ignores the saved shortcut in the read-only template gallery', () => {
  render(
    <MemoryRouter initialEntries={['/marketing-studio/print?tab=Templates&saved=1']}>
      <PrintGallery scope="preview" brand={blankBrand} projects={[]} tab="Templates" navigate={vi.fn()} readOnly />
    </MemoryRouter>,
  );
  expect(screen.getByText('All templates')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Saved' })).toBeNull();
});

it('lets people filter the desk and go back to their print details without starting a design', () => {
  const { start, navigate } = open('Overview');
  fireEvent.click(screen.getByRole('button', { name: 'Filter designs' }));
  fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'Postcards' } });
  expect(screen.getAllByRole('article')).toHaveLength(12);
  fireEvent.click(screen.getByRole('button', { name: 'For you' }));
  fireEvent.click(screen.getByRole('button', { name: 'Choose photos' }));
  expect(api.openMedia).toHaveBeenCalledWith({ min: 1, max: 40 });
  fireEvent.click(screen.getByRole('button', { name: /Brand kit/ }));
  expect(navigate).toHaveBeenCalledWith('Brand kit');
  expect(start).not.toHaveBeenCalled();
});

it('previews the flyer PDF on request and releases its local URL when dismissed', async () => {
  const revokeObjectURL = vi.fn();
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:print-proof', revokeObjectURL });
  api.exportArtwork.mockResolvedValueOnce(new File(['proof'], 'Proof.pdf'));
  const { start } = open('Overview');
  expect(api.exportArtwork).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Preview PDF' }));
  expect(await screen.findByRole('link', { name: 'Download PDF' })).toHaveAttribute('href', 'blob:print-proof');
  expect(api.exportArtwork).toHaveBeenCalledWith('1', expect.objectContaining({ format: 'folio' }),
    'Sample flyer', 'pdf', false);
  expect(start).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:print-proof');
});

it('starts real print templates and opens books with the linked property', () => {
  const { start } = open('Overview');
  fireEvent.click(screen.getByRole('button', { name: 'Customize flyer' }));
  expect(start).toHaveBeenLastCalledWith('folio');
  fireEvent.click(screen.getByRole('button', { name: 'Customize postcard' }));
  expect(start).toHaveBeenLastCalledWith('opening');
  fireEvent.click(screen.getByRole('button', { name: 'Customize book' }));
  expect(screen.getByTestId('path')).toHaveTextContent('/marketing-studio/book?design=rooms&listing=abc');
});
