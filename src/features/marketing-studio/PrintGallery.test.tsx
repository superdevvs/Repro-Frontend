import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, within, cleanup } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { PrintGallery } from './PrintGallery';
import { blankBrand } from './printModel';

vi.mock('./PrintPreview', () => ({
  PrintPreview: ({ back }: { back: boolean }) => <span>{back ? 'Reverse artwork' : 'Front artwork'}</span>,
}));
vi.mock('./media', () => ({ useStudioMedia: () => ({ selection: [], openMedia: vi.fn() }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function Path() {
  const location = useLocation();
  return <output data-testid="path">{location.pathname + location.search}</output>;
}
function open(tab: string) {
  const start = vi.fn(),
    navigate = vi.fn();
  render(
    <MemoryRouter initialEntries={['/marketing-studio/print?listing=abc']}>
      <PrintGallery
        scope="1"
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
