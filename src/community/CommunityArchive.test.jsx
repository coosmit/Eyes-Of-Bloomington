import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import App from '../App';

const mocks = vi.hoisted(() => ({ mounts: 0 }));

vi.mock('./ArcGISCommunityMap', async () => {
  const React = await import('react');
  return {
    default: ({ onJourneys, onCatalogStatus, onMoments, selectedJourneyId, selectedActivities, basemapChoice, showMapContext, showPictures, movementView, movementLayers, movementSettings, movementSelection, onMovementSelect, onMovementSummary }) => {
      React.useEffect(() => {
        mocks.mounts += 1;
        onJourneys([
          { id: 'tracy', title: "Tracy's Past", person: 'Tracy', activity: 'walking', isCaseStudy: true, preview: ['M0 0 L10 10'], distance: 3 },
          { id: 'bailey', title: 'First Walk of the Year', person: 'Bailey Scott', activity: 'walking', isCaseStudy: false, preview: ['M0 0 L10 10'], distance: 5 },
          { id: 'matthew', title: 'With Friends', person: 'Matthew Beigie', activity: 'cycling', isCaseStudy: false, geometryError: true },
        ]);
        onCatalogStatus('ready');
      }, [onJourneys, onCatalogStatus]);
      React.useEffect(() => {
        if (selectedJourneyId) onMoments({
          journeyId: selectedJourneyId, status: 'ready',
          moments: selectedJourneyId === 'tracy' ? [{ id: 1, images: [{ url: '/photo.jpg', name: 'Walk photograph' }], observations: ['Note: A familiar street'] }] : [],
        });
      }, [onMoments, selectedJourneyId]);
 React.useEffect(() => {
        onMovementSummary?.({ journeyCount: 3, maxOverlap: 4, sharedJourneyIds: ['tracy', 'bailey'], nodeCount: 2 });
      }, [onMovementSummary]);
      return <div data-testid="map-state" data-settings={JSON.stringify(movementSettings)} data-selection={JSON.stringify(movementSelection)} data-context={String(showMapContext)} data-pictures={String(showPictures)} data-movement={String(movementView)} data-layers={JSON.stringify(movementLayers)}>{selectedJourneyId || 'collective'} / {selectedActivities.join(',')} / {basemapChoice}
        <button type="button" onClick={() => onMovementSelect({ type: 'convergence', key: 'n1', x: 1, y: 2, journeyIds: ['tracy', 'bailey', 'local:abc'], count: 3, memories: { status: 'ready', items: [{ id: 7, journeyId: 'tracy', images: [], observations: ['Note: Corner cafe'] }] } })}>mock-select-node</button>
      </div>;
    },
  };
});

beforeEach(() => {
  mocks.mounts = 0;
  window.localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

test('movement controls live in the explorer sidebar and drive the map without a floating panel', async () => {
  window.location.hash = '#/community';
  render(<App />);
  await screen.findByRole('button', { name: /First Walk of the Year/ });
  expect(screen.getByRole('button', { name: 'Map View' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByRole('group', { name: 'Movement layers' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Movement View' }));
  expect(screen.getByTestId('map-state').getAttribute('data-movement')).toBe('true');
  expect(screen.getByText('Bloomington reimagined through collective movement.')).toBeDefined();
  const docked = screen.getByLabelText('Movement controls');
  const layers = () => JSON.parse(screen.getByTestId('map-state').getAttribute('data-layers'));
  const settings = () => JSON.parse(screen.getByTestId('map-state').getAttribute('data-settings'));
  expect(layers()).toEqual({ traces: true, density: true, corridors: false, convergence: false });
  expect(within(docked).queryByLabelText(/Route Hierarchy|Heatmap|Convergence Points/)).toBeNull();
  expect(within(docked).queryByText(/memory markers|recorded memory|diamonds/i)).toBeNull();
  fireEvent.click(within(docked).getByRole('checkbox', { name: /Movement Density/ }));
  fireEvent.click(within(docked).getByRole('checkbox', { name: /Shared Corridors/ }));
  fireEvent.click(within(docked).getByRole('checkbox', { name: /^Convergence/ }));
  expect(layers()).toEqual({ traces: true, density: false, corridors: true, convergence: true });
  fireEvent.change(within(docked).getByLabelText('Shared Corridors intensity'), { target: { value: '1.4' } });
  fireEvent.change(within(docked).getByLabelText('MINIMUM JOURNEY OVERLAP'), { target: { value: '3' } });
  expect(settings().intensity.corridors).toBe(1.4);
  expect(settings().minOverlap).toBe(3);
  expect(within(docked).getByText(/3 journeys · 2 convergence nodes/)).toBeDefined();
  fireEvent.click(within(docked).getByLabelText('Cycling'));
  expect(screen.getByTestId('map-state').textContent).toContain('walking,running');
  fireEvent.change(within(docked).getByLabelText('HIGHLIGHT A JOURNEY'), { target: { value: 'bailey' } });
  expect(settings().highlightedJourneyId).toBe('bailey');
  fireEvent.click(within(docked).getByRole('button', { name: 'Reset layers' }));
  expect(layers()).toEqual({ traces: true, density: true, corridors: false, convergence: false });
  expect(settings()).toEqual({ intensity: { traces: 1, density: 1, corridors: 1, convergence: 1 }, minOverlap: 1, highlightedJourneyId: null });
  fireEvent.click(screen.getByRole('button', { name: 'Map View' }));
  expect(screen.queryByLabelText('Movement controls')).toBeNull();
});

test('selected convergence nodes list their journeys, activities and memories, and journeys can be highlighted', async () => {
  window.location.hash = '#/community/explorer';
  render(<App />);
  const sidebar = await screen.findByLabelText('Community explorer');
  fireEvent.change(within(sidebar).getByLabelText('MAP APPEARANCE'), { target: { value: 'topographic' } });
  fireEvent.click(screen.getByRole('button', { name: 'Movement View' }));
  expect(within(sidebar).queryByLabelText('MAP APPEARANCE')).toBeNull();
  expect(within(sidebar).queryByText(/basemap options/i)).toBeNull();
  expect(within(sidebar).getByRole('group', { name: 'Movement layers' })).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'mock-select-node' }));
  const details = within(sidebar).getByLabelText('Selected convergence');
  expect(details.textContent).toContain('CONVERGENCE / 3 JOURNEYS');
  expect(details.textContent).toContain('2 walking');
  expect(details.textContent).toContain('Note: Corner cafe');
  expect(details.textContent).toContain("Tracy's Past");
  expect(details.textContent).toContain('Unavailable journey');
  fireEvent.click(within(details).getByRole('button', { name: "Highlight Tracy's Past" }));
  expect(JSON.parse(screen.getByTestId('map-state').getAttribute('data-settings')).highlightedJourneyId).toBe('tracy');
  fireEvent.click(within(details).getByRole('button', { name: 'Clear selection' }));
  expect(screen.getByTestId('map-state').getAttribute('data-selection')).toBe('null');
  fireEvent.click(screen.getByRole('button', { name: 'Map View' }));
  expect(within(sidebar).getByLabelText('MAP APPEARANCE').value).toBe('topographic');
});

test('switches visualization without losing explorer filters or journey selection', async () => {
  window.location.hash = '#/community';
  render(<App />);
  await screen.findByRole('button', { name: /First Walk of the Year/ });
  fireEvent.click(screen.getByRole('button', { name: 'Movement View' }));
  fireEvent.click(within(screen.getByLabelText('Movement controls')).getByRole('checkbox', { name: /Shared Corridors/ }));
  fireEvent.click(screen.getByRole('button', { name: /Explore Full Map/ }));
  const sidebar = await screen.findByLabelText('Community explorer');
  expect(within(sidebar).queryByLabelText('MAP APPEARANCE')).toBeNull();
  fireEvent.click(within(sidebar).getByLabelText('Cycling'));
  fireEvent.click(within(sidebar).getByRole('button', { name: /Tracy's Past/ }));
  await screen.findByRole('heading', { name: "Tracy's Past" });
  expect(screen.getByTestId('map-state').textContent).toContain('tracy / walking,running');
  expect(screen.getByTestId('map-state').getAttribute('data-movement')).toBe('true');
  expect(JSON.parse(screen.getByTestId('map-state').getAttribute('data-layers')).corridors).toBe(true);
  expect(within(screen.getByLabelText('Community explorer')).getByRole('checkbox', { name: /Movement Density/ })).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Map View' }));
  expect(screen.getByTestId('map-state').getAttribute('data-movement')).toBe('false');
  expect(screen.queryByRole('group', { name: 'Movement layers' })).toBeNull();
  expect(screen.getByTestId('map-state').textContent).toContain('tracy / walking,running');
  expect(mocks.mounts).toBe(1);
});

test('landing filters cards without filtering the community map and restores them after a detail view', async () => {
  window.location.hash = '#/community';
  render(<App />);
  await screen.findByRole('button', { name: /First Walk of the Year/ });
  expect(screen.getByText('Original case study')).toBeDefined();
  expect(screen.getAllByText('Illustrative prototype')).toHaveLength(2);
  expect(screen.getByRole('img', { name: 'Route preview for First Walk of the Year' })).toBeDefined();
  const counts = within(screen.getByLabelText('Journey counts by activity'));
  expect(counts.getByText('Walking journeys').parentElement.textContent).toBe('2Walking journeys');
  expect(counts.getByText('Running journeys').parentElement.textContent).toBe('0Running journeys');
  expect(counts.getByText('Cycling journeys').parentElement.textContent).toBe('1Cycling journeys');
  fireEvent.click(screen.getByRole('button', { name: 'Walking' }));
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search journeys' }), { target: { value: 'bailey' } });
  expect(screen.queryByRole('button', { name: /With Friends/ })).toBeNull();
  expect(counts.getByText('Walking journeys').parentElement.textContent).toBe('2Walking journeys');
  expect(counts.getByText('Cycling journeys').parentElement.textContent).toBe('1Cycling journeys');
  expect(screen.getByTestId('map-state').textContent).toContain('collective / walking,running,cycling');
  fireEvent.click(screen.getByRole('button', { name: /First Walk of the Year/ }));
  await screen.findByRole('heading', { name: 'First Walk of the Year' });
  expect(screen.getByText('ILLUSTRATIVE PROTOTYPE CONTRIBUTION')).toBeDefined();
  expect(screen.getByTestId('map-state').textContent).toContain('bailey');
  expect(screen.getByTestId('map-state').getAttribute('data-context')).toBe('true');
  expect(screen.getByTestId('map-state').getAttribute('data-pictures')).toBe('false');
  expect(await screen.findByText('No documented moments are available for this journey.')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: /Back to Archive/ }));
  await screen.findByRole('heading', { name: 'Individual Journeys' });
  expect(screen.getByRole('searchbox', { name: 'Search journeys' }).value).toBe('bailey');
  expect(screen.getByRole('button', { name: 'Walking' }).getAttribute('aria-pressed')).toBe('true');
  expect(mocks.mounts).toBe(1);
});

test('explorer searches, selects, collapses, and returns without remounting the map', async () => {
  window.location.hash = '#/community';
  render(<App />);
  await screen.findByRole('button', { name: /First Walk of the Year/ });
  fireEvent.click(screen.getByRole('button', { name: /Explore Full Map/ }));
  const sidebar = await screen.findByLabelText('Community explorer');
  fireEvent.change(within(sidebar).getByLabelText('MAP APPEARANCE'), { target: { value: 'imagery' } });
  fireEvent.click(within(sidebar).getByLabelText('Cycling'));
  fireEvent.change(within(sidebar).getByRole('searchbox', { name: 'SEARCH JOURNEYS' }), { target: { value: 'tracy' } });
  fireEvent.click(within(sidebar).getByRole('button', { name: /Tracy's Past/ }));
  await screen.findByRole('heading', { name: "Tracy's Past" });
  expect(screen.getByTestId('map-state').textContent).toContain('tracy / walking,running / imagery');
  expect(await screen.findByRole('img', { name: 'Walk photograph' })).toBeDefined();
  expect(screen.getByText('Note: A familiar street')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Collapse explorer sidebar' }));
  expect(screen.queryByLabelText('Community explorer')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open explorer sidebar' }));
  fireEvent.click(screen.getByRole('button', { name: /All journeys/ }));
  await waitFor(() => expect(screen.getByTestId('map-state').textContent).toContain('collective'));
  expect(screen.getByRole('searchbox', { name: 'SEARCH JOURNEYS' }).value).toBe('tracy');
  fireEvent.click(screen.getByRole('button', { name: /Back to Archive/ }));
  await screen.findByRole('heading', { name: 'Individual Journeys' });
  expect(mocks.mounts).toBe(1);
});

test('detail view opens the same selected route in the community explorer', async () => {
  window.location.hash = '#/community/journey/tracy';
  render(<App />);
  await screen.findByRole('heading', { name: "Tracy's Past" });
  expect(await screen.findByRole('img', { name: 'Walk photograph' })).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: /View on Community Map/ }));
  await screen.findByLabelText('Community explorer');
  expect(screen.getByTestId('map-state').textContent).toContain('tracy');
  expect(screen.getByTestId('map-state').getAttribute('data-context')).toBe('false');
  expect(screen.getByTestId('map-state').getAttribute('data-pictures')).toBe('true');
  expect(mocks.mounts).toBe(1);
});

test('records a community journey with its contributor and route thumbnail', async () => {
  window.location.hash = '#/community/journey/bailey';
  render(<App />);
  await screen.findByRole('heading', { name: 'First Walk of the Year' });
  await waitFor(() => expect(JSON.parse(window.localStorage.getItem('eyes-of-bloomington:journey-history'))[0]).toMatchObject({
    path: '/community/journey/bailey', person: 'Bailey Scott', activity: 'walking', preview: ['M0 0 L10 10'],
  }));
  window.location.hash = '#/your-activity';
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  const recent = (await screen.findByRole('heading', { name: 'Recently Viewed' })).closest('section');
  const link = within(recent).getByRole('link', { name: /First Walk of the Year/ });
  expect(link.getAttribute('href')).toBe('#/community/journey/bailey');
  expect(link.textContent).toContain('Bailey Scott · Walking');
  expect(within(link).getByRole('img', { name: 'Route preview for First Walk of the Year' })).toBeDefined();
  fireEvent.click(link);
  expect(await screen.findByRole('heading', { name: 'First Walk of the Year' })).toBeDefined();
});
