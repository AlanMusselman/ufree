import { BagDisc, ThrowMeasurement } from '../types/models';

export interface DiscFieldworkBreakdown {
  discKey: string;
  discId?: string;
  discName: string;
  speed: number | null;
  color: string;
  count: number;
  minFt: number;
  avgFt: number;
  maxFt: number;
  spreadFt: number;
  consistencyPct: number;
}

export interface FieldworkLabSummary {
  totalThrows: number;
  longestThrowFt: number | null;
  top5AvgFt: number | null;
  estimatedArmMph: number | null;
  optimalSpeedMin: number | null;
  optimalSpeedMax: number | null;
  powerDiagnosis: string;
  discBreakdowns: DiscFieldworkBreakdown[];
}

function getOptimalSpeedBand(refDistFt: number): [number, number] {
  if (refDistFt < 240) return [5, 7];
  if (refDistFt < 295) return [7, 9];
  if (refDistFt < 355) return [9, 11];
  if (refDistFt < 420) return [11, 12];
  return [12, 14];
}

export function computeFieldworkLab(
  throwLogs: ThrowMeasurement[],
  bag: BagDisc[]
): FieldworkLabSummary {
  const valid = throwLogs.filter((t) => Number.isFinite(t.distanceFt) && t.distanceFt >= 5);
  if (valid.length === 0) {
    return {
      totalThrows: 0,
      longestThrowFt: null,
      top5AvgFt: null,
      estimatedArmMph: null,
      optimalSpeedMin: null,
      optimalSpeedMax: null,
      powerDiagnosis:
        'Log fieldwork throws above to estimate your arm speed, optimal disc speed window, and per-disc distance spread.',
      discBreakdowns: [],
    };
  }

  const sortedDesc = [...valid].sort((a, b) => b.distanceFt - a.distanceFt);
  const longestThrowFt = Math.round(sortedDesc[0].distanceFt);
  const topSlice = sortedDesc.slice(0, Math.min(5, sortedDesc.length));
  const top5AvgFt = Math.round(
    topSlice.reduce((sum, t) => sum + t.distanceFt, 0) / topSlice.length
  );

  // Empirical rule of thumb: ~350 ft ~= 59-60 mph launch speed (Rule of 35 alignment)
  const estimatedArmMph = Math.max(38, Math.min(76, Math.round(35 + top5AvgFt / 14.2)));
  const [optimalSpeedMin, optimalSpeedMax] = getOptimalSpeedBand(top5AvgFt);

  const bagById = new Map(bag.map((d) => [d.id, d]));
  const bagByName = new Map(bag.map((d) => [d.name.trim().toLowerCase(), d]));

  const groups = new Map<
    string,
    { disc?: BagDisc; discId?: string; discName: string; distances: number[] }
  >();

  for (const log of valid) {
    const matchedDisc =
      (log.discId ? bagById.get(log.discId) : undefined) ??
      (log.discName ? bagByName.get(log.discName.trim().toLowerCase()) : undefined);
    const label = matchedDisc?.name ?? log.discName?.trim() ?? 'Unassigned';
    const key = matchedDisc?.id ?? label.toLowerCase();

    const g = groups.get(key) ?? {
      disc: matchedDisc,
      discId: matchedDisc?.id ?? log.discId,
      discName: label,
      distances: [],
    };
    g.distances.push(Math.round(log.distanceFt));
    groups.set(key, g);
  }

  const discBreakdowns: DiscFieldworkBreakdown[] = Array.from(groups.entries())
    .map(([discKey, g]) => {
      const minFt = Math.min(...g.distances);
      const maxFt = Math.max(...g.distances);
      const avgFt = Math.round(
        g.distances.reduce((s, d) => s + d, 0) / g.distances.length
      );
      const spreadFt = maxFt - minFt;
      // Higher consistency when spread is tight relative to average distance
      const consistencyPct =
        g.distances.length <= 1
          ? 100
          : Math.max(25, Math.min(100, Math.round(100 - (spreadFt / Math.max(avgFt, 100)) * 100)));

      return {
        discKey,
        discId: g.discId,
        discName: g.discName,
        speed: g.disc?.speed ?? null,
        color: g.disc?.color ?? '#171C17',
        count: g.distances.length,
        minFt,
        avgFt,
        maxFt,
        spreadFt,
        consistencyPct,
      };
    })
    .sort((a, b) => b.avgFt - a.avgFt);

  // Detect speed-capped discs (faster mold averaging shorter than a slower mold by 12+ ft)
  const withSpeed = discBreakdowns.filter((d): d is DiscFieldworkBreakdown & { speed: number } => d.speed !== null);
  let cappedMessage = '';
  for (const fast of withSpeed) {
    if (fast.speed <= optimalSpeedMax) continue;
    const beatingSlower = withSpeed.find(
      (slow) => slow.speed <= fast.speed - 2 && slow.avgFt >= fast.avgFt + 12
    );
    if (beatingSlower) {
      cappedMessage = `Speed cap detected: your ${beatingSlower.discName} (Spd ${beatingSlower.speed}) averages ${beatingSlower.avgFt - fast.avgFt} ft farther than your ${fast.discName} (Spd ${fast.speed}). Club down for easier carry.`;
      break;
    }
  }

  const powerDiagnosis =
    cappedMessage ||
    (valid.length < 3
      ? `Early baseline: ~${estimatedArmMph} mph estimated arm speed. Log 3+ throws across discs to unlock speed-cap diagnostics.`
      : `Sweet spot sits around Speed ${optimalSpeedMin}–${optimalSpeedMax} (~${estimatedArmMph} mph arm). Top-5 average: ${top5AvgFt} ft.`);

  return {
    totalThrows: valid.length,
    longestThrowFt,
    top5AvgFt,
    estimatedArmMph,
    optimalSpeedMin,
    optimalSpeedMax,
    powerDiagnosis,
    discBreakdowns,
  };
}
