import { expect, test } from 'vitest';
import { findOverlaps, interleaveUpdates } from './cityTickerData';

const route = (id, activity, y) => ({ journey: { id, activity }, paths: [[[0, y], [2000, y]]] });

test('finds overlaps only between different activities that share a stretch of route', () => {
  const overlaps = findOverlaps([
    route('walk', 'walking', 0),
    route('walk-two', 'walking', 0),
    route('run', 'running', 20),
    route('far', 'cycling', 50000),
  ]);
  expect(overlaps.map(({ a, b }) => [a.id, b.id])).toEqual([['walk', 'run'], ['walk-two', 'run']]);
  expect(overlaps[0].latitude).toBeCloseTo(0, 2);
});

test('interleaves lists so each kind recurs throughout the rotation', () => {
  expect(interleaveUpdates([['a1', 'a2'], ['b1', 'b2']])).toEqual(['a1', 'b1', 'a2', 'b2']);
});
