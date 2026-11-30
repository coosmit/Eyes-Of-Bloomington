import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import ImportJourneyPage from './ImportJourneyPage';

vi.mock('./ImportMap', () => ({ default: ({ paths, color, onLocation }) => <div data-testid="import-map" data-paths={JSON.stringify(paths)} data-color={color}>{onLocation && <button onClick={() => onLocation([-86.05, 39.05])}>Select map location</button>}</div> }));

test('validates uploads and previews the uploaded route with the selected movement color', async () => {
  render(<ImportJourneyPage Brand={() => <span>Brand</span>} />);
  const input = screen.getByLabelText('Browse Files');
  fireEvent.change(input, { target: { files: [{ name: 'wrong.txt' }] } });
  expect((await screen.findByRole('alert')).textContent).toContain('Choose a GPX file');
  fireEvent.change(input, { target: { files: [{ name: 'walk.gpx', text: async () => '<gpx><rte><rtept lat="39" lon="-86"/><rtept lat="39.1" lon="-86.1"/></rte></gpx>' }] } });
  expect(await screen.findByRole('heading', { name: 'A route worth remembering.' })).toBeDefined();
  const map = await screen.findByTestId('import-map');
  expect(JSON.parse(map.dataset.paths)).toEqual([[[-86, 39], [-86.1, 39.1]]]);
  fireEvent.click(screen.getByLabelText('running'));
  await waitFor(() => expect(map.dataset.color).toBe('#E76D6F'));
});

test('places a memory, previews a trimmed contribution, and requires confirmation', async () => {
  const onSave = vi.fn().mockResolvedValue();
  const navigate = vi.fn();
  render(<ImportJourneyPage Brand={() => <span>Brand</span>} onSave={onSave} navigate={navigate} />);
  fireEvent.change(screen.getByLabelText('Browse Files'), { target: { files: [{ name: 'route.gpx', text: async () => '<gpx><rte><rtept lat="39" lon="-86"/><rtept lat="39.1" lon="-86.1"/><rtept lat="39.2" lon="-86.2"/></rte></gpx>' }] } });
  fireEvent.click(await screen.findByRole('button', { name: /continue to personalize/i }));
  fireEvent.click(screen.getByRole('button', { name: /add a memory on the map/i }));
  fireEvent.click(await screen.findByRole('button', { name: 'Select map location' }));
  fireEvent.change(screen.getByLabelText(/observation/i), { target: { value: 'A familiar corner' } });
  fireEvent.click(screen.getByRole('button', { name: /continue to save/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Contribute to the Atlas' }));
  fireEvent.change(screen.getByLabelText('Points to hide at start'), { target: { value: '1' } });
  expect(screen.getByText(/photographs and memories are excluded/i)).toBeDefined();
  expect(screen.getByRole('button', { name: 'Confirm local contribution' }).disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: /I reviewed this preview/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm local contribution' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  const saved = onSave.mock.calls[0][0];
  expect(saved.markers[0].observation).toBe('A familiar corner');
  expect(saved.markers[0].location[0]).toBeCloseTo(-86.05);
  expect(saved.shared.markers).toEqual([]);
  expect(saved.shared.paths).toEqual([[[-86.1, 39.1], [-86.2, 39.2]]]);
  expect(navigate).toHaveBeenCalledWith('/your-activity');
});

test('keeps the editor open and reports a private save failure', async () => {
  const onSave = vi.fn().mockRejectedValue(new Error('Storage unavailable'));
  const navigate = vi.fn();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const existing = { id: 'one', name: 'Walk', date: '', description: '', activity: 'walking', paths: [[[-86, 39], [-86.1, 39.1]]], markers: [], shared: null };
  render(<ImportJourneyPage Brand={() => <span>Brand</span>} existing={existing} onSave={onSave} navigate={navigate} />);
  fireEvent.click(screen.getByRole('button', { name: /continue to personalize/i }));
  fireEvent.click(screen.getByRole('button', { name: /continue to save/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Save to My Activity' }));
  expect((await screen.findByRole('alert')).textContent).toContain('could not be saved');
  expect(onSave.mock.calls[0][0].shared).toBeNull();
  expect(navigate).not.toHaveBeenCalled();
  log.mockRestore();
});
