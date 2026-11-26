import { geodesicLength } from '@arcgis/core/geometry/geometryEngine';
import { previewPaths } from './journeys';

export async function loadJourneyGeometry(journey) {
  await journey.layer.load();
  const query = journey.layer.createQuery();
  query.returnGeometry = true;
  query.outFields = [];
  query.outSpatialReference = { wkid: 3857 };
  query.num = 1000;
  query.start = 0;
  const geometries = [];
  let result;
  do {
    result = await journey.layer.queryFeatures(query);
    geometries.push(...result.features.map((feature) => feature.geometry).filter((geometry) => geometry?.type === 'polyline'));
    if (result.exceededTransferLimit && !result.features.length) throw new Error('Route geometry paging returned no features.');
    query.start += result.features.length;
  } while (result.exceededTransferLimit);
  if (!geometries.length) throw new Error('No route geometry was returned.');
  const distance = geometries.reduce((total, geometry) => total + geodesicLength(geometry, 'miles'), 0);
  return { geometries, preview: previewPaths(geometries), distance: Number.isFinite(distance) ? distance : null };
}
