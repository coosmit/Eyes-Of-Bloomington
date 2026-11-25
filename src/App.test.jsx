import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import App from './App';

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('offers walking, running, and biking from the homepage', () => {
  window.location.hash = '#/';
  render(<App />);

  expect(screen.getByRole('heading', { name: 'One city. Many perspectives.' })).toBeDefined();
  expect(document.querySelector('.atlas-activity-card:nth-child(1)').textContent).toContain('01');
  expect(document.querySelector('.atlas-activity-card:nth-child(1)')).not.toBeNull();
  expect(document.querySelector('.atlas-activity-card:nth-child(2)')).not.toBeNull();
  expect(document.querySelector('.atlas-activity-card:nth-child(3)')).not.toBeNull();
});

test('opens the community archive from the split-flap', async () => {
  window.location.hash = '#/';
  render(<App />);

  fireEvent.click(document.querySelector('.archive-flap'));
  window.dispatchEvent(new HashChangeEvent('hashchange'));

  expect(await screen.findByRole('heading', { name: 'Community Archive' })).toBeDefined();
  expect(document.querySelectorAll('.community-card').length).toBeGreaterThan(0);
});

test('rotates complete archive messages every eight seconds and pauses on hover', () => {
  vi.useFakeTimers();
  window.location.hash = '#/';
  render(<App />);

  const display = screen.getByRole('button', { name: 'From the archive: NEW JOURNEY / WALKING' });
  fireEvent.mouseEnter(display);
  act(() => vi.advanceTimersByTime(8000));
  expect(display.getAttribute('aria-label')).toBe('From the archive: NEW JOURNEY / WALKING');

  fireEvent.mouseLeave(display);
  act(() => vi.advanceTimersByTime(24000));
  expect(display.getAttribute('aria-label')).toBe('From the archive: PERSPECTIVE OVERLAP / KIRKWOOD');
  expect(document.querySelector('.archive-flap-track').textContent.replaceAll('\u00a0', ' ')).toBe('PERSPECTIVE OVERLAP / KIRKWOOD');
});

test('opens the community archive from the archive link', async () => {
  window.location.hash = '#/';
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: 'Explore Archive' }));
  window.dispatchEvent(new HashChangeEvent('hashchange'));

  expect(await screen.findByRole('heading', { name: 'Community Archive' })).toBeDefined();
});

test('shows recently explored journeys in Your Activity', async () => {
  window.location.hash = '#/';
  render(<App />);

  fireEvent.click(document.querySelector('.atlas-activity-card:nth-child(1)'));
  const walkingTab = await screen.findByRole('link', { name: 'Walking' });
  expect(walkingTab.style.getPropertyValue('--active-activity-color')).toBe('#4E5894');

  fireEvent.click(screen.getAllByRole('link', { name: 'EYES OF BLOOMINGTON' })[0]);
  await screen.findByRole('heading', { name: 'One city. Many perspectives.' });
  fireEvent.click(screen.getByRole('link', { name: /your activity/i }));

  expect(await screen.findByRole('heading', { name: 'Your activity' })).toBeDefined();
  expect(screen.getByText("Tracy's Past")).toBeDefined();
  expect(JSON.parse(window.localStorage.getItem('eyes-of-bloomington:activity-history'))[0].id).toBe('walking');
});

test('opens an activity page and filters its community archive', async () => {
  window.location.hash = '#/';
  render(<App />);

  fireEvent.click(document.querySelector('.atlas-activity-card--cycling'));

  expect(await screen.findByRole('heading', { name: 'My Beautiful Commute' })).toBeDefined();
  const search = screen.getByRole('searchbox', { name: 'Search stories' });
  fireEvent.change(search, { target: { value: 'Wapehani' } });

  expect(screen.getByText('Gravel, golden hour, no destination')).toBeDefined();
  expect(screen.queryByText('Coffee by way of the creek')).toBeNull();
});

test.each([
  ['walking', 'Tracy', 'Walking', '3.84 miles', "Tracy's Past", '1:32:12'],
  ['running', 'Oliver', 'Running', '2.33 miles', "Runner's Circle", '26:49'],
  ['cycling', 'Don', 'Biking', '7.54 miles', 'My Beautiful Commute', '35:18'],
])('introduces %s featured person and links to their page', async (activity, person, activityLabel, distance, route, movingTime) => {
  window.location.hash = `#/${activity}`;
  render(<App />);

  expect(document.querySelector('.featured-facts').textContent).toContain(activityLabel);
  expect(screen.getByText(distance)).toBeDefined();
  expect(document.querySelector('.featured-facts').textContent).toContain(route);
  if (movingTime) expect(screen.getByText(movingTime)).toBeDefined();
  expect(screen.getByRole('img', { name: `Scenic image for ${person}'s ${activityLabel.toLowerCase()} story` })).toBeDefined();
  expect(document.querySelector('.featured-card img')).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /view featured page/i }));

  expect(await screen.findByLabelText(/Journey video:/i)).toBeDefined();
  expect(document.querySelector('.journey-title')).toBeNull();
  expect(screen.getByRole('button', { name: /pause video|play video/i })).toBeDefined();
});

test('pauses the journey on a captured photo moment', () => {
  window.location.hash = '#/walking/story';
  render(<App />);

  const photoItem = document.querySelector('.journey-photo-item');
  fireEvent.click(photoItem);

  expect(photoItem.classList.contains('is-selected')).toBe(true);
  expect(screen.getByRole('button', { name: 'Play journey video' })).toBeDefined();
  expect(screen.getByRole('button', { name: 'Play video' })).toBeDefined();

  fireEvent.play(screen.getByLabelText("Journey video: Tracy's Past"));
  expect(screen.queryByRole('button', { name: 'Play journey video' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Pause video' })).toBeDefined();
});

test('sizes the walking progress bar to the actual video duration', () => {
  window.location.hash = '#/walking/story';
  render(<App />);

  const video = screen.getByLabelText("Journey video: Tracy's Past");
  Object.defineProperty(video, 'duration', { configurable: true, value: 60 });
  fireEvent.loadedMetadata(video);
  Object.defineProperty(video, 'currentTime', { configurable: true, value: 30, writable: true });
  fireEvent.timeUpdate(video);

  expect(document.querySelector('.timeline-progress').style.width).toBe('50%');
  expect(screen.getByText('0:30 / 1:00')).toBeDefined();
});

test('creates one photo-list item for every walker photo', () => {
  window.location.hash = '#/walking/story';
  render(<App />);

  expect(document.querySelectorAll('.journey-photo-item')).toHaveLength(36);
});
