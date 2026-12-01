export const DEFAULT_MOVEMENT_LAYERS = { traces: true, density: true, corridors: false, convergence: false };
export const DEFAULT_MOVEMENT_SETTINGS = {
  intensity: { traces: 1, density: 1, corridors: 1, convergence: 1 },
  minOverlap: 1,
  highlightedJourneyId: null,
};

export const MOVEMENT_LAYER_OPTIONS = [
  { id: 'traces', label: 'Traces', description: 'Individual activity-colored routes' },
  { id: 'density', label: 'Movement Density', description: 'Where many journeys gather, smoothed over the map' },
  { id: 'corridors', label: 'Shared Corridors', description: 'Stroke width follows the number of distinct journeys' },
  { id: 'convergence', label: 'Convergence', description: 'Clustered places where distinct journeys meet' },
];
