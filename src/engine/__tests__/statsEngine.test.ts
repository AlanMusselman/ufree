import { describe, expect, it } from 'vitest';
import { Round } from '../../types/models';
import {
  computeProStats,
  computePuttingPracticeStats,
  deriveHoleTelemetryMetrics,
  estimateRoundRating,
} from '../statsEngine';

function buildTelemetryRound(overrides?: Partial<Round>): Round {
  return {
    id: 'rnd-1',
    courseId: 'c1',
    courseName: 'Golden Gate Park DGC',
    layoutId: 'l1',
    layoutName: 'Main',
    startedAt: '2026-12-01T10:00:00.000Z',
    completedAt: '2026-12-01T12:00:00.000Z',
    status: 'completed',
    trackTelemetry: true,
    source: 'openflight',
    players: [
      {
        playerName: 'Alex',
        totalStrokes: 15,
        totalPar: 15,
        relativeScore: 0,
        holes: [
          {
            holeNumber: 1,
            par: 3,
            strokes: 2,
            telemetry: { teeOutcome: 'parked', puttOutcome: 'tap_in', obStrokes: 0 },
          },
          {
            holeNumber: 2,
            par: 3,
            strokes: 3,
            telemetry: { teeOutcome: 'c1_reg', puttOutcome: 'c1x_miss', obStrokes: 0 },
          },
          {
            holeNumber: 3,
            par: 3,
            strokes: 3,
            telemetry: { teeOutcome: 'off_fairway', puttOutcome: 'c1x_make', obStrokes: 0 },
          },
          {
            holeNumber: 4,
            par: 3,
            strokes: 4,
            telemetry: { teeOutcome: 'ob', puttOutcome: 'c2_miss', obStrokes: 1 },
          },
          {
            holeNumber: 5,
            par: 3,
            strokes: 3,
            telemetry: {
              teeOutcome: 'off_fairway',
              puttOutcome: 'c2_make',
              obStrokes: 0,
              scrambleOverride: false,
            },
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe('statsEngine', () => {
  it('estimates sensible round ratings across par and under-par rounds', () => {
    const even = estimateRoundRating(54, 54, 18, 5400);
    const minusFive = estimateRoundRating(49, 54, 18, 5400);
    const longPar = estimateRoundRating(64, 64, 18, 8600);

    expect(minusFive).toBeGreaterThan(even);
    expect(longPar).toBeGreaterThan(even);
    expect(estimateRoundRating(18, 54, 18)).toBeLessThanOrEqual(1100);
    expect(estimateRoundRating(120, 54, 18)).toBeGreaterThanOrEqual(500);
  });

  it('derives telemetry flags including auto-scramble and manual override', () => {
    const round = buildTelemetryRound();
    const holes = round.players[0].holes;

    const h1 = deriveHoleTelemetryMetrics(holes[0]);
    expect(h1.fairwayHit).toBe(true);
    expect(h1.parked).toBe(true);
    expect(h1.c1Reg).toBe(true);

    // Hole 3: off fairway but made par (3 on par 3) => auto scramble saved
    const h3 = deriveHoleTelemetryMetrics(holes[2]);
    expect(h3.fairwayHit).toBe(false);
    expect(h3.scrambleOpp).toBe(true);
    expect(h3.scrambleSaved).toBe(true);

    // Hole 5: off fairway and made par, but manually overridden to false
    const h5 = deriveHoleTelemetryMetrics(holes[4]);
    expect(h5.scrambleOpp).toBe(true);
    expect(h5.scrambleSaved).toBe(false);
  });

  it('aggregates score distribution, telemetry ratios, OB/18, and course mastery accurately', () => {
    const r1 = buildTelemetryRound();
    const r2: Round = {
      id: 'rnd-2',
      courseId: 'c1',
      courseName: 'Golden Gate Park DGC',
      layoutId: 'l1',
      layoutName: 'Main',
      startedAt: '2026-12-10T10:00:00.000Z',
      completedAt: '2026-12-10T12:00:00.000Z',
      status: 'completed',
      trackTelemetry: false,
      source: 'ufree-csv',
      players: [
        {
          playerName: 'alex', // case-insensitive match
          totalStrokes: 13,
          totalPar: 15,
          relativeScore: -2,
          holes: [
            { holeNumber: 1, par: 3, strokes: 1 }, // ace / eagle
            { holeNumber: 2, par: 3, strokes: 3 },
            { holeNumber: 3, par: 3, strokes: 3 },
            { holeNumber: 4, par: 3, strokes: 3 },
            { holeNumber: 5, par: 3, strokes: 3 },
          ],
        },
      ],
    };

    const stats = computeProStats([r1, r2], 'Alex');
    expect(stats.roundsPlayed).toBe(2);
    expect(stats.holesPlayed).toBe(10);
    expect(stats.bestRelative).toBe(-2);
    expect(stats.avgRelative).toBe(-1);

    expect(stats.distribution.aceOrEagle).toBe(1);
    expect(stats.distribution.birdie).toBe(1);
    expect(stats.distribution.par).toBe(7);
    expect(stats.distribution.bogey).toBe(1);
    expect(stats.distribution.doublePlus).toBe(0);

    // Telemetry from r1's 5 tracked holes
    expect(stats.telemetry.trackedHoles).toBe(5);
    expect(stats.telemetry.fairway.numerator).toBe(2);
    expect(stats.telemetry.fairway.denominator).toBe(5);
    expect(stats.telemetry.fairway.pct).toBe(40);
    expect(stats.telemetry.c1x.numerator).toBe(1);
    expect(stats.telemetry.c1x.denominator).toBe(2);
    expect(stats.telemetry.c1x.pct).toBe(50);
    expect(stats.telemetry.c2.numerator).toBe(1);
    expect(stats.telemetry.c2.denominator).toBe(2);
    expect(stats.telemetry.scramble.numerator).toBe(1);
    expect(stats.telemetry.scramble.denominator).toBe(3);
    expect(stats.telemetry.obStrokesTotal).toBe(1);
    expect(stats.telemetry.obPer18).toBe(3.6);

    // Course mastery
    expect(stats.courseMastery).toHaveLength(1);
    expect(stats.courseMastery[0].easiestHole?.holeNumber).toBe(1);
    expect(stats.courseMastery[0].toughestHole?.holeNumber).toBe(4);
  });

  it('respects range and course filters', () => {
    const oldRound = buildTelemetryRound({
      id: 'rnd-old',
      startedAt: '2025-01-01T10:00:00.000Z',
      courseName: 'Morley Field',
    });
    const newRound = buildTelemetryRound({
      id: 'rnd-new',
      startedAt: '2026-12-18T10:00:00.000Z',
      courseName: 'Golden Gate Park DGC',
    });

    const nowMs = new Date('2026-12-22T00:00:00.000Z').getTime();
    const recent = computeProStats([oldRound, newRound], 'Alex', { range: '30d' }, nowMs);
    expect(recent.roundsPlayed).toBe(1);
    expect(recent.courseMastery[0].courseName).toBe('Golden Gate Park DGC');

    const byCourse = computeProStats([oldRound, newRound], 'Alex', { courseName: 'Morley Field' });
    expect(byCourse.roundsPlayed).toBe(1);
    expect(byCourse.courseMastery[0].courseName).toBe('Morley Field');
  });

  it('tracks disc performance and putting practice mastery', () => {
    const r = buildTelemetryRound();
    r.players[0].holes[0].telemetry = {
      ...r.players[0].holes[0].telemetry!,
      discId: 'd-hex',
      discName: 'Hex',
    };
    const stats = computeProStats([r], 'Alex');
    expect(stats.discPerformance).toHaveLength(1);
    expect(stats.discPerformance[0].discName).toBe('Hex');
    expect(stats.discPerformance[0].birdiePct).toBe(100);
    expect(stats.discPerformance[0].fairwayPct).toBe(100);

    const practice = computePuttingPracticeStats([
      { id: 'p1', date: '2026-12-20T00:00:00Z', distanceFt: 20, makes: 18, attempts: 20 },
      { id: 'p2', date: '2026-12-21T00:00:00Z', distanceFt: 30, makes: 10, attempts: 20 },
    ]);
    expect(practice.totalMakes).toBe(28);
    expect(practice.totalAttempts).toBe(40);
    expect(practice.overallPct).toBe(70);
    expect(practice.bestDistanceFt).toBe(20);
  });
});
