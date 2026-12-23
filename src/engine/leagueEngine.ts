import { League, Round } from '../types/models';

export interface LeagueStandingRow {
  rank: number;
  playerName: string;
  currentTag: number | null;
  startingTag: number | null;
  tagDelta: number | null; // positive = improved (e.g. #4 -> #2 = +2)
  roundsPlayed: number;
  wins: number;
  bestRelative: number | null;
  avgRelative: number | null;
  handicap: number | null; // 80% of avg relative to par
  netAvg: number | null;
  points: number;
}

export interface LeagueStandingsResult {
  leagueRounds: Round[];
  standings: LeagueStandingRow[];
}

const PLACEMENT_POINTS = [10, 7, 5, 3, 1];
const ATTENDANCE_BONUS = 2;

export function computeLeagueStandings(
  league: League,
  allRounds: Round[]
): LeagueStandingsResult {
  const leagueRounds = allRounds
    .filter((r) => r.status === 'completed' && r.leagueId === league.id)
    .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());

  const startingTags = new Map<string, number>();
  const currentTags = new Map<string, number>();
  const displayNames = new Map<string, string>();
  const stats = new Map<
    string,
    { roundsPlayed: number; wins: number; bestRelative: number; relSum: number; points: number }
  >();

  const ensurePlayer = (rawName: string) => {
    const key = rawName.trim().toLowerCase();
    if (!displayNames.has(key)) {
      displayNames.set(key, rawName.trim());
    }
    if (!stats.has(key)) {
      stats.set(key, {
        roundsPlayed: 0,
        wins: 0,
        bestRelative: Number.POSITIVE_INFINITY,
        relSum: 0,
        points: 0,
      });
    }
    return key;
  };

  // Seed league roster & starting tags
  league.members.forEach((m) => {
    if (!m.name.trim()) return;
    const key = ensurePlayer(m.name);
    if (m.startingTag !== undefined && m.startingTag > 0) {
      startingTags.set(key, m.startingTag);
      currentTags.set(key, m.startingTag);
    }
  });

  // Replay each league round chronologically for points, stats, and Bag Tag swaps
  for (const round of leagueRounds) {
    const participants = round.players
      .filter((p) => p.holes.some((h) => h.strokes > 0))
      .map((p) => {
        const key = ensurePlayer(p.playerName);
        return {
          key,
          rel: p.relativeScore,
          prevTag: currentTags.get(key) ?? Number.MAX_SAFE_INTEGER,
        };
      });

    if (participants.length === 0) continue;

    // Sort best score first; tie-break by lower previous tag
    participants.sort((a, b) => a.rel - b.rel || a.prevTag - b.prevTag);

    // Update basic stats + wins
    const bestScore = participants[0].rel;
    participants.forEach((part) => {
      const agg = stats.get(part.key)!;
      agg.roundsPlayed += 1;
      agg.relSum += part.rel;
      if (part.rel < agg.bestRelative) agg.bestRelative = part.rel;
      if (part.rel === bestScore && participants.length >= 2) {
        agg.wins += 1;
      }
      agg.points += ATTENDANCE_BONUS;
    });

    // Split placement points cleanly across ties
    let idx = 0;
    while (idx < participants.length) {
      let end = idx + 1;
      while (end < participants.length && participants[end].rel === participants[idx].rel) {
        end += 1;
      }
      let pool = 0;
      for (let pos = idx; pos < end; pos += 1) {
        pool += PLACEMENT_POINTS[pos] ?? 0;
      }
      const share = Math.round((pool / (end - idx)) * 10) / 10;
      for (let pos = idx; pos < end; pos += 1) {
        stats.get(participants[pos].key)!.points += share;
      }
      idx = end;
    }

    // Automatic Bag Tag Swap among participating tag holders
    const tagHolders = participants.filter((p) => currentTags.has(p.key));
    if (tagHolders.length >= 2) {
      const poolTags = tagHolders
        .map((p) => currentTags.get(p.key)!)
        .sort((a, b) => a - b);
      tagHolders.forEach((holder, finishIdx) => {
        currentTags.set(holder.key, poolTags[finishIdx]);
      });
    }
  }

  const rows: LeagueStandingRow[] = Array.from(stats.entries()).map(([key, agg]) => {
    const startTag = startingTags.get(key) ?? null;
    const curTag = currentTags.get(key) ?? null;
    const avgRelative =
      agg.roundsPlayed > 0
        ? Math.round((agg.relSum / agg.roundsPlayed) * 10) / 10
        : null;
    const handicap =
      avgRelative !== null ? Math.round(avgRelative * 0.8 * 10) / 10 : null;
    const netAvg =
      avgRelative !== null && handicap !== null
        ? Math.round((avgRelative - handicap) * 10) / 10
        : null;

    return {
      rank: 0,
      playerName: displayNames.get(key) ?? key,
      currentTag: curTag,
      startingTag: startTag,
      tagDelta: startTag !== null && curTag !== null ? startTag - curTag : null,
      roundsPlayed: agg.roundsPlayed,
      wins: agg.wins,
      bestRelative: agg.roundsPlayed > 0 ? agg.bestRelative : null,
      avgRelative,
      handicap,
      netAvg,
      points: Math.round(agg.points * 10) / 10,
    };
  });

  rows.sort((a, b) => {
    if (league.scoringMode === 'tags') {
      const tA = a.currentTag ?? Number.MAX_SAFE_INTEGER;
      const tB = b.currentTag ?? Number.MAX_SAFE_INTEGER;
      return tA - tB || b.points - a.points;
    }
    if (league.scoringMode === 'points') {
      return b.points - a.points || (a.avgRelative ?? 999) - (b.avgRelative ?? 999);
    }
    if (league.scoringMode === 'handicap') {
      if (a.roundsPlayed === 0 && b.roundsPlayed > 0) return 1;
      if (b.roundsPlayed === 0 && a.roundsPlayed > 0) return -1;
      return (a.netAvg ?? 999) - (b.netAvg ?? 999) || b.roundsPlayed - a.roundsPlayed;
    }
    // strokes
    if (a.roundsPlayed === 0 && b.roundsPlayed > 0) return 1;
    if (b.roundsPlayed === 0 && a.roundsPlayed > 0) return -1;
    return (a.avgRelative ?? 999) - (b.avgRelative ?? 999) || b.roundsPlayed - a.roundsPlayed;
  });

  return {
    leagueRounds: [...leagueRounds].reverse(),
    standings: rows.map((r, i) => ({ ...r, rank: i + 1 })),
  };
}
