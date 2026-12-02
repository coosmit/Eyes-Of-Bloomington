import { traceMarkers } from './traceMarkers';

export const TRACE_DISCOVERIES_KEY = 'eyes-of-bloomington:trace-discoveries';
const validMarkerIds = new Set(traceMarkers.map(({ id }) => id));

export function readTraceDiscoveries() {
  try {
    const saved = window.localStorage.getItem(TRACE_DISCOVERIES_KEY);
    if (!saved) return { ids: [], error: '' };
    const ids = JSON.parse(saved);
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && validMarkerIds.has(id))) {
      throw new Error('Saved Trace discoveries must be a list of registered marker IDs.');
    }
    return { ids: [...new Set(ids)], error: '' };
  } catch (error) {
    console.error('Unable to load saved Trace discoveries.', error);
    return { ids: [], error: 'Saved Trace discoveries could not be loaded from this browser.' };
  }
}

export function saveTraceDiscovery(id, currentIds) {
  if (!validMarkerIds.has(id)) throw new Error(`Unknown Trace Marker: ${id}`);
  const ids = [...new Set([...currentIds, id])];
  window.localStorage.setItem(TRACE_DISCOVERIES_KEY, JSON.stringify(ids));
  return ids;
}
