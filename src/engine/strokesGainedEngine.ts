import { Round } from '../types/models';
import { deriveHoleTelemetryMetrics, findMatchingPlayer } from './statsEngine';

export type TargetDivision = 'rec_850' | 'int_900' | 'adv_950' | 'mpo_1000';

export interface DivisionBenchmark {
  id: TargetDivision;
  label: string;
  shortLabel: string;
  rating: number;
  expectedRelPer18: number;
  fairwayPct: number;
  c1RegPct: number;
  c2RegPct: number;
  c1xPct: number;
  c2Pct: number;
  scramblePct: number;
  obPer18: number;
}

export const DIVISION_ORDER: TargetDivision[] = [
  'rec_850',
  'int_900',
  'adv_950',
  'mpo_1000',
];

export const DIVISION_BENCHMARKS: Record<TargetDivision, DivisionBenchmark> = {
  rec_850: {
    id: 'rec_850',
    label: '850 REC',
    shortLabel: '850',
    rating: 850,
    expectedRelPer18: 6.3,
    fairwayPct: 50,
    c1RegPct: 18,
    c2RegPct: 35,
    c1xPct: 55,
    c2Pct: 11,
    scramblePct: 28,
    obPer18: 2.6,
  },
  int_900: {
    id: 'int_900',
    label: '900 INT',
    shortLabel: '900',
    rating: 900,
    expectedRelPer18: 1.0,
    fairwayPct: 60,
    c1RegPct: 26,
    c2RegPct: 46,
    c1xPct: 67,
    c2Pct: 16,
    scramblePct: 40,
    obPer18: 1.8,
  },
  adv_950: {
    id: 'adv_950',
    label: '950 ADV',
    shortLabel: '950',
    rating: 950,
    expectedRelPer18: -4.2,
    fairwayPct: 70,
    c1RegPct: 35,
    c2RegPct: 57,
    c1xPct: 77,
    c2Pct: 22,
    scramblePct: 52,
    obPer18: 1.1,
  },
  mpo_1000: {
    id: 'mpo_1000',
    label: '1000 MPO',
    shortLabel: '1000',
    rating: 1000,
    expectedRelPer18: -9.5,
    fairwayPct: 78,
    c1RegPct: 46,
    c2RegPct: 68,
    c1xPct: 85,
    c2Pct: 30,
    scramblePct: 64,
    obPer18: 0.6,
  },
};

export interface StreaksAndMilestones {
  longestBirdieStreak: number;
  longestBogeyFreeStreak: number;
  currentBogeyFreeStreak: number;
  bogeyFreeRounds: number;
  acesCount: number;
  eaglesCount: number;
  personalBestCount: number;
}

export interface PlayerBenchmarkRates {
  fairwayPct: number | null;
  c1RegPct: number | null;
  c2RegPct: number | null;
  c1xPct: number | null;
  c2Pct: number | null;
  scramblePct: number | null;
  obPer18: number | null;
}

export interface StrokesGainedResult {
  division: TargetDivision;
  benchmark: DivisionBenchmark;
  roundsPlayed: number;
  holesPlayed: number;
  trackedHoles: number;
  hasTelemetryBreakdown: boolean;
  actualRelPer18: number | null;
  sgTotal: number;
  sgTeeToGreen: number;
  sgPutting: number;
  sgScramble: number;
  playerRates: PlayerBenchmarkRates;
  streaks: StreaksAndMilestones;
  diagnosis: string;
}

function round1(val: number): number {
  const r = Math.round(val * 10) / 10;
  return Object.is(r, -0) ? 0 : r;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function toSignedString(val: number): string {
  const r = round1(val);
  if (r > 0) return `+${r.toFixed(1)}`;
  return r.toFixed(1);
}

function ratioPct(num: number, den: number): number | null {
  return den > 0 ? round1((num / den) * 100) : null;
}

interface ComponentMeta {
  label: string;
  value: number;
  tip: string;
}

function buildDiagnosis(
  roundsPlayed: number,
  hasTelemetryBreakdown: boolean,
  benchmark: DivisionBenchmark,
  sgTotal: number,
  sgTeeToGreen: number,
  sgPutting: number,
  sgScramble: number
): string {
  if (roundsPlayed === 0) {
    return `Complete or import a round to measure your game against the ${benchmark.label} benchmark.`;
  }

  if (!hasTelemetryBreakdown) {
    if (sgTotal >= 0.5) {
      return `You are scoring ${toSignedString(sgTotal)} strokes per 18 ahead of ${benchmark.label} pace; log tee and putt stats to pinpoint your edge.`;
    }
    if (sgTotal <= -0.5) {
      return `You trail ${benchmark.label} pace by ${Math.abs(sgTotal).toFixed(1)} strokes per 18; log tee and putt stats to isolate where strokes leak.`;
    }
    return `You are right on ${benchmark.label} scoring pace; log tee and putt stats to uncover your fastest path up.`;
  }

  const parts: ComponentMeta[] = [
    {
      label: 'Tee-to-Green',
      value: sgTeeToGreen,
      tip: 'hitting more fairways and C1/C2 looks off the tee',
    },
    {
      label: 'Putting',
      value: sgPutting,
      tip: 'sharpening C1X and C2 putting reps',
    },
    {
      label: 'Scramble & OB',
      value: sgScramble,
      tip: 'cleaner escape shots and tighter OB avoidance',
    },
  ];

  const sortedAsc = [...parts].sort((a, b) => a.value - b.value);
  const worst = sortedAsc[0];
  const best = sortedAsc[sortedAsc.length - 1];

  if (worst.value <= -0.4 && best.value >= 0.4) {
    return `You gain ${toSignedString(best.value)}/18 on ${best.label} vs ${benchmark.label}, but lose ${Math.abs(worst.value).toFixed(1)}/18 on ${worst.label}; focus on ${worst.tip}.`;
  }
  if (worst.value <= -0.4) {
    return `Your biggest leak vs ${benchmark.label} is ${worst.label} (${toSignedString(worst.value)}/18); focus on ${worst.tip}.`;
  }
  if (best.value >= 0.4) {
    return `You outpace ${benchmark.label} across the board, led by ${best.label} (${toSignedString(best.value)}/18).`;
  }
  return `Your Tee-to-Green, Putting, and Scramble rates closely match the ${benchmark.label} benchmark.`;
}

export function computeStrokesGainedAndStreaks(
  rounds: Round[],
  primaryPlayerName: string,
  division: TargetDivision
): StrokesGainedResult {
  const benchmark = DIVISION_BENCHMARKS[division];

  const scoped = rounds
    .filter((r) => r.status === 'completed')
    .sort((a, b) => {
      const timeDiff = new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime();
      if (timeDiff !== 0) return timeDiff;
      return a.id.localeCompare(b.id);
    })
    .map((round) => ({
      round,
      player: findMatchingPlayer(round, primaryPlayerName),
    }))
    .filter((entry): entry is { round: Round; player: NonNullable<typeof entry.player> } => {
      if (!entry.player) return false;
      return entry.player.holes.some((h) => h.strokes > 0);
    });

  const emptyRates: PlayerBenchmarkRates = {
    fairwayPct: null,
    c1RegPct: null,
    c2RegPct: null,
    c1xPct: null,
    c2Pct: null,
    scramblePct: null,
    obPer18: null,
  };

  if (scoped.length === 0) {
    const emptyStreaks: StreaksAndMilestones = {
      longestBirdieStreak: 0,
      longestBogeyFreeStreak: 0,
      currentBogeyFreeStreak: 0,
      bogeyFreeRounds: 0,
      acesCount: 0,
      eaglesCount: 0,
      personalBestCount: 0,
    };

    return {
      division,
      benchmark,
      roundsPlayed: 0,
      holesPlayed: 0,
      trackedHoles: 0,
      hasTelemetryBreakdown: false,
      actualRelPer18: null,
      sgTotal: 0,
      sgTeeToGreen: 0,
      sgPutting: 0,
      sgScramble: 0,
      playerRates: emptyRates,
      streaks: emptyStreaks,
      diagnosis: buildDiagnosis(0, false, benchmark, 0, 0, 0, 0),
    };
  }

  let holesPlayed = 0;
  let totalRelative = 0;

  let trackedHoles = 0;
  let teeHoles = 0;
  let fairway = 0;
  let c1Reg = 0;
  let c2Reg = 0;
  let c1xAtt = 0;
  let c1xMake = 0;
  let c2Att = 0;
  let c2Make = 0;
  let scrambleOpp = 0;
  let scrambleSaved = 0;
  let obStrokesTotal = 0;

  // Streaks & milestones across chronological completed rounds
  let activeBirdieStreak = 0;
  let longestBirdieStreak = 0;
  let activeBogeyFreeStreak = 0;
  let longestBogeyFreeStreak = 0;
  let bogeyFreeRounds = 0;
  let acesCount = 0;
  let eaglesCount = 0;
  let personalBestCount = 0;
  let bestRelSoFar = Number.POSITIVE_INFINITY;

  for (const { player } of scoped) {
    const played = player.holes
      .filter((h) => h.strokes > 0)
      .sort((a, b) => a.holeNumber - b.holeNumber);

    const roundRel = played.reduce((sum, h) => sum + (h.strokes - h.par), 0);
    if (roundRel < bestRelSoFar) {
      bestRelSoFar = roundRel;
      personalBestCount += 1;
    }

    const roundIsBogeyFree = played.every((h) => h.strokes - h.par <= 0);
    if (roundIsBogeyFree) {
      bogeyFreeRounds += 1;
    }

    for (const h of played) {
      holesPlayed += 1;
      const diff = h.strokes - h.par;
      totalRelative += diff;

      if (h.strokes === 1) {
        acesCount += 1;
      } else if (diff <= -2) {
        eaglesCount += 1;
      }

      if (diff <= -1) {
        activeBirdieStreak += 1;
        if (activeBirdieStreak > longestBirdieStreak) {
          longestBirdieStreak = activeBirdieStreak;
        }
      } else {
        activeBirdieStreak = 0;
      }

      if (diff <= 0) {
        activeBogeyFreeStreak += 1;
        if (activeBogeyFreeStreak > longestBogeyFreeStreak) {
          longestBogeyFreeStreak = activeBogeyFreeStreak;
        }
      } else {
        activeBogeyFreeStreak = 0;
      }

      const m = deriveHoleTelemetryMetrics(h);
      if (m.hasTelemetry) {
        trackedHoles += 1;
        if (m.hasTee) {
          teeHoles += 1;
          if (m.fairwayHit) fairway += 1;
          if (m.c1Reg) c1Reg += 1;
          if (m.c2Reg) c2Reg += 1;
        }
        if (m.c1xAttempt) {
          c1xAtt += 1;
          if (m.c1xMake) c1xMake += 1;
        }
        if (m.c2Attempt) {
          c2Att += 1;
          if (m.c2Make) c2Make += 1;
        }
        if (m.scrambleOpp) {
          scrambleOpp += 1;
          if (m.scrambleSaved) scrambleSaved += 1;
        }
        obStrokesTotal += m.obStrokes;
      }
    }
  }

  const actualRelPer18 = round1((totalRelative / holesPlayed) * 18);
  const sgTotal = round1(benchmark.expectedRelPer18 - actualRelPer18);

  const playerRates: PlayerBenchmarkRates = {
    fairwayPct: ratioPct(fairway, teeHoles),
    c1RegPct: ratioPct(c1Reg, teeHoles),
    c2RegPct: ratioPct(c2Reg, teeHoles),
    c1xPct: ratioPct(c1xMake, c1xAtt),
    c2Pct: ratioPct(c2Make, c2Att),
    scramblePct: ratioPct(scrambleSaved, scrambleOpp),
    obPer18:
      trackedHoles > 0 ? round1((obStrokesTotal / trackedHoles) * 18) : null,
  };

  const hasTelemetryBreakdown = trackedHoles > 0;
  let sgPutting = 0;
  let sgScramble = 0;
  let sgTeeToGreen = 0;

  if (hasTelemetryBreakdown) {
    // Putting SG vs division baseline (C1X + C2 opportunities normalized per 18 tracked holes)
    const c1xOppsPer18 = Math.min(12, (c1xAtt / trackedHoles) * 18);
    const c2OppsPer18 = Math.min(7, (c2Att / trackedHoles) * 18);
    const rawC1x =
      playerRates.c1xPct !== null
        ? ((playerRates.c1xPct - benchmark.c1xPct) / 100) * c1xOppsPer18
        : 0;
    const rawC2 =
      playerRates.c2Pct !== null
        ? ((playerRates.c2Pct - benchmark.c2Pct) / 100) * c2OppsPer18
        : 0;
    sgPutting = round1(clamp(rawC1x + rawC2, -12, 12));

    // Scramble & OB SG vs division baseline
    const scrOppsPer18 = Math.min(12, (scrambleOpp / trackedHoles) * 18);
    const rawScrambleSave =
      playerRates.scramblePct !== null
        ? ((playerRates.scramblePct - benchmark.scramblePct) / 100) * scrOppsPer18 * 0.9
        : 0;
    const actualOb = playerRates.obPer18 ?? 0;
    const rawOb = benchmark.obPer18 - actualOb;
    sgScramble = round1(clamp(rawScrambleSave + rawOb, -12, 12));

    // Reconcile Tee-to-Green so the 3 components always sum cleanly to sgTotal
    // (captures fairway hits, C1/C2 reg quality, tap-ins, and approach proximity).
    sgTeeToGreen = round1(sgTotal - sgPutting - sgScramble);
  } else {
    // Scoring-only proxy when no hole telemetry has been logged yet
    sgTeeToGreen = round1(sgTotal * 0.45);
    sgPutting = round1(sgTotal * 0.35);
    sgScramble = round1(sgTotal - sgTeeToGreen - sgPutting);
  }

  const streaks: StreaksAndMilestones = {
    longestBirdieStreak,
    longestBogeyFreeStreak,
    currentBogeyFreeStreak: activeBogeyFreeStreak,
    bogeyFreeRounds,
    acesCount,
    eaglesCount,
    personalBestCount,
  };

  return {
    division,
    benchmark,
    roundsPlayed: scoped.length,
    holesPlayed,
    trackedHoles,
    hasTelemetryBreakdown,
    actualRelPer18,
    sgTotal,
    sgTeeToGreen,
    sgPutting,
    sgScramble,
    playerRates,
    streaks,
    diagnosis: buildDiagnosis(
      scoped.length,
      hasTelemetryBreakdown,
      benchmark,
      sgTotal,
      sgTeeToGreen,
      sgPutting,
      sgScramble
    ),
  };
}
