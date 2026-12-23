import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CourseCaddyNotes,
  HoleCaddyNote,
  normalizeHoleCaddyNote,
} from '../engine/coursePackEngine';

export const CADDY_BOOK_STORAGE_KEY = 'openflight:v1:caddybook';

/** Outer key: courseId, inner key: `${layoutId}:${holeNumber}` */
export type CaddyBookStore = Record<string, CourseCaddyNotes>;

function makeHoleKey(layoutId: string, holeNumber: number): string {
  return `${layoutId}:${holeNumber}`;
}

export async function loadCaddyBook(): Promise<CaddyBookStore> {
  try {
    const raw = await AsyncStorage.getItem(CADDY_BOOK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as CaddyBookStore;
  } catch {
    return {};
  }
}

async function persistCaddyBook(book: CaddyBookStore): Promise<void> {
  try {
    await AsyncStorage.setItem(CADDY_BOOK_STORAGE_KEY, JSON.stringify(book));
  } catch {
    // Non-fatal in case storage quota is temporarily hit
  }
}

export function getCourseHoleNotes(
  book: CaddyBookStore,
  courseId: string,
  layoutId: string
): Record<number, HoleCaddyNote> {
  const courseNotes = book[courseId];
  if (!courseNotes || typeof courseNotes !== 'object') {
    return {};
  }

  const result: Record<number, HoleCaddyNote> = {};
  const prefix = `${layoutId}:`;

  // First pass: accept plain numeric fallback keys
  for (const [key, note] of Object.entries(courseNotes)) {
    if (/^\d+$/.test(key) && note && typeof note === 'object') {
      const holeNum = Number(key);
      if (Number.isInteger(holeNum) && holeNum >= 1) {
        result[holeNum] = note;
      }
    }
  }

  // Second pass: layout-scoped keys override numeric fallback keys
  for (const [key, note] of Object.entries(courseNotes)) {
    if (key.startsWith(prefix) && note && typeof note === 'object') {
      const holeNum = Number(key.slice(prefix.length));
      if (Number.isInteger(holeNum) && holeNum >= 1) {
        result[holeNum] = note;
      }
    }
  }

  return result;
}

export async function saveHoleCaddyNote(
  courseId: string,
  layoutId: string,
  holeNumber: number,
  note: HoleCaddyNote
): Promise<CaddyBookStore> {
  const book = await loadCaddyBook();
  const nextBook: CaddyBookStore = { ...book };
  const courseNotes: CourseCaddyNotes = { ...(nextBook[courseId] ?? {}) };
  const key = makeHoleKey(layoutId, holeNumber);
  const normalized = normalizeHoleCaddyNote(note);

  if (!normalized) {
    delete courseNotes[key];
    delete courseNotes[String(holeNumber)];
  } else {
    courseNotes[key] = normalized;
  }

  if (Object.keys(courseNotes).length === 0) {
    delete nextBook[courseId];
  } else {
    nextBook[courseId] = courseNotes;
  }

  await persistCaddyBook(nextBook);
  return nextBook;
}

export async function mergeCourseHoleNotes(
  courseId: string,
  layoutId: string,
  notes: Record<number, HoleCaddyNote>
): Promise<CaddyBookStore> {
  const book = await loadCaddyBook();
  const nextBook: CaddyBookStore = { ...book };
  const courseNotes: CourseCaddyNotes = { ...(nextBook[courseId] ?? {}) };
  let changed = false;

  for (const [rawKey, rawNote] of Object.entries(notes)) {
    const holeNum = Number(rawKey);
    if (!Number.isInteger(holeNum) || holeNum < 1 || holeNum > 99) continue;
    const normalized = normalizeHoleCaddyNote(rawNote);
    if (!normalized) continue;
    courseNotes[makeHoleKey(layoutId, holeNum)] = normalized;
    changed = true;
  }

  if (!changed) {
    return book;
  }

  nextBook[courseId] = courseNotes;
  await persistCaddyBook(nextBook);
  return nextBook;
}

export async function replaceCaddyBook(nextBook: CaddyBookStore): Promise<void> {
  await persistCaddyBook(nextBook);
}
