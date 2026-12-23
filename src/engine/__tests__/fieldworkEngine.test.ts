import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../data/seedData';
import { computeFieldworkLab } from '../fieldworkEngine';

describe('fieldworkEngine', () => {
  it('handles empty logs gracefully', () => {
    const empty = computeFieldworkLab([], createInitialState().bag);
    expect(empty.totalThrows).toBe(0);
    expect(empty.estimatedArmMph).toBeNull();
    expect(empty.discBreakdowns).toHaveLength(0);
  });

  it('computes arm speed, optimal speed band, spread, and speed-cap warnings', () => {
    const bag = [
      {
        id: 'd-fairway',
        brand: 'Innova',
        name: 'Teebird',
        category: 'fairway' as const,
        speed: 7,
        glide: 5,
        turn: 0,
        fade: 2,
        plastic: 'Star',
        weightGrams: 173,
        wear: 'seasoned' as const,
        color: '#1F5139',
        inBag: true,
      },
      {
        id: 'd-fast',
        brand: 'Innova',
        name: 'Destroyer',
        category: 'distance' as const,
        speed: 12,
        glide: 5,
        turn: -1,
        fade: 3,
        plastic: 'Star',
        weightGrams: 175,
        wear: 'new' as const,
        color: '#C94A1E',
        inBag: true,
      },
    ];

    const lab = computeFieldworkLab(
      [
        { id: '1', date: '2026-12-22', distanceFt: 325, discId: 'd-fairway', discName: 'Teebird' },
        { id: '2', date: '2026-12-22', distanceFt: 315, discId: 'd-fairway', discName: 'Teebird' },
        { id: '3', date: '2026-12-22', distanceFt: 295, discId: 'd-fast', discName: 'Destroyer' },
        { id: '4', date: '2026-12-22', distanceFt: 285, discId: 'd-fast', discName: 'Destroyer' },
      ],
      bag
    );

    expect(lab.totalThrows).toBe(4);
    expect(lab.longestThrowFt).toBe(325);
    expect(lab.estimatedArmMph).toBeGreaterThanOrEqual(50);
    expect(lab.discBreakdowns[0].discName).toBe('Teebird');
    expect(lab.discBreakdowns[0].spreadFt).toBe(10);
    expect(lab.powerDiagnosis).toMatch(/speed cap/i);
  });
});
