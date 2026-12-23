import { afterEach, describe, expect, it, vi } from 'vitest';
import { STARTER_BAG } from '../../data/discCatalog';
import { BagDisc } from '../../types/models';
import { getEffectiveFlightNumbers } from '../bagEngine';
import {
  classifyRelativeWind,
  computeBearingDegrees,
  computeWindAdvice,
  fetchLiveWindOpenMeteo,
  getManualWindFromDegrees,
  parseOpenMeteoWind,
} from '../windEngine';

const makeDisc = (overrides: Partial<BagDisc> & Pick<BagDisc, 'id' | 'name' | 'speed' | 'glide' | 'turn' | 'fade'>): BagDisc => ({
  brand: 'Test',
  plastic: 'Star',
  weightGrams: 174,
  category: 'fairway',
  wear: 'new',
  color: '#1F5139',
  inBag: true,
  ...overrides,
});

describe('windEngine', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('computeBearingDegrees', () => {
    it('computes cardinal and diagonal bearings clockwise from North', () => {
      const origin = { lat: 37.0, lon: -122.0 };
      expect(computeBearingDegrees(origin, { lat: 37.001, lon: -122.0 })).toBeCloseTo(0, 1);
      expect(computeBearingDegrees(origin, { lat: 37.0, lon: -121.999 })).toBeCloseTo(90, 0);
      expect(computeBearingDegrees(origin, { lat: 36.999, lon: -122.0 })).toBeCloseTo(180, 1);
      expect(computeBearingDegrees(origin, { lat: 37.0, lon: -122.001 })).toBeCloseTo(270, 0);
      const ne = computeBearingDegrees(origin, { lat: 37.001, lon: -121.99875 });
      expect(ne).toBeGreaterThan(35);
      expect(ne).toBeLessThan(55);
      expect(computeBearingDegrees(origin, origin)).toBe(0);
    });
  });

  describe('classifyRelativeWind', () => {
    it('returns calm when wind speed is below 4 mph', () => {
      const res = classifyRelativeWind(0, 0, 3.9);
      expect(res.kind).toBe('calm');
      expect(res.label).toBe('CALM');
    });

    it('classifies headwind, tailwind, L->R, and R->L relative to hole bearing', () => {
      // Throwing North (0 deg)
      const head = classifyRelativeWind(0, 0, 12);
      expect(head.kind).toBe('headwind');
      expect(head.headwindComponentMph).toBeCloseTo(12, 1);
      expect(head.crosswindComponentMph).toBeCloseTo(0, 1);

      const tail = classifyRelativeWind(0, 180, 15);
      expect(tail.kind).toBe('tailwind');
      expect(tail.headwindComponentMph).toBeCloseTo(-15, 1);
      expect(tail.crosswindComponentMph).toBeCloseTo(0, 1);

      // Blowing from West (270 deg) toward East => Left-to-Right facing North
      const ltr = classifyRelativeWind(0, 270, 10);
      expect(ltr.kind).toBe('left_to_right');
      expect(ltr.crosswindComponentMph).toBeCloseTo(-10, 1);
      expect(ltr.headwindComponentMph).toBeCloseTo(0, 1);

      // Blowing from East (90 deg) toward West => Right-to-Left facing North
      const rtl = classifyRelativeWind(0, 90, 10);
      expect(rtl.kind).toBe('right_to_left');
      expect(rtl.crosswindComponentMph).toBeCloseTo(10, 1);
      expect(rtl.headwindComponentMph).toBeCloseTo(0, 1);
    });

    it('handles rotated hole bearings and manual preset mapping', () => {
      const bearing = 135; // Throwing SE
      expect(classifyRelativeWind(bearing, getManualWindFromDegrees(bearing, 'head'), 14).kind).toBe('headwind');
      expect(classifyRelativeWind(bearing, getManualWindFromDegrees(bearing, 'tail'), 14).kind).toBe('tailwind');
      expect(classifyRelativeWind(bearing, getManualWindFromDegrees(bearing, 'ltr'), 14).kind).toBe('left_to_right');
      expect(classifyRelativeWind(bearing, getManualWindFromDegrees(bearing, 'rtl'), 14).kind).toBe('right_to_left');
    });

    it('classifies quartering wind according to dominant component', () => {
      // 30 deg off nose => cos(30) > sin(30) => headwind
      const qHead = classifyRelativeWind(90, 120, 20);
      expect(qHead.kind).toBe('headwind');
      expect(qHead.headwindComponentMph).toBeCloseTo(17.3, 1);
      expect(qHead.crosswindComponentMph).toBeCloseTo(10, 1);

      // 70 deg off nose from left => crosswind dominates
      const qCross = classifyRelativeWind(0, 290, 20);
      expect(qCross.kind).toBe('left_to_right');
    });
  });

  describe('computeWindAdvice', () => {
    it('computes calm, headwind (+2.5 ft/mph), and tailwind (-1.8 ft/mph) plays-like deltas', () => {
      const calm = computeWindAdvice(
        300,
        3,
        0,
        { speedMph: 2, fromDegrees: 0, source: 'manual', fetchedAt: '' },
        STARTER_BAG
      );
      expect(calm.distanceDeltaFt).toBe(0);
      expect(calm.playsLikeFt).toBe(300);

      const head14 = computeWindAdvice(
        300,
        3,
        0,
        { speedMph: 14, fromDegrees: 0, source: 'manual', fetchedAt: '' },
        STARTER_BAG
      );
      expect(head14.kind).toBe('headwind');
      expect(head14.distanceDeltaFt).toBe(35);
      expect(head14.playsLikeFt).toBe(335);

      const tail14 = computeWindAdvice(
        300,
        3,
        0,
        { speedMph: 14, fromDegrees: 180, source: 'manual', fetchedAt: '' },
        STARTER_BAG
      );
      expect(tail14.kind).toBe('tailwind');
      expect(tail14.distanceDeltaFt).toBe(-25);
      expect(tail14.playsLikeFt).toBe(275);
    });

    it('clamps extreme wind plays-like adjustments to realistic bounds', () => {
      const galeHead = computeWindAdvice(
        300,
        3,
        0,
        { speedMph: 90, fromDegrees: 0, source: 'manual', fetchedAt: '' },
        STARTER_BAG
      );
      expect(galeHead.distanceDeltaFt).toBe(150);
      expect(galeHead.playsLikeFt).toBe(450);

      const galeTail = computeWindAdvice(
        300,
        3,
        0,
        { speedMph: 90, fromDegrees: 180, source: 'manual', fetchedAt: '' },
        STARTER_BAG
      );
      expect(galeTail.distanceDeltaFt).toBe(-105);
      expect(galeTail.playsLikeFt).toBe(195);
    });

    it('prefers overstable molds in headwinds and glidier/understable molds in tailwinds', () => {
      const testBag: BagDisc[] = [
        makeDisc({ id: 'os', name: 'Firebird', speed: 9, glide: 3, turn: 0, fade: 4 }),
        makeDisc({ id: 'us', name: 'Leopard3', speed: 7, glide: 5, turn: -2, fade: 1 }),
        makeDisc({ id: 'glide', name: 'River', speed: 7, glide: 7, turn: -1, fade: 1 }),
        makeDisc({ id: 'bench', name: 'BenchDisc', speed: 8, glide: 5, turn: 0, fade: 3, inBag: false }),
      ];

      const headAdvice = computeWindAdvice(
        300,
        3,
        0,
        { speedMph: 16, gustMph: 24, fromDegrees: 0, source: 'manual', fetchedAt: '' },
        testBag
      );
      expect(headAdvice.recommendedDiscs[0].name).toBe('Firebird');
      expect(headAdvice.recommendedDiscs.some((d) => d.name === 'BenchDisc')).toBe(false);
      expect(headAdvice.stabilityCue).toContain('gusts 24');
      expect(getEffectiveFlightNumbers(headAdvice.recommendedDiscs[0]).netStability).toBeGreaterThan(2);

      const tailAdvice = computeWindAdvice(
        320,
        3,
        0,
        { speedMph: 16, fromDegrees: 180, source: 'manual', fetchedAt: '' },
        testBag
      );
      expect(tailAdvice.recommendedDiscs[0].name).not.toBe('Firebird');
      expect(['River', 'Leopard3']).toContain(tailAdvice.recommendedDiscs[0].name);
    });

    it('respects measured GPS throw logs when selecting discs', () => {
      const advice = computeWindAdvice(
        360,
        3,
        0,
        { speedMph: 0, fromDegrees: 0, source: 'manual', fetchedAt: '' },
        STARTER_BAG,
        [
          {
            id: 'log-1',
            date: '2026-12-22T00:00:00Z',
            distanceFt: 360,
            discId: 'disc-hex-starter',
            discName: 'Hex',
          },
        ]
      );
      expect(advice.recommendedDiscs[0].name).toBe('Hex');
    });
  });

  describe('Open-Meteo parsing & fetch', () => {
    it('parses valid Open-Meteo current wind JSON payloads', () => {
      const parsed = parseOpenMeteoWind({
        current: {
          time: '2026-12-23T05:45',
          temperature_2m: 62.6,
          wind_speed_10m: 11.4,
          wind_direction_10m: 360,
          wind_gusts_10m: 19.8,
        },
      });
      expect(parsed).toEqual({
        speedMph: 11.4,
        gustMph: 19.8,
        fromDegrees: 0,
        tempF: 63,
        source: 'open-meteo',
        fetchedAt: '2026-12-23T05:45',
      });
    });

    it('throws on malformed Open-Meteo payloads', () => {
      expect(() => parseOpenMeteoWind({})).toThrow(/missing valid wind/i);
      expect(() => parseOpenMeteoWind({ current: { wind_speed_10m: 10 } })).toThrow(/missing valid wind/i);
    });

    it('fetches from the Open-Meteo forecast endpoint and handles HTTP / timeout errors', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          current: {
            time: '2026-12-23T06:00',
            temperature_2m: 58.2,
            wind_speed_10m: 9.7,
            wind_direction_10m: 225,
            wind_gusts_10m: 15.2,
          },
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const reading = await fetchLiveWindOpenMeteo({ lat: 36.9964, lon: -122.0012 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const calledUrl = String(fetchMock.mock.calls[0][0]);
      expect(calledUrl).toContain('https://api.open-meteo.com/v1/forecast');
      expect(calledUrl).toContain('wind_speed_unit=mph');
      expect(calledUrl).toContain('temperature_unit=fahrenheit');
      expect(reading.source).toBe('open-meteo');
      expect(reading.speedMph).toBe(9.7);
      expect(reading.fromDegrees).toBe(225);

      fetchMock.mockResolvedValueOnce({ ok: false, status: 503 });
      await expect(fetchLiveWindOpenMeteo({ lat: 36.99, lon: -122.0 })).rejects.toThrow(/HTTP 503/);

      const abortErr = new Error('aborted');
      abortErr.name = 'AbortError';
      fetchMock.mockRejectedValueOnce(abortErr);
      await expect(fetchLiveWindOpenMeteo({ lat: 36.99, lon: -122.0 })).rejects.toThrow(/timed out/i);

      await expect(fetchLiveWindOpenMeteo({ lat: Number.NaN, lon: -122 })).rejects.toThrow(/Valid GPS/);
    });
  });
});
