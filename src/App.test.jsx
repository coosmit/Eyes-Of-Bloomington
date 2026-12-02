import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';

vi.mock('./community/TimestampCalibrationPage', () => ({
  default: () => <h1>Internal calibration test</h1>,
}));
vi.mock('./community/StoryPage', () => ({
  default: ({ activity }) => <><iframe title={`Journey video: ${activity.storyTitle}`} /><button>Play video</button></>,
}));
vi.mock('./community/ArcGISCommunityMap', () => ({
  default: ({ selectedActivities, showPictures, basemapChoice, personalAtlas, onRouteSelect }) => (
    <div data-testid="archive-map" data-pictures={String(showPictures)} data-basemap={basemapChoice}>
      {selectedActivities.join(',')}
      {personalAtlas && <button onClick={() => onRouteSelect('1a20b1b7ca9-layer-68')}>Select map route</button>}
    </div>
  ),
}));
vi.mock('./community/TraceMap', () => ({
  default: ({ markers, onSelect }) => <div data-testid="trace-map">{markers.map((marker) => (
    <button type="button" key={marker.id} onClick={() => onSelect(marker.id)}>{marker.id}</button>
  ))}</div>,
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
  window.sessionStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('offers walking, running, and cycling from the homepage', () => {
  window.location.hash = '#/';
  render(<App />);

  expect(screen.getByRole('heading', { name: 'One city. Many perspectives.' })).toBeDefined();
  expect(document.querySelector('.atlas-activity-card:nth-child(1)').textContent).toContain('01');
  expect(document.querySelector('.atlas-activity-card:nth-child(1)')).not.toBeNull();
  expect(document.querySelector('.atlas-activity-card:nth-child(2)')).not.toBeNull();
  expect(document.querySelector('.atlas-activity-card:nth-child(3)')).not.toBeNull();
});

test('uses font-independent decorative arrows for homepage links and activities', () => {
  window.location.hash = '#/';
  render(<App />);
  const arrow = screen.getByRole('link', { name: 'YOUR ACTIVITY' }).querySelector('svg.inline-arrow');
  expect(arrow?.getAttribute('aria-hidden')).toBe('true');
  expect(screen.getByRole('button', { name: 'Explore Walking' }).querySelector('svg.inline-arrow')).not.toBeNull();
});

test.each([
  ['Walking', 'circle', '#4E5894'],
  ['Running', 'rect', '#E76D6F'],
  ['Cycling', 'path', '#F0D95E'],
])('shows the %s activity shape instead of a photograph', (label, shape, color) => {
  window.location.hash = '#/';
  render(<App />);
  const card = screen.getByRole('button', { name: `Explore ${label}` });
  expect(card.querySelector(`.atlas-card-shape svg ${shape}`)).not.toBeNull();
  expect(card.querySelector('.atlas-card-shape svg').getAttribute('fill')).toBe(color);
  expect(card.querySelector('img')).toBeNull();
});

test('opens the unlinked calibration route in development', async () => {
  window.location.hash = '#/internal/timestamp-calibration';
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Internal calibration test' })).toBeDefined();
});

test('shows the city ticker beneath the primary navigation and opens its update', async () => {
  window.location.hash = '#/';
  render(<App />);

  const header = document.querySelector('.atlas-site-header');
  expect(header.querySelector('.atlas-header')).not.toBeNull();
  const ticker = screen.getByRole('region', { name: 'City ticker' });
  expect(header.contains(ticker)).toBe(true);
  expect(ticker.textContent).toContain('CITY TICKER');
  expect(document.querySelector('.archive-flap-board')).toBeNull();

  const update = ticker.querySelector('.city-ticker-update');
  expect(update.textContent).toContain("Tracy's Past");
  expect(update.getAttribute('href')).toBe('#/walking/story');
  fireEvent.click(update);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  expect(await screen.findByTitle(/Journey video:/i)).toBeDefined();
});

test('opens the community archive from the primary navigation', async () => {
  window.location.hash = '#/';
  render(<App />);

  fireEvent.click(screen.getByRole('link', { name: 'ARCHIVE' }));
  window.dispatchEvent(new HashChangeEvent('hashchange'));

  expect(await screen.findByRole('heading', { name: 'Community Archive' })).toBeDefined();
});

test('highlights Start Here only on the first visit in a session', () => {
  window.location.hash = '#/';
  const firstVisit = render(<App />);
  const startHere = screen.getByRole('link', { name: 'START HERE' });
  expect(startHere.classList.contains('atlas-start-glow')).toBe(true);
  expect(screen.getByRole('link', { name: 'ARCHIVE' }).classList.contains('atlas-start-glow')).toBe(false);
  firstVisit.unmount();

  render(<App />);
  expect(screen.getByRole('link', { name: 'START HERE' }).classList.contains('atlas-start-glow')).toBe(false);
});

test('opens the About page with the shared navigation, ticker, and directory destinations', async () => {
  window.location.hash = '#/';
  render(<App />);
  const nav = within(screen.getByRole('navigation', { name: 'Primary navigation' }));
  expect(nav.getAllByRole('link').slice(0, 2).map((link) => link.textContent)).toEqual(['START HERE', 'ARCHIVE']);
  expect(nav.getByRole('link', { name: 'START HERE' }).getAttribute('href')).toBe('#/about');
  fireEvent.click(nav.getByRole('link', { name: 'START HERE' }));
  await screen.findByRole('heading', { name: /a city is more than a map/i }, { timeout: 3000 });
  expect(await screen.findByRole('heading', { name: /one city\.\s*many perspectives\./i }, { timeout: 3000 })).toBeDefined();
  expect(screen.getByRole('region', { name: 'City ticker' })).toBeDefined();
  expect(screen.getByRole('link', { name: 'START HERE' }).getAttribute('aria-current')).toBe('page');
  const directory = within(document.querySelector('.about-directory'));
  for (const [title, path] of [
    ['Explore a Journey', '#/walking'],
    ['Discover the Archive', '#/community'],
    ['Movement View', '#/community/explorer?view=movement'],
    ['Trace', '#/trace'],
    ['Connections', '#/connections'],
    ['Import a Journey', '#/import'],
    ['My Activity', '#/your-activity'],
  ]) {
    expect(directory.getByRole('link', { name: new RegExp(title, 'i') }).getAttribute('href')).toBe(path);
  }
  expect(screen.getByText('Connections and synchronization are simulated.')).toBeDefined();
  expect(screen.getByText('Imports and contributions stay on this device.')).toBeDefined();
  expect(screen.getByRole('link', { name: /Explore the Archive/ }).getAttribute('href')).toBe('#/community');
  expect(screen.getByRole('link', { name: /Add Your Journey/ }).getAttribute('href')).toBe('#/import');
  expect(screen.getByText('Designed and researched by Cooper Smith')).toBeDefined();
  fireEvent.click(directory.getByRole('link', { name: /Movement View/ }));
  expect((await screen.findByRole('button', { name: 'Movement View' })).getAttribute('aria-pressed')).toBe('true');
});

test('opens a direct Movement View link in the existing explorer', async () => {
  window.location.hash = '#/community/explorer?view=movement';
  render(<App />);
  expect(await screen.findByLabelText('Community explorer')).toBeDefined();
  expect(screen.getByRole('button', { name: 'Movement View' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Map View' }));
  expect(screen.getByRole('button', { name: 'Map View' }).getAttribute('aria-pressed')).toBe('true');
});

test('opens Connections from the primary navigation', async () => {
  window.location.hash = '#/';
  render(<App />);
  const link = screen.getByRole('link', { name: 'CONNECTIONS' });
  expect(link.nextElementSibling.getAttribute('href')).toBe('#/import');
  fireEvent.click(link);
  expect(await screen.findByRole('heading', { name: 'Stay connected.' })).toBeDefined();
});

test('opens the Trace page from the primary navigation and preserves the City Ticker', async () => {
  window.location.hash = '#/';
  render(<App />);
  fireEvent.click(screen.getByRole('link', { name: 'TRACE' }));
  expect(await screen.findByRole('heading', { name: 'FOLLOW A TRACE.' })).toBeDefined();
  expect(screen.getByRole('region', { name: 'City ticker' })).toBeDefined();
  expect(screen.getByRole('link', { name: 'TRACE' }).getAttribute('aria-current')).toBe('page');
});

test('selects Trace markers without scrolling and still scrolls when opening a journey', async () => {
  window.location.hash = '#/trace';
  render(<App />);
  const map = await screen.findByTestId('trace-map');
  fireEvent.click(within(map).getByRole('button', { name: 'TRACE-001' }));
  expect(await screen.findByRole('heading', { name: 'TRACE-001' })).toBeDefined();
  expect(window.scrollTo).not.toHaveBeenCalled();
  const directory = document.querySelector('.trace-directory');
  fireEvent.click(within(directory).getByRole('button', { name: /TRACE-002/ }));
  expect(await screen.findByRole('heading', { name: 'TRACE-002' })).toBeDefined();
  expect(window.scrollTo).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('link', { name: /Explore Tracy's journey/ }));
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});

test('shows Trace discoveries in My Activity', async () => {
  window.localStorage.setItem('eyes-of-bloomington:trace-discoveries', JSON.stringify(['TRACE-001']));
  window.location.hash = '#/your-activity';
  render(<App />);
  expect(await screen.findByText('Downtown Square · proposed demonstration location')).toBeDefined();
  expect(screen.getByRole('link', { name: /TRACE-001/ }).getAttribute('href')).toBe('#/trace/TRACE-001');
});

test('offers the import page from home and Your Activity', async () => {
  window.location.hash = '#/';
  render(<App />);
  const importLink = screen.getByRole('link', { name: /import a journey/i });
  expect(importLink.getAttribute('href')).toBe('#/import');
  expect(importLink.nextElementSibling).toBe(screen.getByRole('link', { name: /your activity/i }));
  fireEvent.click(screen.getByRole('link', { name: /your activity/i }));
  expect((await screen.findByRole('link', { name: /import a journey/i })).getAttribute('href')).toBe('#/import');
  fireEvent.click(screen.getByRole('link', { name: /import a journey/i }));
  expect(await screen.findByRole('heading', { name: 'Every journey tells a story.' })).toBeDefined();
});

test('preserves activity page visits separately from recently viewed journeys', async () => {
  window.location.hash = '#/';
  render(<App />);

  fireEvent.click(document.querySelector('.atlas-activity-card:nth-child(1)'));
  const walkingTab = await screen.findByRole('link', { name: 'Walking' });
  expect(walkingTab.style.getPropertyValue('--active-activity-color')).toBe('#4E5894');

  fireEvent.click(screen.getAllByRole('link', { name: 'EYES OF BLOOMINGTON' })[0]);
  await screen.findByRole('heading', { name: 'One city. Many perspectives.' });
  fireEvent.click(screen.getByRole('link', { name: /your activity/i }));

  expect(await screen.findByRole('heading', { name: 'Your Activity' })).toBeDefined();
  expect(screen.getByRole('heading', { name: 'Activity pages visited' })).toBeDefined();
  expect(screen.getByText('Earlier activity-page visits, not individual journey views.')).toBeDefined();
  expect(screen.getByText('Journeys you explore will appear here.')).toBeDefined();
  expect(JSON.parse(window.localStorage.getItem('eyes-of-bloomington:activity-history'))[0].id).toBe('walking');
});

test('records featured journey visits and links back after refresh', async () => {
  window.location.hash = '#/walking/story';
  const { unmount } = render(<App />);
  await screen.findByTitle(/Journey video:/i);
  await waitFor(() => expect(JSON.parse(window.localStorage.getItem('eyes-of-bloomington:journey-history'))[0].path).toBe('/walking/story'));
  unmount();
  window.location.hash = '#/your-activity';
  render(<App />);
  const recentlyViewed = await screen.findByRole('heading', { name: 'Recently Viewed' });
  const section = recentlyViewed.closest('section');
  const link = section.querySelector('a[href="#/walking/story"]');
  expect(link.textContent).toContain("Tracy's Past");
  expect(link.textContent).toContain('Tracy · Walking');
  expect(link.querySelector('img').getAttribute('src')).toBe('/Photos/Headshots/Walker.jpg');
  fireEvent.click(link);
  expect(await screen.findByTitle(/Journey video:/i)).toBeDefined();
});

test('labels profile and contribution examples as demonstration data', async () => {
  window.location.hash = '#/your-activity';
  render(<App />);
  expect(await screen.findByLabelText('Demonstration profile')).toBeDefined();
  expect(screen.getByText('Cooper Smith')).toBeDefined();
  expect(screen.getByText('@coopsndip')).toBeDefined();
  expect(screen.getByText('Demonstration examples from the community archive, not actual uploads by Cooper.')).toBeDefined();
  expect(screen.getAllByText('REVISIT JOURNEY')).toHaveLength(3);
  expect(screen.getByRole('img', { name: "Route preview for Tracy's Past" })).toBeDefined();
});

test('filters and selects atlas routes without hiding the other contributions', async () => {
  window.location.hash = '#/your-activity';
  render(<App />);
  const filters = await screen.findByRole('group', { name: 'Filter atlas by activity' });
  expect(screen.getByRole('heading', { name: 'Your Map' })).toBeDefined();
  fireEvent.click(await screen.findByRole('button', { name: 'Select map route' }));
  expect(screen.getByRole('link', { name: /View journey/ }).getAttribute('href')).toBe('#/running/story');
  fireEvent.click(filters.querySelector('button:nth-child(2)'));
  expect(filters.querySelector('button:nth-child(2)').getAttribute('aria-pressed')).toBe('false');
  expect(screen.queryByRole('link', { name: /View journey/ })).toBeNull();
  expect(screen.getByTestId('archive-map').textContent).toContain('walking,cycling');
  expect(screen.getByRole('button', { name: "Tracy's Past" })).toBeDefined();
  expect(screen.queryByRole('button', { name: "Runner's Circle" })).toBeNull();
  fireEvent.click(filters.querySelector('button:nth-child(1)'));
  fireEvent.click(filters.querySelector('button:nth-child(3)'));
  expect(screen.getByText('Select an activity to display its route.')).toBeDefined();
  fireEvent.click(filters.querySelector('button:nth-child(3)'));
  fireEvent.click(screen.getByRole('button', { name: 'My Beautiful Commute' }));
  expect(screen.getByRole('link', { name: /View journey/ }).getAttribute('href')).toBe('#/cycling/story');
});

test('reports invalid saved journey history without overwriting it', async () => {
  const saved = '{invalid';
  window.localStorage.setItem('eyes-of-bloomington:journey-history', saved);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  window.location.hash = '#/your-activity';
  render(<App />);
  expect((await screen.findByRole('alert')).textContent).toContain('Saved journeys could not be loaded');
  expect(window.localStorage.getItem('eyes-of-bloomington:journey-history')).toBe(saved);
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
  ['walking', '#4E5894'],
  ['running', '#E76D6F'],
  ['cycling', '#F0D95E'],
])('uses the %s activity color for the featured heading and card', (activity, color) => {
  window.location.hash = `#/${activity}`;
  render(<App />);

  const heading = screen.getByText('THE FEATURED STORY');
  const section = heading.closest('.featured-section');
  expect(section.style.getPropertyValue('--featured-color')).toBe(color);
  expect(section.querySelector('.featured-card')).not.toBeNull();
});

test.each([
  ['walking', 'The walk'],
  ['running', 'The run'],
  ['cycling', 'The ride'],
])('shows the %s community heading and activity archive map', async (activity, heading) => {
  window.location.hash = `#/${activity}`;
  render(<App />);
  expect(screen.getByRole('heading', { name: `${heading} .` })).toBeDefined();
  const map = await screen.findByTestId('archive-map');
  expect(map.textContent).toBe(activity);
  expect(map.getAttribute('data-pictures')).toBe('true');
  expect(map.getAttribute('data-basemap')).toBe('original');
});

test.each(['walking', 'running', 'cycling', 'your-activity'])('shows the shared footer message on %s', async (page) => {
  window.location.hash = `#/${page}`;
  render(<App />);
  expect(await screen.findByText('Walk, run, cycle. Do it in Bloomington.')).toBeDefined();
});

test('updates the archive map filter when switching activities', async () => {
  window.location.hash = '#/walking';
  render(<App />);
  expect((await screen.findByTestId('archive-map')).textContent).toBe('walking');
  fireEvent.click(screen.getByRole('link', { name: 'Running' }));
  await waitFor(() => expect(screen.getByTestId('archive-map').textContent).toBe('running'));
});

test.each([
  ['walking', 'Tracy', 'Walking', '3.84 miles', "Tracy's Past", '1:32:12', 'Walker.jpg'],
  ['running', 'Oliver', 'Running', '2.33 miles', "Runner's Circle", '26:49', 'Runner.jpg'],
  ['cycling', 'Don', 'Cycling', '7.54 miles', 'My Beautiful Commute', '35:18', 'Cyclist.jpg'],
])('introduces %s featured person and links to their page', async (activity, person, activityLabel, distance, route, movingTime, headshot) => {
  window.location.hash = `#/${activity}`;
  render(<App />);

  expect(document.querySelector('.featured-facts').textContent).toContain(activityLabel);
  expect(screen.getByText(distance)).toBeDefined();
  expect(document.querySelector('.featured-facts').textContent).toContain(route);
  if (movingTime) expect(screen.getByText(movingTime)).toBeDefined();
  expect(screen.getByRole('img', { name: `Portrait of ${person}` }).getAttribute('src')).toBe(`/Photos/Headshots/${headshot}`);
  expect(document.querySelector('.featured-card img')).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /view featured page/i }));

  expect(await screen.findByTitle(/Journey video:/i)).toBeDefined();
  expect(document.querySelector('.journey-title')).toBeNull();
  expect(screen.getByRole('button', { name: /pause video|play video/i })).toBeDefined();
});
