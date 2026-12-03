import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useUnitSelection } from '@/features/shoot-units/useShootUnitScope';
import type { ShootData } from '@/types/shoots';
import { useOpenShootMlsVideoLinks } from './useOpenShootMlsVideoLinks';

const shoot = {
  id: 'mls-video-navigation-fixture',
  units: [
    { id: 41, label: 'Unit 41' },
    { id: 42, label: 'Unit 42' },
  ],
} as ShootData;

function ToursFixture() {
  const [toursActive, setToursActive] = useState(false);
  const [showVideoLinks, setShowVideoLinks] = useState(false);
  const { activeUnitId } = useUnitSelection(shoot);
  const { openVideoLinks, tourPanelRef } = useOpenShootMlsVideoLinks(shoot, toursActive, () => setToursActive(true));

  return <>
    <div id="mls-video-links-42" tabIndex={-1}>Another shoot’s links</div>
    <button onClick={() => openVideoLinks(42)}>Open unit 42 MLS video links</button>
    {toursActive && <div ref={tourPanelRef}>
      <button onClick={() => setShowVideoLinks(true)}>Render Tours</button>
      {showVideoLinks && <div id={`mls-video-links-${activeUnitId}`} tabIndex={-1}>MLS video for unit {activeUnitId}</div>}
    </div>}
  </>;
}

afterEach(cleanup);

it('waits for the requested unit’s row in the active Tours tab and focuses it', async () => {
  render(<ToursFixture />);
  fireEvent.click(screen.getByRole('button', { name: 'Open unit 42 MLS video links' }));
  expect(document.activeElement).not.toBe(screen.getByText('Another shoot’s links'));

  fireEvent.click(screen.getByRole('button', { name: 'Render Tours' }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByText('MLS video for unit 42')));
});
