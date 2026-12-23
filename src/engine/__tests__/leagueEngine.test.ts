import { describe, expect, it } from 'vitest';
import { League, Round } from '../../types/models';
import { computeLeagueStandings } from '../leagueEngine';

function makeLeagueRound(
  id: string,
  leagueId: string,
  date: string,
  scores: Array<[string, number]>
): Round {
  return {
    id,
    courseId: 'c1',
    courseName: 'DeLaveaga DGC',
    layoutId: 'l1',
    layoutName: 'Classic',
    startedAt: date,
    status: 'completed',
    leagueId,
    trackTelemetry: false,
    source: 'openflight',
    players: scores.map(([name, rel]) => ({
      playerName: name,
      totalStrokes: 54 + rel,
      totalPar: 54,
      relativeScore: rel,
      holes: [{ holeNumber: 1, par: 5, strokes: Math.max(1, 5 + rel) }],
    })),
  };
}

const CLUB: League = {
  id: 'club-1',
  name: 'Sunday Tag Club',
  scoringMode: 'tags',
  members: [
    { name: 'Alex', startingTag: 1 },
    { name: 'Jordan', startingTag: 2 },
    { name: 'Sam', startingTag: 3 },
  ],
  createdAt: '2026-01-01T00:00:00Z',
};

describe('leagueEngine', () => {
  it('swaps Bag Tags chronologically across league rounds and computes delta', () => {
    // Round 1: Sam (-2) beats Alex (E) and Jordan (+1) -> Sam takes #1, Alex #2, Jordan #3
    const r1 = makeLeagueRound('r1', 'club-1', '2026-12-01T10:00:00Z', [
      ['Alex', 0],
      ['Jordan', 1],
      ['Sam', -2],
    ]);
    // Round 2: Jordan (-1) beats Sam (+1) (Alex absent!) -> Jordan takes #1, Sam takes #3, Alex keeps #2
    const r2 = makeLeagueRound('r2', 'club-1', '2026-12-08T10:00:00Z', [
      ['Jordan', -1],
      ['Sam', 1],
    ]);

    const { standings } = computeLeagueStandings(CLUB, [r2, r1]);
    expect(standings[0].playerName).toBe('Jordan');
    expect(standings[0].currentTag).toBe(1);
    expect(standings[0].tagDelta).toBe(1); // #2 -> #1

    expect(standings[1].playerName).toBe('Alex');
    expect(standings[1].currentTag).toBe(2);

    expect(standings[2].playerName).toBe('Sam');
    expect(standings[2].currentTag).toBe(3);
  });

  it('splits placement points cleanly on ties and calculates 80% handicap', () => {
    const r1 = makeLeagueRound('r1', 'club-1', '2026-12-01T10:00:00Z', [
      ['Alex', -2],
      ['Jordan', -2], // tied 1st: (10+7)/2 + 2 = 10.5
      ['Sam', 5], // 3rd: 5 + 2 = 7, handicap = 5 * 0.8 = 4
    ]);

    const { standings } = computeLeagueStandings(
      { ...CLUB, scoringMode: 'points' },
      [r1]
    );
    expect(standings[0].points).toBe(10.5);
    expect(standings[1].points).toBe(10.5);
    expect(standings[2].points).toBe(7);
    expect(standings[2].handicap).toBe(4);
    expect(standings[2].netAvg).toBe(1);
  });

  it('sorts properly by handicap and strokes', () => {
    const r1 = makeLeagueRound('r1', 'club-1', '2026-12-01T10:00:00Z', [
      ['Alex', -3],
      ['Jordan', 2],
    ]);
    const hcp = computeLeagueStandings({ ...CLUB, scoringMode: 'handicap' }, [r1]).standings;
    expect(hcp[0].playerName).toBe('Alex');

    const str = computeLeagueStandings({ ...CLUB, scoringMode: 'strokes' }, [r1]).standings;
    expect(str[0].playerName).toBe('Alex');
    expect(str[2].roundsPlayed).toBe(0);
  });
});
