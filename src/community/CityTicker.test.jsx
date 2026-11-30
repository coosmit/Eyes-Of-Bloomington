import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import CityTicker from './CityTicker';

vi.mock('@arcgis/core/WebMap', () => ({
  default: class MockWebMap {
    constructor() {
      this.layers = [
        { title: 'Walking', layers: [
          { id: '1a20b19f26a-layer-66', title: "Tracy's Past" },
          { id: 'walk-bailey', title: 'Walking / Bailey Scott / First Walk of the Year' },
        ] },
        { title: 'Running', layers: [{ id: 'run-avery', title: 'Running / Avery / Morning Miles' }] },
        { title: 'Cycling', layers: [{ id: 'cycle-morgan', title: 'Cycling / Morgan / The Scenic Route' }] },
      ];
    }

    async load() {}
  },
}));

vi.mock('./journeyGeometry', () => ({
  loadJourneyGeometry: async (journey) => {
    const shared = ['walk-bailey', 'run-avery'].includes(journey.id);
    const origin = shared ? 0 : [...journey.id].reduce((sum, character) => sum + character.charCodeAt(0), 0) * 1e5;
    return { geometries: [{ paths: [[[origin, 0], [origin + 2000, 0]]] }] };
  },
}));

const featured = [
  { id: 'walking', title: "Tracy's Past", person: 'Tracy', distance: '3.84 miles', movingTime: '1:32:12' },
  { id: 'running', title: "Runner's Circle", person: 'Oliver', distance: '2.33 miles', movingTime: '26:49' },
];

afterEach(cleanup);

test('rotates real archive entries, observations, featured locations, and overlaps', async () => {
  const navigate = vi.fn();
  const { container } = render(<CityTicker featured={featured} navigate={navigate} />);
  await act(async () => {
    await import('./caseStudyAssets.json');
    await import('./journeyGeometry');
    await Promise.resolve();
  });

  const seen = new Map();
  for (let index = 0; index < 12; index += 1) {
    const update = container.querySelector('.city-ticker-update');
    const kind = update.querySelector('.city-ticker-kind').textContent;
    if (!seen.has(kind)) seen.set(kind, update);
    fireEvent.animationEnd(update);
  }

  expect([...seen.keys()].sort()).toEqual([
    'ARCHIVE ENTRY', 'FEATURED LOCATION', 'PARTICIPANT OBSERVATION', 'PERSPECTIVE OVERLAP',
  ]);
  expect(seen.get('ARCHIVE ENTRY').getAttribute('href')).toBe('#/community/journey/walk-bailey');
  expect(seen.get('PARTICIPANT OBSERVATION').textContent).toMatch(/Tracy documented 36 moments · 11:10 AM/);

  const overlap = seen.get('PERSPECTIVE OVERLAP');
  expect(overlap.querySelector('.city-ticker-detail').textContent).toContain('Bailey Scott + Avery');
  expect([...overlap.querySelectorAll('.city-ticker-symbol')].map((symbol) => symbol.getAttribute('class')))
    .toEqual(['city-ticker-symbol city-ticker-symbol--walking', 'city-ticker-symbol city-ticker-symbol--running']);
  expect(overlap.querySelector('.city-ticker-symbols').textContent).toBe('');

  const current = container.querySelector('.city-ticker-update');
  fireEvent.click(current);
  expect(navigate).toHaveBeenCalledWith(current.getAttribute('href').slice(1));
});

test('ignores animation events from children and keeps a single update at a time', () => {
  const { container } = render(<CityTicker featured={featured} navigate={() => {}} />);
  const first = container.querySelector('.city-ticker-update').textContent;
  fireEvent.animationEnd(container.querySelector('.city-ticker-place'));
  expect(container.querySelectorAll('.city-ticker-update')).toHaveLength(1);
  expect(container.querySelector('.city-ticker-update').textContent).toBe(first);
});

test('includes a locally simulated contribution in the ticker', () => {
  const { container } = render(<CityTicker featured={featured} navigate={() => {}} imports={[{ id: 'local-id', shared: { name: 'My route', activity: 'walking' } }]} />);
  const kinds = [];
  for (let index = 0; index < 5; index += 1) {
    const update = container.querySelector('.city-ticker-update');
    kinds.push(update.querySelector('.city-ticker-kind').textContent);
    if (update.querySelector('.city-ticker-kind').textContent === 'LOCAL SIMULATION') {
      expect(update.getAttribute('href')).toBe('#/community/local/local-id');
      expect(update.textContent).toContain('this device only');
    }
    fireEvent.animationEnd(update);
  }
  expect(kinds).toContain('LOCAL SIMULATION');
});
