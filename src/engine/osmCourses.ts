import { Course } from '../types/models';
import { haversineDistanceMiles } from './geoEngine';

export interface DiscoveredOsmCourse {
  osmId: string;
  name: string;
  location: string;
  latitude: number;
  longitude: number;
  distanceMiles: number;
  holeCount: number;
}

interface OverpassElement {
  id: number;
  type: string;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export function parseOverpassCourses(
  payload: unknown,
  originLat: number,
  originLon: number
): DiscoveredOsmCourse[] {
  if (!payload || typeof payload !== 'object') return [];
  const elements = (payload as { elements?: OverpassElement[] }).elements;
  if (!Array.isArray(elements)) return [];

  const seenNames = new Set<string>();
  const out: DiscoveredOsmCourse[] = [];

  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;

    const tags = el.tags ?? {};
    const name = (tags.name ?? '').trim();
    if (!name) continue;

    const key = name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);

    const parsedHoles = Number.parseInt(tags.holes ?? tags['disc_golf:holes'] ?? '', 10);
    const holeCount =
      Number.isFinite(parsedHoles) && parsedHoles >= 3 && parsedHoles <= 54
        ? parsedHoles
        : 18;

    const city = tags['addr:city'] ?? tags['addr:suburb'] ?? '';
    const state = tags['addr:state'] ?? '';
    const location = [city, state].filter(Boolean).join(', ') || 'OpenStreetMap';

    out.push({
      osmId: `osm-${el.type}-${el.id}`,
      name,
      location,
      latitude: lat,
      longitude: lon,
      distanceMiles: haversineDistanceMiles(originLat, originLon, lat, lon),
      holeCount,
    });
  }

  return out.sort((a, b) => a.distanceMiles - b.distanceMiles);
}

export function buildCourseFromOsm(item: DiscoveredOsmCourse): Course {
  const slug = item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  return {
    id: `course-${slug}-${item.osmId}`,
    name: item.name,
    location: item.location,
    centerCoord: { lat: item.latitude, lon: item.longitude },
    createdAt: new Date().toISOString(),
    layouts: [
      {
        id: `layout-${slug}-main`,
        name: 'Main',
        holes: Array.from({ length: item.holeCount }, (_, idx) => ({
          number: idx + 1,
          par: 3,
          distanceFt: 300,
        })),
      },
    ],
  };
}

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function geocodeCityToCoords(
  query: string
): Promise<{ latitude: number; longitude: number; label: string }> {
  const encoded = encodeURIComponent(query.trim());
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encoded}`;
  const resp = await fetchWithTimeout(url, {
    headers: { 'User-Agent': 'uFreeDiscGolf/1.0' },
  });
  if (!resp.ok) {
    throw new Error('Could not look up city coordinates.');
  }
  const data = (await resp.json()) as Array<{ lat: string; lon: string; display_name: string }>;
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(`No location found for "${query.trim()}".`);
  }
  return {
    latitude: Number.parseFloat(data[0].lat),
    longitude: Number.parseFloat(data[0].lon),
    label: data[0].display_name.split(',').slice(0, 2).join(', '),
  };
}

export async function fetchNearbyOsmCourses(
  latitude: number,
  longitude: number,
  radiusMiles: number = 25
): Promise<DiscoveredOsmCourse[]> {
  const radiusMeters = Math.min(80000, Math.round(radiusMiles * 1609.34));
  const query = `[out:json][timeout:10];(node["leisure"="disc_golf_course"](around:${radiusMeters},${latitude},${longitude});way["leisure"="disc_golf_course"](around:${radiusMeters},${latitude},${longitude});relation["leisure"="disc_golf_course"](around:${radiusMeters},${latitude},${longitude});node["sport"="disc_golf"](around:${radiusMeters},${latitude},${longitude});way["sport"="disc_golf"](around:${radiusMeters},${latitude},${longitude}););out center tags;`;

  const resp = await fetchWithTimeout('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(query)}`,
  });

  if (!resp.ok) {
    throw new Error('OpenStreetMap directory temporarily unavailable.');
  }

  const json = await resp.json();
  return parseOverpassCourses(json, latitude, longitude);
}
