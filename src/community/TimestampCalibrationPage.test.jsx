import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import inventory from './caseStudyAssets.json';
import { CALIBRATION_STORAGE_KEY, exportCalibration, saveCalibration } from './calibrationData';
import TimestampCalibrationPage from './TimestampCalibrationPage';

const mocks = vi.hoisted(() => ({ players: [], time: 12.5 }));

vi.mock('@vimeo/player', () => ({
  default: class {
    constructor(element, options) {
      this.options = options;
      this.ready = vi.fn().mockResolvedValue();
      this.getDuration = vi.fn().mockResolvedValue(200);
      this.getCurrentTime = vi.fn(() => Promise.resolve(mocks.time));
      this.setCurrentTime = vi.fn().mockResolvedValue();
      this.on = vi.fn();
      this.destroy = vi.fn().mockResolvedValue();
      mocks.players.push(this);
    }
  },
}));
vi.mock('./ArcGISCommunityMap', () => ({
  default: ({ selectedJourneyId }) => <div data-testid="map">{selectedJourneyId}</div>,
}));

beforeEach(() => {
  window.localStorage.clear();
  mocks.players.length = 0;
  mocks.time = 12.5;
});

afterEach(() => vi.restoreAllMocks());

describe('timestamp calibration', () => {
  it('loads the verified timestamps from the inventory', async () => {
    render(<TimestampCalibrationPage />);
    await screen.findByText(/Verified 0:07.76/);
    expect(screen.getByText('All journeys verified: 50 / 50')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Export completed JSON' }).disabled).toBe(false);
    expect(mocks.players[0].options.url).toBe(inventory.journeys.walking.video.url);
  });

  it('saves and revises a timestamp, restores it after refresh, and switches journeys', async () => {
    const { unmount } = render(<TimestampCalibrationPage />);
    await screen.findByText(/Verified 0:07.76/);
    fireEvent.click(screen.getByRole('button', { name: /IMG_0463.JPG/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Seek to verified time' }));
    expect(mocks.players[0].setCurrentTime).toHaveBeenCalledWith(7.755);
    fireEvent.click(screen.getByRole('button', { name: 'Revise with current time' }));
    await screen.findByText('Verified: 0:12.50');
    expect(screen.getByText('All journeys verified: 50 / 50')).toBeDefined();
    expect(JSON.parse(localStorage.getItem(CALIBRATION_STORAGE_KEY)).assignments.walking['IMG_0463.JPG']).toBe(12.5);

    mocks.time = 31.25;
    fireEvent.click(screen.getByRole('button', { name: 'Revise with current time' }));
    await screen.findByText('Verified: 0:31.25');
    unmount();
    render(<TimestampCalibrationPage />);
    await screen.findByText('All journeys verified: 50 / 50');
    fireEvent.click(screen.getByRole('button', { name: /IMG_0463.JPG/ }));
    expect(screen.getByText('Verified: 0:31.25')).toBeDefined();

    fireEvent.change(screen.getByLabelText('Journey'), { target: { value: 'running' } });
    await waitFor(() => expect(mocks.players.at(-1).options.url).toBe(inventory.journeys.running.video.url));
    expect(screen.getByTestId('map').textContent).toBe(inventory.journeys.running.route.layerId);
    expect(screen.getByText('Journey verified: 13 / 13')).toBeDefined();
    expect(screen.getByText('All journeys verified: 50 / 50')).toBeDefined();
  });

  it('does not save a timestamp if the selected photograph changes while reading playback', async () => {
    render(<TimestampCalibrationPage />);
    await screen.findByText(/Verified 0:07.76/);
    let finish;
    mocks.players[0].getCurrentTime.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    fireEvent.click(screen.getByRole('button', { name: /IMG_0463.JPG/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Revise with current time' }));
    fireEvent.click(screen.getByRole('button', { name: /IMG_0464.JPG/ }));
    finish(20);
    expect((await screen.findByRole('alert')).textContent).toContain('Selection changed');
    expect(localStorage.getItem(CALIBRATION_STORAGE_KEY)).toBeNull();
  });

  it('protects corrupt saved data instead of overwriting it', async () => {
    localStorage.setItem(CALIBRATION_STORAGE_KEY, '{bad');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<TimestampCalibrationPage />);
    expect(screen.getByRole('alert').textContent).toContain('Saved data has not been overwritten');
    await waitFor(() => expect(mocks.players).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: /IMG_0463.JPG/ }));
    expect(screen.getByRole('button', { name: 'Assign current time' }).disabled).toBe(true);
    expect(localStorage.getItem(CALIBRATION_STORAGE_KEY)).toBe('{bad');
  });

  it('refuses to reuse saved timestamps after the source video changes', () => {
    saveCalibration(localStorage, inventory, { walking: { 'IMG_0463.JPG': 10 } });
    const data = JSON.parse(localStorage.getItem(CALIBRATION_STORAGE_KEY));
    data.sources.walking.videoUrl = 'https://vimeo.com/1';
    const original = JSON.stringify(data);
    localStorage.setItem(CALIBRATION_STORAGE_KEY, original);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<TimestampCalibrationPage />);
    expect(screen.getByRole('alert').textContent).toContain('different videos or map assets');
    expect(localStorage.getItem(CALIBRATION_STORAGE_KEY)).toBe(original);
  });

  it('reports storage failures without claiming an assignment was saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<TimestampCalibrationPage />);
    await screen.findByText(/Verified 0:07.76/);
    fireEvent.click(screen.getByRole('button', { name: /IMG_0463.JPG/ }));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable'); });
    fireEvent.click(screen.getByRole('button', { name: 'Revise with current time' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Storage unavailable');
    expect(screen.getByText('All journeys verified: 50 / 50')).toBeDefined();
  });

  it('enables download when all photographs are verified', async () => {
    const assignments = Object.fromEntries(Object.entries(inventory.journeys).map(([activity, journey]) => [
      activity, Object.fromEntries(journey.photos.map((photo) => [photo.filename, 10])),
    ]));
    saveCalibration(localStorage, inventory, assignments);
    const createUrl = vi.fn().mockReturnValue('blob:calibration');
    const revokeUrl = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revokeUrl }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<TimestampCalibrationPage />);
    const button = screen.getByRole('button', { name: 'Export completed JSON' });
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(createUrl).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalledOnce();
    await waitFor(() => expect(revokeUrl).toHaveBeenCalledWith('blob:calibration'));
    vi.unstubAllGlobals();
  });

  it('exports only a complete dataset with matching verified photo and marker timestamps', () => {
    const assignments = Object.fromEntries(Object.entries(inventory.journeys).map(([activity, journey]) => [
      activity, Object.fromEntries(journey.photos.map((photo, index) => [photo.filename, index + 0.25])),
    ]));
    expect(() => exportCalibration(inventory, {})).toThrow('Missing verified timestamp');
    const output = exportCalibration(inventory, assignments);
    for (const [activity, journey] of Object.entries(output.journeys)) {
      for (const photo of journey.photos) {
        expect(photo.videoTimeStatus).toBe('verified');
        expect(photo.videoTimeSeconds).toBe(assignments[activity][photo.filename]);
        for (const id of photo.markerObjectIds) {
          const marker = journey.markers.features.find((feature) => feature.attributes.OBJECTID === id);
          expect(marker.videoTimeSeconds).toBe(photo.videoTimeSeconds);
          expect(marker.videoTimeStatus).toBe('verified');
        }
      }
    }
    expect(inventory.journeys.walking.photos[0].videoTimeSeconds).toBe(7.755);
  });
});
