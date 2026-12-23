import {
  CourseMastery,
  DiscPerformanceStat,
  HoleAverage,
  HoleScoreEntry,
  PlayerRoundScore,
  PracticeDistanceStat,
  ProStatsSummary,
  PuttingPracticeSummary,
  PuttingSession,
  Round,
  StatsFilter,
  TelemetryRatio,
} from '../types/models';

export function estimateRoundRating(
  totalStrokes: number,
  totalPar: number,
  holeCount: number,
  totalDistanceFt?: number
): number {
  const safeHoles = Math.max(1, holeCount);
  const relative = totalStrokes - totalPar;
  let baseParRating = 910;

  if (totalDistanceFt && totalDistanceFt > 0) {
    const avgDist = totalDistanceFt / safeHoles;
    // Scales smoothly from ~900 (220 ft avg) to ~935 (450+ ft avg)
    const normalized = Math.max(0, Math.min(1, (avgDist - 220) / 230));
    baseParRating = 900 + normalized * 35;
  }

  const normalizedRelative = relative * (18 / safeHoles);
  const rating = Math.round(baseParRating - normalizedRelative * 9.5);
  return Math.max(500, Math.min(1100, rating));
}

export function recalcPlayerScore(
  player: PlayerRoundScore,
  overrideRating?: number
): PlayerRoundScore {
  const played = player.holes.filter((h) => h.strokes > 0);
  const totalStrokes = played.reduce((sum, h) => sum + h.strokes, 0);
  const totalPar = played.reduce((sum, h) => sum + h.par, 0);
  const relativeScore = totalStrokes - totalPar;
  const totalDistanceFt = played.reduce((sum, h) => sum + (h.distanceFt ?? 0), 0);
  const roundRating =
    overrideRating !== undefined
      ? overrideRating
      : played.length > 0
      ? estimateRoundRating(
          totalStrokes,
          totalPar,
          played.length,
          totalDistanceFt > 0 ? totalDistanceFt : undefined
        )
      : undefined;

  return {
    ...player,
    totalStrokes,
    totalPar,
    relativeScore,
    roundRating,
  };
}

export interface DerivedHoleMetrics {
  hasTelemetry: boolean;
  hasTee: boolean;
  fairwayHit: boolean;
  parked: boolean;
  c1Reg: boolean;
  c2Reg: boolean;
  hasPutt: boolean;
  c1xAttempt: boolean;
  c1xMake: boolean;
  c2Attempt: boolean;
  c2Make: boolean;
  obStrokes: number;
  scrambleOpp: boolean;
  scrambleSaved: boolean;
}

export function deriveHoleTelemetryMetrics(hole: HoleScoreEntry): DerivedHoleMetrics {
  const t = hole.telemetry;
  if (!t) {
    return {
      hasTelemetry: false,
      hasTee: false,
      fairwayHit: false,
      parked: false,
      c1Reg: false,
      c2Reg: false,
      hasPutt: false,
      c1xAttempt: false,
      c1xMake: false,
      c2Attempt: false,
      c2Make: false,
      obStrokes: 0,
      scrambleOpp: false,
      scrambleSaved: false,
    };
  }

  const tee = t.teeOutcome;
  const putt = t.puttOutcome;
  const obStrokes = Math.max(0, t.obStrokes ?? 0);
  const hasTee = tee !== undefined;
  const hasPutt = putt !== undefined && putt !== 'none';
  const hasTelemetry = hasTee || hasPutt || obStrokes > 0 || t.scrambleOverride !== undefined;

  const parked = tee === 'parked';
  const c1Reg = tee === 'parked' || tee === 'c1_reg';
  const c2Reg = tee === 'parked' || tee === 'c1_reg' || tee === 'c2_reg';
  const fairwayHit =
    tee === 'fairway' || tee === 'parked' || tee === 'c1_reg' || tee === 'c2_reg';

  const c1xAttempt = putt === 'c1x_make' || putt === 'c1x_miss';
  const c1xMake = putt === 'c1x_make';
  const c2Attempt = putt === 'c2_make' || putt === 'c2_miss';
  const c2Make = putt === 'c2_make';

  const scrambleOpp =
    tee === 'off_fairway' || tee === 'ob' || obStrokes > 0 || t.scrambleOverride !== undefined;
  const scrambleSaved =
    t.scrambleOverride !== undefined
      ? t.scrambleOverride
      : scrambleOpp && hole.strokes > 0 && hole.strokes <= hole.par;

  return {
    hasTelemetry,
    hasTee,
    fairwayHit,
    parked,
    c1Reg,
    c2Reg,
    hasPutt,
    c1xAttempt,
    c1xMake,
    c2Attempt,
    c2Make,
    obStrokes,
    scrambleOpp,
    scrambleSaved,
  };
}

function makeRatio(numerator: number, denominator: number): TelemetryRatio {
  return {
    numerator,
    denominator,
    pct: denominator > 0 ? Math.round((numerator / denominator) * 1000) / 10 : null,
  };
}

export function findMatchingPlayer(
  round: Round,
  primaryPlayerName: string
): PlayerRoundScore | undefined {
  const target = primaryPlayerName.trim().toLowerCase();
  if (!target) return round.players[0];
  return (
    round.players.find((p) => p.playerName.trim().toLowerCase() === target) ?? undefined
  );
}

export function computeRoundTelemetrySummary(player: PlayerRoundScore) {
  let trackedHoles = 0;
  let teeHoles = 0;
  let fairway = 0;
  let parked = 0;
  let c1Reg = 0;
  let c2Reg = 0;
  let c1xAtt = 0;
  let c1xMake = 0;
  let c2Att = 0;
  let c2Make = 0;
  let scrambleOpp = 0;
  let scrambleSaved = 0;
  let obTotal = 0;

  for (const h of player.holes) {
    if (h.strokes <= 0) continue;
    const m = deriveHoleTelemetryMetrics(h);
    if (!m.hasTelemetry) continue;
    trackedHoles += 1;
    if (m.hasTee) {
      teeHoles += 1;
      if (m.fairwayHit) fairway += 1;
      if (m.parked) parked += 1;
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
    obTotal += m.obStrokes;
  }

  return {
    trackedHoles,
    fairway: makeRatio(fairway, teeHoles),
    parked: makeRatio(parked, teeHoles),
    c1Reg: makeRatio(c1Reg, teeHoles),
    c2Reg: makeRatio(c2Reg, teeHoles),
    c1x: makeRatio(c1xMake, c1xAtt),
    c2: makeRatio(c2Make, c2Att),
    scramble: makeRatio(scrambleSaved, scrambleOpp),
    obStrokesTotal: obTotal,
    obPer18:
      trackedHoles > 0 ? Math.round((obTotal / trackedHoles) * 18 * 10) / 10 : null,
  };
}

export function computeProStats(
  rounds: Round[],
  primaryPlayerName: string,
  filter?: StatsFilter,
  nowMs: number = Date.now()
): ProStatsSummary {
  const completed = rounds
    .filter((r) => r.status === 'completed')
    .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());

  let scoped = completed
    .map((round) => ({
      round,
      player: findMatchingPlayer(round, primaryPlayerName),
    }))
    .filter((entry): entry is { round: Round; player: PlayerRoundScore } => {
      if (!entry.player) return false;
      const playedHoles = entry.player.holes.filter((h) => h.strokes > 0);
      return playedHoles.length > 0;
    });

  if (filter?.courseName && filter.courseName !== 'all') {
    const courseTarget = filter.courseName.trim().toLowerCase();
    scoped = scoped.filter(
      (e) => e.round.courseName.trim().toLowerCase() === courseTarget
    );
  }

  const range = filter?.range ?? 'all';
  if (range === '10') {
    scoped = scoped.slice(-10);
  } else if (range === '20') {
    scoped = scoped.slice(-20);
  } else if (range === '30d' || range === '90d' || range === '1y') {
    const days = range === '30d' ? 30 : range === '90d' ? 90 : 365;
    const cutoff = nowMs - days * 86400 * 1000;
    scoped = scoped.filter((e) => new Date(e.round.startedAt).getTime() >= cutoff);
  }

  if (scoped.length === 0) {
    return {
      roundsPlayed: 0,
      holesPlayed: 0,
      bestRelative: null,
      avgRelative: null,
      avgRating: null,
      ratingDelta: null,
      distribution: {
        aceOrEagle: 0,
        birdie: 0,
        par: 0,
        bogey: 0,
        doublePlus: 0,
        total: 0,
        aceOrEaglePct: 0,
        birdiePct: 0,
        parPct: 0,
        bogeyPct: 0,
        doublePlusPct: 0,
      },
      telemetry: {
        trackedHoles: 0,
        fairway: makeRatio(0, 0),
        parked: makeRatio(0, 0),
        c1Reg: makeRatio(0, 0),
        c2Reg: makeRatio(0, 0),
        c1x: makeRatio(0, 0),
        c2: makeRatio(0, 0),
        scramble: makeRatio(0, 0),
        obStrokesTotal: 0,
        obPer18: null,
      },
      trendPoints: [],
      courseMastery: [],
      discPerformance: [],
    };
  }

  let holesPlayed = 0;
  let bestRelative = Number.POSITIVE_INFINITY;
  let relSum = 0;
  let ratingSum = 0;

  let aceOrEagle = 0;
  let birdie = 0;
  let par = 0;
  let bogey = 0;
  let doublePlus = 0;

  let trackedHoles = 0;
  let teeHoles = 0;
  let fairway = 0;
  let parked = 0;
  let c1Reg = 0;
  let c2Reg = 0;
  let c1xAtt = 0;
  let c1xMake = 0;
  let c2Att = 0;
  let c2Make = 0;
  let scrambleOpp = 0;
  let scrambleSaved = 0;
  let obTotal = 0;

  const trendPoints = [];
  const discMap = new Map<
    string,
    { discName: string; uses: number; birdies: number; teeChecks: number; fwHits: number; relSum: number }
  >();
  const courseMap = new Map<
    string,
    {
      courseName: string;
      roundsPlayed: number;
      bestRelative: number;
      relSum: number;
      ratingSum: number;
      holeMap: Map<number, { par: number; strokeSum: number; relSum: number; count: number }>;
    }
  >();

  for (const { round, player } of scoped) {
    const played = player.holes.filter((h) => h.strokes > 0);
    const totalStrokes = played.reduce((s, h) => s + h.strokes, 0);
    const totalPar = played.reduce((s, h) => s + h.par, 0);
    const rel = totalStrokes - totalPar;
    const totalDist = played.reduce((s, h) => s + (h.distanceFt ?? 0), 0);
    const rating =
      player.roundRating ??
      estimateRoundRating(
        totalStrokes,
        totalPar,
        played.length,
        totalDist > 0 ? totalDist : undefined
      );

    holesPlayed += played.length;
    if (rel < bestRelative) bestRelative = rel;
    relSum += rel;
    ratingSum += rating;

    trendPoints.push({
      roundId: round.id,
      date: round.startedAt,
      courseName: round.courseName,
      relativeScore: rel,
      rating,
    });

    const cKey = round.courseName.trim().toLowerCase();
    let cAgg = courseMap.get(cKey);
    if (!cAgg) {
      cAgg = {
        courseName: round.courseName,
        roundsPlayed: 0,
        bestRelative: Number.POSITIVE_INFINITY,
        relSum: 0,
        ratingSum: 0,
        holeMap: new Map(),
      };
      courseMap.set(cKey, cAgg);
    }
    cAgg.roundsPlayed += 1;
    if (rel < cAgg.bestRelative) cAgg.bestRelative = rel;
    cAgg.relSum += rel;
    cAgg.ratingSum += rating;

    for (const h of played) {
      const diff = h.strokes - h.par;
      if (diff <= -2) aceOrEagle += 1;
      else if (diff === -1) birdie += 1;
      else if (diff === 0) par += 1;
      else if (diff === 1) bogey += 1;
      else doublePlus += 1;

      let hAgg = cAgg.holeMap.get(h.holeNumber);
      if (!hAgg) {
        hAgg = { par: h.par, strokeSum: 0, relSum: 0, count: 0 };
        cAgg.holeMap.set(h.holeNumber, hAgg);
      }
      hAgg.strokeSum += h.strokes;
      hAgg.relSum += diff;
      hAgg.count += 1;

      const m = deriveHoleTelemetryMetrics(h);
      const taggedDisc = h.telemetry?.discName?.trim();
      if (taggedDisc) {
        const dKey = taggedDisc.toLowerCase();
        let dAgg = discMap.get(dKey);
        if (!dAgg) {
          dAgg = {
            discName: taggedDisc,
            uses: 0,
            birdies: 0,
            teeChecks: 0,
            fwHits: 0,
            relSum: 0,
          };
          discMap.set(dKey, dAgg);
        }
        dAgg.uses += 1;
        if (diff <= -1) dAgg.birdies += 1;
        dAgg.relSum += diff;
        if (m.hasTee) {
          dAgg.teeChecks += 1;
          if (m.fairwayHit) dAgg.fwHits += 1;
        }
      }

      if (m.hasTelemetry) {
        trackedHoles += 1;
        if (m.hasTee) {
          teeHoles += 1;
          if (m.fairwayHit) fairway += 1;
          if (m.parked) parked += 1;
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
        obTotal += m.obStrokes;
      }
    }
  }

  let ratingDelta: number | null = null;
  if (trendPoints.length >= 2) {
    const lastFive = trendPoints.slice(-5);
    const prior = trendPoints.slice(0, -5).slice(-5);
    if (prior.length > 0) {
      const lastAvg = lastFive.reduce((s, p) => s + p.rating, 0) / lastFive.length;
      const priorAvg = prior.reduce((s, p) => s + p.rating, 0) / prior.length;
      ratingDelta = Math.round(lastAvg - priorAvg);
    }
  }

  const pct = (count: number) =>
    holesPlayed > 0 ? Math.round((count / holesPlayed) * 1000) / 10 : 0;

  const courseMastery: CourseMastery[] = Array.from(courseMap.values())
    .map((c) => {
      const holeAvgs: HoleAverage[] = Array.from(c.holeMap.entries()).map(
        ([holeNumber, h]) => ({
          holeNumber,
          par: h.par,
          avgStrokes: Math.round((h.strokeSum / h.count) * 100) / 100,
          avgRelative: Math.round((h.relSum / h.count) * 100) / 100,
          attempts: h.count,
        })
      );
      holeAvgs.sort((a, b) => a.avgRelative - b.avgRelative);
      return {
        courseName: c.courseName,
        roundsPlayed: c.roundsPlayed,
        bestRelative: c.bestRelative,
        avgRelative: Math.round((c.relSum / c.roundsPlayed) * 10) / 10,
        avgRating: Math.round(c.ratingSum / c.roundsPlayed),
        easiestHole: holeAvgs.length > 0 ? holeAvgs[0] : null,
        toughestHole: holeAvgs.length > 0 ? holeAvgs[holeAvgs.length - 1] : null,
      };
    })
    .sort((a, b) => b.roundsPlayed - a.roundsPlayed);

  return {
    roundsPlayed: scoped.length,
    holesPlayed,
    bestRelative,
    avgRelative: Math.round((relSum / scoped.length) * 10) / 10,
    avgRating: Math.round(ratingSum / scoped.length),
    ratingDelta,
    distribution: {
      aceOrEagle,
      birdie,
      par,
      bogey,
      doublePlus,
      total: holesPlayed,
      aceOrEaglePct: pct(aceOrEagle),
      birdiePct: pct(birdie),
      parPct: pct(par),
      bogeyPct: pct(bogey),
      doublePlusPct: pct(doublePlus),
    },
    telemetry: {
      trackedHoles,
      fairway: makeRatio(fairway, teeHoles),
      parked: makeRatio(parked, teeHoles),
      c1Reg: makeRatio(c1Reg, teeHoles),
      c2Reg: makeRatio(c2Reg, teeHoles),
      c1x: makeRatio(c1xMake, c1xAtt),
      c2: makeRatio(c2Make, c2Att),
      scramble: makeRatio(scrambleSaved, scrambleOpp),
      obStrokesTotal: obTotal,
      obPer18:
        trackedHoles > 0 ? Math.round((obTotal / trackedHoles) * 18 * 10) / 10 : null,
    },
    trendPoints,
    courseMastery,
    discPerformance: Array.from(discMap.values())
      .map(
        (d): DiscPerformanceStat => ({
          discName: d.discName,
          uses: d.uses,
          birdiePct: Math.round((d.birdies / d.uses) * 1000) / 10,
          fairwayPct:
            d.teeChecks > 0
              ? Math.round((d.fwHits / d.teeChecks) * 1000) / 10
              : null,
          avgRelative: Math.round((d.relSum / d.uses) * 100) / 100,
        })
      )
      .sort((a, b) => b.uses - a.uses),
  };
}

export function computePuttingPracticeStats(
  sessions: PuttingSession[]
): PuttingPracticeSummary {
  if (sessions.length === 0) {
    return {
      totalSessions: 0,
      totalMakes: 0,
      totalAttempts: 0,
      overallPct: null,
      bestDistanceFt: null,
      byDistance: [],
    };
  }

  let totalMakes = 0;
  let totalAttempts = 0;
  const distMap = new Map<number, { makes: number; attempts: number }>();

  for (const s of sessions) {
    const makes = Math.max(0, s.makes);
    const attempts = Math.max(makes, s.attempts);
    totalMakes += makes;
    totalAttempts += attempts;

    const prev = distMap.get(s.distanceFt) ?? { makes: 0, attempts: 0 };
    distMap.set(s.distanceFt, {
      makes: prev.makes + makes,
      attempts: prev.attempts + attempts,
    });
  }

  const byDistance: PracticeDistanceStat[] = Array.from(distMap.entries())
    .map(([distanceFt, v]) => ({
      distanceFt,
      makes: v.makes,
      attempts: v.attempts,
      pct: v.attempts > 0 ? Math.round((v.makes / v.attempts) * 1000) / 10 : 0,
    }))
    .sort((a, b) => a.distanceFt - b.distanceFt);

  // Best distance where at least 70% make rate achieved (else shortest attempted)
  const qualifying = byDistance.filter((d) => d.attempts >= 5 && d.pct >= 70);
  const bestDistanceFt =
    qualifying.length > 0
      ? qualifying[qualifying.length - 1].distanceFt
      : byDistance.length > 0
      ? byDistance[0].distanceFt
      : null;

  return {
    totalSessions: sessions.length,
    totalMakes,
    totalAttempts,
    overallPct:
      totalAttempts > 0
        ? Math.round((totalMakes / totalAttempts) * 1000) / 10
        : null,
    bestDistanceFt,
    byDistance,
  };
}
