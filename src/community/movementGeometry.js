import { lngLatToXY } from '@arcgis/core/geometry/support/webMercatorUtils.js';

// Web Mercator distances are approximate; at Bloomington these are about 15m apart.
const SAMPLE_LENGTH = 20;
const NEIGHBOR_DISTANCE = 30;
const NODE_SPACING = 60;

function cellKey(x, y) {
  return `${Math.floor(x / NEIGHBOR_DISTANCE)},${Math.floor(y / NEIGHBOR_DISTANCE)}`;
}

export function analyzeMovement(routes) {
  const samples = [];
  const paths = [];
  const cells = new Map();
  routes.forEach(({ id, geometries }) => {
    geometries.forEach((geometry) => {
      const geographic = geometry.spatialReference?.wkid === 4326;
      (geometry.paths || []).forEach((path) => {
        const points = geographic ? path.map(([x, y]) => lngLatToXY(x, y)) : path;
        const pathSamples = [];
        for (let i = 1; i < points.length; i += 1) {
          const [x1, y1] = points[i - 1];
          const [x2, y2] = points[i];
          if (![x1, y1, x2, y2].every(Number.isFinite)) continue;
          const length = Math.hypot(x2 - x1, y2 - y1);
          if (!length) continue;
          const steps = Math.ceil(length / SAMPLE_LENGTH);
          for (let step = 0; step < steps; step += 1) {
            const start = step / steps;
            const end = (step + 1) / steps;
            const a = [x1 + (x2 - x1) * start, y1 + (y2 - y1) * start];
            const b = [x1 + (x2 - x1) * end, y1 + (y2 - y1) * end];
            const sample = { id, a, b, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, ux: (x2 - x1) / length, uy: (y2 - y1) / length };
            const key = cellKey(sample.x, sample.y);
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push(sample);
            samples.push(sample);
            pathSamples.push(sample);
          }
        }
        if (pathSamples.length) paths.push(pathSamples);
      });
    });
  });

  samples.forEach((sample) => {
    const journeys = new Set([sample.id]);
    const parallel = new Set([sample.id]);
    let crossing = false;
    const cellX = Math.floor(sample.x / NEIGHBOR_DISTANCE);
    const cellY = Math.floor(sample.y / NEIGHBOR_DISTANCE);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        (cells.get(`${cellX + dx},${cellY + dy}`) || []).forEach((other) => {
          if (sample.id === other.id || Math.hypot(sample.x - other.x, sample.y - other.y) > NEIGHBOR_DISTANCE) return;
          journeys.add(other.id);
          const alignment = Math.abs(sample.ux * other.ux + sample.uy * other.uy);
          if (alignment >= 0.87) parallel.add(other.id);
          else crossing = true;
        });
      }
    }
    sample.density = journeys.size;
    sample.corridors = parallel.size;
    sample.crossing = crossing;
  });

  const candidates = samples.filter((sample) => sample.crossing);
  paths.forEach((path) => {
    path.forEach((sample, index) => {
      if (sample.corridors < 2) return;
      if ((index === 0 || path[index - 1].corridors < 2) || (index === path.length - 1 || path[index + 1].corridors < 2)) {
        candidates.push(sample);
      }
    });
  });
  const nodes = [];
  const nodeCells = new Map();
  candidates.sort((a, b) => b.density - a.density).forEach((sample) => {
    const x = Math.floor(sample.x / NODE_SPACING);
    const y = Math.floor(sample.y / NODE_SPACING);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        if ((nodeCells.get(`${x + dx},${y + dy}`) || []).some((node) => Math.hypot(node.x - sample.x, node.y - sample.y) < NODE_SPACING)) return;
      }
    }
    const node = { x: sample.x, y: sample.y, density: sample.density };
    const key = `${x},${y}`;
    if (!nodeCells.has(key)) nodeCells.set(key, []);
    nodeCells.get(key).push(node);
    nodes.push(node);
  });
  return { samples, nodes };
}
