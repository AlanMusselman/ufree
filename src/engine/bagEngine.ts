import { BagDisc, ThrowHand, ThrowMeasurement } from '../types/models';

export interface EffectiveFlight {
  speed: number;
  glide: number;
  turn: number;
  fade: number;
  netStability: number;
  estimatedDistanceFt: number;
}

export function getEffectiveFlightNumbers(
  disc: Pick<BagDisc, 'speed' | 'glide' | 'turn' | 'fade' | 'wear'>
): EffectiveFlight {
  let turnAdj = 0;
  let fadeAdj = 0;
  if (disc.wear === 'seasoned') {
    turnAdj = -0.5;
    fadeAdj = -0.25;
  } else if (disc.wear === 'beat_in') {
    turnAdj = -1.25;
    fadeAdj = -0.6;
  }

  const turn = Math.round((disc.turn + turnAdj) * 100) / 100;
  const fade = Math.max(0, Math.round((disc.fade + fadeAdj) * 100) / 100);
  const netStability = Math.round((turn + fade) * 100) / 100;

  // Practical recreational-to-advanced baseline distance estimate (feet)
  const rawDist = 175 + disc.speed * 17 + (disc.glide - 3) * 10 - Math.max(0, fade - 2) * 8;
  const estimatedDistanceFt = Math.max(150, Math.min(460, Math.round(rawDist)));

  return {
    speed: disc.speed,
    glide: disc.glide,
    turn,
    fade,
    netStability,
    estimatedDistanceFt,
  };
}

export function classifyStability(
  disc: Pick<BagDisc, 'speed' | 'glide' | 'turn' | 'fade' | 'wear'>
): 'understable' | 'neutral' | 'overstable' {
  const { netStability } = getEffectiveFlightNumbers(disc);
  if (netStability <= -1.0) return 'understable';
  if (netStability >= 1.5) return 'overstable';
  return 'neutral';
}

export interface FlightPoint {
  x: number; // -100 (far left) .. +100 (far right)
  y: number; // 0 (tee pad) .. 460 (max distance ft)
}

/**
 * Generates deterministic realistic S-curve flight points mirrored accurately across
 * RHBH, LHBH, RHFH, and LHFH.
 * Convention for RHBH: negative turn drifts RIGHT (+x), positive fade finishes LEFT (-x).
 */
export function computeFlightPathPoints(
  disc: Pick<BagDisc, 'speed' | 'glide' | 'turn' | 'fade' | 'wear'>,
  hand: ThrowHand = 'RHBH',
  steps: number = 18
): FlightPoint[] {
  const eff = getEffectiveFlightNumbers(disc);
  // Mirror sign: RHBH & LHFH fade LEFT (-x); LHBH & RHFH fade RIGHT (+x)
  const mirror = hand === 'RHBH' || hand === 'LHFH' ? 1 : -1;

  // Turn pushes right (+x for RHBH) when turn < 0
  const maxTurnOffset = Math.max(-18, Math.min(58, -eff.turn * 16));
  // Fade pulls left (-x for RHBH) near the end of flight
  const maxFadeOffset = Math.max(0, Math.min(68, eff.fade * 14));

  const points: FlightPoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const y = Math.round(t * eff.estimatedDistanceFt * 10) / 10;

    // Smooth high-speed turn peaking around 55% flight
    const turnEnvelope = Math.sin(Math.min(1, t / 0.78) * Math.PI * 0.5) * Math.pow(t, 0.9);
    // Low-speed fade accelerating sharply after 62% flight
    const fadeEnvelope = t <= 0.45 ? 0 : Math.pow((t - 0.45) / 0.55, 2.2);

    const rawX = maxTurnOffset * turnEnvelope - maxFadeOffset * fadeEnvelope;
    const clampedX = Math.max(-96, Math.min(96, rawX * mirror));
    points.push({
      x: Math.round(clampedX * 10) / 10,
      y,
    });
  }
  return points;
}

export interface BagOverlap {
  label: string;
  discs: string[];
}

export interface BagGapReport {
  activeCount: number;
  missingSlots: string[];
  overlaps: BagOverlap[];
  coverageScorePct: number;
}

const CORE_SLOTS: Array<{
  label: string;
  match: (d: BagDisc, eff: EffectiveFlight) => boolean;
}> = [
  { label: 'Putting Putter', match: (d) => d.speed <= 3 && d.category === 'putter' },
  {
    label: 'Overstable Approach',
    match: (d, eff) => d.speed >= 3 && d.speed <= 5 && eff.fade >= 2.25 && eff.netStability >= 1.5,
  },
  {
    label: 'Understable Mid',
    match: (d, eff) => d.speed >= 4 && d.speed <= 6 && eff.netStability <= -1.0,
  },
  {
    label: 'Neutral Mid',
    match: (d, eff) => d.speed >= 4 && d.speed <= 6 && eff.netStability > -1.0 && eff.netStability < 1.5,
  },
  {
    label: 'Straight / Flip Fairway',
    match: (d, eff) => d.speed >= 6 && d.speed <= 9.5 && eff.netStability <= 0.75,
  },
  {
    label: 'Overstable Fairway',
    match: (d, eff) => d.speed >= 6.5 && d.speed <= 10 && eff.fade >= 2,
  },
  {
    label: 'Distance Driver',
    match: (d) => d.speed >= 10,
  },
];

export function analyzeBagGaps(bag: BagDisc[]): BagGapReport {
  const active = bag.filter((d) => d.inBag);
  const enriched = active.map((d) => ({ disc: d, eff: getEffectiveFlightNumbers(d) }));

  const missingSlots: string[] = [];
  let filled = 0;
  for (const slot of CORE_SLOTS) {
    if (enriched.some(({ disc, eff }) => slot.match(disc, eff))) {
      filled += 1;
    } else {
      missingSlots.push(slot.label);
    }
  }

  // Detect overlap clusters: 3+ discs within ±1 speed & ±1 net stability
  const overlaps: BagOverlap[] = [];
  const seenKeys = new Set<string>();
  for (const anchor of enriched) {
    const cluster = enriched.filter(
      (other) =>
        Math.abs(other.disc.speed - anchor.disc.speed) <= 1 &&
        Math.abs(other.eff.netStability - anchor.eff.netStability) <= 1
    );
    if (cluster.length >= 3) {
      const names = cluster.map((c) => c.disc.name).sort();
      const key = names.join('|');
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        const stab = classifyStability(anchor.disc);
        overlaps.push({
          label: `Speed ~${Math.round(anchor.disc.speed)} ${stab}`,
          discs: names,
        });
      }
    }
  }

  return {
    activeCount: active.length,
    missingSlots,
    overlaps,
    coverageScorePct: Math.round((filled / CORE_SLOTS.length) * 100),
  };
}

/**
 * Computes average/PB GPS measured distance per disc ID (when fieldwork logs exist).
 */
export function getDiscMeasuredStats(
  throwLogs: ThrowMeasurement[]
): Map<string, { count: number; avgFt: number; maxFt: number }> {
  const acc = new Map<string, { count: number; sumFt: number; maxFt: number }>();
  for (const log of throwLogs) {
    if (!log.discId) continue;
    const prev = acc.get(log.discId) ?? { count: 0, sumFt: 0, maxFt: 0 };
    acc.set(log.discId, {
      count: prev.count + 1,
      sumFt: prev.sumFt + log.distanceFt,
      maxFt: Math.max(prev.maxFt, log.distanceFt),
    });
  }
  const out = new Map<string, { count: number; avgFt: number; maxFt: number }>();
  acc.forEach((v, k) => {
    out.set(k, {
      count: v.count,
      avgFt: Math.round(v.sumFt / v.count),
      maxFt: Math.round(v.maxFt),
    });
  });
  return out;
}

/**
 * Suggests the top 2-3 bagged discs best suited for a hole's footage & par,
 * prioritizing real GPS fieldwork distance averages when available.
 */
export function suggestDiscsForHole(
  bag: BagDisc[],
  distanceFt: number,
  par: number,
  throwLogs: ThrowMeasurement[] = []
): BagDisc[] {
  const active = bag.filter((d) => d.inBag);
  if (active.length === 0) return [];

  const targetDist = par >= 4 ? Math.min(420, Math.max(330, distanceFt * 0.58)) : distanceFt;
  const measured = getDiscMeasuredStats(throwLogs);

  const scored = active.map((d) => {
    const m = measured.get(d.id);
    const reach = m ? m.avgFt : getEffectiveFlightNumbers(d).estimatedDistanceFt;
    // Slight bonus for neutral/reliable discs off the tee
    const diff = Math.abs(reach - targetDist);
    return { disc: d, diff };
  });

  scored.sort((a, b) => a.diff - b.diff);
  return scored.slice(0, 3).map((s) => s.disc);
}
