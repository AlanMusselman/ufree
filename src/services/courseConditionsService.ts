import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getFirebaseServices } from '../config/firebase';

export type CourseTraffic = 'empty' | 'moderate' | 'busy' | 'packed';
export type CourseGround = 'dry' | 'damp' | 'muddy' | 'snow';
export type CoursePins = 'short' | 'standard' | 'long' | 'mixed';

export interface CourseConditionReportItem {
  traffic: CourseTraffic;
  ground: CourseGround;
  pins: CoursePins;
  waitMinutes: number;
  note: string | null;
  handle: string;
  reportedAt: string;
}

export interface CourseConditionDoc {
  courseKey: string;
  courseName: string;
  traffic: CourseTraffic;
  ground: CourseGround;
  pins: CoursePins;
  waitMinutes: number;
  note: string | null;
  reportedByUid: string;
  reportedByHandle: string;
  reportedAt: string;
  recentReports: CourseConditionReportItem[];
}

export function buildCourseConditionKey(courseName: string, location?: string): string {
  const raw = `${courseName} ${location ?? ''}`.toLowerCase();
  const slug = raw
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 78);
  if (slug.length >= 3) return slug;
  return `${slug || 'course'}-dg`;
}

export async function fetchConditionsForCourseKeys(
  keys: string[]
): Promise<Record<string, CourseConditionDoc>> {
  const services = getFirebaseServices();
  if (!services || keys.length === 0) return {};

  const uniqueKeys = Array.from(new Set(keys)).slice(0, 25);
  const results = await Promise.all(
    uniqueKeys.map(async (key) => {
      try {
        const snap = await getDoc(doc(services.db, 'courseConditions', key));
        if (!snap.exists()) return null;
        return [key, snap.data() as CourseConditionDoc] as const;
      } catch {
        return null;
      }
    })
  );

  const map: Record<string, CourseConditionDoc> = {};
  for (const entry of results) {
    if (entry) map[entry[0]] = entry[1];
  }
  return map;
}

export async function submitCourseConditionReport(input: {
  courseName: string;
  location?: string;
  traffic: CourseTraffic;
  ground: CourseGround;
  pins: CoursePins;
  waitMinutes: number;
  note?: string;
  reporterUid: string;
  reporterHandle: string;
  existingRecent?: CourseConditionReportItem[];
}): Promise<CourseConditionDoc> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured. Configure .env to post reports.');
  }

  const courseKey = buildCourseConditionKey(input.courseName, input.location);
  const now = new Date().toISOString();
  const cleanNote = input.note?.trim().slice(0, 160) || null;
  const cleanWait = Math.max(0, Math.min(120, Math.round(input.waitMinutes || 0)));
  const cleanHandle = (input.reporterHandle.trim() || 'player').slice(0, 25);

  const item: CourseConditionReportItem = {
    traffic: input.traffic,
    ground: input.ground,
    pins: input.pins,
    waitMinutes: cleanWait,
    note: cleanNote,
    handle: cleanHandle,
    reportedAt: now,
  };

  const recentReports = [item, ...(input.existingRecent ?? [])].slice(0, 8);

  const payload: CourseConditionDoc = {
    courseKey,
    courseName: (input.courseName.trim() || 'Course').slice(0, 80),
    traffic: input.traffic,
    ground: input.ground,
    pins: input.pins,
    waitMinutes: cleanWait,
    note: cleanNote,
    reportedByUid: input.reporterUid,
    reportedByHandle: cleanHandle,
    reportedAt: now,
    recentReports,
  };

  await setDoc(doc(services.db, 'courseConditions', courseKey), payload);
  return payload;
}

export function formatConditionAge(iso: string, nowMs: number = Date.now()): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'RECENT';
  const diffMin = Math.max(0, Math.floor((nowMs - ts) / 60_000));
  if (diffMin < 2) return 'JUST NOW';
  if (diffMin < 60) return `${diffMin}M AGO`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}H AGO`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}D AGO`;
}
