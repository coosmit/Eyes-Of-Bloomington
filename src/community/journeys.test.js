import { describe, expect, it } from 'vitest';
import { discoverJourneys, normalizeActivity, previewPaths } from './journeys';

describe('journey discovery', () => {
  it('discovers grouped routes and identifies case studies by layer ID', () => {
    const layers = [
      { title: 'Walk', layers: [
        { id: '1a20b19f26a-layer-66', title: 'Tracy Walk' },
        { id: 'bailey', title: 'Walk / Bailey Scott / First Walk of the Year' },
        { id: 'unknown', title: 'A missing name' },
      ] },
      { title: 'Cycling', layers: [{ id: 'matthew', title: 'Bike / Matthew Beigie / With Friends' }] },
      { id: '1a20b1a5356-layer-67', title: 'Tracys Walking Tour' },
    ];
    const journeys = discoverJourneys(layers);
    expect(journeys).toHaveLength(4);
    expect(journeys[0]).toMatchObject({ person: 'Tracy', isCaseStudy: true, photoId: '1a20b1a5356-layer-67' });
    expect(journeys[1]).toMatchObject({ person: 'Bailey Scott', title: 'First Walk of the Year', activity: 'walking', photoId: null });
    expect(journeys[2]).toMatchObject({ person: 'Unknown participant', title: 'A missing name' });
    expect(journeys[3]).toMatchObject({ activity: 'cycling', person: 'Matthew Beigie' });
  });

  it('recognizes original ungrouped layers and activity synonyms', () => {
    expect(discoverJourneys([{ id: '1a20b1b7ca9-layer-68', title: 'Runner Gpx' }])[0].activity).toBe('running');
    expect(discoverJourneys([{ id: '1a210c79941-layer-8', title: 'Updated route 2' }])[0].activity).toBe('cycling');
    expect(['Walk', 'Run', 'Bike', 'Cyclist'].map(normalizeActivity)).toEqual(['walking', 'running', 'cycling', 'cycling']);
  });

  it('discovers all four routes in each activity group', () => {
    const groups = ['Walk', 'Run', 'Cycling'].map((title) => ({
      title,
      layers: Array.from({ length: 4 }, (_, index) => ({
        id: `${title}-${index}`, title: `${title} / Person ${index} / Journey ${index}`,
      })),
    }));
    const journeys = discoverJourneys(groups);
    expect(journeys).toHaveLength(12);
    expect(['walking', 'running', 'cycling'].map((activity) =>
      journeys.filter((journey) => journey.activity === activity).length)).toEqual([4, 4, 4]);
  });
});

it('projects actual multipart paths into a centered preview', () => {
  expect(previewPaths([{ paths: [[[0, 0], [10, 10]], [[5, 0], [10, 0]]] }]))
    .toEqual(['M50.0 110.0 L150.0 10.0', 'M100.0 110.0 L150.0 110.0']);
  expect(previewPaths([])).toEqual([]);
});
