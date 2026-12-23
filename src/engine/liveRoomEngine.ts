import { GameMode, Round } from '../types/models';
import { utf8ByteLength } from './profileValidation';
import { recalcPlayerScore } from './statsEngine';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_REGEX = /^[A-Z2-9]{6}$/;
export const LIVE_ROOM_QR_PREFIX = 'OFLIVE1:';
export const MAX_LIVE_ROUND_JSON_BYTES = 195_000;

export type LiveRoomStatus = 'live' | 'finished';

export interface LiveRoomDoc {
  code: string;
  hostUid: string;
  hostName: string;
  courseId: string;
  courseName: string;
  layoutId: string;
  layoutName: string;
  gameMode: GameMode;
  status: LiveRoomStatus;
  allowAnyoneScore: boolean;
  currentHole: number;
  startedAt: string;
  updatedAt: string;
  roundJson: string;
}

export interface BuildLiveRoomOptions {
  code: string;
  hostUid: string;
  hostName: string;
  allowAnyoneScore: boolean;
  currentHole: number;
  status?: LiveRoomStatus;
  nowIso?: string;
}

export function generateRoomCode(seedRandom: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    const raw = seedRandom();
    const clamped = Math.max(0, Math.min(0.999999, Number.isFinite(raw) ? raw : 0));
    const idx = Math.floor(clamped * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (trimmed.startsWith(LIVE_ROOM_QR_PREFIX)) {
    return trimmed.slice(LIVE_ROOM_QR_PREFIX.length).replace(/[^A-Z0-9]/g, '').slice(0, 6);
  }
  return trimmed.replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidRoomCode(raw: string): boolean {
  return ROOM_CODE_REGEX.test(normalizeRoomCode(raw));
}

export function encodeLiveRoomQr(code: string): string {
  return `${LIVE_ROOM_QR_PREFIX}${normalizeRoomCode(code)}`;
}

export function buildLiveRoomDocument(
  round: Round,
  opts: BuildLiveRoomOptions
): { ok: boolean; doc?: LiveRoomDoc; error?: string; bytes: number } {
  const code = normalizeRoomCode(opts.code);
  if (!ROOM_CODE_REGEX.test(code)) {
    return {
      ok: false,
      bytes: 0,
      error: 'Room code must be 6 characters (A–Z, 2–9, excluding I/O/0/1).',
    };
  }

  const roundJson = JSON.stringify(round);
  const bytes = utf8ByteLength(roundJson);
  if (bytes > MAX_LIVE_ROUND_JSON_BYTES) {
    return {
      ok: false,
      bytes,
      error: 'Round payload exceeds the 195 KB live room limit.',
    };
  }

  const now = (opts.nowIso ?? new Date().toISOString()).slice(0, 40);
  const holeCount = Math.max(1, round.players[0]?.holes.length ?? 18);
  const safeHole = Math.max(1, Math.min(Math.min(36, holeCount), Math.round(opts.currentHole || 1)));
  const safeGameMode: GameMode =
    round.gameMode === 'skins' ||
    round.gameMode === 'match' ||
    round.gameMode === 'doubles'
      ? round.gameMode
      : 'stroke';

  return {
    ok: true,
    bytes,
    doc: {
      code,
      hostUid: opts.hostUid,
      hostName: (opts.hostName.trim() || 'Host').slice(0, 40),
      courseId: (round.courseId.trim() || 'custom').slice(0, 80),
      courseName: (round.courseName.trim() || 'uFree Course').slice(0, 80),
      layoutId: (round.layoutId.trim() || 'main').slice(0, 80),
      layoutName: (round.layoutName.trim() || 'Main').slice(0, 60),
      gameMode: safeGameMode,
      status: opts.status ?? 'live',
      allowAnyoneScore: Boolean(opts.allowAnyoneScore),
      currentHole: safeHole,
      startedAt: (round.startedAt || now).slice(0, 40),
      updatedAt: now,
      roundJson,
    },
  };
}

export function parseLiveRoomRound(roundJson: string): Round | null {
  try {
    const parsed = JSON.parse(roundJson) as Partial<Round>;
    if (!parsed || typeof parsed !== 'object' || !parsed.id || !Array.isArray(parsed.players)) {
      return null;
    }
    return parsed as Round;
  } catch {
    return null;
  }
}

export function applyLiveStrokeDelta(
  round: Round,
  playerName: string,
  holeNumber: number,
  delta: number
): Round {
  return {
    ...round,
    players: round.players.map((p) => {
      if (p.playerName !== playerName) return p;
      const holes = p.holes.map((h) => {
        if (h.holeNumber !== holeNumber) return h;
        const base = h.strokes > 0 ? h.strokes : h.par;
        const next =
          h.strokes === 0 && delta === 0
            ? h.par
            : Math.max(0, Math.min(20, Math.round(h.strokes === 0 ? (delta < 0 ? h.par - 1 : h.par) : base + delta)));
        return { ...h, strokes: next };
      });
      return recalcPlayerScore({ ...p, holes });
    }),
  };
}
