import { describe, expect, it } from 'vitest';
import { parseGPX } from './gpx';

describe('GPX import', () => {
  it('reads separate track segments, routes and the first recorded date', () => {
    const result = parseGPX(`<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>
      <trkpt lat="39.1" lon="-86.5"><time>2024-05-01T10:00:00Z</time></trkpt><trkpt lat="39.2" lon="-86.6"/>
      </trkseg></trk><rte><rtept lat="39.3" lon="-86.7"/><rtept lat="39.4" lon="-86.8"/></rte></gpx>`);
    expect(result.paths).toEqual([[[-86.5, 39.1], [-86.6, 39.2]], [[-86.7, 39.3], [-86.8, 39.4]]]);
    expect(result.date).toBe('2024-05-01');
  });
  it('rejects invalid XML, coordinates and empty routes', () => {
    expect(() => parseGPX('<gpx>')).toThrow();
    expect(() => parseGPX('<gpx><trk><trkseg><trkpt lat="91" lon="0"/></trkseg></trk></gpx>')).toThrow(/coordinate/);
    expect(() => parseGPX('<gpx><wpt lat="1" lon="2"/></gpx>')).toThrow(/route or track/);
  });
});
