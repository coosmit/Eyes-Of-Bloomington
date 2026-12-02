import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import ConnectionsPage from './ConnectionsPage';
import { CONNECTIONS_KEY } from './connectionStorage';

const Brand = () => <a href="#/">Brand</a>;

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

test('shows the imported Field Guide image instead of the placeholder', () => {
  render(<ConnectionsPage Brand={Brand} />);
  const image = screen.getByRole('img', { name: 'Eyes of Bloomington Field Guide device' });
  expect(image.getAttribute('src')).toBe('/Photos/Data/Field_Guide_Screen_Composite.png');
  expect(screen.queryByText(/image placeholder/i)).toBeNull();
});

test('simulates pairing, selects archive journeys, syncs and restores the device', () => {
  vi.useFakeTimers();
  const { unmount } = render(<ConnectionsPage Brand={Brand} />);
  fireEvent.click(screen.getByRole('button', { name: /pair field guide/i }));
  expect(screen.getByText(/searching for nearby field guides/i)).toBeDefined();
  act(() => vi.advanceTimersByTime(900));
  expect(screen.getByText(/device discovered/i)).toBeDefined();
  expect(screen.getByRole('button', { name: /connect selected device/i }).disabled).toBe(true);
  fireEvent.click(screen.getByRole('radio', { name: /field guide 001/i }));
  fireEvent.click(screen.getByRole('button', { name: /connect selected device/i }));
  expect(screen.getByText('Field Guide connected (simulated).')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: /manage device/i }));
  fireEvent.click(screen.getByRole('checkbox', { name: /Tracy's Past/i }));
  fireEvent.click(screen.getByRole('checkbox', { name: /My Beautiful Commute/i }));
  fireEvent.click(screen.getByRole('button', { name: /sync journeys/i }));
  expect(screen.getByText('2 journeys · simulated')).toBeDefined();
  expect(screen.getByText("Tracy's Past transferred to Field Guide (simulated).")).toBeDefined();
  expect(screen.getByText('My Beautiful Commute transferred to Field Guide (simulated).')).toBeDefined();
  const saved = JSON.parse(localStorage.getItem(CONNECTIONS_KEY));
  expect(saved.guide.stored).toHaveLength(2);
  expect(saved.log.filter((item) => item.activity).map((item) => item.activity)).toEqual(['walking', 'cycling']);
  unmount();
  render(<ConnectionsPage Brand={Brand} />);
  expect(screen.getByText('2 journeys · simulated')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
  expect(screen.getByRole('button', { name: /pair field guide/i })).toBeDefined();
  expect(JSON.parse(localStorage.getItem(CONNECTIONS_KEY)).guide.connected).toBe(false);
});

test('cancels and confirms authorization, syncs and disconnects a platform', () => {
  const { unmount } = render(<ConnectionsPage Brand={Brand} />);
  const strava = screen.getByRole('heading', { name: 'Strava' }).closest('article');
  fireEvent.click(within(strava).getByRole('button', { name: /connect/i }));
  let dialog = screen.getByRole('dialog', { name: /connect strava/i });
  expect(within(dialog).getByText(/no credentials are requested/i)).toBeDefined();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(within(strava).getByText('NOT CONNECTED')).toBeDefined();
  fireEvent.click(within(strava).getByRole('button', { name: /connect/i }));
  dialog = screen.getByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: /confirm simulated authorization/i }));
  expect(within(strava).getByText('SIMULATED CONNECTED')).toBeDefined();
  expect(within(strava).getByText(/not yet synchronized/i)).toBeDefined();
  fireEvent.click(within(strava).getByRole('button', { name: /sync now/i }));
  expect(screen.getByText('Strava synchronized (simulated; no journeys imported).')).toBeDefined();
  expect(JSON.parse(localStorage.getItem(CONNECTIONS_KEY)).platforms.strava.lastSync).toBeTruthy();
  unmount();
  render(<ConnectionsPage Brand={Brand} />);
  const restored = screen.getByRole('heading', { name: 'Strava' }).closest('article');
  expect(within(restored).getByText('SIMULATED CONNECTED')).toBeDefined();
  fireEvent.click(within(restored).getByRole('button', { name: 'Disconnect' }));
  expect(within(restored).getByText('NOT CONNECTED')).toBeDefined();
});

test('allows canceling discovery and closes authorization with Escape', () => {
  vi.useFakeTimers();
  render(<ConnectionsPage Brand={Brand} />);
  fireEvent.click(screen.getByRole('button', { name: /pair field guide/i }));
  fireEvent.click(screen.getByRole('button', { name: /cancel search/i }));
  act(() => vi.advanceTimersByTime(900));
  expect(screen.queryByText(/device discovered/i)).toBeNull();
  const garmin = screen.getByRole('heading', { name: 'Garmin Connect' }).closest('article');
  const connect = within(garmin).getByRole('button', { name: /connect/i });
  connect.focus();
  fireEvent.click(connect);
  expect(screen.getByRole('dialog')).toBeDefined();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(connect);
});

test('persists preferences without pretending automatic imports are running', () => {
  const { unmount } = render(<ConnectionsPage Brand={Brand} />);
  fireEvent.click(screen.getByRole('switch', { name: /automatically import new journeys/i }));
  fireEvent.click(screen.getByRole('switch', { name: /automatically import photographs/i }));
  expect(screen.getByText(/no automatic transfer or import takes place/i)).toBeDefined();
  expect(localStorage.getItem('eyes-of-bloomington:imported-journeys')).toBeNull();
  unmount();
  render(<ConnectionsPage Brand={Brand} />);
  expect(screen.getByRole('switch', { name: /automatically import new journeys/i }).checked).toBe(true);
  expect(screen.getByRole('switch', { name: /automatically import photographs/i }).checked).toBe(true);
  expect(screen.getByText(/private by default/i)).toBeDefined();
});

test('does not overwrite invalid saved settings', () => {
  localStorage.setItem(CONNECTIONS_KEY, '{broken');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  render(<ConnectionsPage Brand={Brand} />);
  expect(screen.getByRole('alert').textContent).toContain('could not be loaded');
  expect(screen.getByRole('button', { name: /pair field guide/i }).disabled).toBe(true);
  expect(localStorage.getItem(CONNECTIONS_KEY)).toBe('{broken');
});

test('reports storage failure without displaying a successful connection', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable'); });
  render(<ConnectionsPage Brand={Brand} />);
  const garmin = screen.getByRole('heading', { name: 'Garmin Connect' }).closest('article');
  fireEvent.click(within(garmin).getByRole('button', { name: /connect/i }));
  const dialog = screen.getByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: /confirm simulated authorization/i }));
  expect(within(dialog).getByRole('alert').textContent).toContain('could not be saved');
  expect(within(garmin).getByText('NOT CONNECTED')).toBeDefined();
});
