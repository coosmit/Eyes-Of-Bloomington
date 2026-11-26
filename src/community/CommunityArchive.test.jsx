import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import App from '../App';

const mocks = vi.hoisted(() => ({ mounts: 0 }));

vi.mock('./ArcGISCommunityMap', async () => {
  const React = await import('react');
  return {
    default: ({ onJourneys, onCatalogStatus, onMoments, selectedJourneyId, selectedActivities, basemapChoice, showMapContext, showPictures }) => {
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
      return <div data-testid="map-state" data-context={String(showMapContext)} data-pictures={String(showPictures)}>{selectedJourneyId || 'collective'} / {selectedActivities.join(',')} / {basemapChoice}</div>;
    },
  };
});

beforeEach(() => {
  mocks.mounts = 0;
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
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
