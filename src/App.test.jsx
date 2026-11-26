import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import App from './App';

vi.mock('./community/TimestampCalibrationPage', () => ({
  default: () => <h1>Internal calibration test</h1>,
}));
vi.mock('./community/StoryPage', () => ({
  default: ({ activity }) => <><iframe title={`Journey video: ${activity.storyTitle}`} /><button>Play video</button></>,
}));

vi.mock('@arcgis/core/WebMap', () => ({
  default: class MockWebMap {
    constructor() {
      this.layers = [
        { title: 'Walking', layers: [
          { id: '1a20b19f26a-layer-66', title: "Tracy's Past" },
          { id: 'walk-bailey', title: 'Walking / Bailey Scott / First Walk of the Year' },
          { id: 'walk-jordan', title: 'Walking / Jordan Lee / A Walk Downtown' },
          { id: 'walk-sam', title: 'Walking / Sam Rivera / Along the Creek' },
        ] },
        { title: 'Running', layers: [
          { id: '1a20b1b7ca9-layer-68', title: "Runner's Circle" },
          { id: 'run-avery', title: 'Running / Avery / Morning Miles' },
          { id: 'run-casey', title: 'Running / Casey / Around Campus' },
          { id: 'run-riley', title: 'Running / Riley / The Long Loop' },
        ] },
        { title: 'Cycling', layers: [
          { id: '1a20b1d1511-layer-70', title: 'My Beautiful Commute' },
          { id: 'cycle-morgan', title: 'Cycling / Morgan / The Scenic Route' },
          { id: 'cycle-jamie', title: 'Cycling / Jamie / Along the B-Line' },
          { id: 'cycle-taylor', title: 'Cycling / Taylor / An Evening Ride' },
        ] },
      ];
    }

    async load() {}
  },
}));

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

test('opens the unlinked calibration route in development', async () => {
  window.location.hash = '#/internal/timestamp-calibration';
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Internal calibration test' })).toBeDefined();
});

test('opens the community archive from the split-flap', async () => {
  window.location.hash = '#/';
  render(<App />);

  fireEvent.click(document.querySelector('.archive-flap-row'));
  window.dispatchEvent(new HashChangeEvent('hashchange'));

  expect(await screen.findByRole('heading', { name: 'Community Archive' })).toBeDefined();
  expect(screen.getByRole('heading', { name: 'Individual Journeys' })).toBeDefined();
});

test('shows one archive journey per activity and staggers mechanical updates', async () => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0);
  window.location.hash = '#/';
  render(<App />);

  await act(async () => { await Promise.resolve(); });
  const rows = [...document.querySelectorAll('.archive-flap-row')];
  expect(rows).toHaveLength(3);
  expect(rows.map((row) => row.querySelector('.archive-flap-activity').textContent)).toEqual([
    'Walking', 'Running', 'Cycling',
  ]);
  expect(rows[0].getAttribute('aria-label')).toContain("Tracy, Tracy's Past");
  expect(rows[1].getAttribute('aria-label')).toContain("Oliver, Runner's Circle");
  expect(rows[2].getAttribute('aria-label')).toContain('Don, My Beautiful Commute');
  expect([...document.querySelectorAll('.archive-flap-headings span')].map((heading) => heading.textContent)).toEqual([
    'ACTIVITY', 'CONTRIBUTOR', 'JOURNEY',
  ]);
  expect([...document.querySelectorAll('.archive-flap-row:first-of-type .archive-flap-track-window--contributor .archive-flap-glyph')]
    .map((glyph) => glyph.textContent).join('').trimEnd()).toBe('TRACY');
  expect([...document.querySelectorAll('.archive-flap-row:first-of-type .archive-flap-track-window--journey .archive-flap-glyph')]
    .map((glyph) => glyph.textContent).join('').trimEnd()).toBe("TRACY'S PAST");
  expect(rows.every((row) => row.querySelectorAll('.archive-flap-track--contributor .archive-flap-tile').length === 14)).toBe(true);
  expect(rows.every((row) => row.querySelectorAll('.archive-flap-track--journey .archive-flap-tile').length === 22)).toBe(true);
  expect(rows[0].querySelectorAll('.archive-flap-track--contributor .archive-flap-tile')[13].textContent).toBe(' ');
  expect(document.querySelector('.archive-flap-board').getAttribute('aria-label')).toBe('Rotating archive journeys');
  expect(document.querySelector('.atlas-archive-intro').textContent).toContain('LIVE ARCHIVE');
  expect(document.querySelector('.atlas-archive-intro').textContent).toContain('Rotating journeys');
  expect(document.querySelector('.atlas-archive-intro').textContent).not.toContain('prototype');

  act(() => vi.advanceTimersByTime(9000));
  expect(rows[0].getAttribute('aria-label')).toContain('Bailey Scott, First Walk of the Year');
  expect(rows[0].querySelectorAll('.archive-flap-track--contributor .archive-flap-tile')).toHaveLength(14);
  expect(rows[0].querySelectorAll('.archive-flap-track--journey .archive-flap-tile')).toHaveLength(22);
  expect([...rows[0].querySelectorAll('.archive-flap-track--contributor .archive-flap-glyph')]
    .map((glyph) => glyph.textContent).join('').trimEnd()).toBe('BAILEY SCOTT');
  expect([...rows[0].querySelectorAll('.archive-flap-track--journey .archive-flap-glyph')]
    .map((glyph) => glyph.textContent).join('').trimEnd()).toBe('FIRST WALK OF THE YEAR');
  expect(rows[1].getAttribute('aria-label')).toContain("Oliver, Runner's Circle");
  expect(rows[2].getAttribute('aria-label')).toContain('Don, My Beautiful Commute');

  act(() => vi.advanceTimersByTime(1800));
  expect(rows[1].getAttribute('aria-label')).toContain('Avery, Morning Miles');
  expect(rows[2].getAttribute('aria-label')).toContain('Don, My Beautiful Commute');

  act(() => vi.advanceTimersByTime(1800));
  expect(rows[2].getAttribute('aria-label')).toContain('Morgan, The Scenic Route');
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

test('opens an activity page with an archive search', async () => {
  window.location.hash = '#/';
  render(<App />);

  fireEvent.click(document.querySelector('.atlas-activity-card--cycling'));

  expect(await screen.findByRole('heading', { name: 'My Beautiful Commute' })).toBeDefined();
  const search = screen.getByRole('searchbox', { name: 'Search stories' });
  fireEvent.change(search, { target: { value: 'Matthew' } });
  expect(search.value).toBe('Matthew');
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

  expect(await screen.findByTitle(/Journey video:/i)).toBeDefined();
  expect(document.querySelector('.journey-title')).toBeNull();
  expect(screen.getByRole('button', { name: /pause video|play video/i })).toBeDefined();
});
