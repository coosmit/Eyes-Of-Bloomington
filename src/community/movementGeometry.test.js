import { expect, test } from 'vitest';
import { lngLatToXY } from '@arcgis/core/geometry/support/webMercatorUtils';
import {
  analyzeMovement, clusterConvergence, colorizeDensity, corridorPaths, corridorWidth, findCorridorAt, nodeDiameter,
} from './movementGeometry';

// Coordinates near the equator, where one Web Mercator unit is one metre.
const route = (id, paths, wkid = 3857) => ({ id, activity: 'walking', geometries: [{ paths, spatialReference: { wkid } }] });
const line = (id, y, x0 = 0, x1 = 300) => route(id, [[[x0, y], [x1, y]]]);

test('resamples at a fixed spatial interval regardless of GPX recording frequency', () => {
  const sparse = route('sparse', [[[0, 0], [200, 0]]]);
  const dense = route('dense', [[[0, 40], ...Array.from({ length: 401 }, (_, i) => [i / 2, 40]).flatMap((p) => [p, p]), [200, 40]]]);
  const { journeys } = analyzeMovement([sparse, dense]);
  const [dense1, sparse1] = journeys;
  expect(sparse1.paths[0]).toHaveLength(21);
  expect(dense1.paths[0]).toHaveLength(21);
  expect(sparse1.paths[0].every((sample, i) => Math.abs(sample.x - i * 10) < 1e-6)).toBe(true);
});

test('density sums distinct journeys and does not grow with repeated passes', () => {
  const single = analyzeMovement([line('a', 0)]).density.peak;
  const repeated = analyzeMovement([route('a', [[[0, 0], [300, 0], [0, 0], [300, 0], [0, 0], [300, 0]]])]).density.peak;
  const pair = analyzeMovement([line('a', 0), line('b', 10)]).density.peak;
  const distant = analyzeMovement([line('a', 0), line('b', 600)]).density.peak;
  expect(single).toBeGreaterThan(0.95);
  expect(single).toBeLessThanOrEqual(1.001);
  expect(repeated).toBeLessThanOrEqual(1.001);
  expect(pair).toBeGreaterThan(1.8);
  expect(distant).toBeLessThanOrEqual(1.001);
});

test('shared corridors count distinct journeys, ignoring repeated coordinates and passes', () => {
  const looped = route('a', [[[0, 0], [300, 0], [300, 0], [0, 0], [300, 0]]]);
  const analysis = analyzeMovement([looped, line('b', 6), line('c', 400)]);
  const corridors = corridorPaths(analysis, 1);
  expect(corridors.map(({ level }) => level)).toEqual([2]);
  expect(analysis.maxOverlap).toBe(2);
  const three = analyzeMovement([looped, line('b', 6), line('c', -7)]);
  expect(corridorPaths(three, 1).map(({ level }) => level)).toEqual([3]);
  expect(corridorPaths(three, 4)).toEqual([]);
  expect(corridorWidth(3, 3) - corridorWidth(2, 3)).toBeGreaterThan(4);
  expect(corridorWidth(2, 3)).toBeGreaterThan(corridorWidth(1, 3) * 2);
});

test('a corridor is drawn once and can be isolated per journey', () => {
  const analysis = analyzeMovement([line('a', 0), line('b', 5)]);
  const total = (items) => items.flatMap(({ paths }) => paths).reduce((sum, path) => sum + path.length - 1, 0);
  expect(total(corridorPaths(analysis, 2))).toBe(30);
  expect(total(corridorPaths(analysis, 2, 'b'))).toBe(30);
  expect(corridorPaths(analysis, 2, 'missing')).toEqual([]);
});

test('crossings produce one node and continuous corridors do not produce repeated markers', () => {
  const corridor = analyzeMovement([line('a', 0), line('b', 6)]);
  expect(corridor.events).toHaveLength(0);
  const crossed = analyzeMovement([line('a', 0), line('b', 6), route('c', [[[150, -100], [150, 100]]])]);
  expect(crossed.events.length).toBeGreaterThan(0);
  const nodes = clusterConvergence(crossed, 1);
  expect(nodes).toHaveLength(1);
  expect(nodes[0].count).toBe(3);
  expect(nodes[0].journeyIds.sort()).toEqual(['a', 'b', 'c']);
  expect(Math.hypot(nodes[0].x - 150, nodes[0].y)).toBeLessThan(15);
  expect(nodeDiameter(3)).toBeGreaterThan(nodeDiameter(2));
  expect(nodeDiameter(9)).toBeGreaterThan(nodeDiameter(3));
});

test('detects where a journey joins a shared corridor but not where journeys simply end', () => {
  const merging = route('b', [[[0, 90], [100, 6], [300, 6]]]);
  const analysis = analyzeMovement([line('a', 0), merging]);
  const nodes = clusterConvergence(analysis, 1);
  expect(nodes).toHaveLength(1);
  expect(nodes[0].x).toBeGreaterThan(60);
  expect(nodes[0].x).toBeLessThan(160);
  expect(analyzeMovement([line('a', 0), line('b', 5, 150, 400)]).events).toHaveLength(0);
});

test('clusters convergence nodes by map zoom and memoises each zoom level', () => {
  const analysis = analyzeMovement([
    line('h', 0, 0, 400), route('v1', [[[100, -100], [100, 100]]]), route('v2', [[[160, -100], [160, 100]]]),
  ]);
  const close = clusterConvergence(analysis, 0.5);
  const far = clusterConvergence(analysis, 8);
  expect(close).toHaveLength(2);
  expect(far).toHaveLength(1);
  expect(far[0].count).toBe(3);
  expect(clusterConvergence(analysis, 0.5)).toBe(close);
  expect(clusterConvergence(analysis, 0.52)).toBe(close);
});

test('finds corridors near a point and the journeys that share them', () => {
  const analysis = analyzeMovement([line('a', 0), line('b', 5), line('c', 400)]);
  expect(findCorridorAt(analysis, 120, 4, 20, 1).journeyIds.sort()).toEqual(['a', 'b']);
  expect(findCorridorAt(analysis, 120, 400, 20, 1)).toBeNull();
  expect(findCorridorAt(analysis, 120, 4, 20, 3)).toBeNull();
});

test('projects local geographic routes into the same space as archive routes', () => {
  const a = [-86.53, 39.16];
  const b = [-86.5298, 39.16];
  const analysis = analyzeMovement([
    route('archive', [[lngLatToXY(...a), lngLatToXY(...b)]]),
    route('local', [[a, b]], 4326),
  ]);
  expect(analysis.samples.length).toBeGreaterThan(0);
  expect(analysis.samples.every((sample) => sample.level === 2)).toBe(true);
  expect(analysis.k).toBeCloseTo(0.776, 2);
});

test('reuses prepared journeys and whole analyses when the inputs are unchanged', () => {
  const first = [line('a', 0), line('b', 5)];
  const analysis = analyzeMovement(first);
  expect(analyzeMovement([line('b', 5), line('a', 0)])).toBe(analysis);
  const extended = analyzeMovement([...first, line('c', 50)]);
  expect(extended).not.toBe(analysis);
  expect(extended.journeys[0].prepared).toBe(analysis.journeys[0].prepared);
});

test('colourises density with fading below the overlap threshold and scales with intensity', () => {
  const analysis = analyzeMovement([line('a', 0), line('b', 5), line('c', 600)]);
  const { density } = analysis;
  const alphaAt = (pixels, x, y) => {
    const col = Math.floor((x - density.xmin) / density.cell);
    const row = density.rows - 1 - Math.floor((y - density.ymin) / density.cell);
    return pixels[(row * density.cols + col) * 4 + 3];
  };
  const all = colorizeDensity(density);
  const gated = colorizeDensity(density, { minOverlap: 2 });
  expect(alphaAt(all, 150, 600)).toBeGreaterThan(0);
  expect(alphaAt(gated, 150, 600)).toBe(0);
  expect(alphaAt(gated, 150, 2)).toBeGreaterThan(0);
  expect(alphaAt(all, 150, 2)).toBeGreaterThan(alphaAt(colorizeDensity(density, { intensity: 0.4 }), 150, 2));
});
