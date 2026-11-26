import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import ActivityJourneyArchive from './ActivityJourneyArchive';

vi.mock('@arcgis/core/WebMap', () => ({
  default: class {
    layers = [{ title: 'Cycling', layers: [
      { id: 'matthew', title: 'Bike / Matthew Beigie / With Friends' },
      { id: 'another', title: 'Cyclist / Other Person / Another Ride' },
    ] }];
    load() { return Promise.resolve(); }
  },
}));
vi.mock('./journeyGeometry', () => ({
  loadJourneyGeometry: () => Promise.resolve({ preview: ['M0 0 L1 1'], distance: 1 }),
}));

test('activity archive searches live journey metadata and opens the matching route', async () => {
  const navigate = vi.fn();
  const { rerender } = render(<ActivityJourneyArchive activity="cycling" query="" navigate={navigate} />);
  await screen.findByText('With Friends');
  rerender(<ActivityJourneyArchive activity="cycling" query="matthew" navigate={navigate} />);
  expect(screen.queryByText('Another Ride')).toBeNull();
  screen.getByRole('button', { name: /With Friends/ }).click();
  expect(navigate).toHaveBeenCalledWith('/community/journey/matthew');
});
