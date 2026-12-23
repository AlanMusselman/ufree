import { describe, expect, it } from 'vitest';
import {
  createJylyGame,
  createLadderGame,
  getJylySummary,
  getLadderSummary,
  JYLY_TOTAL_ROUNDS,
  recordJylyRound,
  recordLadderRack,
  undoJylyRound,
  undoLadderRack,
} from '../puttGameEngine';

describe('puttGameEngine', () => {
  it('scores JYLY rounds, moves station 5+makes meters, and supports undo', () => {
    let g = createJylyGame();
    expect(g.currentDistanceM).toBe(10);

    g = recordJylyRound(g, 5); // 5 * 10 = 50 -> stays 10m
    expect(g.currentDistanceM).toBe(10);
    g = recordJylyRound(g, 3); // 3 * 10 = 30 -> moves to 8m
    expect(g.currentDistanceM).toBe(8);
    g = recordJylyRound(g, 4); // 4 * 8 = 32 -> moves to 9m
    expect(g.currentDistanceM).toBe(9);

    const summary = getJylySummary(g);
    expect(summary.totalPoints).toBe(112);
    expect(summary.makesTotal).toBe(12);
    expect(summary.attemptsTotal).toBe(15);

    g = undoJylyRound(g);
    expect(g.currentDistanceM).toBe(8);
    expect(getJylySummary(g).totalPoints).toBe(80);

    // Finish a perfect 20-round game => 1000 points
    let perfect = createJylyGame();
    for (let i = 0; i < JYLY_TOTAL_ROUNDS; i++) {
      perfect = recordJylyRound(perfect, 5);
    }
    expect(perfect.completed).toBe(true);
    expect(getJylySummary(perfect).totalPoints).toBe(1000);
    expect(getJylySummary(perfect).tierLabel).toBe('TOURING PRO');
  });

  it('advances, holds, drops, undoes, and clears Circle Ladder', () => {
    let l = createLadderGame();
    expect(getLadderSummary(l).currentDistanceFt).toBe(15);

    l = recordLadderRack(l, 4); // up -> 20'
    expect(getLadderSummary(l).currentDistanceFt).toBe(20);
    l = recordLadderRack(l, 3); // hold -> 20'
    expect(getLadderSummary(l).currentDistanceFt).toBe(20);
    l = recordLadderRack(l, 1); // down -> 15'
    expect(getLadderSummary(l).currentDistanceFt).toBe(15);
    l = undoLadderRack(l); // back to 20'
    expect(getLadderSummary(l).currentDistanceFt).toBe(20);

    // Climb all the way through 40'
    for (let i = 0; i < 5; i++) {
      l = recordLadderRack(l, 5);
    }
    expect(l.cleared).toBe(true);
  });
});
