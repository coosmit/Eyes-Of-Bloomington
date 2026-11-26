export const CALIBRATION_STORAGE_KEY = 'eyes-of-bloomington:timestamp-calibration:v1';

export function validateInventory(inventory) {
  for (const [activity, journey] of Object.entries(inventory.journeys)) {
    const markers = new Set(journey.markers.features.map((marker) => marker.attributes.OBJECTID));
    const used = new Set();
    for (const photo of journey.photos) {
      if (!photo.markerObjectIds.length) throw new Error(`${activity}: ${photo.filename} has no associated marker.`);
      for (const id of photo.markerObjectIds) {
        if (!markers.has(id) || used.has(id)) throw new Error(`${activity}: marker ${id} is missing or associated with multiple photos.`);
        used.add(id);
      }
    }
    if (used.size !== markers.size) throw new Error(`${activity}: some markers have no associated photo.`);
  }
}

function calibrationSources(inventory) {
  return Object.fromEntries(Object.entries(inventory.journeys).map(([activity, journey]) => [
    activity, {
      videoUrl: journey.video.url,
      routeLayerId: journey.route.layerId,
      markerLayerId: journey.markers.layerId,
      photos: Object.fromEntries(journey.photos.map((photo) => [photo.filename, photo.markerObjectIds])),
      markers: Object.fromEntries(journey.markers.features.map((marker) => [marker.attributes.OBJECTID, marker.attributes.GlobalID])),
    },
  ]));
}

export function readCalibration(storage, inventory) {
  const initial = Object.fromEntries(Object.entries(inventory.journeys).map(([activity, journey]) => [
    activity, Object.fromEntries(journey.photos
      .filter((photo) => photo.videoTimeStatus === 'verified' && Number.isFinite(photo.videoTimeSeconds) && photo.videoTimeSeconds >= 0)
      .map((photo) => [photo.filename, photo.videoTimeSeconds])),
  ]));
  const raw = storage.getItem(CALIBRATION_STORAGE_KEY);
  if (raw === null) return initial;
  const data = JSON.parse(raw);
  if (!data || data.version !== 1 || !data.assignments || typeof data.assignments !== 'object' || Array.isArray(data.assignments)) {
    throw new Error('Unsupported or invalid saved calibration data.');
  }
  if (JSON.stringify(data.sources) !== JSON.stringify(calibrationSources(inventory))) {
    throw new Error('Saved calibration refers to different videos or map assets.');
  }
  for (const [activity, assignments] of Object.entries(data.assignments)) {
    const journey = inventory.journeys[activity];
    if (!journey || !assignments || typeof assignments !== 'object' || Array.isArray(assignments)) {
      throw new Error('Saved calibration refers to an unknown journey.');
    }
    const filenames = new Set(journey.photos.map((photo) => photo.filename));
    for (const [filename, time] of Object.entries(assignments)) {
      if (!filenames.has(filename) || !Number.isFinite(time) || time < 0) {
        throw new Error(`Saved calibration contains an invalid assignment for ${filename}.`);
      }
    }
  }
  for (const [activity, assignments] of Object.entries(data.assignments)) {
    initial[activity] = { ...initial[activity], ...assignments };
  }
  return initial;
}

export function saveCalibration(storage, inventory, assignments) {
  storage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify({ version: 1, sources: calibrationSources(inventory), assignments }));
}

export function exportCalibration(inventory, assignments) {
  validateInventory(inventory);
  const journeys = Object.fromEntries(Object.entries(inventory.journeys).map(([activity, journey]) => {
    const markerTimes = new Map();
    const photos = journey.photos.map((photo) => {
      const time = assignments[activity]?.[photo.filename];
      if (!Number.isFinite(time) || time < 0) throw new Error(`Missing verified timestamp for ${activity}: ${photo.filename}.`);
      photo.markerObjectIds.forEach((id) => markerTimes.set(id, time));
      return { ...photo, videoTimeSeconds: time, videoTimeStatus: 'verified' };
    });
    const features = journey.markers.features.map((marker) => ({
      ...marker, videoTimeSeconds: markerTimes.get(marker.attributes.OBJECTID), videoTimeStatus: 'verified',
    }));
    return [activity, { ...journey, photos, markers: { ...journey.markers, features } }];
  }));
  return { ...inventory, journeys };
}
