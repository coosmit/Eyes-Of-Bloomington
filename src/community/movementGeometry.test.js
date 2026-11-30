import { expect, test } from 'vitest';
import { lngLatToXY } from '@arcgis/core/geometry/support/webMercatorUtils';
import { analyzeMovement } from './movementGeometry';

const route = (id, paths, wkid = 3857) => ({ id, geometries: [{ paths, spatialReference: { wkid } }] });

test('density counts distinct nearby journeys rather than points or repeated passes', () => {
  const first = route('first', [[[0, 0], [100, 0], [0, 0]]]);
  const second = route('second', [[[0, 5], [25, 5], [50, 5], [100, 5]]]);
  const distant = route('distant', [[[0, 100], [100, 100]]]);
  const { samples } = analyzeMovement([first, second, distant]);
  expect(samples.filter((sample) => sample.id === 'first').every((sample) => sample.density === 2)).toBe(true);
  expect(samples.filter((sample) => sample.id === 'distant').every((sample) => sample.density === 1)).toBe(true);
  expect(analyzeMovement([first]).samples.every((sample) => sample.density === 1)).toBe(true);
});

test('projects local geographic routes into the same space as archive routes', () => {
  const a = [-86.53, 39.16];
  const b = [-86.5298, 39.16];
  const { samples } = analyzeMovement([
    route('archive', [[lngLatToXY(...a), lngLatToXY(...b)]]),
    route('local', [[a, b]], 4326),
  ]);
  expect(samples.length).toBeGreaterThan(0);
  expect(samples.every((sample) => sample.density === 2)).toBe(true);
});

test('distinguishes shared corridors from crossings and detects branches', () => {
  const horizontal = route('horizontal', [[[0, 0], [200, 0]]]);
  const overlap = route('overlap', [[[0, 5], [100, 5]]]);
  const crossing = route('crossing', [[[150, -100], [150, 100]]]);
  const { samples, nodes } = analyzeMovement([horizontal, overlap, crossing]);
  expect(samples.find((sample) => sample.id === 'horizontal' && sample.x < 30).corridors).toBe(2);
  expect(samples.find((sample) => sample.id === 'horizontal' && sample.x > 140 && sample.x < 160).corridors).toBe(1);
  expect(nodes.some((node) => Math.abs(node.x - 150) < 30 && Math.abs(node.y) < 30)).toBe(true);
  expect(nodes.some((node) => node.x > 75 && node.x < 145 && Math.abs(node.y) < 30)).toBe(true);
  expect(analyzeMovement([horizontal]).nodes).toHaveLength(0);
});
