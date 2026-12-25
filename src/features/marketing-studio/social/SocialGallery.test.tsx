import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useSearchParams } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { SocialFormats, SocialGallery } from './SocialGallery';
import { studio } from './studioApi';
import type { GalleryFormat } from './templateArt';
import type { StudioMediaItem } from '../media';

const picks = vi.hoisted(() => [] as StudioMediaItem[]);
vi.mock('../media', () => ({
  useStudioMedia: () => ({ openMedia: vi.fn(), selection: picks, restoring: false }),
}));
vi.mock('@/services/api', () => ({ apiClient: {} }));
vi.mock('../reels/VerticalGallery', () => ({ VerticalGallery: () => <h1>Video gallery</h1> }));
afterEach(() => {
  cleanup();
  picks.length = 0;
  vi.restoreAllMocks();
  localStorage.clear();
});

function Gallery() {
  const [params] = useSearchParams();
  const format = (params.get('format') || 'post') as GalleryFormat;
  return (
    <>
      <SocialFormats format={format} />
      {format !== 'vertical-videos' && (
        <SocialGallery
          key={format}
          scope="7"
          listing={vi.fn()}
          recent={vi.fn()}
          blank={vi.fn()}
          format={format}
        />
      )}
    </>
  );
}
function setup() {
  render(
    <MemoryRouter initialEntries={['/marketing-studio/social?listing=lane']}>
      <Gallery />
    </MemoryRouter>,
  );
}
it('uses one gallery route, retaining the selected listing on all four format tabs', async () => {
  setup();
  for (const name of ['Carousels', 'Stories', 'Vertical Videos']) {
    const link = screen.getByRole('link', { name });
    expect(link.getAttribute('href')).toContain('listing=lane');
    fireEvent.click(link);
    expect(screen.getByRole('link', { name }).getAttribute('aria-current')).toBe('page');
  }
  expect(await screen.findByText('Video gallery')).toBeTruthy();
});
it('stores favorites for the current user and creates editable landscape drafts', async () => {
  const create = vi
    .spyOn(studio, 'create')
    .mockResolvedValue({ id: 'draft' } as Awaited<ReturnType<typeof studio.create>>);
  setup();
  fireEvent.change(screen.getByLabelText('Post size'), { target: { value: '1' } });
  fireEvent.click(screen.getByLabelText('Save The Willow Lane Edit'));
  expect(localStorage.getItem('marketing-studio:ideas:7')).toContain('p01');
  fireEvent.click(screen.getByText('Saved'));
  expect(document.querySelectorAll('.sg-card')).toHaveLength(1);
  fireEvent.click(screen.getByText('The Willow Lane Edit'));
  fireEvent.click(await screen.findByText('Use this template'));
  const draft = create.mock.calls[0][0];
  expect(draft.document).toMatchObject({ width: 1360, height: 1080, format: 'image' });
  expect(JSON.stringify(draft.document)).toContain('18 Willow Lane');
  expect(draft.assetIds).toEqual([]);
});
it.each([false, true])('uses the shoot alongside private uploads (second shoot %s)', async (different) => {
  const base = { name: 'Photo', thumbnail: '', url: '' };
  picks.push(
    { ...base, id: 'upload' },
    { ...base, id: 'front', listingId: 'lane' },
    { ...base, id: 'back', listingId: different ? 'road' : 'lane' },
  );
  const create = vi.spyOn(studio, 'create').mockResolvedValue({ id: 'draft' } as Awaited<ReturnType<typeof studio.create>>);
  setup();
  fireEvent.click(screen.getByRole('link', { name: 'Carousels' }));
  fireEvent.click(await screen.findByText('Willow Lane, after hours'));
  fireEvent.click(await screen.findByText('Use this template'));
  if (different) {
    expect(await screen.findByText(/one shoot per design/)).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  } else {
    expect(create.mock.calls[0][0]).toMatchObject({ listingId: 'lane', assetIds: ['upload','front','back'] });
  }
});

it.each([true, false])('previews and saves the selected media without demo facts (shoot %s)', async (shoot) => {
  picks.push({
    id: 'front',
    name: 'Front',
    thumbnail: 'blob:thumbnail',
    url: 'blob:private',
    ...(shoot && { listingId: 'shoot-42', address: '8704 Margaret Lane', city: 'Georgetown', state: 'TX' }),
  });
  const create = vi.spyOn(studio, 'create').mockResolvedValue({ id: 'draft' } as Awaited<ReturnType<typeof studio.create>>);
  setup();
  fireEvent.click(screen.getByText('The Willow Lane Edit'));
  const heading = (await screen.findByRole('dialog')).querySelector('h2').textContent;
  fireEvent.click(await screen.findByText('Use this template'));
  const draft = create.mock.calls[0][0];
  expect(draft.title).toBe(heading);
  expect(draft.listingId).toBe(shoot ? 'shoot-42' : null);
  expect(draft.assetIds).toEqual(['front']);
  expect(JSON.stringify(draft)).not.toMatch(/Willow Lane|Bethesda|1,285,000|blob:/i);
  expect(JSON.stringify(draft.document)).toContain(shoot ? '8704 Margaret Lane' : 'A closer look');
});
