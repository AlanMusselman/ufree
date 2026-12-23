import { describe, expect, it } from 'vitest';
import { buildPixelGgpCaddyNotes } from '../../data/pixelGgpCaddyPack';
import { SHOT_SHAPE_OPTIONS } from '../coursePackEngine';
import { parsePixelModelHint, parsePixelUserAgent } from '../pixelDetection';

describe('Google Pixel detection helpers', () => {
  it('detects Pixel 9 Pro XL, Pixel 8a, and Pixel Fold from user agents', () => {
    expect(
      parsePixelUserAgent(
        'Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro XL) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'
      )
    ).toEqual({ isPixel: true, modelLabel: 'Pixel 9 Pro XL' });

    expect(
      parsePixelUserAgent(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8a) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36'
      )
    ).toEqual({ isPixel: true, modelLabel: 'Pixel 8a' });

    expect(
      parsePixelUserAgent(
        'Mozilla/5.0 (Linux; Android 14; Pixel Fold) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36'
      )
    ).toEqual({ isPixel: true, modelLabel: 'Pixel Fold' });
  });

  it('rejects iPhone Safari and Samsung Galaxy user agents', () => {
    expect(
      parsePixelUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1'
      )
    ).toEqual({ isPixel: false, modelLabel: null });

    expect(
      parsePixelUserAgent(
        'Mozilla/5.0 (Linux; Android 14; SM-S928U) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36'
      )
    ).toEqual({ isPixel: false, modelLabel: null });
  });

  it('detects Chromium Client Hints and native Android brand/model', () => {
    expect(parsePixelModelHint('Pixel 9')).toEqual({
      isPixel: true,
      modelLabel: 'Pixel 9',
    });
    expect(parsePixelModelHint('Pixel 10 Pro', 'google')).toEqual({
      isPixel: true,
      modelLabel: 'Pixel 10 Pro',
    });
    expect(parsePixelModelHint('SM-G998B', 'samsung')).toEqual({
      isPixel: false,
      modelLabel: null,
    });
  });
});

describe('Pixel 18-hole Golden Gate Park Pro Caddy Pack', () => {
  it('provides complete valid strategy notes for holes 1 through 18', () => {
    const validShapes = new Set(SHOT_SHAPE_OPTIONS.map((o) => o.value));
    const notes = buildPixelGgpCaddyNotes();
    expect(Object.keys(notes)).toHaveLength(18);
    for (let h = 1; h <= 18; h++) {
      const note = notes[h];
      expect(note).toBeDefined();
      expect((note.strategy ?? '').trim().length).toBeGreaterThan(15);
      expect((note.preferredDisc ?? '').trim().length).toBeGreaterThan(2);
      expect(validShapes.has(note.shotShape!)).toBe(true);
    }
  });
});
