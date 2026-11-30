const ACTIVITY_LABELS = { walking: 'Walking', running: 'Running', cycling: 'Cycling' };
const EARTH_RADIUS = 6378137;
const CELL_SIZE = 150;
const STEP_SIZE = 60;
const MIN_SHARED_CELLS = 4;
const MAX_OVERLAPS = 6;

const journeyPath = (id) => `/community/journey/${encodeURIComponent(id)}`;

export function featuredUpdates(featured) {
  return featured.map(({ id, title, person, distance, movingTime }) => ({
    id: `featured-${id}`,
    kind: 'FEATURED LOCATION',
    activities: [id],
    place: title,
    detail: [person, distance, movingTime].filter(Boolean).join(' · '),
    path: `/${id}/story`,
  }));
}

export function archiveUpdates(journeys) {
  return journeys
    .filter((journey) => !journey.isCaseStudy && ACTIVITY_LABELS[journey.activity])
    .map((journey) => ({
      id: `archive-${journey.id}`,
      kind: 'ARCHIVE ENTRY',
      activities: [journey.activity],
      place: journey.title,
      detail: `${journey.person} · ${ACTIVITY_LABELS[journey.activity]}`,
      path: journeyPath(journey.id),
    }));
}

function formatClock(localTimestamp) {
  const match = /T(\d{2}):(\d{2})/.exec(localTimestamp || '');
  if (!match) return null;
  const hours = Number(match[1]);
  return `${hours % 12 || 12}:${match[2]} ${hours < 12 ? 'AM' : 'PM'}`;
}

export function observationUpdates(assets) {
  return Object.entries(assets?.journeys || {})
    .filter(([activity, journey]) => ACTIVITY_LABELS[activity] && journey.photos?.length)
    .map(([activity, journey]) => {
      const times = journey.photos.map((photo) => photo.capturedAtLocal).filter(Boolean).sort();
      const first = formatClock(times[0]);
      const last = formatClock(times[times.length - 1]);
      const count = journey.photos.length;
      const span = first && last && first !== last ? `${first} – ${last}` : first;
      return {
        id: `observation-${activity}`,
        kind: 'PARTICIPANT OBSERVATION',
        activities: [activity],
        place: journey.title,
        detail: `${journey.person} documented ${count} ${count === 1 ? 'moment' : 'moments'}${span ? ` · ${span}` : ''}`,
        path: `/${activity}/story`,
      };
    });
}

function routeCells(paths) {
  const cells = new Set();
  const add = (x, y) => cells.add(`${Math.floor(x / CELL_SIZE)},${Math.floor(y / CELL_SIZE)}`);
  paths.forEach((path) => {
    path.forEach(([x, y], index) => {
      add(x, y);
      if (!index) return;
      const [px, py] = path[index - 1];
      const steps = Math.ceil(Math.hypot(x - px, y - py) / STEP_SIZE);
      for (let step = 1; step < steps; step += 1) add(px + ((x - px) * step) / steps, py + ((y - py) * step) / steps);
    });
  });
  return cells;
}

function toLatLng(x, y) {
  return {
    longitude: (x / EARTH_RADIUS) * (180 / Math.PI),
    latitude: (2 * Math.atan(Math.exp(y / EARTH_RADIUS)) - Math.PI / 2) * (180 / Math.PI),
  };
}

// Routes are Web Mercator polylines; two routes overlap where they pass through the same ~150 m cells.
export function findOverlaps(routes) {
  const prepared = routes.map((route) => ({ ...route, cells: routeCells(route.paths) }));
  const overlaps = [];
  for (let i = 0; i < prepared.length; i += 1) {
    for (let j = i + 1; j < prepared.length; j += 1) {
      const [a, b] = [prepared[i], prepared[j]];
      if (a.journey.activity === b.journey.activity) continue;
      const shared = [...a.cells].filter((cell) => b.cells.has(cell));
      if (shared.length < MIN_SHARED_CELLS) continue;
      const centers = shared.map((cell) => cell.split(',').map((value) => (Number(value) + 0.5) * CELL_SIZE));
      const x = centers.reduce((sum, [cx]) => sum + cx, 0) / centers.length;
      const y = centers.reduce((sum, [, cy]) => sum + cy, 0) / centers.length;
      overlaps.push({ a: a.journey, b: b.journey, shared: shared.length, ...toLatLng(x, y) });
    }
  }
  overlaps.sort((left, right) => right.shared - left.shared);
  const uses = new Map();
  return overlaps.filter(({ a, b }) => {
    if ((uses.get(a.id) || 0) >= 2 || (uses.get(b.id) || 0) >= 2) return false;
    uses.set(a.id, (uses.get(a.id) || 0) + 1);
    uses.set(b.id, (uses.get(b.id) || 0) + 1);
    return true;
  }).slice(0, MAX_OVERLAPS);
}

export function overlapUpdates(overlaps) {
  return overlaps.map(({ a, b, latitude, longitude }) => ({
    id: `overlap-${a.id}-${b.id}`,
    kind: 'PERSPECTIVE OVERLAP',
    activities: [a.activity, b.activity],
    place: `${a.title} + ${b.title}`,
    detail: `${a.person} + ${b.person} · ${latitude.toFixed(3)}° N ${Math.abs(longitude).toFixed(3)}° W`,
    path: journeyPath(a.id),
  }));
}

// Merges lists by relative position so every kind of update keeps appearing throughout the rotation.
export function interleaveUpdates(lists) {
  return lists
    .flatMap((list, listIndex) => list.map((update, index) => ({
      update,
      position: (index + (listIndex + 1) / (lists.length + 1)) / list.length,
    })))
    .sort((left, right) => left.position - right.position)
    .map(({ update }) => update);
}
