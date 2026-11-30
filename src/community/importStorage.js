const KEY = 'eyes-of-bloomington:imported-journeys';
const DB = 'eyes-of-bloomington-imports';

function validRoute(paths) {
  return Array.isArray(paths) && paths.length > 0 && paths.every((path) => Array.isArray(path) && path.length >= 2
    && path.every((point) => Array.isArray(point) && point.length === 2
      && Number.isFinite(point[0]) && Math.abs(point[0]) <= 180 && Number.isFinite(point[1]) && Math.abs(point[1]) <= 90));
}

function validMarkers(markers) {
  return Array.isArray(markers) && markers.every((marker) => marker && typeof marker.id === 'string'
    && typeof marker.observation === 'string'
    && (marker.location == null || (Array.isArray(marker.location) && marker.location.length === 2
      && Number.isFinite(marker.location[0]) && Math.abs(marker.location[0]) <= 180
      && Number.isFinite(marker.location[1]) && Math.abs(marker.location[1]) <= 90)));
}

function validInformation(entry) {
  return typeof entry.name === 'string' && typeof entry.date === 'string' && typeof entry.description === 'string'
    && ['walking', 'running', 'cycling'].includes(entry.activity);
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('assets');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('The local journey database is blocked by another tab.'));
  });
}

async function assetsRequest(mode, operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('assets', mode);
    const request = operation(transaction.objectStore('assets'));
    transaction.oncomplete = () => { db.close(); resolve(request.result); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
    transaction.onabort = () => { db.close(); reject(transaction.error || new Error('Local storage transaction was aborted.')); };
  });
}

export async function loadImports() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  const metadata = JSON.parse(raw);
  if (!Array.isArray(metadata) || metadata.some((entry) => !entry || typeof entry.id !== 'string' || typeof entry.assetKey !== 'string' || !validInformation(entry))) {
    throw new Error('Saved journey metadata is invalid.');
  }
  return Promise.all(metadata.map(async (entry) => {
    const assets = await assetsRequest('readonly', (store) => store.get(entry.assetKey));
    if (!assets || !validRoute(assets.paths) || !validMarkers(assets.markers)
      || (assets.shared && (!validInformation(assets.shared) || !validRoute(assets.shared.paths) || !validMarkers(assets.shared.markers)))) {
      throw new Error(`The saved files for "${entry.name}" are unavailable or invalid.`);
    }
    return { ...entry, ...assets };
  }));
}

export async function saveImport(journey, current) {
  const assetKey = `${journey.id}:${crypto.randomUUID()}`;
  const { paths, file, markers, shared, ...metadata } = journey;
  await assetsRequest('readwrite', (store) => store.put({ paths, file, markers, shared }, assetKey));
  const entry = { ...metadata, assetKey };
  const next = [entry, ...current.filter((item) => item.id !== journey.id).map(({ paths: p, file: f, markers: m, shared: s, ...item }) => item)];
  localStorage.setItem(KEY, JSON.stringify(next));
  const previous = current.find((item) => item.id === journey.id);
  if (previous?.assetKey) {
    try {
      await assetsRequest('readwrite', (store) => store.delete(previous.assetKey));
    } catch (error) {
      console.error('Unable to remove the previous local journey files.', error);
    }
  }
  return { ...entry, paths, file, markers, shared };
}
