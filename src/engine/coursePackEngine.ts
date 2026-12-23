import { Course, CourseLayout, GeoPoint, HoleSpec } from '../types/models';

export const COURSE_PACK_PREFIX = 'OFCOURSE1:';
export const COURSE_PACK_QR_MAX_CHARS = 1400;

export type ShotShape = 'hyzer' | 'flat' | 'anhyzer' | 'forehand' | 'roller';

export interface HoleCaddyNote {
  preferredDisc?: string;
  shotShape?: ShotShape;
  mandoOrOb?: string;
  strategy?: string;
  updatedAt: string;
}

/** Keyed by `${layoutId}:${holeNumber}` or holeNumber string. */
export type CourseCaddyNotes = Record<string, HoleCaddyNote>;

export const SHOT_SHAPE_OPTIONS: ReadonlyArray<{ value: ShotShape; label: string }> = [
  { value: 'hyzer', label: 'HYZER' },
  { value: 'flat', label: 'FLAT' },
  { value: 'anhyzer', label: 'ANHYZER' },
  { value: 'forehand', label: 'FH' },
  { value: 'roller', label: 'ROLLER' },
];

const VALID_SHOT_SHAPES = new Set<ShotShape>([
  'hyzer',
  'flat',
  'anhyzer',
  'forehand',
  'roller',
]);

type CompactCoord = [number, number];

/**
 * Compact hole tuple:
 * [par, distanceFt]
 * or [par, distanceFt, teeLat, teeLon]
 * or [par, distanceFt, teeLat | null, teeLon | null, basketLat, basketLon]
 */
type CompactHoleTuple =
  | [number, number]
  | [number, number, number, number]
  | [number, number, number | null, number | null, number, number];

interface CompactLayout {
  id?: string;
  n: string;
  h: CompactHoleTuple[];
}

interface CompactNote {
  d?: string; // preferredDisc
  s?: ShotShape; // shotShape
  m?: string; // mandoOrOb
  g?: string; // strategy
  u?: string; // updatedAt
}

interface CompactCoursePack {
  v: 1;
  id?: string;
  n: string; // course name
  l: string; // location
  c?: CompactCoord; // centerCoord
  ly: CompactLayout[];
  cn?: Record<string, CompactNote>; // holeNumber string -> note
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'course'
  );
}

function roundCoord(value: number): number {
  return Math.round(value * 1e5) / 1e5;
}

function isValidCoordNumber(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

function isValidGeoPoint(pt: unknown): pt is GeoPoint {
  if (!pt || typeof pt !== 'object') return false;
  const candidate = pt as { lat?: unknown; lon?: unknown };
  return isValidCoordNumber(candidate.lat, -90, 90) && isValidCoordNumber(candidate.lon, -180, 180);
}

function encodeCoord(pt?: GeoPoint): CompactCoord | undefined {
  if (!isValidGeoPoint(pt)) return undefined;
  return [roundCoord(pt.lat), roundCoord(pt.lon)];
}

function decodeCoordPair(raw: unknown): GeoPoint | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return undefined;
  const [lat, lon] = raw;
  if (!isValidCoordNumber(lat, -90, 90) || !isValidCoordNumber(lon, -180, 180)) return undefined;
  return { lat: roundCoord(lat), lon: roundCoord(lon) };
}

function cleanText(value?: string, maxLen = 220): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

export function isNoteEmpty(note?: Partial<HoleCaddyNote> | null): boolean {
  if (!note) return true;
  const hasDisc = Boolean(cleanText(note.preferredDisc));
  const hasShape = Boolean(note.shotShape && VALID_SHOT_SHAPES.has(note.shotShape));
  const hasMando = Boolean(cleanText(note.mandoOrOb));
  const hasStrategy = Boolean(cleanText(note.strategy));
  return !hasDisc && !hasShape && !hasMando && !hasStrategy;
}

export function normalizeHoleCaddyNote(
  note: Partial<HoleCaddyNote>,
  fallbackIso?: string
): HoleCaddyNote | null {
  const preferredDisc = cleanText(note.preferredDisc, 80);
  const shotShape =
    note.shotShape && VALID_SHOT_SHAPES.has(note.shotShape) ? note.shotShape : undefined;
  const mandoOrOb = cleanText(note.mandoOrOb, 140);
  const strategy = cleanText(note.strategy, 260);

  if (!preferredDisc && !shotShape && !mandoOrOb && !strategy) {
    return null;
  }

  const rawDate = typeof note.updatedAt === 'string' ? note.updatedAt.trim() : '';
  const parsedDate = rawDate ? new Date(rawDate) : null;
  const updatedAt =
    parsedDate && !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toISOString()
      : fallbackIso ?? new Date().toISOString();

  const normalized: HoleCaddyNote = { updatedAt };
  if (preferredDisc) normalized.preferredDisc = preferredDisc;
  if (shotShape) normalized.shotShape = shotShape;
  if (mandoOrOb) normalized.mandoOrOb = mandoOrOb;
  if (strategy) normalized.strategy = strategy;
  return normalized;
}

function encodeHole(hole: HoleSpec): CompactHoleTuple {
  const par = Number.isFinite(hole.par) && hole.par >= 2 ? Math.round(hole.par) : 3;
  const dist =
    Number.isFinite(hole.distanceFt) && hole.distanceFt >= 0
      ? Math.round(hole.distanceFt)
      : 0;
  const tee = encodeCoord(hole.teeCoord);
  const basket = encodeCoord(hole.basketCoord);

  if (tee && basket) {
    return [par, dist, tee[0], tee[1], basket[0], basket[1]];
  }
  if (basket) {
    return [par, dist, null, null, basket[0], basket[1]];
  }
  if (tee) {
    return [par, dist, tee[0], tee[1]];
  }
  return [par, dist];
}

function decodeHole(raw: unknown, index: number): HoleSpec | null {
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const parRaw = raw[0];
  const distRaw = raw[1];
  if (
    typeof parRaw !== 'number' ||
    !Number.isFinite(parRaw) ||
    parRaw < 2 ||
    parRaw > 7 ||
    typeof distRaw !== 'number' ||
    !Number.isFinite(distRaw) ||
    distRaw < 0
  ) {
    return null;
  }

  const hole: HoleSpec = {
    number: index + 1,
    par: Math.round(parRaw),
    distanceFt: Math.round(distRaw),
  };

  if (raw.length >= 4 && raw[2] !== null && raw[3] !== null) {
    const tee = decodeCoordPair([raw[2], raw[3]]);
    if (tee) hole.teeCoord = tee;
  }
  if (raw.length >= 6 && raw[4] !== null && raw[5] !== null) {
    const basket = decodeCoordPair([raw[4], raw[5]]);
    if (basket) hole.basketCoord = basket;
  }

  return hole;
}

export function encodeCoursePack(
  course: Course,
  notes?: Record<number, HoleCaddyNote>
): string {
  const layouts: CompactLayout[] = course.layouts.map((layout) => {
    const compact: CompactLayout = {
      n: layout.name.trim() || 'Main',
      h: layout.holes.map(encodeHole),
    };
    if (layout.id && layout.id.trim()) {
      compact.id = layout.id.trim();
    }
    return compact;
  });

  const compact: CompactCoursePack = {
    v: 1,
    n: course.name.trim() || 'Untitled Course',
    l: (course.location ?? '').trim(),
    ly: layouts,
  };

  if (course.id && course.id.trim()) {
    compact.id = course.id.trim();
  }

  const center = encodeCoord(course.centerCoord);
  if (center) {
    compact.c = center;
  }

  if (notes) {
    const encodedNotes: Record<string, CompactNote> = {};
    const sortedKeys = Object.keys(notes)
      .map((k) => Number(k))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 99)
      .sort((a, b) => a - b);

    for (const holeNum of sortedKeys) {
      const normalized = normalizeHoleCaddyNote(notes[holeNum]);
      if (!normalized) continue;
      const entry: CompactNote = {};
      if (normalized.preferredDisc) entry.d = normalized.preferredDisc;
      if (normalized.shotShape) entry.s = normalized.shotShape;
      if (normalized.mandoOrOb) entry.m = normalized.mandoOrOb;
      if (normalized.strategy) entry.g = normalized.strategy;
      if (normalized.updatedAt) entry.u = normalized.updatedAt.slice(0, 19);
      encodedNotes[String(holeNum)] = entry;
    }

    if (Object.keys(encodedNotes).length > 0) {
      compact.cn = encodedNotes;
    }
  }

  return `${COURSE_PACK_PREFIX}${JSON.stringify(compact)}`;
}

export function decodeCoursePack(
  raw: string
): { ok: true; course: Course; notes: Record<number, HoleCaddyNote> } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Course Pack input must be a text string.' };
  }

  const trimmed = raw.trim();
  if (!trimmed.startsWith(COURSE_PACK_PREFIX)) {
    return {
      ok: false,
      error: 'Code must start with "OFCOURSE1:". Ask your cardmate to share a Course Pack from uFree.',
    };
  }

  const body = trimmed.slice(COURSE_PACK_PREFIX.length);
  if (!body) {
    return { ok: false, error: 'Course Pack payload is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { ok: false, error: 'Corrupted Course Pack JSON. Please copy or scan again.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Invalid uFree Course Pack structure.' };
  }

  const pack = parsed as Partial<CompactCoursePack>;
  if (pack.v !== 1) {
    return { ok: false, error: 'Unsupported Course Pack version.' };
  }
  if (typeof pack.n !== 'string' || !pack.n.trim()) {
    return { ok: false, error: 'Course Pack is missing a valid course name.' };
  }
  if (!Array.isArray(pack.ly) || pack.ly.length === 0) {
    return { ok: false, error: 'Course Pack must contain at least one layout.' };
  }

  const courseName = pack.n.trim();
  const courseSlug = slugify(courseName);
  const courseId =
    typeof pack.id === 'string' && pack.id.trim()
      ? pack.id.trim()
      : `course-pack-${courseSlug}`;

  const layouts: CourseLayout[] = [];
  for (let i = 0; i < pack.ly.length; i += 1) {
    const rawLayout = pack.ly[i];
    if (!rawLayout || typeof rawLayout !== 'object') {
      return { ok: false, error: `Invalid layout entry at index ${i}.` };
    }
    const layoutName =
      typeof rawLayout.n === 'string' && rawLayout.n.trim()
        ? rawLayout.n.trim()
        : `Layout ${i + 1}`;
    if (!Array.isArray(rawLayout.h) || rawLayout.h.length === 0) {
      return { ok: false, error: `Layout "${layoutName}" has no holes.` };
    }
    const holes: HoleSpec[] = [];
    for (let j = 0; j < rawLayout.h.length; j += 1) {
      const hole = decodeHole(rawLayout.h[j], j);
      if (!hole) {
        return { ok: false, error: `Invalid hole spec at ${layoutName} #${j + 1}.` };
      }
      holes.push(hole);
    }
    const layoutId =
      typeof rawLayout.id === 'string' && rawLayout.id.trim()
        ? rawLayout.id.trim()
        : `layout-${courseSlug}-${slugify(layoutName)}`;
    layouts.push({
      id: layoutId,
      name: layoutName,
      holes,
    });
  }

  const nowIso = new Date().toISOString();
  const course: Course = {
    id: courseId,
    name: courseName,
    location: typeof pack.l === 'string' ? pack.l.trim() : '',
    layouts,
    createdAt: nowIso,
  };

  const center = decodeCoordPair(pack.c);
  if (center) {
    course.centerCoord = center;
  }

  const notes: Record<number, HoleCaddyNote> = {};
  if (pack.cn && typeof pack.cn === 'object' && !Array.isArray(pack.cn)) {
    for (const [key, rawNote] of Object.entries(pack.cn)) {
      const holeNum = Number(key);
      if (!Number.isInteger(holeNum) || holeNum < 1 || holeNum > 99) continue;
      if (!rawNote || typeof rawNote !== 'object' || Array.isArray(rawNote)) continue;
      const cn = rawNote as CompactNote;
      const rawUpdated =
        typeof cn.u === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(cn.u)
          ? `${cn.u}Z`
          : cn.u;
      const normalized = normalizeHoleCaddyNote(
        {
          preferredDisc: cn.d,
          shotShape: cn.s,
          mandoOrOb: cn.m,
          strategy: cn.g,
          updatedAt: rawUpdated,
        },
        nowIso
      );
      if (normalized) {
        notes[holeNum] = normalized;
      }
    }
  }

  return { ok: true, course, notes };
}

export function countCourseGpsPins(course: Course): number {
  let count = 0;
  for (const layout of course.layouts) {
    for (const hole of layout.holes) {
      if (hole.teeCoord) count += 1;
      if (hole.basketCoord) count += 1;
    }
  }
  return count;
}
