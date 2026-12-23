import { describe, expect, it } from 'vitest';
import { HoleScoreEntry, Round } from '../../types/models';
import {
  computeStrokesGainedAndStreaks,
  DIVISION_BENCHMARKS,
  DIVISION_ORDER,
} from '../strokesGainedEngine';

function makeHoles(
  diffs: number[],
  telemetryBuilder?: (idx: number, diff: number) => HoleScoreEntry['telemetry']
): HoleScoreEntry[] {
  return diffs.map((diff, idx) => ({
    holeNumber: idx + 1,
    par: 3,
    strokes: 3 + diff,
    telemetry: telemetryBuilder ? telemetryBuilder(idx, diff) : undefined,
  }));
}

function makeRound(
  id: string,
  startedAt: string,
  holes: HoleScoreEntry[],
  overrides?: Partial<Round>,
  playerName = 'Jordan'
): Round {
  const totalStrokes = holes.reduce((s, h) => s + h.strokes, 0);
  const totalPar = holes.reduce((s, h) => s + h.par, 0);
  return {
    id,
    courseId: 'c1',
    courseName: 'DeLaveaga DGC',
    layoutId: 'l1',
    layoutName: 'Main 18',
    startedAt,
    completedAt: startedAt,
    status: 'completed',
    trackTelemetry: holes.some((h) => h.telemetry !== undefined),
    source: 'openflight',
    players: [
      {
        playerName,
        holes,
        totalStrokes,
        totalPar,
        relativeScore: totalStrokes - totalPar,
      },
    ],
    ...overrides,
  };
}

describe('strokesGainedEngine', () => {
  it('defines monotonically harder benchmarks across all 4 divisions', () => {
    expect(DIVISION_ORDER).toEqual(['rec_850', 'int_900', 'adv_950', 'mpo_1000']);

    const b = DIVISION_ORDER.map((d) => DIVISION_BENCHMARKS[d]);
    for (let i = 1; i < b.length; i++) {
      expect(b[i].rating).toBeGreaterThan(b[i - 1].rating);
      expect(b[i].expectedRelPer18).toBeLessThan(b[i - 1].expectedRelPer18);
      expect(b[i].fairwayPct).toBeGreaterThan(b[i - 1].fairwayPct);
      expect(b[i].c1xPct).toBeGreaterThan(b[i - 1].c1xPct);
      expect(b[i].c2Pct).toBeGreaterThan(b[i - 1].c2Pct);
      expect(b[i].scramblePct).toBeGreaterThan(b[i - 1].scramblePct);
      expect(b[i].obPer18).toBeLessThan(b[i - 1].obPer18);
    }
  });

  it('handles empty rounds and unknown players gracefully', () => {
    const empty = computeStrokesGainedAndStreaks([], 'Jordan', 'int_900');
    expect(empty.roundsPlayed).toBe(0);
    expect(empty.holesPlayed).toBe(0);
    expect(empty.hasTelemetryBreakdown).toBe(false);
    expect(empty.actualRelPer18).toBeNull();
    expect(empty.sgTotal).toBe(0);
    expect(empty.sgTeeToGreen).toBe(0);
    expect(empty.sgPutting).toBe(0);
    expect(empty.sgScramble).toBe(0);
    expect(empty.streaks.longestBirdieStreak).toBe(0);
    expect(empty.streaks.longestBogeyFreeStreak).toBe(0);
    expect(empty.streaks.currentBogeyFreeStreak).toBe(0);
    expect(empty.streaks.bogeyFreeRounds).toBe(0);
    expect(empty.streaks.acesCount).toBe(0);
    expect(empty.streaks.eaglesCount).toBe(0);
    expect(empty.streaks.personalBestCount).toBe(0);
    expect(empty.diagnosis.length).toBeGreaterThan(10);

    const otherPlayer = makeRound('r1', '2026-12-01T10:00:00Z', makeHoles([0, 0, 0]), {}, 'Sam');
    const missing = computeStrokesGainedAndStreaks([otherPlayer], 'Jordan', 'rec_850');
    expect(missing.roundsPlayed).toBe(0);
    expect(missing.streaks.bogeyFreeRounds).toBe(0);
  });

  it('computes scoring proxy SG cleanly when no telemetry is logged', () => {
    // 18-hole round shooting -4 vs par (actualRelPer18 = -4.0)
    const diffs = [-1, -1, -1, -1, ...Array(14).fill(0)];
    const round = makeRound('r1', '2026-12-01T10:00:00Z', makeHoles(diffs));

    const vsRec = computeStrokesGainedAndStreaks([round], 'Jordan', 'rec_850');
    expect(vsRec.hasTelemetryBreakdown).toBe(false);
    expect(vsRec.actualRelPer18).toBe(-4);
    expect(vsRec.sgTotal).toBeCloseTo(10.3, 1); // 6.3 - (-4.0)
    expect(vsRec.sgTeeToGreen + vsRec.sgPutting + vsRec.sgScramble).toBeCloseTo(vsRec.sgTotal, 1);
    expect(vsRec.diagnosis).toMatch(/log tee and putt stats/i);

    const vsMpo = computeStrokesGainedAndStreaks([round], 'Jordan', 'mpo_1000');
    expect(vsMpo.sgTotal).toBeCloseTo(-5.5, 1); // -9.5 - (-4.0)
    expect(vsMpo.sgTeeToGreen + vsMpo.sgPutting + vsMpo.sgScramble).toBeCloseTo(vsMpo.sgTotal, 1);
    expect(vsMpo.sgTeeToGreen).toBeLessThan(0);
    expect(vsMpo.sgPutting).toBeLessThan(0);
  });

  it('computes telemetry-driven putting, scramble, and OB SG accurately', () => {
    // Elite putting (10/10 C1X, 2/2 C2) + great scramble (4/4) + zero OB
    const strongRound = makeRound(
      'r-strong',
      '2026-12-05T10:00:00Z',
      makeHoles(
        [-1, -1, -1, -1, -1, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        (idx) => {
          if (idx < 10) {
            return { teeOutcome: 'c1_reg', puttOutcome: 'c1x_make', obStrokes: 0 };
          }
          if (idx < 12) {
            return { teeOutcome: 'c2_reg', puttOutcome: 'c2_make', obStrokes: 0 };
          }
          if (idx < 16) {
            return { teeOutcome: 'off_fairway', puttOutcome: 'tap_in', obStrokes: 0 };
          }
          return { teeOutcome: 'fairway', puttOutcome: 'tap_in', obStrokes: 0 };
        }
      )
    );

    const strongRes = computeStrokesGainedAndStreaks([strongRound], 'Jordan', 'int_900');
    expect(strongRes.hasTelemetryBreakdown).toBe(true);
    expect(strongRes.playerRates.c1xPct).toBe(100);
    expect(strongRes.playerRates.c2Pct).toBe(100);
    expect(strongRes.playerRates.scramblePct).toBe(100);
    expect(strongRes.playerRates.obPer18).toBe(0);
    expect(strongRes.sgTotal).toBeCloseTo(7.0, 1); // 1.0 - (-6.0)
    expect(strongRes.sgPutting).toBeGreaterThan(3);
    expect(strongRes.sgScramble).toBeGreaterThan(3);
    expect(strongRes.sgTeeToGreen + strongRes.sgPutting + strongRes.sgScramble).toBeCloseTo(
      strongRes.sgTotal,
      1
    );

    // Weak putting (1/10 C1X) + heavy OB + missed scrambles
    const weakRound = makeRound(
      'r-weak',
      '2026-12-06T10:00:00Z',
      makeHoles(
        [1, 1, 1, 1, 1, 1, 2, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0],
        (idx) => {
          if (idx < 10) {
            return {
              teeOutcome: 'c1_reg',
              puttOutcome: idx === 0 ? 'c1x_make' : 'c1x_miss',
              obStrokes: 0,
            };
          }
          if (idx < 14) {
            return {
              teeOutcome: 'ob',
              puttOutcome: 'none',
              obStrokes: 1,
              scrambleOverride: false,
            };
          }
          return { teeOutcome: 'fairway', puttOutcome: 'tap_in', obStrokes: 0 };
        }
      )
    );

    const weakRes = computeStrokesGainedAndStreaks([weakRound], 'Jordan', 'adv_950');
    expect(weakRes.hasTelemetryBreakdown).toBe(true);
    expect(weakRes.sgPutting).toBeLessThan(-4);
    expect(weakRes.sgScramble).toBeLessThan(-4);
    expect(weakRes.sgTotal).toBeLessThan(-10);
    expect(weakRes.sgTeeToGreen + weakRes.sgPutting + weakRes.sgScramble).toBeCloseTo(
      weakRes.sgTotal,
      1
    );
    expect(weakRes.diagnosis.length).toBeGreaterThan(15);
  });

  it('tracks multi-round chronological birdie & bogey-free streaks, aces, eagles, and PBs', () => {
    // Deliberately pass rounds OUT of chronological order to verify sorting
    const r3Holes: HoleScoreEntry[] = [
      { holeNumber: 1, par: 4, strokes: 2 }, // eagle (-2, strokes > 1)
      { holeNumber: 2, par: 3, strokes: 2 }, // birdie (-1)
      { holeNumber: 3, par: 3, strokes: 3 }, // par
      { holeNumber: 4, par: 3, strokes: 3 }, // par
      { holeNumber: 5, par: 3, strokes: 3 }, // par
    ];
    const r3 = makeRound(
      'r3',
      '2026-12-12T10:00:00Z',
      r3Holes, // eagle on h1, birdie on h2, then 3 pars (bogey-free round, rel -3)
      {},
      'jordan' // case-insensitive match
    );
    const r1 = makeRound(
      'r1',
      '2026-12-01T10:00:00Z',
      makeHoles([0, 1, -1, -1, 0]) // bogey h2, then 2 birdies, 3 bogey-free ending holes (rel -1 -> initial PB)
    );
    // Hole 1 of r2 is an ace (par 3, strokes 1 -> diff -2) continuing both streaks from r1!
    const r2Holes: HoleScoreEntry[] = [
      { holeNumber: 1, par: 3, strokes: 1 }, // ace (-2) -> birdie strk 3 (wait: r1 ended on 0, so birdie resets!)
      { holeNumber: 2, par: 3, strokes: 2 }, // birdie (-1)
      { holeNumber: 3, par: 3, strokes: 2 }, // birdie (-1)
      { holeNumber: 4, par: 3, strokes: 2 }, // birdie (-1)
      { holeNumber: 5, par: 3, strokes: 2 }, // birdie (-1)
    ];
    // r2 is bogey-free, rel -6 -> NEW PB!
    // Chronological sequence of diffs:
    // r1: [0, +1, -1, -1, 0]
    // r2: [-2(ace), -1, -1, -1, -1]
    // r3: [-2(eagle), -1, 0, 0, 0]
    // Birdie-or-better streaks: r1(h3-h4)=2, then r2(h1-h5)+r3(h1-h2)=7!
    // Bogey-free streaks: r1(h1)=1, then r1(h3-h5)+r2(h1-h5)+r3(h1-h5)=3+5+5=13!
    // Current bogey-free streak = 13!
    const r2 = makeRound('r2', '2026-12-05T10:00:00Z', r2Holes);

    const inProgress = makeRound(
      'r-wip',
      '2026-12-15T10:00:00Z',
      makeHoles([5, 5, 5]),
      { status: 'in_progress' }
    );

    const res = computeStrokesGainedAndStreaks([r3, inProgress, r1, r2], 'Jordan', 'adv_950');
    expect(res.roundsPlayed).toBe(3);
    expect(res.holesPlayed).toBe(15);
    expect(res.streaks.longestBirdieStreak).toBe(7);
    expect(res.streaks.longestBogeyFreeStreak).toBe(13);
    expect(res.streaks.currentBogeyFreeStreak).toBe(13);
    expect(res.streaks.bogeyFreeRounds).toBe(2); // r2 and r3
    expect(res.streaks.acesCount).toBe(1);
    expect(res.streaks.eaglesCount).toBe(1);
    expect(res.streaks.personalBestCount).toBe(2); // r1 (-1), r2 (-6); r3 (-3) is not better than -6
  });

  it('produces plain-English diagnosis calling out strongest and weakest areas', () => {
    // Great putting (10/10 C1X, 2/2 C2) with bad scramble/OB and modest total score
    const mixed = makeRound(
      'r-mixed',
      '2026-12-08T10:00:00Z',
      makeHoles(
        [-1, -1, 0, 0, 0, 1, 1, 1, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0],
        (idx) => {
          if (idx < 10) {
            return { teeOutcome: 'c1_reg', puttOutcome: 'c1x_make', obStrokes: 0 };
          }
          if (idx < 12) {
            return { teeOutcome: 'c2_reg', puttOutcome: 'c2_make', obStrokes: 0 };
          }
          if (idx < 16) {
            return {
              teeOutcome: 'ob',
              puttOutcome: 'none',
              obStrokes: 2,
              scrambleOverride: false,
            };
          }
          return { teeOutcome: 'fairway', puttOutcome: 'tap_in', obStrokes: 0 };
        }
      )
    );

    const res = computeStrokesGainedAndStreaks([mixed], 'Jordan', 'int_900');
    expect(res.sgPutting).toBeGreaterThan(0.4);
    expect(res.sgScramble).toBeLessThan(-0.4);
    expect(res.sgPutting).toBeGreaterThan(res.sgTeeToGreen);
    expect(res.diagnosis).toMatch(/Putting/i);
    expect(res.diagnosis).toMatch(/Scramble|OB/i);
  });
});
