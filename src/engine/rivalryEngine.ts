import { OpenFlightState, Round } from '../types/models';
import {
  computeProStats,
  computePuttingPracticeStats,
  deriveHoleTelemetryMetrics,
  estimateRoundRating,
  findMatchingPlayer,
} from './statsEngine';

export type RivalryTag = 'DOMINATED' | 'FAVORITE RIVAL' | 'EVEN MATCH' | 'NEMESIS';

export interface RivalryRecord {
  opponentName: string;
  roundsTogether: number;
  wins: number;
  losses: number;
  ties: number;
  winPct: number;
  /** Negative means primary player is ahead lifetime (golf convention). */
  totalStrokeDiff: number;
  avgMargin: number;
  currentStreak: string;
  bestVictoryMargin: number | null;
  tag: RivalryTag;
}

export interface PersonalRecords {
  bestRoundRelative: number | null;
  bestRoundCourse: string | null;
  highestRating: number | null;
  longestThrowFt: number | null;
  longestThrowDisc: string | null;
  longestBirdieStreak: number;
  longestBogeyFreeStreak: number;
  bestPuttingPct: number | null;
  mostPlayedCourse: string | null;
  mostPlayedCourseCount: number;
}

export type StampAccentKey = 'pine' | 'accent' | 'gold' | 'sky' | 'ink';

export interface FieldcraftStamp {
  id: string;
  code: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressText: string;
  accentKey: StampAccentKey;
}

function classifyRivalryTag(wins: number, losses: number, rounds: number): RivalryTag {
  if (rounds >= 2 && wins >= losses * 2 + 1) return 'DOMINATED';
  if (wins > losses) return 'FAVORITE RIVAL';
  if (losses > wins) return 'NEMESIS';
  return 'EVEN MATCH';
}

export function computeRivalries(
  rounds: Round[],
  primaryPlayerName: string
): RivalryRecord[] {
  const primaryLower = primaryPlayerName.trim().toLowerCase();
  const completed = rounds
    .filter((r) => r.status === 'completed' && r.players.length >= 2)
    .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());

  const oppMap = new Map<
    string,
    {
      opponentName: string;
      wins: number;
      losses: number;
      ties: number;
      strokeDiffSum: number;
      bestVictoryMargin: number | null;
      outcomes: Array<'W' | 'L' | 'T'>;
    }
  >();

  for (const r of completed) {
    const me = findMatchingPlayer(r, primaryPlayerName);
    if (!me) continue;
    const myPlayed = me.holes.filter((h) => h.strokes > 0);
    if (myPlayed.length === 0) continue;

    for (const opp of r.players) {
      if (opp.playerName.trim().toLowerCase() === primaryLower) continue;
      if (opp.playerName === me.playerName) continue;
      const oppPlayed = opp.holes.filter((h) => h.strokes > 0);
      if (oppPlayed.length === 0) continue;

      const key = opp.playerName.trim().toLowerCase();
      const agg = oppMap.get(key) ?? {
        opponentName: opp.playerName,
        wins: 0,
        losses: 0,
        ties: 0,
        strokeDiffSum: 0,
        bestVictoryMargin: null,
        outcomes: [],
      };

      const diff = me.totalStrokes - opp.totalStrokes; // negative = I won
      agg.strokeDiffSum += diff;
      if (diff < 0) {
        agg.wins += 1;
        agg.outcomes.push('W');
        const margin = Math.abs(diff);
        if (agg.bestVictoryMargin === null || margin > agg.bestVictoryMargin) {
          agg.bestVictoryMargin = margin;
        }
      } else if (diff > 0) {
        agg.losses += 1;
        agg.outcomes.push('L');
      } else {
        agg.ties += 1;
        agg.outcomes.push('T');
      }

      oppMap.set(key, agg);
    }
  }

  return Array.from(oppMap.values())
    .map((agg) => {
      const roundsTogether = agg.wins + agg.losses + agg.ties;
      const last = agg.outcomes[agg.outcomes.length - 1] ?? 'T';
      let streakLen = 0;
      for (let i = agg.outcomes.length - 1; i >= 0; i--) {
        if (agg.outcomes[i] === last) streakLen += 1;
        else break;
      }
      return {
        opponentName: agg.opponentName,
        roundsTogether,
        wins: agg.wins,
        losses: agg.losses,
        ties: agg.ties,
        winPct: Math.round((agg.wins / Math.max(1, roundsTogether)) * 100),
        totalStrokeDiff: agg.strokeDiffSum,
        avgMargin: Math.round((agg.strokeDiffSum / Math.max(1, roundsTogether)) * 10) / 10,
        currentStreak: `${last}${streakLen}`,
        bestVictoryMargin: agg.bestVictoryMargin,
        tag: classifyRivalryTag(agg.wins, agg.losses, roundsTogether),
      };
    })
    .sort((a, b) => b.roundsTogether - a.roundsTogether || a.opponentName.localeCompare(b.opponentName));
}

function getStreaksAndFlags(state: OpenFlightState) {
  const completed = state.rounds.filter((r) => r.status === 'completed');
  let bestRoundRelative: number | null = null;
  let bestRoundCourse: string | null = null;
  let highestRating: number | null = null;
  let longestBirdieStreak = 0;
  let longestBogeyFreeStreak = 0;
  let hasAce = false;
  let hasBogeyFreeRound9 = false;
  let hasPerfectC1xRound = false;

  const courseCounts = new Map<string, { name: string; count: number }>();

  for (const r of completed) {
    const p = findMatchingPlayer(r, state.settings.primaryPlayerName);
    if (!p) continue;
    const played = p.holes
      .filter((h) => h.strokes > 0)
      .sort((a, b) => a.holeNumber - b.holeNumber);
    if (played.length === 0) continue;

    const cKey = r.courseName.trim().toLowerCase();
    const prevCourse = courseCounts.get(cKey) ?? { name: r.courseName, count: 0 };
    prevCourse.count += 1;
    courseCounts.set(cKey, prevCourse);

    const totalStrokes = played.reduce((s, h) => s + h.strokes, 0);
    const totalPar = played.reduce((s, h) => s + h.par, 0);
    const rel = totalStrokes - totalPar;
    const totalDist = played.reduce((s, h) => s + (h.distanceFt ?? 0), 0);
    const rating =
      p.roundRating ??
      estimateRoundRating(totalStrokes, totalPar, played.length, totalDist > 0 ? totalDist : undefined);

    if (bestRoundRelative === null || rel < bestRoundRelative) {
      bestRoundRelative = rel;
      bestRoundCourse = r.courseName;
    }
    if (highestRating === null || rating > highestRating) {
      highestRating = rating;
    }

    let curBirdie = 0;
    let curClean = 0;
    let roundHasBogey = false;
    let c1xAtt = 0;
    let c1xMake = 0;

    for (const h of played) {
      if (h.strokes === 1) hasAce = true;
      const diff = h.strokes - h.par;
      if (diff <= -1) {
        curBirdie += 1;
        if (curBirdie > longestBirdieStreak) longestBirdieStreak = curBirdie;
      } else {
        curBirdie = 0;
      }
      if (diff <= 0) {
        curClean += 1;
        if (curClean > longestBogeyFreeStreak) longestBogeyFreeStreak = curClean;
      } else {
        curClean = 0;
        roundHasBogey = true;
      }
      const m = deriveHoleTelemetryMetrics(h);
      if (m.c1xAttempt) c1xAtt += 1;
      if (m.c1xMake) c1xMake += 1;
    }

    if (played.length >= 9 && !roundHasBogey) {
      hasBogeyFreeRound9 = true;
    }
    if (c1xAtt >= 5 && c1xMake === c1xAtt) {
      hasPerfectC1xRound = true;
    }
  }

  let mostPlayedCourse: string | null = null;
  let mostPlayedCourseCount = 0;
  for (const entry of courseCounts.values()) {
    if (entry.count > mostPlayedCourseCount) {
      mostPlayedCourseCount = entry.count;
      mostPlayedCourse = entry.name;
    }
  }

  const longestThrow = [...state.throwLogs].sort((a, b) => b.distanceFt - a.distanceFt)[0];
  const puttSummary = computePuttingPracticeStats(state.practiceSessions);

  return {
    completedCount: completed.length,
    uniqueCourses: courseCounts.size,
    bestRoundRelative,
    bestRoundCourse,
    highestRating,
    longestThrowFt: longestThrow ? Math.round(longestThrow.distanceFt) : null,
    longestThrowDisc: longestThrow?.discName ?? null,
    longestBirdieStreak,
    longestBogeyFreeStreak,
    hasAce,
    hasBogeyFreeRound9,
    hasPerfectC1xRound,
    bestPuttingPct: puttSummary.overallPct !== null ? Math.round(puttSummary.overallPct) : null,
    mostPlayedCourse,
    mostPlayedCourseCount,
  };
}

export function computePersonalRecords(state: OpenFlightState): PersonalRecords {
  const s = getStreaksAndFlags(state);
  return {
    bestRoundRelative: s.bestRoundRelative,
    bestRoundCourse: s.bestRoundCourse,
    highestRating: s.highestRating,
    longestThrowFt: s.longestThrowFt,
    longestThrowDisc: s.longestThrowDisc,
    longestBirdieStreak: s.longestBirdieStreak,
    longestBogeyFreeStreak: s.longestBogeyFreeStreak,
    bestPuttingPct: s.bestPuttingPct,
    mostPlayedCourse: s.mostPlayedCourse,
    mostPlayedCourseCount: s.mostPlayedCourseCount,
  };
}

export function computeFieldcraftStamps(
  state: OpenFlightState,
  options?: { pixelFounder?: boolean }
): FieldcraftStamp[] {
  const s = getStreaksAndFlags(state);
  const pro = computeProStats(state.rounds, state.settings.primaryPlayerName);
  const throwBest = s.longestThrowFt ?? 0;
  const topRating = s.highestRating ?? 0;

  const base: FieldcraftStamp[] = [
    {
      id: 'FIRST_ROUND',
      code: '01',
      title: 'First Card',
      description: 'Complete your first scorecard.',
      unlocked: pro.roundsPlayed >= 1,
      progressText: `${Math.min(1, pro.roundsPlayed)}/1`,
      accentKey: 'ink',
    },
    {
      id: 'UNDER_PAR',
      code: '02',
      title: 'Red Numbers',
      description: 'Finish a round under par.',
      unlocked: s.bestRoundRelative !== null && s.bestRoundRelative < 0,
      progressText: s.bestRoundRelative !== null && s.bestRoundRelative < 0 ? `${s.bestRoundRelative}` : 'E or better',
      accentKey: 'pine',
    },
    {
      id: 'TURKEY',
      code: '03',
      title: 'Birdie Turkey',
      description: '3 straight birdies or better.',
      unlocked: s.longestBirdieStreak >= 3,
      progressText: `${Math.min(3, s.longestBirdieStreak)}/3`,
      accentKey: 'accent',
    },
    {
      id: 'BOGEY_FREE',
      code: '04',
      title: 'Clean Card',
      description: 'Bogey-free 9+ hole round.',
      unlocked: s.hasBogeyFreeRound9,
      progressText: s.hasBogeyFreeRound9 ? 'EARNED' : `${Math.min(9, s.longestBogeyFreeStreak)}/9H`,
      accentKey: 'pine',
    },
    {
      id: 'ACE_CLUB',
      code: '05',
      title: 'Ace Club',
      description: 'Record a 1 on any hole.',
      unlocked: s.hasAce,
      progressText: s.hasAce ? 'ACE!' : '0/1',
      accentKey: 'gold',
    },
    {
      id: 'RATING_950',
      code: '06',
      title: '950 Club',
      description: 'Post a 950+ estimated round.',
      unlocked: topRating >= 950,
      progressText: topRating > 0 ? `${topRating}/950` : '0/950',
      accentKey: 'sky',
    },
    {
      id: 'RATING_1000',
      code: '07',
      title: '1000 Rated',
      description: 'Post a 1000+ MPO round.',
      unlocked: topRating >= 1000,
      progressText: topRating > 0 ? `${topRating}/1000` : '0/1000',
      accentKey: 'gold',
    },
    {
      id: 'PUTTER_100',
      code: '08',
      title: 'Auto C1X',
      description: '100% C1X on 5+ putts in a round.',
      unlocked: s.hasPerfectC1xRound,
      progressText: s.hasPerfectC1xRound ? 'LOCKED' : '0/1',
      accentKey: 'pine',
    },
    {
      id: 'BOMBER_350',
      code: '09',
      title: '350′ Crusher',
      description: 'Log a 350+ ft GPS throw.',
      unlocked: throwBest >= 350,
      progressText: `${Math.min(350, throwBest)}/350′`,
      accentKey: 'accent',
    },
    {
      id: 'BOMBER_400',
      code: '10',
      title: '400′ Cannon',
      description: 'Log a 400+ ft GPS throw.',
      unlocked: throwBest >= 400,
      progressText: `${Math.min(400, throwBest)}/400′`,
      accentKey: 'gold',
    },
    {
      id: 'EXPLORER',
      code: '11',
      title: 'Explorer',
      description: 'Play 3+ distinct courses.',
      unlocked: s.uniqueCourses >= 3,
      progressText: `${Math.min(3, s.uniqueCourses)}/3`,
      accentKey: 'sky',
    },
    {
      id: 'GRINDER',
      code: '12',
      title: 'Card Grinder',
      description: 'Complete 10+ total rounds.',
      unlocked: pro.roundsPlayed >= 10,
      progressText: `${Math.min(10, pro.roundsPlayed)}/10`,
      accentKey: 'ink',
    },
  ];

  if (options?.pixelFounder) {
    return [
      {
        id: 'PIXEL_FOUNDER',
        code: '00',
        title: 'Pixel Founder',
        description: 'Verified Google Pixel Bay Edition · 18H GGP Caddy.',
        unlocked: true,
        progressText: 'PIXEL',
        accentKey: 'sky',
      },
      ...base,
    ];
  }

  return base;
}
