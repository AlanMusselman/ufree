import { BagDisc, GeoPoint, ThrowMeasurement } from '../types/models';
import { getDiscMeasuredStats, getEffectiveFlightNumbers } from './bagEngine';

export interface WindReading {
  speedMph: number;
  gustMph?: number;
  fromDegrees: number;
  tempF?: number;
  source: 'open-meteo' | 'manual';
  fetchedAt: string;
}

export type RelativeWindKind =
  | 'headwind'
  | 'tailwind'
  | 'left_to_right'
  | 'right_to_left'
  | 'calm';

export interface RelativeWindClassification {
  kind: RelativeWindKind;
  label: string;
  headwindComponentMph: number;
  crosswindComponentMph: number;
}

export interface WindAdvice {
  kind: RelativeWindKind;
  label: string;
  headwindComponentMph: number;
  crosswindComponentMph: number;
  playsLikeFt: number;
  distanceDeltaFt: number;
  stabilityCue: string;
  recommendedDiscs: BagDisc[];
}

export type ManualWindDirectionPreset = 'head' | 'tail' | 'ltr' | 'rtl';

const CALM_THRESHOLD_MPH = 4;
const OPEN_METEO_TIMEOUT_MS = 8000;
const HEADWIND_FT_PER_MPH = 2.5;
const TAILWIND_FT_PER_MPH = 1.8;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function round1(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function normalizeDegrees(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const mod = ((deg % 360) + 360) % 360;
  const rounded = round1(mod);
  return rounded >= 360 ? 0 : rounded;
}

/**
 * Forward azimuth bearing from `from` to `to` in degrees clockwise from true North [0, 360).
 */
export function computeBearingDegrees(from: GeoPoint, to: GeoPoint): number {
  const phi1 = toRad(from.lat);
  const phi2 = toRad(to.lat);
  const deltaLambda = toRad(to.lon - from.lon);

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

  if (x === 0 && y === 0) return 0;
  return normalizeDegrees((Math.atan2(y, x) * 180) / Math.PI);
}

/**
 * Maps a manual relative wind chip onto meteorological "wind blowing FROM" degrees.
 * Example: throwing North (0 deg), L->R wind blows from West (270 deg).
 */
export function getManualWindFromDegrees(
  holeBearingDeg: number,
  preset: ManualWindDirectionPreset
): number {
  switch (preset) {
    case 'head':
      return normalizeDegrees(holeBearingDeg);
    case 'tail':
      return normalizeDegrees(holeBearingDeg + 180);
    case 'ltr':
      return normalizeDegrees(holeBearingDeg - 90);
    case 'rtl':
      return normalizeDegrees(holeBearingDeg + 90);
  }
}

export function formatRelativeWindLabel(kind: RelativeWindKind): string {
  switch (kind) {
    case 'calm':
      return 'CALM';
    case 'headwind':
      return 'HEADWIND';
    case 'tailwind':
      return 'TAILWIND';
    case 'left_to_right':
      return 'L→R CROSSWIND';
    case 'right_to_left':
      return 'R→L CROSSWIND';
  }
}

/**
 * Decomposes wind speed into longitudinal (headwind +, tailwind -) and lateral
 * (from right / R->L +, from left / L->R -) components relative to the hole bearing.
 */
export function classifyRelativeWind(
  holeBearingDeg: number,
  windFromDeg: number,
  speedMph: number
): RelativeWindClassification {
  const safeSpeed = Number.isFinite(speedMph) ? Math.max(0, speedMph) : 0;
  const angleDiffDeg = ((windFromDeg - holeBearingDeg + 540) % 360) - 180;
  const angleRad = toRad(angleDiffDeg);

  const headwindRaw = safeSpeed * Math.cos(angleRad);
  const crosswindRaw = safeSpeed * Math.sin(angleRad);
  const headwindComponentMph = round1(headwindRaw);
  const crosswindComponentMph = round1(crosswindRaw);

  let kind: RelativeWindKind;
  if (safeSpeed < CALM_THRESHOLD_MPH) {
    kind = 'calm';
  } else if (Math.abs(headwindRaw) >= Math.abs(crosswindRaw)) {
    kind = headwindRaw >= 0 ? 'headwind' : 'tailwind';
  } else {
    kind = crosswindRaw >= 0 ? 'right_to_left' : 'left_to_right';
  }

  return {
    kind,
    label: formatRelativeWindLabel(kind),
    headwindComponentMph,
    crosswindComponentMph,
  };
}

function buildStabilityCue(
  classification: RelativeWindClassification,
  wind: WindReading
): string {
  const speed = Math.round(Math.max(0, wind.speedMph));
  const gustNote =
    wind.gustMph !== undefined && wind.gustMph >= wind.speedMph + 5
      ? ` (gusts ${Math.round(wind.gustMph)})`
      : '';

  if (classification.kind === 'calm') {
    return 'Calm air — throw your stock distance line and trust natural fade.';
  }
  if (classification.kind === 'headwind') {
    if (classification.headwindComponentMph >= 14) {
      return `Heavy headwind${gustNote}: disc up to overstable, keep nose down, expect less fade.`;
    }
    if (classification.headwindComponentMph >= 8) {
      return `Firm headwind${gustNote}: favor overstable mold and avoid flipping too early.`;
    }
    return `Light headwind${gustNote}: add slight stability or throw smoother to hold the line.`;
  }
  if (classification.kind === 'tailwind') {
    if (Math.abs(classification.headwindComponentMph) >= 14) {
      return `Strong tailwind${gustNote}: disc down to glidier understable mold, discs fly stiffer.`;
    }
    if (Math.abs(classification.headwindComponentMph) >= 8) {
      return `Steady tailwind${gustNote}: reach for neutral-to-understable glide for carry.`;
    }
    return `Light tailwind${gustNote}: slight extra carry — discs resist turn and fade earlier.`;
  }
  if (classification.kind === 'left_to_right') {
    return `L→R crosswind${gustNote}: nose-up RHBH lifts right; keep low with dependable fade.`;
  }
  return `R→L crosswind${gustNote}: watch right-edge lift on RHBH; favor flatter, controlled release${speed >= 12 ? ' and lower glide' : ''}.`;
}

/**
 * Computes plays-like footage, stability cue, and wind-adjusted bagged disc picks.
 */
export function computeWindAdvice(
  holeDistanceFt: number,
  par: number,
  holeBearingDeg: number,
  wind: WindReading,
  bag: BagDisc[],
  throwLogs: ThrowMeasurement[] = []
): WindAdvice {
  const safeHoleDist = Number.isFinite(holeDistanceFt) ? Math.max(40, Math.round(holeDistanceFt)) : 250;
  const classification = classifyRelativeWind(holeBearingDeg, wind.fromDegrees, wind.speedMph);

  let distanceDeltaFt = 0;
  if (classification.kind !== 'calm') {
    const rawDelta =
      classification.headwindComponentMph >= 0
        ? classification.headwindComponentMph * HEADWIND_FT_PER_MPH
        : classification.headwindComponentMph * TAILWIND_FT_PER_MPH;

    const maxPositive = Math.min(180, Math.round(safeHoleDist * 0.5));
    const maxNegative = -Math.min(120, Math.round(safeHoleDist * 0.35));
    distanceDeltaFt = Math.round(Math.max(maxNegative, Math.min(maxPositive, rawDelta)));
    if (Object.is(distanceDeltaFt, -0)) distanceDeltaFt = 0;
  }

  const playsLikeFt = Math.max(Math.round(Math.max(40, safeHoleDist * 0.5)), safeHoleDist + distanceDeltaFt);

  const activeBag = bag.filter((d) => d.inBag);
  let recommendedDiscs: BagDisc[] = [];

  if (activeBag.length > 0) {
    const targetDist = par >= 4 ? Math.min(440, Math.max(330, playsLikeFt * 0.58)) : playsLikeFt;
    const measured = getDiscMeasuredStats(throwLogs);
    const head = classification.headwindComponentMph;
    const absCross = Math.abs(classification.crosswindComponentMph);

    const scored = activeBag.map((disc) => {
      const eff = getEffectiveFlightNumbers(disc);
      const m = measured.get(disc.id);
      const reach = m ? m.avgFt : eff.estimatedDistanceFt;
      const distPenalty = Math.abs(reach - targetDist);

      let windAdj = 0;
      if (head >= 8) {
        // Headwind: reward positive netStability & reliable fade, penalize flippy molds
        const strength = Math.min(1.6, head / 10);
        windAdj -= eff.netStability * 28 * strength;
        windAdj -= Math.max(0, eff.fade - 1) * 10 * strength;
        if (eff.netStability <= -1) windAdj += 45 * strength;
        if (eff.glide >= 6) windAdj += 12 * strength;
      } else if (head <= -8) {
        // Tailwind: reward high glide & neutral/understable turn, penalize beefy bricks
        const strength = Math.min(1.6, Math.abs(head) / 10);
        windAdj -= (eff.glide - 3) * 16 * strength;
        windAdj += Math.max(0, eff.netStability - 0.5) * 26 * strength;
        if (eff.netStability <= 0) windAdj -= 24 * strength;
      } else if (absCross >= 8) {
        // Crosswind: gentle penalty for ultra-glidey or extreme understable discs
        const strength = Math.min(1.4, absCross / 10);
        if (eff.netStability <= -1.5) windAdj += 22 * strength;
        if (eff.glide >= 6) windAdj += 14 * strength;
        windAdj -= Math.min(1.5, Math.max(0, eff.netStability)) * 8 * strength;
      }

      return {
        disc,
        score: distPenalty + windAdj,
      };
    });

    scored.sort((a, b) => a.score - b.score);
    recommendedDiscs = scored.slice(0, 3).map((s) => s.disc);
  }

  return {
    kind: classification.kind,
    label: classification.label,
    headwindComponentMph: classification.headwindComponentMph,
    crosswindComponentMph: classification.crosswindComponentMph,
    playsLikeFt,
    distanceDeltaFt,
    stabilityCue: buildStabilityCue(classification, wind),
    recommendedDiscs,
  };
}

interface OpenMeteoCurrentPayload {
  current?: {
    time?: string;
    temperature_2m?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    wind_gusts_10m?: number;
  };
}

/**
 * Pure parser for Open-Meteo `current` JSON responses.
 */
export function parseOpenMeteoWind(payload: unknown): WindReading {
  const current = (payload as OpenMeteoCurrentPayload | null)?.current;
  if (
    !current ||
    typeof current.wind_speed_10m !== 'number' ||
    !Number.isFinite(current.wind_speed_10m) ||
    typeof current.wind_direction_10m !== 'number' ||
    !Number.isFinite(current.wind_direction_10m)
  ) {
    throw new Error('Open-Meteo response was missing valid wind speed or direction.');
  }

  const gustMph =
    typeof current.wind_gusts_10m === 'number' && Number.isFinite(current.wind_gusts_10m)
      ? round1(Math.max(0, current.wind_gusts_10m))
      : undefined;

  const tempF =
    typeof current.temperature_2m === 'number' && Number.isFinite(current.temperature_2m)
      ? Math.round(current.temperature_2m)
      : undefined;

  return {
    speedMph: round1(Math.max(0, current.wind_speed_10m)),
    gustMph,
    fromDegrees: normalizeDegrees(current.wind_direction_10m),
    tempF,
    source: 'open-meteo',
    fetchedAt: typeof current.time === 'string' && current.time.length > 0
      ? current.time
      : new Date().toISOString(),
  };
}

/**
 * Fetches live surface wind from Open-Meteo ($0/mo, no API key) with an 8s timeout.
 */
export async function fetchLiveWindOpenMeteo(coord: GeoPoint): Promise<WindReading> {
  if (
    !coord ||
    typeof coord.lat !== 'number' ||
    typeof coord.lon !== 'number' ||
    !Number.isFinite(coord.lat) ||
    !Number.isFinite(coord.lon)
  ) {
    throw new Error('Valid GPS coordinates are required to fetch live wind.');
  }

  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${encodeURIComponent(coord.lat.toFixed(5))}` +
    `&longitude=${encodeURIComponent(coord.lon.toFixed(5))}` +
    `&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&wind_speed_unit=mph&temperature_unit=fahrenheit`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), OPEN_METEO_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Open-Meteo request failed (HTTP ${response.status}).`);
    }
    const json: unknown = await response.json();
    return parseOpenMeteoWind(json);
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Live wind lookup timed out after 8 seconds.');
    }
    if (err instanceof Error) {
      throw err;
    }
    throw new Error('Unable to fetch live wind right now.');
  } finally {
    clearTimeout(timeoutId);
  }
}
