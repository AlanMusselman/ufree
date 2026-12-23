import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Course } from '../../types/models';
import {
  COURSE_PACK_PREFIX,
  COURSE_PACK_QR_MAX_CHARS,
  HoleCaddyNote,
  countCourseGpsPins,
  decodeCoursePack,
  encodeCoursePack,
} from '../coursePackEngine';

const mockStorage = new Map<string, string>();

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      mockStorage.set(key, value);
    }),
    removeItem: vi.fn(async (key: string) => {
      mockStorage.delete(key);
    }),
  },
}));

import {
  CADDY_BOOK_STORAGE_KEY,
  getCourseHoleNotes,
  loadCaddyBook,
  mergeCourseHoleNotes,
  saveHoleCaddyNote,
} from '../../storage/caddyBookStorage';

const SAMPLE_COURSE: Course = {
  id: 'course-delaveaga-dgc',
  name: 'DeLaveaga DGC',
  location: 'Santa Cruz, CA',
  centerCoord: { lat: 36.9964012, lon: -122.0012089 },
  createdAt: '2026-01-01T00:00:00.000Z',
  layouts: [
    {
      id: 'layout-delaveaga-18',
      name: '18-Hole Classic',
      holes: [
        [3, 300],
        [3, 275],
        [3, 290],
        [3, 315],
        [3, 260],
        [3, 280],
        [4, 465],
        [3, 340],
        [3, 245],
        [3, 320],
        [3, 270],
        [3, 385],
        [3, 305],
        [3, 255],
        [3, 330],
        [3, 290],
        [4, 495],
        [3, 375],
      ].map(([par, distanceFt], i) => {
        const number = i + 1;
        if (number === 1) {
          return {
            number,
            par,
            distanceFt,
            teeCoord: { lat: 36.9960544, lon: -122.0015541 },
            basketCoord: { lat: 36.9967518, lon: -122.0009949 },
          };
        }
        if (number === 2) {
          return {
            number,
            par,
            distanceFt,
            teeCoord: { lat: 36.99682, lon: -122.00088 },
          };
        }
        if (number === 3) {
          return {
            number,
            par,
            distanceFt,
            basketCoord: { lat: 36.99685, lon: -121.99962 },
          };
        }
        return { number, par, distanceFt };
      }),
    },
  ],
};

describe('coursePackEngine', () => {
  it('round-trips course metadata, GPS pins rounded to 5 decimals, and caddy notes', () => {
    const notes: Record<number, HoleCaddyNote> = {
      1: {
        preferredDisc: 'Teebird',
        shotShape: 'flat',
        mandoOrOb: 'Miss left mando pine',
        strategy: 'Throw Teebird flat, land short of ravine.',
        updatedAt: '2026-12-22T18:00:00.000Z',
      },
      7: {
        preferredDisc: 'Wraith',
        shotShape: 'hyzer',
        mandoOrOb: 'OB road right',
        strategy: 'Keep nose down off elevated tee.',
        updatedAt: '2026-12-22T18:05:00.000Z',
      },
    };

    const packed = encodeCoursePack(SAMPLE_COURSE, notes);
    expect(packed.startsWith(COURSE_PACK_PREFIX)).toBe(true);
    expect(packed.length).toBeLessThanOrEqual(COURSE_PACK_QR_MAX_CHARS);

    const decoded = decodeCoursePack(packed);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;

    expect(decoded.course.id).toBe('course-delaveaga-dgc');
    expect(decoded.course.name).toBe('DeLaveaga DGC');
    expect(decoded.course.location).toBe('Santa Cruz, CA');
    expect(decoded.course.centerCoord).toEqual({ lat: 36.9964, lon: -122.00121 });
    expect(decoded.course.layouts).toHaveLength(1);
    expect(decoded.course.layouts[0].id).toBe('layout-delaveaga-18');
    expect(decoded.course.layouts[0].holes).toHaveLength(18);

    const h1 = decoded.course.layouts[0].holes[0];
    expect(h1.par).toBe(3);
    expect(h1.distanceFt).toBe(300);
    expect(h1.teeCoord).toEqual({ lat: 36.99605, lon: -122.00155 });
    expect(h1.basketCoord).toEqual({ lat: 36.99675, lon: -122.00099 });

    const h2 = decoded.course.layouts[0].holes[1];
    expect(h2.teeCoord).toEqual({ lat: 36.99682, lon: -122.00088 });
    expect(h2.basketCoord).toBeUndefined();

    const h3 = decoded.course.layouts[0].holes[2];
    expect(h3.teeCoord).toBeUndefined();
    expect(h3.basketCoord).toEqual({ lat: 36.99685, lon: -121.99962 });

    expect(countCourseGpsPins(decoded.course)).toBe(4);

    expect(decoded.notes[1]).toEqual({
      preferredDisc: 'Teebird',
      shotShape: 'flat',
      mandoOrOb: 'Miss left mando pine',
      strategy: 'Throw Teebird flat, land short of ravine.',
      updatedAt: '2026-12-22T18:00:00.000Z',
    });
    expect(decoded.notes[7].preferredDisc).toBe('Wraith');
    expect(decoded.notes[7].shotShape).toBe('hyzer');
  });

  it('handles omitted, empty, and whitespace-only notes cleanly', () => {
    const packedNoNotes = encodeCoursePack(SAMPLE_COURSE);
    expect(packedNoNotes.includes('"cn"')).toBe(false);

    const decodedNoNotes = decodeCoursePack(packedNoNotes);
    expect(decodedNoNotes.ok).toBe(true);
    if (!decodedNoNotes.ok) return;
    expect(decodedNoNotes.notes).toEqual({});

    const packedEmptyNotes = encodeCoursePack(SAMPLE_COURSE, {
      1: {
        preferredDisc: '   ',
        mandoOrOb: '',
        strategy: '\n  ',
        updatedAt: '2026-12-22T18:00:00.000Z',
      },
    });
    expect(packedEmptyNotes.includes('"cn"')).toBe(false);
    const decodedEmpty = decodeCoursePack(packedEmptyNotes);
    expect(decodedEmpty.ok).toBe(true);
    if (!decodedEmpty.ok) return;
    expect(decodedEmpty.notes).toEqual({});
  });

  it('round-trips multiple layouts and assigns default IDs when omitted', () => {
    const multiCourse: Course = {
      id: 'course-multi',
      name: 'Oak Ridge',
      location: 'Bend, OR',
      createdAt: '2026-01-01T00:00:00.000Z',
      layouts: [
        { id: 'short', name: 'Shorts', holes: [{ number: 1, par: 3, distanceFt: 240 }] },
        { id: 'long', name: 'Longs', holes: [{ number: 1, par: 4, distanceFt: 520 }] },
      ],
    };
    const decoded = decodeCoursePack(encodeCoursePack(multiCourse));
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.course.layouts).toHaveLength(2);
    expect(decoded.course.layouts[1].holes[0]).toEqual({
      number: 1,
      par: 4,
      distanceFt: 520,
    });

    const minimal = decodeCoursePack(
      `${COURSE_PACK_PREFIX}${JSON.stringify({
        v: 1,
        n: 'Pine Park',
        l: '',
        ly: [{ n: 'Main', h: [[3, 280]] }],
      })}`
    );
    expect(minimal.ok).toBe(true);
    if (!minimal.ok) return;
    expect(minimal.course.id).toBe('course-pack-pine-park');
    expect(minimal.course.layouts[0].id).toBe('layout-pine-park-main');
  });

  it('rejects invalid prefixes, broken JSON, unsupported versions, and malformed layouts', () => {
    expect(decodeCoursePack('').ok).toBe(false);
    expect(decodeCoursePack('not-a-pack').ok).toBe(false);
    expect(decodeCoursePack('OF1:{"v":1,"c":"DeLa","par":[3],"p":[["A",[3]]]}').ok).toBe(false);
    expect(decodeCoursePack(`${COURSE_PACK_PREFIX}`).ok).toBe(false);
    expect(decodeCoursePack(`${COURSE_PACK_PREFIX}{broken`).ok).toBe(false);
    expect(decodeCoursePack(`${COURSE_PACK_PREFIX}[]`).ok).toBe(false);
    expect(
      decodeCoursePack(
        `${COURSE_PACK_PREFIX}${JSON.stringify({
          v: 2,
          n: 'Future Course',
          l: 'Nowhere',
          ly: [{ n: 'Main', h: [[3, 300]] }],
        })}`
      ).ok
    ).toBe(false);
    expect(
      decodeCoursePack(
        `${COURSE_PACK_PREFIX}${JSON.stringify({
          v: 1,
          n: '   ',
          l: 'Nowhere',
          ly: [{ n: 'Main', h: [[3, 300]] }],
        })}`
      ).ok
    ).toBe(false);
    expect(
      decodeCoursePack(
        `${COURSE_PACK_PREFIX}${JSON.stringify({
          v: 1,
          n: 'Empty Course',
          l: 'Nowhere',
          ly: [],
        })}`
      ).ok
    ).toBe(false);
    expect(
      decodeCoursePack(
        `${COURSE_PACK_PREFIX}${JSON.stringify({
          v: 1,
          n: 'Bad Hole',
          l: 'Nowhere',
          ly: [{ n: 'Main', h: [[1, 300]] }],
        })}`
      ).ok
    ).toBe(false);
  });

  it('ignores invalid shotShape values and out-of-range coordinates safely', () => {
    const raw = `${COURSE_PACK_PREFIX}${JSON.stringify({
      v: 1,
      n: 'Safe Park',
      l: 'Test',
      c: [999, -120],
      ly: [{ n: 'Main', h: [[3, 300, 36.5, -122.1, 200, 200]] }],
      cn: {
        1: { d: 'Zone', s: 'boomerang', g: 'Pitch up.' },
        0: { g: 'ignored' },
      },
    })}`;

    const decoded = decodeCoursePack(raw);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.course.centerCoord).toBeUndefined();
    expect(decoded.course.layouts[0].holes[0].teeCoord).toEqual({ lat: 36.5, lon: -122.1 });
    expect(decoded.course.layouts[0].holes[0].basketCoord).toBeUndefined();
    expect(decoded.notes[1].preferredDisc).toBe('Zone');
    expect(decoded.notes[1].shotShape).toBeUndefined();
    expect(decoded.notes[1].strategy).toBe('Pitch up.');
    expect(decoded.notes[0]).toBeUndefined();
  });
});

describe('caddyBookStorage', () => {
  beforeEach(() => {
    mockStorage.clear();
  });

  it('saves, loads, clears, and merges hole caddy notes under openflight:v1:caddybook', async () => {
    expect(await loadCaddyBook()).toEqual({});

    await saveHoleCaddyNote('course-delaveaga-dgc', 'layout-delaveaga-18', 1, {
      preferredDisc: 'Teebird',
      shotShape: 'flat',
      strategy: 'Throw Teebird flat, miss left mando',
      updatedAt: '2026-12-22T18:00:00.000Z',
    });

    expect(mockStorage.has(CADDY_BOOK_STORAGE_KEY)).toBe(true);

    let book = await loadCaddyBook();
    let notes = getCourseHoleNotes(book, 'course-delaveaga-dgc', 'layout-delaveaga-18');
    expect(notes[1].preferredDisc).toBe('Teebird');
    expect(notes[1].shotShape).toBe('flat');

    await mergeCourseHoleNotes('course-delaveaga-dgc', 'layout-delaveaga-18', {
      2: {
        preferredDisc: 'Zone',
        shotShape: 'forehand',
        updatedAt: '2026-12-22T18:10:00.000Z',
      },
    });

    book = await loadCaddyBook();
    notes = getCourseHoleNotes(book, 'course-delaveaga-dgc', 'layout-delaveaga-18');
    expect(Object.keys(notes)).toEqual(['1', '2']);

    // Clearing note 1 removes it without dropping note 2
    await saveHoleCaddyNote('course-delaveaga-dgc', 'layout-delaveaga-18', 1, {
      updatedAt: '2026-12-22T18:15:00.000Z',
    });
    book = await loadCaddyBook();
    notes = getCourseHoleNotes(book, 'course-delaveaga-dgc', 'layout-delaveaga-18');
    expect(notes[1]).toBeUndefined();
    expect(notes[2].preferredDisc).toBe('Zone');
  });

  it('supports numeric fallback keys overridden by layout-scoped keys', () => {
    const book = {
      'course-x': {
        '1': { strategy: 'fallback', updatedAt: '2026-01-01T00:00:00.000Z' },
        'layout-a:1': { strategy: 'scoped', updatedAt: '2026-01-02T00:00:00.000Z' },
        '2': { strategy: 'fallback-2', updatedAt: '2026-01-01T00:00:00.000Z' },
      },
    };
    const notes = getCourseHoleNotes(book, 'course-x', 'layout-a');
    expect(notes[1].strategy).toBe('scoped');
    expect(notes[2].strategy).toBe('fallback-2');
  });
});
