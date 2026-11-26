export const WEB_MAP_ITEM_ID = 'fc684cffe014422090d640cbffb97458';

export const CASE_STUDIES = {
  '1a20b19f26a-layer-66': {
    activity: 'walking', person: 'Tracy', title: "Tracy's Past", photoId: '1a20b1a5356-layer-67',
  },
  '1a20b1b7ca9-layer-68': {
    activity: 'running', person: 'Oliver', title: "Runner's Circle", photoId: '1a20b1bd1d0-layer-69',
  },
  '1a20b1d1511-layer-70': {
    activity: 'cycling', person: 'Don', title: 'My Beautiful Commute', photoId: '1a20b1d7d43-layer-71',
  },
};

const LEGACY_ROUTE_ACTIVITIES = {
  '1a210c79941-layer-8': 'cycling',
  '1a210c843e8-layer-9': 'cycling',
};

export function normalizeActivity(value) {
  const name = (value || '').trim().toLowerCase();
  if (['walk', 'walking'].includes(name)) return 'walking';
  if (['run', 'running'].includes(name)) return 'running';
  if (['bike', 'biking', 'bicycle', 'cyclist', 'cycling'].includes(name)) return 'cycling';
  return null;
}

export function discoverJourneys(layers) {
  const journeys = [];
  const visit = (layer, groupActivity = null) => {
    if (layer.layers) {
      const activity = normalizeActivity(layer.title) || groupActivity;
      layer.layers.forEach((child) => visit(child, activity));
      return;
    }
    const original = CASE_STUDIES[layer.id];
    if (!original && !groupActivity && !LEGACY_ROUTE_ACTIVITIES[layer.id]) return;
    const parts = (layer.title || '').split('/').map((part) => part.trim());
    const activity = original?.activity || groupActivity || LEGACY_ROUTE_ACTIVITIES[layer.id];
    journeys.push({
      id: layer.id,
      layer,
      activity,
      person: original?.person || (parts.length >= 3 && parts[1]) || 'Unknown participant',
      title: original?.title || (parts.length >= 3 && parts.slice(2).join(' / ')) || layer.title || 'Untitled journey',
      photoId: original?.photoId || null,
      isCaseStudy: Boolean(original),
    });
  };
  layers.forEach((layer) => visit(layer));
  return journeys;
}

export function previewPaths(geometries) {
  const paths = geometries.flatMap((geometry) => geometry?.paths || [])
    .map((path) => path.filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1])))
    .filter((path) => path.length > 1);
  const points = paths.flat();
  if (!points.length) return [];
  const { minX, maxX, minY, maxY } = points.reduce((bounds, [x, y]) => ({
    minX: Math.min(bounds.minX, x), maxX: Math.max(bounds.maxX, x),
    minY: Math.min(bounds.minY, y), maxY: Math.max(bounds.maxY, y),
  }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
  const scale = Math.min(180 / (maxX - minX || 1), 100 / (maxY - minY || 1));
  const offsetX = (200 - (maxX - minX) * scale) / 2;
  const offsetY = (120 - (maxY - minY) * scale) / 2;
  return paths.map((path) => path.map(([x, y], index) =>
    `${index ? 'L' : 'M'}${(offsetX + (x - minX) * scale).toFixed(1)} ${(offsetY + (maxY - y) * scale).toFixed(1)}`,
  ).join(' '));
}
