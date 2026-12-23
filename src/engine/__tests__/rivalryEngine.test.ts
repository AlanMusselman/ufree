import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../data/seedData';
import { Round } from '../../types/models';
import {
  computeFieldcraftStamps,
  computePersonalRecords,
  computeRivalries,
} from '../rivalryEngine';

function makeRound(id: string, date: string, course: string, myScores: number[], oppScores: number[]): Round {
  const holes = (arr: number[]) =>
    arr.map((s, i) => ({ holeNumber: i + 1, par: 3, distanceFt: 280, strokes: s }));
  const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
  const par = myScores.length * 3;
  return {
    id,
    courseId: `c-${course}`,
    courseName: course,
    layoutId: 'l-1',
    layoutName: 'Main',
    startedAt: date,
    completedAt: date,
    status: 'completed',
    gameMode: 'stroke',
    trackTelemetry: false,
    source: 'openflight',
    players: [
      {
        playerName: 'Player 1',
        holes: holes(myScores),
        totalStrokes: sum(myScores),
        totalPar: par,
        relativeScore: sum(myScores) - par,
      },
      {
        playerName: 'Sam',
        holes: holes(oppScores),
        totalStrokes: sum(oppScores),
        totalPar: par,
        relativeScore: sum(oppScores) - par,
      },
    ],
  };
}

describe('rivalryEngine', () => {
  it('computes head-to-head rivalries, personal records, and Fieldcraft stamps', () => {
    const state = createInitialState();
    state.settings.primaryPlayerName = 'Player 1';
    state.rounds = [
      makeRound('r1', '2026-12-01T12:00:00Z', 'Oak Creek', [2, 2, 2, 3, 3, 3, 3, 3, 3], [3, 3, 3, 3, 3, 3, 3, 3, 3]),
      makeRound('r2', '2026-12-05T12:00:00Z', 'Pine Ridge', [1, 3, 3, 3, 3, 3, 3, 3, 3], [3, 3, 3, 3, 3, 3, 3, 3, 3]),
      makeRound('r3', '2026-12-10T12:00:00Z', 'Bay View', [3, 3, 3, 3, 3, 3, 3, 3, 3], [4, 4, 3, 3, 3, 3, 3, 3, 3]),
    ];
    state.throwLogs = [
      { id: 't1', date: '2026-12-11T00:00:00Z', distanceFt: 365, discName: 'Wraith' },
    ];

    const rivalries = computeRivalries(state.rounds, 'Player 1');
    expect(rivalries).toHaveLength(1);
    expect(rivalries[0].opponentName).toBe('Sam');
    expect(rivalries[0].wins).toBe(3);
    expect(rivalries[0].totalStrokeDiff).toBe(-7);
    expect(rivalries[0].currentStreak).toBe('W3');
    expect(rivalries[0].tag).toBe('DOMINATED');

    const records = computePersonalRecords(state);
    expect(records.bestRoundRelative).toBe(-3);
    expect(records.longestBirdieStreak).toBe(3);
    expect(records.longestThrowFt).toBe(365);

    const stamps = computeFieldcraftStamps(state);
    expect(stamps).toHaveLength(12);
    const unlockedIds = stamps.filter((s) => s.unlocked).map((s) => s.id);
    expect(unlockedIds).toEqual(
      expect.arrayContaining([
        'FIRST_ROUND',
        'UNDER_PAR',
        'TURKEY',
        'BOGEY_FREE',
        'ACE_CLUB',
        'BOMBER_350',
        'EXPLORER',
      ])
    );
  });
});
