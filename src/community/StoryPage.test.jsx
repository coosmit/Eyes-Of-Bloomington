import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StoryPage from './StoryPage';
import assets from './caseStudyAssets.json';

const mocks = vi.hoisted(() => ({ players: [], mapProps: null }));

vi.mock('@vimeo/player', () => ({
  default: class {
    constructor(element) {
      this.element = element;
      this.events = {};
      this.on = vi.fn((name, callback) => { this.events[name] = callback; });
      this.ready = vi.fn().mockResolvedValue();
      this.getDuration = vi.fn().mockResolvedValue(500);
      this.setCurrentTime = vi.fn(async (seconds) => seconds);
      this.play = vi.fn().mockResolvedValue();
      this.pause = vi.fn().mockResolvedValue();
      this.destroy = vi.fn().mockResolvedValue();
      mocks.players.push(this);
    }
  },
}));
vi.mock('./ArcGISCommunityMap', () => ({
  default: (props) => {
    mocks.mapProps = props;
    return <button onClick={() => props.onMarkerSelect(1)}>Select map marker 1</button>;
  },
}));

const activities = [
  { id: 'walking', color: '#4E5894' },
  { id: 'running', color: '#E76D6F' },
  { id: 'cycling', color: '#F0D95E' },
];

beforeEach(() => {
  mocks.players.length = 0;
  mocks.mapProps = null;
});

describe.each(['walking', 'running', 'cycling'])('%s journey', (id) => {
  it('synchronizes verified photographs, map markers, playback and scrubbing', async () => {
    const journey = assets.journeys[id];
    render(<StoryPage id={id} activity={{ storyTitle: journey.title, storyLocation: journey.title }}
      activities={activities} Brand={() => null} onBack={() => {}} />);
    const photo = journey.photos[0];
    const button = await screen.findByRole('button', { name: new RegExp(photo.filename.replace('.', '\\.')) });
    await waitFor(() => expect(button.disabled).toBe(false));
    const player = mocks.players[0];
    const videoId = new URL(journey.video.url).pathname.slice(1);
    expect(player.element.src).toContain(`player.vimeo.com/video/${videoId}`);
    expect(mocks.mapProps.selectedJourneyId).toBe(journey.route.layerId);
    expect(screen.getAllByRole('button', { pressed: false }).length).toBe(journey.photos.length);

    fireEvent.click(button);
    await waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('true'));
    expect(player.setCurrentTime).toHaveBeenCalledWith(photo.videoTimeSeconds);
    expect(mocks.mapProps.activeMarkerIds).toEqual(photo.markerObjectIds);

    const next = journey.photos.at(-1);
    act(() => player.events.timeupdate({ seconds: next.videoTimeSeconds }));
    expect(screen.getByRole('button', { name: new RegExp(next.filename.replace('.', '\\.')) }).getAttribute('aria-pressed')).toBe('true');
    expect(mocks.mapProps.activeMarkerIds).toEqual(next.markerObjectIds);

    fireEvent.click(screen.getByRole('button', { name: 'Select map marker 1' }));
    await waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('true'));
    expect(player.setCurrentTime).toHaveBeenLastCalledWith(photo.videoTimeSeconds);
    fireEvent.change(screen.getByRole('slider', { name: 'Video progress' }), { target: { value: '0' } });
    await waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('false'));
    expect(mocks.mapProps.activeMarkerIds).toBeUndefined();
  });
});

it('uses video time rather than capture order for playback highlighting', async () => {
  const journey = assets.journeys.walking;
  render(<StoryPage id="walking" activity={{ storyTitle: journey.title, storyLocation: journey.title }}
    activities={activities} Brand={() => null} onBack={() => {}} />);
  await waitFor(() => expect(mocks.players[0]).toBeDefined());
  act(() => mocks.players[0].events.timeupdate({ seconds: 135 }));
  expect(screen.getByRole('button', { name: /IMG_0472.JPG/ }).getAttribute('aria-pressed')).toBe('true');
  expect(mocks.mapProps.activeMarkerIds).toEqual([9]);
  act(() => mocks.players[0].events.timeupdate({ seconds: 141 }));
  expect(screen.getByRole('button', { name: /IMG_0470.JPG/ }).getAttribute('aria-pressed')).toBe('true');
  act(() => mocks.players[0].events.ended({ seconds: 421.803 }));
  expect(screen.getByRole('button', { name: /IMG_0504.JPG/ }).getAttribute('aria-pressed')).toBe('true');
});
