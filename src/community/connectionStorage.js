export const CONNECTIONS_KEY = 'eyes-of-bloomington:connections';

export function newConnectionState() {
  return {
    guide: { connected: false, lastSync: null, selected: [], stored: [] },
    platforms: { strava: { connected: false, lastSync: null }, garmin: { connected: false, lastSync: null } },
    preferences: { importJourneys: false, guideToActivity: false, archiveToGuide: false, importPhotos: false },
    log: [],
  };
}

const isDate = (value) => value === null || (typeof value === 'string' && !Number.isNaN(Date.parse(value)));
const isConnection = (value) => value && typeof value.connected === 'boolean' && isDate(value.lastSync);
const isIds = (value) => Array.isArray(value) && value.every((id) => typeof id === 'string');

export function readConnectionState() {
  try {
    const raw = localStorage.getItem(CONNECTIONS_KEY);
    if (!raw) return { data: newConnectionState(), error: '', locked: false };
    const data = JSON.parse(raw);
    const defaults = newConnectionState();
    if (!data || !isConnection(data.guide) || !isIds(data.guide.selected) || !isIds(data.guide.stored)
      || !isConnection(data.platforms?.strava) || !isConnection(data.platforms?.garmin)
      || !data.preferences || Object.keys(defaults.preferences).some((key) => typeof data.preferences[key] !== 'boolean')
      || !Array.isArray(data.log) || data.log.some((entry) => !entry || typeof entry.id !== 'string'
        || typeof entry.message !== 'string' || !isDate(entry.at) || entry.at === null
        || ![null, 'walking', 'running', 'cycling'].includes(entry.activity))) {
      throw new Error('Saved connection data is invalid.');
    }
    return { data, error: '', locked: false };
  } catch (error) {
    console.error('Unable to load connection settings.', error);
    return { data: newConnectionState(), error: 'Connection settings could not be loaded. Changes are disabled to protect saved data.', locked: true };
  }
}
