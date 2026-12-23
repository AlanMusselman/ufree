import { GeoPoint } from '../types/models';

const EARTH_RADIUS_M = 6371000;
const METERS_TO_FEET = 3.28084;
const FEET_TO_MILES = 1 / 5280;
const TILE_SIZE = 256;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceFt(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const meters = EARTH_RADIUS_M * c;
  return Math.round(meters * METERS_TO_FEET * 10) / 10;
}

export function haversineDistanceMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  return Math.round(haversineDistanceFt(lat1, lon1, lat2, lon2) * FEET_TO_MILES * 10) / 10;
}

const COMPASS_DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function calculateBearingCompass(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): string {
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const deltaLambda = toRad(lon2 - lon1);

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

  const bearingDeg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const idx = Math.round(bearingDeg / 45) % 8;
  return COMPASS_DIRS[idx];
}

export function offsetCoordsByFeet(
  lat: number,
  lon: number,
  feetNorth: number,
  feetEast: number
): { latitude: number; longitude: number } {
  const metersNorth = feetNorth / METERS_TO_FEET;
  const metersEast = feetEast / METERS_TO_FEET;
  const dLat = (metersNorth / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLon =
    (metersEast / (EARTH_RADIUS_M * Math.cos(toRad(lat)))) * (180 / Math.PI);
  return {
    latitude: lat + dLat,
    longitude: lon + dLon,
  };
}

/**
 * Web Mercator slippy-tile math for stitched map layers + SVG vector pin overlay.
 */
export function latLonToWorldPixel(
  lat: number,
  lon: number,
  zoom: number
): { x: number; y: number } {
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lon + 180) / 360) * scale;
  const sinLat = Math.sin(toRad(clampedLat));
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function worldPixelToLatLon(
  x: number,
  y: number,
  zoom: number
): GeoPoint {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lon = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return {
    lat: Math.round(lat * 1e6) / 1e6,
    lon: Math.round(lon * 1e6) / 1e6,
  };
}

export interface MapTilePlacement {
  z: number;
  x: number;
  y: number;
  left: number;
  top: number;
  key: string;
}

export function getTileGridForCenter(
  center: GeoPoint,
  zoom: number,
  mapWidth: number,
  mapHeight: number
): MapTilePlacement[] {
  const maxTile = Math.pow(2, zoom);
  const centerPx = latLonToWorldPixel(center.lat, center.lon, zoom);
  const topLeftX = centerPx.x - mapWidth / 2;
  const topLeftY = centerPx.y - mapHeight / 2;

  const minTx = Math.floor(topLeftX / TILE_SIZE);
  const maxTx = Math.floor((topLeftX + mapWidth) / TILE_SIZE);
  const minTy = Math.floor(topLeftY / TILE_SIZE);
  const maxTy = Math.floor((topLeftY + mapHeight) / TILE_SIZE);

  const tiles: MapTilePlacement[] = [];
  for (let ty = minTy; ty <= maxTy; ty += 1) {
    if (ty < 0 || ty >= maxTile) continue;
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      const wrappedX = ((tx % maxTile) + maxTile) % maxTile;
      tiles.push({
        z: zoom,
        x: wrappedX,
        y: ty,
        left: tx * TILE_SIZE - topLeftX,
        top: ty * TILE_SIZE - topLeftY,
        key: `${zoom}-${wrappedX}-${ty}`,
      });
    }
  }
  return tiles;
}

export function projectPointToMap(
  point: GeoPoint,
  center: GeoPoint,
  zoom: number,
  width: number,
  height: number
): { x: number; y: number } {
  const centerPx = latLonToWorldPixel(center.lat, center.lon, zoom);
  const ptPx = latLonToWorldPixel(point.lat, point.lon, zoom);
  return {
    x: width / 2 + (ptPx.x - centerPx.x),
    y: height / 2 + (ptPx.y - centerPx.y),
  };
}

export function unprojectMapTap(
  tapX: number,
  tapY: number,
  center: GeoPoint,
  zoom: number,
  width: number,
  height: number
): GeoPoint {
  const centerPx = latLonToWorldPixel(center.lat, center.lon, zoom);
  return worldPixelToLatLon(
    centerPx.x + (tapX - width / 2),
    centerPx.y + (tapY - height / 2),
    zoom
  );
}

export interface RangefinderReadout {
  teeToPinFt: number | null;
  playerToPinFt: number | null;
  playerToTeeFt: number | null;
  bearingToPin: string | null;
}

export function computeRangefinderReadout(
  playerPos: GeoPoint | null,
  tee: GeoPoint | null,
  basket: GeoPoint | null
): RangefinderReadout {
  const teeToPinFt =
    tee && basket
      ? Math.round(haversineDistanceFt(tee.lat, tee.lon, basket.lat, basket.lon))
      : null;
  const playerToPinFt =
    playerPos && basket
      ? Math.round(haversineDistanceFt(playerPos.lat, playerPos.lon, basket.lat, basket.lon))
      : null;
  const playerToTeeFt =
    playerPos && tee
      ? Math.round(haversineDistanceFt(playerPos.lat, playerPos.lon, tee.lat, tee.lon))
      : null;
  const bearingToPin =
    playerPos && basket && (playerToPinFt ?? 0) >= 3
      ? calculateBearingCompass(playerPos.lat, playerPos.lon, basket.lat, basket.lon)
      : tee && basket && (teeToPinFt ?? 0) >= 3
      ? calculateBearingCompass(tee.lat, tee.lon, basket.lat, basket.lon)
      : null;

  return { teeToPinFt, playerToPinFt, playerToTeeFt, bearingToPin };
}
