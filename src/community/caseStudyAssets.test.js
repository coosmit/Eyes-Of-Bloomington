import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import assets from './caseStudyAssets.json';

describe('case-study asset audit', () => {
  it('connects each local photo to its existing ArcGIS attachment without replacing marker geometry', () => {
    for (const journey of Object.values(assets.journeys)) {
      expect(journey.route.geojson.features.length).toBeGreaterThan(0);
      expect(journey.markers.features.length).toBeGreaterThan(0);
      expect(journey.photos.length).toBeGreaterThan(0);
      for (const photo of journey.photos) {
        expect(existsSync(resolve('public', decodeURIComponent(photo.url.slice(1))))).toBe(true);
        expect(photo.location.latitude).toBeGreaterThanOrEqual(-90);
        expect(photo.location.latitude).toBeLessThanOrEqual(90);
        expect(photo.location.longitude).toBeGreaterThanOrEqual(-180);
        expect(photo.location.longitude).toBeLessThanOrEqual(180);
        expect(photo.capturedAtLocal).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
        expect(photo.markerObjectIds.length).toBeGreaterThan(0);
        for (const objectId of photo.markerObjectIds) {
          const marker = journey.markers.features.find((feature) => feature.attributes.OBJECTID === objectId);
          expect(marker.attachments.some((attachment) => attachment.name === photo.filename)).toBe(true);
          expect(Number.isFinite(marker.geometry.x) && Number.isFinite(marker.geometry.y)).toBe(true);
        }
      }
    }
  });

  it('uses the verified export with consistent timestamps for each linked marker', () => {
    const exported = JSON.parse(readFileSync('public/Photos/Data/calibrated-journey-assets.json', 'utf8'));
    expect(assets).toEqual(exported);
    for (const journey of Object.values(assets.journeys)) {
      expect(journey.video.provider).toBe('vimeo');
      expect(journey.video.url).toMatch(/^https:\/\/vimeo\.com\/\d+/);
      for (const item of [...journey.photos, ...journey.markers.features]) {
        expect(item.videoTimeStatus).toBe('verified');
        expect(Number.isFinite(item.videoTimeSeconds) && item.videoTimeSeconds >= 0).toBe(true);
      }
      for (const photo of journey.photos) {
        for (const id of photo.markerObjectIds) {
          expect(journey.markers.features.find((marker) => marker.attributes.OBJECTID === id).videoTimeSeconds).toBe(photo.videoTimeSeconds);
        }
      }
    }
  });
});
