import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { DigitalEnhancements } from './DigitalEnhancements';
import { ordinaryMedia, tourEnhancements } from './publicTourData';

const payload = {
  photos: ['/front.jpg', '/a.jpg', '/b.jpg', '/c.jpg'], videos: ['/lawn.mp4'],
  enhancement_categories: { '/a.jpg': 'virtual-staging', '/b.jpg': 'green-grass', '/c.jpg': 'virtual-staging',
    '/lawn.mp4': 'green-grass', '/hidden.jpg': 'twilight' },
};

it('renders only published groups, preserving order and separating videos and ordinary photos', () => {
  const groups = tourEnhancements(payload, true);
  render(<DigitalEnhancements groups={groups} renditions={{}} />);
  expect(screen.getAllByRole('heading').map(node => node.textContent)).toEqual(['Digital Enhancements', 'Virtual Staging', 'Green Grass']);
  expect(screen.getAllByRole('img').map(img => new URL((img as HTMLImageElement).src).pathname)).toEqual(['/a.jpg', '/c.jpg', '/b.jpg']);
  expect(new URL((screen.getByLabelText('Green Grass video 1') as HTMLVideoElement).src).pathname).toBe('/lawn.mp4');
  expect(ordinaryMedia(payload.photos, groups)).toEqual(['/front.jpg']);
});

it('omits empty, non-branded, locked and restricted content', () => {
  expect(tourEnhancements({}, true)).toEqual([]);
  expect(tourEnhancements(payload, false)).toEqual([]);
  expect(tourEnhancements({ ...payload, locked: true }, true)).toEqual([]);
  expect(tourEnhancements({ ...payload, video_access_restricted: true }, true)[1].videos).toEqual([]);
});
