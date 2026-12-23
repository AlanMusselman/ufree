import { describe, expect, it } from 'vitest';
import {
  calculateBearingCompass,
  computeRangefinderReadout,
  getTileGridForCenter,
  haversineDistanceFt,
  offsetCoordsByFeet,
  projectPointToMap,
  unprojectMapTap,
} from '../geoEngine';
import { parseOverpassCourses } from '../osmCourses';

describe('geoEngine & osmCourses', () => {
  it('computes accurate Haversine distances and compass bearings', () => {
    const start = { lat: 36.9964, lon: -122.0012 };
    const dest = offsetCoordsByFeet(start.lat, start.lon, 300, 0);
    const distFt = haversineDistanceFt(start.lat, start.lon, dest.latitude, dest.longitude);

    expect(distFt).toBeGreaterThan(295);
    expect(distFt).toBeLessThan(305);
    expect(calculateBearingCompass(start.lat, start.lon, dest.latitude, dest.longitude)).toBe('N');

    const eastDest = offsetCoordsByFeet(start.lat, start.lon, 0, 200);
    expect(calculateBearingCompass(start.lat, start.lon, eastDest.latitude, eastDest.longitude)).toBe('E');
  });

  it('parses OpenStreetMap Overpass elements, deduplicates, and sorts by distance', () => {
    const payload = {
      elements: [
        {
          id: 1,
          type: 'way',
          center: { lat: 37.1, lon: -122.0 },
          tags: { name: 'Far Course', holes: '27', 'addr:city': 'Aptos', 'addr:state': 'CA' },
        },
        {
          id: 2,
          type: 'node',
          lat: 37.001,
          lon: -122.001,
          tags: { name: 'DeLaveaga DGC', holes: '18' },
        },
        {
          id: 3,
          type: 'node',
          lat: 37.002,
          lon: -122.002,
          tags: { name: 'DeLaveaga DGC' }, // duplicate
        },
      ],
    };

    const parsed = parseOverpassCourses(payload, 36.9964, -122.0012);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].name).toBe('DeLaveaga DGC');
    expect(parsed[0].holeCount).toBe(18);
    expect(parsed[1].name).toBe('Far Course');
    expect(parsed[1].holeCount).toBe(27);
    expect(parsed[1].location).toBe('Aptos, CA');
    expect(parsed[1].distanceMiles).toBeGreaterThan(parsed[0].distanceMiles);
  });

  it('inverts Web Mercator map projection and builds tile grid + rangefinder readout', () => {
    const center = { lat: 36.9964, lon: -122.0012 };
    const tiles = getTileGridForCenter(center, 18, 360, 310);
    expect(tiles.length).toBeGreaterThanOrEqual(4);

    const tee = { lat: 36.99605, lon: -122.00155 };
    const basket = { lat: 36.99675, lon: -122.00099 };
    const teePx = projectPointToMap(tee, center, 18, 360, 310);
    const roundTrip = unprojectMapTap(teePx.x, teePx.y, center, 18, 360, 310);
    expect(Math.abs(roundTrip.lat - tee.lat)).toBeLessThan(0.00002);
    expect(Math.abs(roundTrip.lon - tee.lon)).toBeLessThan(0.00002);

    const readout = computeRangefinderReadout(tee, tee, basket);
    expect(readout.teeToPinFt).toBeGreaterThan(280);
    expect(readout.teeToPinFt).toBeLessThan(330);
    expect(readout.playerToPinFt).toBe(readout.teeToPinFt);
    expect(readout.playerToTeeFt).toBe(0);
    expect(readout.bearingToPin).toBeTruthy();
  });
});
