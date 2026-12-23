import {
  AvatarColorHex,
  CloudBackupCounts,
  CloudBackupDocument,
  DistanceUnit,
  OpenFlightState,
  ProfileFormInput,
  PublicProfileStats,
  ThrowHand,
} from '../types/models';
import type { CaddyBookStore } from '../storage/caddyBookStorage';
import { computeProStats } from './statsEngine';

export const HANDLE_REGEX = /^[a-z0-9_]{3,20}$/;

export const MAX_BACKUP_PAYLOAD_BYTES = 950_000;
export const MAX_AVATAR_DATA_URL_CHARS = 95_000;
export const AVATAR_DATA_URL_REGEX =
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function validateAvatarDataUrl(raw?: string | null): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string') return 'Invalid profile photo format.';
  if (raw.length > MAX_AVATAR_DATA_URL_CHARS) {
    return 'Profile photo is too large. Please pick a smaller image.';
  }
  if (!AVATAR_DATA_URL_REGEX.test(raw)) {
    return 'Profile photo must be a JPEG, PNG, or WebP image.';
  }
  return null;
}

export const AVATAR_COLORS: readonly AvatarColorHex[] = [
  '#C94A1E',
  '#1F5139',
  '#2A5570',
  '#A66B14',
  '#171C17',
  '#7A3E48',
] as const;

export const THROW_HANDS: readonly ThrowHand[] = ['RHBH', 'LHBH', 'RHFH', 'LHFH'] as const;

export const DISTANCE_UNITS: readonly DistanceUnit[] = ['ft', 'm'] as const;

export function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function suggestHandleFromUser(
  displayName?: string | null,
  email?: string | null
): string {
  const emailLocal = email ? email.split('@')[0] ?? '' : '';
  const source = (displayName?.trim() || emailLocal.trim()).toLowerCase();
  if (!source) return '';
  let slug = source
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  if (!slug) {
    slug = emailLocal
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .replace(/_+/g, '_');
  }
  if (!slug) return '';
  if (slug.length < 3) {
    slug = `${slug}_dg`.slice(0, 20);
  }
  return slug.slice(0, 20).replace(/_+$/g, '') || `${slug}00`.slice(0, 3);
}

export function generateCandidateHandles(
  displayName?: string | null,
  email?: string | null,
  seedNumber?: number
): string[] {
  const rawBase = suggestHandleFromUser(displayName, email) || 'player';
  const base = (HANDLE_REGEX.test(rawBase) ? rawBase : 'player').slice(0, 20);
  const stem = base.slice(0, 15).replace(/_+$/g, '') || 'player';

  const startNum =
    typeof seedNumber === 'number' && Number.isFinite(seedNumber)
      ? Math.max(100, Math.min(8999, Math.floor(Math.abs(seedNumber))))
      : Math.floor(100 + Math.random() * 8900);

  const candidates: string[] = [base];
  const seen = new Set<string>(candidates);
  const steps = [0, 137, 421, 913, 1579, 2741, 4127, 5683, 6829, 7919];

  for (let i = 0; i < steps.length && candidates.length < 8; i++) {
    const suffix = String(100 + ((startNum - 100 + steps[i]) % 9899));
    const candidate = `${stem}_${suffix}`.slice(0, 20).replace(/_+$/g, '');
    if (HANDLE_REGEX.test(candidate) && !seen.has(candidate)) {
      seen.add(candidate);
      candidates.push(candidate);
    }
  }

  return candidates;
}

export function validateHandle(raw: string): string | null {
  const handle = normalizeHandle(raw);
  if (!handle) return 'Handle is required.';
  if (handle.length < 3) return 'Handle must be at least 3 characters.';
  if (handle.length > 20) return 'Handle must be 20 characters or fewer.';
  if (!HANDLE_REGEX.test(handle)) {
    return 'Use lowercase letters, numbers, or underscores only.';
  }
  return null;
}

export function validateEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (!email) return 'Email is required.';
  if (email.length > 254) return 'Email address is too long.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function validatePassword(raw: string): string | null {
  if (!raw) return 'Password is required.';
  if (raw.length < 8) return 'Password must be at least 8 characters.';
  if (raw.length > 128) return 'Password is too long.';
  return null;
}

export function getInitials(displayName: string): string {
  const parts = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'OF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export interface ValidatedProfileFields {
  handle: string;
  displayName: string;
  pdgaNumber: number | null;
  homeCourse: string | null;
  throwHand: ThrowHand;
  distanceUnit: DistanceUnit;
  bio: string | null;
  avatarColor: AvatarColorHex;
  avatarDataUrl: string | null;
  isPublic: boolean;
}

export function validateProfileInput(input: ProfileFormInput): {
  ok: boolean;
  errors: Record<string, string>;
  cleaned: ValidatedProfileFields;
} {
  const errors: Record<string, string> = {};

  const handle = normalizeHandle(input.handle);
  const handleErr = validateHandle(handle);
  if (handleErr) errors.handle = handleErr;

  const displayName = input.displayName.trim().slice(0, 40);
  if (!displayName) {
    errors.displayName = 'Display name is required.';
  }

  let pdgaNumber: number | null = null;
  if (input.pdgaNumber !== undefined && input.pdgaNumber !== null && String(input.pdgaNumber).trim() !== '') {
    const rawNum = String(input.pdgaNumber).replace(/[^\d]/g, '');
    const parsed = Number(rawNum);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 999_999) {
      errors.pdgaNumber = 'PDGA # must be between 1 and 999999.';
    } else {
      pdgaNumber = parsed;
    }
  }

  const rawHomeCourse = (input.homeCourse ?? '').trim();
  if (rawHomeCourse.length > 80) {
    errors.homeCourse = 'Home course must be 80 characters or fewer.';
  }
  const homeCourse = rawHomeCourse ? rawHomeCourse.slice(0, 80) : null;

  const rawBio = (input.bio ?? '').trim();
  if (rawBio.length > 240) {
    errors.bio = 'Bio must be 240 characters or fewer.';
  }
  const bio = rawBio ? rawBio.slice(0, 240) : null;

  const throwHand: ThrowHand = THROW_HANDS.includes(input.throwHand)
    ? input.throwHand
    : 'RHBH';

  const distanceUnit: DistanceUnit = DISTANCE_UNITS.includes(input.distanceUnit)
    ? input.distanceUnit
    : 'ft';

  const avatarColor: AvatarColorHex = AVATAR_COLORS.includes(input.avatarColor)
    ? input.avatarColor
    : '#C94A1E';

  const avatarDataUrl =
    input.avatarDataUrl === undefined || input.avatarDataUrl === null || input.avatarDataUrl === ''
      ? null
      : input.avatarDataUrl;
  const avatarErr = validateAvatarDataUrl(avatarDataUrl);
  if (avatarErr) {
    errors.avatarDataUrl = avatarErr;
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    cleaned: {
      handle,
      displayName,
      pdgaNumber,
      homeCourse,
      throwHand,
      distanceUnit,
      bio,
      avatarColor,
      avatarDataUrl,
      isPublic: Boolean(input.isPublic),
    },
  };
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function buildPublicStatsSummary(state: OpenFlightState): PublicProfileStats {
  const pro = computeProStats(state.rounds, state.settings.primaryPlayerName);
  const inBagCount = state.bag.filter((d) => d.inBag).length;

  return {
    roundsPlayed: Math.max(0, Math.round(pro.roundsPlayed)),
    avgRating:
      pro.avgRating !== null ? clampNumber(Math.round(pro.avgRating), 400, 1200) : null,
    bestRelative:
      pro.bestRelative !== null
        ? clampNumber(Math.round(pro.bestRelative), -54, 200)
        : null,
    avgRelative:
      pro.avgRelative !== null
        ? Math.round(clampNumber(pro.avgRelative, -54, 200) * 10) / 10
        : null,
    birdiePct: Math.round(clampNumber(pro.distribution.birdiePct, 0, 100) * 10) / 10,
    c1xPct:
      pro.telemetry.c1x.pct !== null
        ? Math.round(clampNumber(pro.telemetry.c1x.pct, 0, 100) * 10) / 10
        : null,
    coursesPlayed: Math.max(0, Math.round(pro.courseMastery.length)),
    discCount: Math.max(0, Math.round(inBagCount)),
  };
}

export function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

export interface BackupPayloadBody {
  state: OpenFlightState;
  caddyBook: CaddyBookStore;
}

export function buildCloudBackupEnvelope(
  state: OpenFlightState,
  caddyBook: CaddyBookStore,
  uid: string,
  deviceLabel: string,
  nowIso: string = new Date().toISOString()
): { ok: boolean; doc?: CloudBackupDocument; bytes: number; error?: string } {
  const counts: CloudBackupCounts = {
    courses: Math.min(50_000, state.courses.length),
    rounds: Math.min(50_000, state.rounds.length),
    bag: Math.min(50_000, state.bag.length),
    throwLogs: Math.min(50_000, state.throwLogs.length),
    practiceSessions: Math.min(50_000, state.practiceSessions.length),
    leagues: Math.min(50_000, state.leagues.length),
    caddyBookCourses: Math.min(50_000, Object.keys(caddyBook).length),
  };

  const payloadJson = JSON.stringify({ state, caddyBook } satisfies BackupPayloadBody);
  const bytes = utf8ByteLength(payloadJson);

  if (bytes > MAX_BACKUP_PAYLOAD_BYTES) {
    return {
      ok: false,
      bytes,
      error: `Cloud backup is ${Math.round(bytes / 1024)} KB, above the 927 KB single-snapshot limit. Export a full JSON backup file in Transfer instead.`,
    };
  }

  return {
    ok: true,
    bytes,
    doc: {
      schemaVersion: 3,
      uid,
      updatedAt: nowIso.slice(0, 40),
      deviceLabel: (deviceLabel.trim() || 'uFree Device').slice(0, 80),
      counts,
      payloadJson,
    },
  };
}

export function parseAndValidateBackupPayload(payloadJson: string): {
  ok: boolean;
  state?: OpenFlightState;
  caddyBook?: CaddyBookStore;
  error?: string;
} {
  try {
    const parsed = JSON.parse(payloadJson) as Partial<BackupPayloadBody>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.state ||
      !Array.isArray(parsed.state.courses) ||
      !Array.isArray(parsed.state.rounds)
    ) {
      return { ok: false, error: 'Cloud backup payload is missing courses or rounds.' };
    }
    const rawBook =
      parsed.caddyBook && typeof parsed.caddyBook === 'object' && !Array.isArray(parsed.caddyBook)
        ? (parsed.caddyBook as CaddyBookStore)
        : {};
    return {
      ok: true,
      state: parsed.state,
      caddyBook: rawBook,
    };
  } catch {
    return { ok: false, error: 'Cloud backup payload could not be parsed.' };
  }
}

export function mergeBackupIntoLocalState(
  local: OpenFlightState,
  incoming: OpenFlightState
): OpenFlightState {
  const existingRoundIds = new Set(local.rounds.map((r) => r.id));
  const mergedRounds = [
    ...incoming.rounds.filter((r) => !existingRoundIds.has(r.id)),
    ...local.rounds,
  ].sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  const courseMap = new Map(local.courses.map((c) => [c.id, c]));
  incoming.courses.forEach((c) => {
    if (!courseMap.has(c.id)) courseMap.set(c.id, c);
  });

  const bagMap = new Map(local.bag.map((d) => [d.id, d]));
  (incoming.bag ?? []).forEach((d) => {
    if (!bagMap.has(d.id)) bagMap.set(d.id, d);
  });

  const throwMap = new Map(local.throwLogs.map((t) => [t.id, t]));
  (incoming.throwLogs ?? []).forEach((t) => {
    if (!throwMap.has(t.id)) throwMap.set(t.id, t);
  });

  const puttMap = new Map(local.practiceSessions.map((p) => [p.id, p]));
  (incoming.practiceSessions ?? []).forEach((p) => {
    if (!puttMap.has(p.id)) puttMap.set(p.id, p);
  });

  const leagueMap = new Map(local.leagues.map((l) => [l.id, l]));
  (incoming.leagues ?? []).forEach((l) => {
    if (!leagueMap.has(l.id)) leagueMap.set(l.id, l);
  });

  return {
    version: 3,
    settings: {
      ...local.settings,
      ...(incoming.settings ?? {}),
    },
    courses: Array.from(courseMap.values()),
    rounds: mergedRounds,
    bag: Array.from(bagMap.values()),
    throwLogs: Array.from(throwMap.values()),
    practiceSessions: Array.from(puttMap.values()),
    leagues: Array.from(leagueMap.values()),
  };
}

export function mergeCaddyBooks(
  local: CaddyBookStore,
  incoming: CaddyBookStore
): CaddyBookStore {
  const merged: CaddyBookStore = { ...local };
  for (const [courseId, notes] of Object.entries(incoming)) {
    if (!notes || typeof notes !== 'object' || Array.isArray(notes)) continue;
    merged[courseId] = {
      ...notes,
      ...(merged[courseId] ?? {}),
    };
  }
  return merged;
}

export function mapFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account already exists with this email.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 8 characters.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network unavailable. You can keep scoring offline.';
    case 'auth/requires-recent-login':
      return 'Sign out and sign back in before completing this action.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.';
    case 'auth/popup-blocked':
      return 'Browser blocked the Google sign-in popup. Allow popups or sign in with Email & Password.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists for this email. Sign in with Email & Password instead.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google Sign-In yet. Use Email & Password below.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled on the server yet.';
    case 'permission-denied':
      return 'Permission denied by server security rules.';
    default:
      if (err instanceof Error && err.message) {
        return err.message;
      }
      return 'Could not reach the uFree server. Try again.';
  }
}
