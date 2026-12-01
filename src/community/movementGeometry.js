import { lngLatToXY } from '@arcgis/core/geometry/support/webMercatorUtils.js';

// All tolerances are ground metres. Web Mercator units are stretched by 1 / cos(latitude),
// so they are converted with a scale factor derived from the routes themselves.
const EARTH_RADIUS = 6378137;
const SAMPLE_INTERVAL = 10;
const CONTACT_DISTANCE = 16;
const PARALLEL_ALIGNMENT = 0.82;
const MIN_RUN_SAMPLES = 3;
const RUN_BRIDGE = 4;
const EVENT_MERGE_DISTANCE = 40;
const DENSITY_SIGMA = 35;
const DENSITY_CELL = 12;
const DENSITY_MAX_SIDE = 1500;
const CLUSTER_PIXELS = 34;
const MIN_CLUSTER_DISTANCE = 14;
const ANALYSIS_CACHE_LIMIT = 8;
const JOURNEY_CACHE_LIMIT = 400;

const journeyCache = new Map();
const analysisCache = new Map();

function remember(cache, key, value, limit) {
  cache.delete(key);
  cache.set(key, value);
  if (cache.size > limit) cache.delete(cache.keys().next().value);
  return value;
}

function recall(cache, key) {
  if (!cache.has(key)) return undefined;
  const value = cache.get(key);
  cache.delete(key);
  cache.set(key, value);
  return value;
}

function projectPaths(geometries) {
  const paths = [];
  geometries.forEach((geometry) => {
    const geographic = geometry.spatialReference?.wkid === 4326;
    (geometry.paths || []).forEach((path) => {
      const points = [];
      path.forEach((point) => {
        const [x, y] = geographic ? lngLatToXY(point[0], point[1]) : point;
        if (Number.isFinite(x) && Number.isFinite(y)) points.push([x, y]);
      });
      if (points.length > 1) paths.push(points);
    });
  });
  return paths;
}

function fingerprint(paths) {
  let count = 0;
  let sumX = 0;
  let sumY = 0;
  paths.forEach((path) => path.forEach(([x, y]) => { count += 1; sumX += x; sumY += y; }));
  const first = paths[0]?.[0] || [];
  return `${paths.length}:${count}:${sumX.toFixed(1)}:${sumY.toFixed(1)}:${first[0]}:${first[1]}`;
}

// Walking the polyline by arc length gives every journey the same spatial sampling,
// whatever the recording frequency of its GPX file. Repeated coordinates add no length.
function resamplePath(points, step) {
  const clean = [];
  points.forEach((point) => {
    const last = clean[clean.length - 1];
    if (!last || last[0] !== point[0] || last[1] !== point[1]) clean.push(point);
  });
  if (clean.length < 2) return [];
  const samples = [{ x: clean[0][0], y: clean[0][1], s: 0 }];
  let travelled = 0;
  let next = step;
  for (let i = 1; i < clean.length; i += 1) {
    const [x1, y1] = clean[i - 1];
    const [x2, y2] = clean[i];
    const length = Math.hypot(x2 - x1, y2 - y1);
    while (next <= travelled + length) {
      const t = (next - travelled) / length;
      samples.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, s: next });
      next += step;
    }
    travelled += length;
  }
  if (travelled - samples[samples.length - 1].s > step * 0.25) {
    const [x, y] = clean[clean.length - 1];
    samples.push({ x, y, s: travelled });
  }
  if (samples.length < 2) return [];
  samples.forEach((sample, i) => {
    const before = samples[Math.max(0, i - 2)];
    const after = samples[Math.min(samples.length - 1, i + 2)];
    const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
    sample.tx = (after.x - before.x) / length;
    sample.ty = (after.y - before.y) / length;
    sample.w = (samples[Math.min(samples.length - 1, i + 1)].s - samples[Math.max(0, i - 1)].s) / 2 / step;
  });
  return samples;
}

const KERNEL_SIGMA = DENSITY_SIGMA / DENSITY_CELL;
const KERNEL_RADIUS = Math.ceil(KERNEL_SIGMA * 3);
const KERNEL_SIZE = KERNEL_RADIUS * 2 + 1;
const KERNEL = new Float32Array(KERNEL_SIZE * KERNEL_SIZE);
for (let dy = -KERNEL_RADIUS; dy <= KERNEL_RADIUS; dy += 1) {
  for (let dx = -KERNEL_RADIUS; dx <= KERNEL_RADIUS; dx += 1) {
    KERNEL[(dy + KERNEL_RADIUS) * KERNEL_SIZE + dx + KERNEL_RADIUS] = Math.exp(-(dx * dx + dy * dy) / (2 * KERNEL_SIGMA * KERNEL_SIGMA));
  }
}
// Response at the centre of a single straight pass, used to express a footprint in journeys.
const SINGLE_PASS = (DENSITY_SIGMA / SAMPLE_INTERVAL) * Math.sqrt(2 * Math.PI);

// One journey's smoothed footprint on a lattice shared by all journeys. A journey saturates at
// one unit however often it revisits a place, so summed footprints count distinct journeys.
function journeyFootprint(paths, cell) {
  const cells = paths.flatMap((path) => path.map((sample) => [Math.floor(sample.x / cell), Math.floor(sample.y / cell), sample.w]));
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  cells.forEach(([x, y]) => {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  });
  const cols = maxX - minX + 1 + KERNEL_RADIUS * 2;
  const rows = maxY - minY + 1 + KERNEL_RADIUS * 2;
  const scratch = new Float32Array(cols * rows);
  cells.forEach(([x, y, weight]) => {
    for (let dy = 0; dy < KERNEL_SIZE; dy += 1) {
      const row = (y - minY + dy) * cols + (x - minX);
      const kernelRow = dy * KERNEL_SIZE;
      for (let dx = 0; dx < KERNEL_SIZE; dx += 1) scratch[row + dx] += KERNEL[kernelRow + dx] * weight;
    }
  });
  const ix = [];
  const iy = [];
  const value = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const v = Math.min(1, scratch[row * cols + col] / SINGLE_PASS);
      if (v < 0.01) continue;
      ix.push(col + minX - KERNEL_RADIUS);
      iy.push(row + minY - KERNEL_RADIUS);
      value.push(v);
    }
  }
  return { ix: Int32Array.from(ix), iy: Int32Array.from(iy), value: Float32Array.from(value) };
}

function prepareJourney(geometries, k) {
  const paths = projectPaths(geometries);
  const key = `${fingerprint(paths)}|${k}`;
  const cached = recall(journeyCache, key);
  if (cached) return cached;
  const samples = paths.map((path) => resamplePath(path, SAMPLE_INTERVAL / k)).filter((path) => path.length);
  return remember(journeyCache, key, { key, samples, footprints: new Map() }, JOURNEY_CACHE_LIMIT);
}

function groundScale(routes) {
  let sum = 0;
  let count = 0;
  routes.forEach(({ geometries }) => projectPaths(geometries).forEach((path) => path.forEach(([, y]) => { sum += y; count += 1; })));
  return count ? Math.round((1 / Math.cosh(sum / count / EARTH_RADIUS)) * 1000) / 1000 : 1;
}

function cellKey(x, y) {
  return x * 4194304 + y;
}

function median(values) {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

function splitRuns(indices) {
  const runs = [];
  indices.forEach((index) => {
    const run = runs[runs.length - 1];
    if (run && index - run.last <= RUN_BRIDGE) {
      run.last = index;
      run.indices.push(index);
    } else runs.push({ first: index, last: index, indices: [index] });
  });
  return runs;
}

function isTerminal(sample) {
  return sample.i < 2 || sample.i > sample.length - 3;
}

function collectEvents(journeys, k) {
  const raw = [];
  const addEvent = (sample, other, a, b) => raw.push({ x: (sample.x + other.x) / 2, y: (sample.y + other.y) / 2, a, b });
  const push = (map, b, i) => {
    if (!map.has(b)) map.set(b, []);
    map.get(b).push(i);
  };
  journeys.forEach((journey, a) => journey.paths.forEach((path) => {
    const parallel = new Map();
    const crossing = new Map();
    path.forEach((sample, i) => {
      sample.parallel?.forEach((hit, b) => { if (b > a) push(parallel, b, i); });
      sample.cross?.forEach((hit, b) => { if (b > a && !sample.parallel?.has(b)) push(crossing, b, i); });
    });
    parallel.forEach((indices, b) => splitRuns(indices).forEach((run) => {
      const first = path[run.first];
      const last = path[run.last];
      if (run.last - run.first + 1 < MIN_RUN_SAMPLES) {
        const middle = path[run.indices[Math.floor(run.indices.length / 2)]];
        addEvent(middle, middle.parallel.get(b).o, a, b);
        return;
      }
      // A shared corridor is represented only by the junctions where its journeys join and leave.
      if (run.first >= 2 && !isTerminal(first.parallel.get(b).o)) addEvent(first, first.parallel.get(b).o, a, b);
      if (run.last <= path.length - 3 && !isTerminal(last.parallel.get(b).o)) addEvent(last, last.parallel.get(b).o, a, b);
    }));
    crossing.forEach((indices, b) => splitRuns(indices).forEach((run) => {
      const middle = path[run.indices[Math.floor(run.indices.length / 2)]];
      addEvent(middle, middle.cross.get(b).o, a, b);
    }));
  }));
  const kept = [];
  const perPair = new Map();
  const merge = EVENT_MERGE_DISTANCE / k;
  raw.forEach((item) => {
    const key = `${item.a}|${item.b}`;
    const existing = perPair.get(key) || [];
    if (existing.some((other) => Math.hypot(other.x - item.x, other.y - item.y) < merge)) return;
    existing.push(item);
    perPair.set(key, existing);
    kept.push(item);
  });
  return kept;
}

function buildDensity(journeys, k) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  journeys.forEach((journey) => journey.paths.forEach((path) => path.forEach(({ x, y }) => {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  })));
  if (!Number.isFinite(minX)) return null;
  const metres = Math.max(maxX - minX, maxY - minY) * k + DENSITY_SIGMA * 6;
  const cell = Math.max(DENSITY_CELL, Math.ceil(metres / DENSITY_MAX_SIDE / 4) * 4) / k;
  const footprints = journeys.map(({ prepared }) => {
    if (!prepared.footprints.has(cell)) prepared.footprints.set(cell, journeyFootprint(prepared.samples, cell));
    return prepared.footprints.get(cell);
  });
  let loX = Infinity;
  let hiX = -Infinity;
  let loY = Infinity;
  let hiY = -Infinity;
  footprints.forEach(({ ix, iy }) => {
    for (let i = 0; i < ix.length; i += 1) {
      loX = Math.min(loX, ix[i]); hiX = Math.max(hiX, ix[i]);
      loY = Math.min(loY, iy[i]); hiY = Math.max(hiY, iy[i]);
    }
  });
  if (!Number.isFinite(loX)) return null;
  const cols = hiX - loX + 1;
  const rows = hiY - loY + 1;
  const data = new Float32Array(cols * rows);
  footprints.forEach(({ ix, iy, value }) => {
    for (let i = 0; i < ix.length; i += 1) data[(iy[i] - loY) * cols + ix[i] - loX] += value[i];
  });
  let peak = 0;
  for (let i = 0; i < data.length; i += 1) if (data[i] > peak) peak = data[i];
  return { cols, rows, cell, xmin: loX * cell, ymin: loY * cell, xmax: (hiX + 1) * cell, ymax: (hiY + 1) * cell, data, peak };
}

// Everything expensive is memoised: resampled routes and density footprints per journey,
// and the contact, corridor, junction and density analysis per set of journeys.
export function analyzeMovement(routes) {
  const usable = routes.filter((route) => route.geometries?.length)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const k = groundScale(usable);
  const prepared = usable.map((route) => prepareJourney(route.geometries, k));
  const cacheKey = `${k}|${usable.map((route, i) => `${route.id}@${route.activity}@${prepared[i].key}`).join('|')}`;
  const cached = recall(analysisCache, cacheKey);
  if (cached) return cached;

  const contact = CONTACT_DISTANCE / k;
  const grid = new Map();
  const samples = [];
  const journeys = usable.map((route, j) => {
    const journey = { id: route.id, activity: route.activity, index: j, prepared: prepared[j], paths: [] };
    journey.paths = prepared[j].samples.map((path, p) => path.map((base, i) => {
      const sample = { x: base.x, y: base.y, tx: base.tx, ty: base.ty, w: base.w, j, p, i, length: path.length, parallel: null, cross: null, level: 1, owner: true };
      const key = cellKey(Math.floor(sample.x / contact), Math.floor(sample.y / contact));
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(sample);
      samples.push(sample);
      return sample;
    }));
    return journey;
  });

  samples.forEach((sample) => {
    const cx = Math.floor(sample.x / contact);
    const cy = Math.floor(sample.y / contact);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        (grid.get(cellKey(cx + dx, cy + dy)) || []).forEach((other) => {
          if (other.j === sample.j) return;
          const d2 = (sample.x - other.x) ** 2 + (sample.y - other.y) ** 2;
          if (d2 > contact * contact) return;
          const aligned = Math.abs(sample.tx * other.tx + sample.ty * other.ty) >= PARALLEL_ALIGNMENT;
          const field = aligned ? 'parallel' : 'cross';
          if (!sample[field]) sample[field] = new Map();
          const previous = sample[field].get(other.j);
          if (!previous || d2 < previous.d2) sample[field].set(other.j, { o: other, d2 });
        });
      }
    }
  });

  journeys.forEach((journey) => journey.paths.forEach((path) => {
    const raw = path.map((sample) => 1 + (sample.parallel?.size || 0));
    path.forEach((sample, i) => {
      sample.level = median(raw.slice(Math.max(0, i - 2), i + 3));
      sample.owner = !sample.parallel || [...sample.parallel.keys()].every((other) => other > sample.j);
    });
  }));

  const analysis = {
    k, journeys, samples, grid, contact, clusters: new Map(),
    byId: new Map(journeys.map((journey) => [journey.id, journey])),
    density: buildDensity(journeys, k),
    events: collectEvents(journeys, k),
    maxOverlap: samples.reduce((max, sample) => Math.max(max, sample.level), journeys.length ? 1 : 0),
  };
  return remember(analysisCache, cacheKey, analysis, ANALYSIS_CACHE_LIMIT);
}

// Clusters are memoised per half-octave of map resolution, so panning never recomputes them.
export function clusterConvergence(analysis, resolution) {
  const bucket = Number.isFinite(resolution) && resolution > 0 ? Math.round(Math.log2(resolution) * 2) : 0;
  const cached = analysis.clusters.get(bucket);
  if (cached) return cached;
  const radius = Math.max(2 ** (bucket / 2) * CLUSTER_PIXELS, MIN_CLUSTER_DISTANCE / analysis.k);
  const cells = new Map();
  analysis.events.forEach((item, index) => {
    const key = cellKey(Math.floor(item.x / radius), Math.floor(item.y / radius));
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(index);
  });
  const near = (item, callback) => {
    const cx = Math.floor(item.x / radius);
    const cy = Math.floor(item.y / radius);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        (cells.get(cellKey(cx + dx, cy + dy)) || []).forEach((index) => {
          const other = analysis.events[index];
          if (Math.hypot(other.x - item.x, other.y - item.y) <= radius) callback(index);
        });
      }
    }
  };
  const weight = analysis.events.map((item) => {
    const members = new Set([item.a, item.b]);
    near(item, (index) => { members.add(analysis.events[index].a); members.add(analysis.events[index].b); });
    return members.size;
  });
  const order = analysis.events.map((item, index) => index).sort((a, b) => weight[b] - weight[a] || a - b);
  const assigned = new Set();
  const nodes = [];
  order.forEach((seed) => {
    if (assigned.has(seed)) return;
    const members = [];
    near(analysis.events[seed], (index) => {
      if (assigned.has(index)) return;
      assigned.add(index);
      members.push(index);
    });
    const indices = new Set();
    let x = 0;
    let y = 0;
    members.forEach((index) => {
      const item = analysis.events[index];
      indices.add(item.a);
      indices.add(item.b);
      x += item.x;
      y += item.y;
    });
    const ordered = [...indices].sort((a, b) => a - b);
    nodes.push({
      id: `${Math.round(x / members.length)}:${Math.round(y / members.length)}`,
      x: x / members.length, y: y / members.length, radius,
      journeyIds: ordered.map((index) => analysis.journeys[index].id), count: ordered.length,
    });
  });
  nodes.sort((a, b) => a.count - b.count);
  analysis.clusters.set(bucket, nodes);
  return nodes;
}

export function nodeDiameter(count) {
  return Math.min(40, Math.max(12, 8.5 * Math.sqrt(count)));
}

export function corridorWidth(level, maxLevel) {
  return 2.5 + 19 * Math.min(1, (level - 1) / (Math.max(maxLevel, 4) - 1));
}

export function corridorMinimum(minOverlap) {
  return Math.max(2, minOverlap);
}

// Shared segments grouped by the number of distinct journeys on them. Each shared place is drawn
// once, along the route of its first journey, unless the segments of a single journey are requested.
export function corridorPaths(analysis, minOverlap, journeyId = null) {
  const minimum = corridorMinimum(minOverlap);
  const levels = new Map();
  analysis.journeys.forEach((journey) => {
    if (journeyId && journey.id !== journeyId) return;
    journey.paths.forEach((path) => {
      let run = null;
      const flush = () => {
        if (run && run.points.length > 1) {
          if (!levels.has(run.level)) levels.set(run.level, []);
          levels.get(run.level).push(run.points);
        }
        run = null;
      };
      path.forEach((sample) => {
        if (sample.level < minimum || !(journeyId || sample.owner)) { flush(); return; }
        if (run && run.level !== sample.level) {
          const joint = run.points[run.points.length - 1];
          flush();
          run = { level: sample.level, points: [joint] };
        }
        if (!run) run = { level: sample.level, points: [] };
        run.points.push([sample.x, sample.y]);
      });
      flush();
    });
  });
  return [...levels].sort(([a], [b]) => a - b).map(([level, paths]) => ({ level, paths }));
}

export function summarizeMovement(analysis, minOverlap, resolution) {
  const minimum = corridorMinimum(minOverlap);
  const shared = new Set();
  analysis.samples.forEach((sample) => { if (sample.level >= minimum) shared.add(analysis.journeys[sample.j].id); });
  return {
    journeyCount: analysis.journeys.length,
    maxOverlap: analysis.maxOverlap,
    sharedJourneyIds: [...shared],
    nodeCount: clusterConvergence(analysis, resolution).filter((node) => node.count >= minimum).length,
  };
}

export function findCorridorAt(analysis, x, y, tolerance, minOverlap) {
  const minimum = corridorMinimum(minOverlap);
  const reach = Math.ceil(tolerance / analysis.contact);
  const cx = Math.floor(x / analysis.contact);
  const cy = Math.floor(y / analysis.contact);
  let best = null;
  let bestDistance = tolerance;
  for (let dx = -reach; dx <= reach; dx += 1) {
    for (let dy = -reach; dy <= reach; dy += 1) {
      (analysis.grid.get(cellKey(cx + dx, cy + dy)) || []).forEach((sample) => {
        const distance = Math.hypot(sample.x - x, sample.y - y);
        if (sample.level >= minimum && distance <= bestDistance) { best = sample; bestDistance = distance; }
      });
    }
  }
  if (!best) return null;
  const ids = new Set([analysis.journeys[best.j].id]);
  best.parallel?.forEach((hit, other) => ids.add(analysis.journeys[other].id));
  return { x: best.x, y: best.y, level: best.level, journeyIds: [...ids] };
}

// The tolerance is a distance in map units, or a function of the node for size-dependent hit areas.
export function findNodeAt(nodes, x, y, tolerance) {
  let best = null;
  let bestDistance = Infinity;
  nodes.forEach((node) => {
    const distance = Math.hypot(node.x - x, node.y - y);
    const reach = typeof tolerance === 'function' ? tolerance(node) : tolerance;
    if (distance <= reach && distance < bestDistance) { best = node; bestDistance = distance; }
  });
  return best;
}

const RAMP = [
  [0, 243, 237, 224, 0],
  [0.12, 226, 212, 137, 60],
  [0.4, 222, 163, 105, 125],
  [0.7, 214, 109, 100, 165],
  [1, 84, 76, 128, 200],
];
const RAMP_STEPS = 256;
const RAMP_TABLE = Array.from({ length: RAMP_STEPS + 1 }, (_, step) => {
  const t = step / RAMP_STEPS;
  let i = 1;
  while (i < RAMP.length - 1 && t > RAMP[i][0]) i += 1;
  const [t0, ...from] = RAMP[i - 1];
  const [t1, ...to] = RAMP[i];
  const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  return from.map((value, channel) => value + (to[channel] - value) * f);
});

// RGBA pixels, top row first. Cells below the overlap threshold fade out rather than being clipped.
export function colorizeDensity(density, { intensity = 1, minOverlap = 1 } = {}) {
  const { cols, rows, data, peak } = density;
  const pixels = new Uint8ClampedArray(cols * rows * 4);
  const reference = Math.max(2, peak * 0.85);
  const floor = Math.max(0, minOverlap - 1);
  for (let row = 0; row < rows; row += 1) {
    const target = (rows - 1 - row) * cols;
    for (let col = 0; col < cols; col += 1) {
      const value = data[row * cols + col];
      const gate = floor ? Math.min(1, Math.max(0, (value - floor) / 0.9)) : 1;
      if (gate <= 0 || value <= 0) continue;
      const t = Math.min(1, (value / reference) * intensity) ** 0.85;
      const [r, g, b, a] = RAMP_TABLE[Math.round(t * RAMP_STEPS)];
      const offset = (target + col) * 4;
      pixels[offset] = r;
      pixels[offset + 1] = g;
      pixels[offset + 2] = b;
      pixels[offset + 3] = a * gate;
    }
  }
  return pixels;
}
