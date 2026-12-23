import { describe, expect, it } from 'vitest';
import { STARTER_BAG } from '../../data/discCatalog';
import {
  analyzeBagGaps,
  classifyStability,
  computeFlightPathPoints,
  getEffectiveFlightNumbers,
  suggestDiscsForHole,
} from '../bagEngine';

describe('bagEngine', () => {
  it('adjusts flight numbers realistically as a disc beats in', () => {
    const base = { speed: 7, glide: 5, turn: 0, fade: 2 };
    const brandNew = getEffectiveFlightNumbers({ ...base, wear: 'new' });
    const seasoned = getEffectiveFlightNumbers({ ...base, wear: 'seasoned' });
    const beatIn = getEffectiveFlightNumbers({ ...base, wear: 'beat_in' });

    expect(seasoned.turn).toBeLessThan(brandNew.turn);
    expect(beatIn.turn).toBeLessThan(seasoned.turn);
    expect(beatIn.fade).toBeLessThan(brandNew.fade);
    expect(beatIn.netStability).toBeLessThan(brandNew.netStability);
  });

  it('mirrors flight paths accurately between RHBH and RHFH/LHBH', () => {
    const disc = { speed: 9, glide: 5, turn: -1, fade: 3, wear: 'new' as const };
    const rhbh = computeFlightPathPoints(disc, 'RHBH');
    const rhfh = computeFlightPathPoints(disc, 'RHFH');
    const lhbh = computeFlightPathPoints(disc, 'LHBH');

    expect(rhbh.length).toBe(rhfh.length);
    // Final fade endpoint mirrors horizontally
    expect(rhbh[rhbh.length - 1].x).toBe(-rhfh[rhfh.length - 1].x);
    expect(rhfh[rhfh.length - 1].x).toBe(lhbh[lhbh.length - 1].x);
    // RHBH overstable disc finishes LEFT (-x)
    expect(rhbh[rhbh.length - 1].x).toBeLessThan(0);
  });

  it('classifies stability and audits bag gaps + overlaps', () => {
    expect(classifyStability(STARTER_BAG.find((d) => d.name === 'Zone')!)).toBe('overstable');
    expect(classifyStability(STARTER_BAG.find((d) => d.name === 'Detour')!)).toBe('understable');
    expect(classifyStability(STARTER_BAG.find((d) => d.name === 'Hex')!)).toBe('neutral');

    const report = analyzeBagGaps(STARTER_BAG);
    expect(report.activeCount).toBe(7);
    expect(report.coverageScorePct).toBe(100);
    expect(report.missingSlots).toHaveLength(0);

    // Overlap detection: 3 identical speed-5 neutral mids
    const dupBag = [
      { ...STARTER_BAG[2], id: 'd1', name: 'Hex' },
      { ...STARTER_BAG[2], id: 'd2', name: 'Buzzz' },
      { ...STARTER_BAG[2], id: 'd3', name: 'Compass' },
    ];
    const dupReport = analyzeBagGaps(dupBag);
    expect(dupReport.overlaps.length).toBeGreaterThanOrEqual(1);
    expect(dupReport.missingSlots.length).toBeGreaterThan(0);
  });

  it('suggests distance-matched discs using logged GPS measurements when available', () => {
    const shortSugg = suggestDiscsForHole(STARTER_BAG, 220, 3);
    expect(shortSugg[0].speed).toBeLessThanOrEqual(5);

    const longSugg = suggestDiscsForHole(STARTER_BAG, 390, 3);
    expect(longSugg.some((d) => d.name === 'Wraith')).toBe(true);

    // Override Hex with huge measured GPS throw
    const overrideLogs = [
      { id: 't1', date: '2026-12-22T00:00:00Z', distanceFt: 385, discId: 'disc-hex-starter', discName: 'Hex' },
    ];
    const withGps = suggestDiscsForHole(STARTER_BAG, 385, 3, overrideLogs);
    expect(withGps[0].name).toBe('Hex');
  });
});
