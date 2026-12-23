import { formatRelativeScore, formatShortDate } from '../theme/colors';
import { Round } from '../types/models';

export interface SkinsHoleResult {
  holeNumber: number;
  potValue: number;
  winnerName: string | null; // null = push / carryover
  lowestStrokes: number;
  played: boolean;
}

export interface SkinsPlayerTotal {
  playerName: string;
  skinsWon: number;
  payout: number;
}

export interface SkinsSummary {
  skinValue: number;
  holeResults: SkinsHoleResult[];
  playerTotals: SkinsPlayerTotal[];
  carryoverRemaining: number;
  activePot: number;
}

export function computeSkinsResult(round: Round): SkinsSummary {
  const skinValue = round.skinValue && round.skinValue > 0 ? round.skinValue : 1;
  const holeCount = round.players[0]?.holes.length ?? 0;
  const skinsCount = new Map<string, number>();
  round.players.forEach((p) => skinsCount.set(p.playerName, 0));

  const holeResults: SkinsHoleResult[] = [];
  let carryover = 0;

  for (let hIdx = 0; hIdx < holeCount; hIdx += 1) {
    const holeNumber = round.players[0].holes[hIdx].holeNumber;
    const entries = round.players.map((p) => ({
      name: p.playerName,
      strokes: p.holes[hIdx]?.strokes ?? 0,
    }));

    const allPlayed = entries.length >= 2 && entries.every((e) => e.strokes > 0);
    if (!allPlayed) {
      holeResults.push({
        holeNumber,
        potValue: 1 + carryover,
        winnerName: null,
        lowestStrokes: 0,
        played: false,
      });
      continue;
    }

    const lowest = Math.min(...entries.map((e) => e.strokes));
    const winners = entries.filter((e) => e.strokes === lowest);
    const potValue = 1 + carryover;

    if (winners.length === 1) {
      const winner = winners[0].name;
      skinsCount.set(winner, (skinsCount.get(winner) ?? 0) + potValue);
      holeResults.push({
        holeNumber,
        potValue,
        winnerName: winner,
        lowestStrokes: lowest,
        played: true,
      });
      carryover = 0;
    } else {
      holeResults.push({
        holeNumber,
        potValue,
        winnerName: null,
        lowestStrokes: lowest,
        played: true,
      });
      carryover += 1;
    }
  }

  const playerTotals: SkinsPlayerTotal[] = round.players
    .map((p) => {
      const won = skinsCount.get(p.playerName) ?? 0;
      return {
        playerName: p.playerName,
        skinsWon: won,
        payout: Math.round(won * skinValue * 100) / 100,
      };
    })
    .sort((a, b) => b.skinsWon - a.skinsWon);

  return {
    skinValue,
    holeResults,
    playerTotals,
    carryoverRemaining: carryover,
    activePot: 1 + carryover,
  };
}

export interface MatchPlaySummary {
  playerA: string;
  playerB: string;
  holesWonA: number;
  holesWonB: number;
  halved: number;
  holesPlayed: number;
  holesRemaining: number;
  leaderName: string | null;
  leadMargin: number;
  isDormie: boolean;
  isClinched: boolean;
  statusText: string;
}

export function computeMatchPlayResult(round: Round): MatchPlaySummary | null {
  if (round.players.length < 2) return null;
  const pA = round.players[0];
  const pB = round.players[1];
  const holeCount = Math.min(pA.holes.length, pB.holes.length);

  let holesWonA = 0;
  let holesWonB = 0;
  let halved = 0;
  let holesPlayed = 0;
  let clinchedAt: { leader: string; margin: number; remaining: number } | null = null;

  for (let i = 0; i < holeCount; i += 1) {
    const sA = pA.holes[i]?.strokes ?? 0;
    const sB = pB.holes[i]?.strokes ?? 0;
    if (sA <= 0 || sB <= 0) continue;

    holesPlayed += 1;
    if (sA < sB) holesWonA += 1;
    else if (sB < sA) holesWonB += 1;
    else halved += 1;

    const margin = Math.abs(holesWonA - holesWonB);
    const remaining = holeCount - holesPlayed;
    if (!clinchedAt && margin > remaining) {
      clinchedAt = {
        leader: holesWonA > holesWonB ? pA.playerName : pB.playerName,
        margin,
        remaining,
      };
    }
  }

  const holesRemaining = holeCount - holesPlayed;
  const diff = holesWonA - holesWonB;
  const leaderName = diff === 0 ? null : diff > 0 ? pA.playerName : pB.playerName;
  const leadMargin = Math.abs(diff);
  const isDormie = !clinchedAt && leadMargin > 0 && leadMargin === holesRemaining;
  const isClinched = Boolean(clinchedAt);

  let statusText = 'ALL SQUARE';
  if (clinchedAt) {
    statusText =
      clinchedAt.remaining > 0
        ? `${clinchedAt.leader.toUpperCase()} ${clinchedAt.margin} & ${clinchedAt.remaining}`
        : `${clinchedAt.leader.toUpperCase()} ${clinchedAt.margin} UP`;
  } else if (holesRemaining === 0 && holesPlayed > 0) {
    statusText =
      leaderName !== null ? `${leaderName.toUpperCase()} ${leadMargin} UP` : 'HALVED';
  } else if (leaderName === null) {
    statusText = `ALL SQUARE · ${holesRemaining} LEFT`;
  } else if (isDormie) {
    statusText = `${leaderName.toUpperCase()} DORMIE (${leadMargin} UP)`;
  } else {
    statusText = `${leaderName.toUpperCase()} ${leadMargin} UP · ${holesRemaining} LEFT`;
  }

  return {
    playerA: pA.playerName,
    playerB: pB.playerName,
    holesWonA,
    holesWonB,
    halved,
    holesPlayed,
    holesRemaining,
    leaderName,
    leadMargin,
    isDormie,
    isClinched,
    statusText,
  };
}

export function formatRoundShareRecap(round: Round): string {
  const modeLabel = (round.gameMode ?? 'stroke').toUpperCase();
  const lines: string[] = [
    `uFree — ${round.courseName} (${round.layoutName})`,
    `${formatShortDate(round.startedAt)} · ${modeLabel}`,
    '---',
  ];

  const sortedPlayers = [...round.players].sort((a, b) => a.relativeScore - b.relativeScore);
  for (const p of sortedPlayers) {
    const birdies = p.holes.filter((h) => h.strokes > 0 && h.strokes - h.par <= -1).length;
    const rtg = p.roundRating !== undefined ? ` | Rtg ${p.roundRating}` : '';
    lines.push(
      `${p.playerName}: ${formatRelativeScore(p.relativeScore)} (${p.totalStrokes}) · ${birdies}B${rtg}`
    );
  }

  if (round.gameMode === 'skins' && round.players.length >= 2) {
    const skins = computeSkinsResult(round);
    lines.push('---');
    lines.push(
      `SKINS ($${skins.skinValue}/skin): ` +
        skins.playerTotals.map((t) => `${t.playerName} ${t.skinsWon} ($${t.payout})`).join(', ')
    );
  }

  if (round.gameMode === 'match' && round.players.length >= 2) {
    const match = computeMatchPlayResult(round);
    if (match) {
      lines.push('---');
      lines.push(`MATCH: ${match.statusText}`);
    }
  }

  if (round.notes) {
    lines.push(`Notes: ${round.notes}`);
  }

  return lines.join('\n');
}
