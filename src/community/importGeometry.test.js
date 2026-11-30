import { expect, test } from 'vitest';
import { nearestRoutePoint, trimRoute } from './importGeometry';

test('snaps to the nearest segment and trims without joining separate segments', () => {
  const paths = [[[0, 0], [1, 0], [2, 0]], [[5, 0], [6, 0], [7, 0]]];
  expect(nearestRoutePoint(paths, [5.5, 0.1])).toEqual([5.5, 0]);
  expect(trimRoute(paths, 1, 1)).toEqual([[[1, 0], [2, 0]], [[5, 0], [6, 0]]]);
  expect(trimRoute(paths, 5, 0)).toEqual([]);
  expect(trimRoute([[[0, 0], [1, 0], [1, 0]]], 1, 0)).toEqual([]);
});
