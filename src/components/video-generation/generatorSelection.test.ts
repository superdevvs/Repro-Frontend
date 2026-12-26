import { describe, expect, it } from 'vitest';
import { generatorError, parseImages, parseShoots } from './generatorSelection';

const invalid = [null, 'skip', [], false, {}, { id: null }, { id: false }, { id: [] }, { id: 0 }, { id: 1.2 }];

describe('video generator selection', () => {
  it('merges shoot pages by id, sorts newest first and preserves zero photo counts', () => {
    const shoots = parseShoots([null, { data: null }, [...invalid, { id: 3 }, {
      id: '2', created_at: '2026-01-31', photo_count: 0, files_count: 4, address: {}, thumbnail: [],
    }], { data: [null, {
      id: '3', property_address: 'Main St', workflow_status: 'ready', media_summary: { editedUploaded: '6' },
      preview_images: ['cover.jpg'], createdAt: '2026-02-03',
    }] }]);
    expect(shoots).toMatchObject([
      { id: 3, address: 'Main St', status: 'ready', photo_count: 6, thumbnail: 'cover.jpg' },
      { id: 2, address: 'Shoot #2', status: 'pending', photo_count: 0, thumbnail: null },
    ]);
  });

  it('keeps the first usable image per id across raw and edited pages', () => {
    const images = parseImages([null, { data: [...invalid, { id: 3, filename: 'movie.mp4' }, {
      id: '7', stored_filename: 'HOUSE.HEIC', thumbnail_url: 'small', web_url: 'web',
      original_url: 'original', media_type: 'edited', createdAt: '2026-01-01',
    }] }, [{ id: 7, filename: 'duplicate.jpg' }, { id: 3, mime_type: 'image/png', url: {} }]]);
    expect(images).toMatchObject([
      { id: 7, filename: 'HOUSE.HEIC', thumb_url: 'small', medium_url: 'web', large_url: 'original',
        original_url: 'original', mediaType: 'edited', created_at: '2026-01-01' },
      { id: 3, filename: 'file-3', fileType: 'image/png', url: undefined },
    ]);
  });

  it('surfaces Laravel validation messages including string-valued errors', () => {
    for (const images of [['Select more photos.'], 'Select more photos.']) {
      expect(generatorError({ response: {
        status: 422, data: { message: 'Invalid', errors: { other: null, images } },
      } })).toEqual({ validation: true, message: 'Select more photos.' });
    }
    expect(generatorError({ response: { status: 422, data: null } }, 'Invalid reel').message).toBe('Invalid reel');
  });

  it('keeps denial messages and falls back safely for transport errors', () => {
    expect(generatorError({ response: { status: 403, data: { message: 'Access denied' } } }))
      .toEqual({ validation: false, message: 'Access denied' });
    expect(generatorError(new Error('Offline')).message).toBe('Offline');
    expect(generatorError(null).message).toBe('Please try again.');
  });
});
