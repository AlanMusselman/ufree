import { describe, expect, it } from 'vitest';
import { Round } from '../../types/models';
import {
  computeMatchPlayResult,
  computeSkinsResult,
  formatRoundShareRecap,
} from '../gameModes';

function makeTwoPlayerRound(scoresA: number[], scoresB: number[], mode: 'skins' | 'match' = 'skins'): Round {
  return {
    id: 'gm-1',
    courseId: 'c1',
    courseName: 'Maple Hill',
    layoutId: 'l1',
    layoutName: 'Golds',
    startedAt: '2026-12-22T10:00:00.000Z',
    status: 'in_progress',
    gameMode: mode,
    skinValue: 5,
    trackTelemetry: false,
    source: 'openflight',
    players: [
      {
        playerName: 'Alex',
        totalStrokes: scoresA.reduce((s, v) => s + v, 0),
        totalPar: scoresA.filter((v) => v > 0).length * 3,
        relativeScore: scoresA.filter((v) => v > 0).reduce((s, v) => s + (v - 3), 0),
        holes: scoresA.map((s, i) => ({ holeNumber: i + 1, par: 3, strokes: s })),
      },
      {
        playerName: 'Jordan',
        totalStrokes: scoresB.reduce((s, v) => s + v, 0),
        totalPar: scoresB.filter((v) => v > 0).length * 3,
        relativeScore: scoresB.filter((v) => v > 0).reduce((s, v) => s + (v - 3), 0),
        holes: scoresB.map((s, i) => ({ holeNumber: i + 1, par: 3, strokes: s })),
      },
    ],
  };
}

describe('gameModes engine', () => {
  it('calculates Skins carryovers and payouts accurately', () => {
    // H1 tie (push -> carry 1), H2 tie (push -> carry 2), H3 Alex wins 3 skins ($15), H4 Jordan wins 1 ($5), H5 unplayed
    const r = makeTwoPlayerRound([3, 3, 2, 4, 0], [3, 3, 3, 3, 0], 'skins');
    const skins = computeSkinsResult(r);

    expect(skins.holeResults[2].potValue).toBe(3);
    expect(skins.holeResults[2].winnerName).toBe('Alex');
    expect(skins.holeResults[3].potValue).toBe(1);
    expect(skins.holeResults[3].winnerName).toBe('Jordan');
    expect(skins.carryoverRemaining).toBe(0);
    expect(skins.activePot).toBe(1);

    const alex = skins.playerTotals.find((t) => t.playerName === 'Alex')!;
    const jordan = skins.playerTotals.find((t) => t.playerName === 'Jordan')!;
    expect(alex.skinsWon).toBe(3);
    expect(alex.payout).toBe(15);
    expect(jordan.skinsWon).toBe(1);
    expect(jordan.payout).toBe(5);
  });

  it('tracks Match Play lead, Dormie, and early clinched victory', () => {
    // 5-hole match: Alex wins H1, H2, H3 -> 3 & 2 clinched
    const clinched = makeTwoPlayerRound([2, 2, 2, 0, 0], [3, 3, 3, 0, 0], 'match');
    const m1 = computeMatchPlayResult(clinched)!;
    expect(m1.isClinched).toBe(true);
    expect(m1.statusText).toBe('ALEX 3 & 2');

    // 4-hole match: Alex up 1 with 1 left -> Dormie
    const dormie = makeTwoPlayerRound([2, 3, 3, 0], [3, 3, 3, 0], 'match');
    const m2 = computeMatchPlayResult(dormie)!;
    expect(m2.isDormie).toBe(true);
    expect(m2.statusText).toContain('DORMIE');

    // Halved match
    const halved = makeTwoPlayerRound([3, 2], [3, 3], 'match');
    expect(computeMatchPlayResult(halved)!.statusText).toBe('ALEX 1 UP');
    const even = makeTwoPlayerRound([3, 3], [3, 3], 'match');
    expect(computeMatchPlayResult(even)!.statusText).toBe('HALVED');
  });

  it('formats a clean shareable group-chat recap', () => {
    const r = makeTwoPlayerRound([2, 3, 3], [3, 3, 4], 'skins');
    const text = formatRoundShareRecap(r);
    expect(text).toContain('uFree — Maple Hill');
    expect(text).toContain('Alex:');
    expect(text).toContain('SKINS ($5/skin):');
  });
});
