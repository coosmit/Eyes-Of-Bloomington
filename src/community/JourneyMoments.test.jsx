import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import JourneyMoments from './JourneyMoments';

vi.mock('./photoMetadata', () => ({ photoLocation: async () => [-86.5, 39.1] }));

afterEach(() => vi.unstubAllGlobals());

test('previews and automatically places a geotagged photo, then allows repositioning', async () => {
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:photo', revokeObjectURL: vi.fn() });
  const place = vi.fn();
  function Example() {
    const [markers, setMarkers] = useState([]);
    return <JourneyMoments markers={markers} onChange={setMarkers} placing={null} onPlace={place} />;
  }
  render(<Example />);
  fireEvent.change(screen.getByLabelText('＋ Add photographs'), { target: { files: [{ name: 'street.jpg', type: 'image/jpeg' }] } });
  expect(await screen.findByRole('img', { name: 'street.jpg' })).toBeDefined();
  expect(screen.getByText('Location placed')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Reposition on map' }));
  expect(place).toHaveBeenCalledOnce();
  fireEvent.change(screen.getByLabelText(/observation/i), { target: { value: 'A familiar corner' } });
  expect(screen.getByDisplayValue('A familiar corner')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
  await waitFor(() => expect(screen.queryByRole('img', { name: 'street.jpg' })).toBeNull());
});
