import { GameMode, PlayerRoundScore, Round } from '../types/models';
import { estimateRoundRating } from './statsEngine';
import { buildImportSignature } from './ufreeCsv';

interface CompactQrRound {
  v: 1;
  c: string; // courseName
  l: string; // layoutName
  d: string; // ISO date slice (YYYY-MM-DDTHH:mm)
  m?: GameMode;
  sv?: number;
  lg?: string; // leagueName
  par: number[];
  p: Array<[string, number[]]>; // [playerName, strokesPerHole[]]
}

const QR_PREFIX = 'OF1:';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function encodeRoundToQrPayload(round: Round): string {
  const basePlayer = round.players[0];
  const pars = basePlayer ? basePlayer.holes.map((h) => h.par) : [];
  const compact: CompactQrRound = {
    v: 1,
    c: round.courseName,
    l: round.layoutName,
    d: `${round.startedAt.slice(0, 16)}Z`,
    par: pars,
    p: round.players.map((pl) => [
      pl.playerName,
      pl.holes.map((h) => (h.strokes > 0 ? h.strokes : 0)),
    ]),
  };
  if (round.gameMode && round.gameMode !== 'stroke') compact.m = round.gameMode;
  if (round.skinValue && round.gameMode === 'skins') compact.sv = round.skinValue;
  if (round.leagueName) compact.lg = round.leagueName;

  return `${QR_PREFIX}${JSON.stringify(compact)}`;
}

export function decodeQrPayloadToRound(
  rawPayload: string,
  existingRounds: Round[]
): { ok: true; round: Round; isDuplicate: boolean } | { ok: false; error: string } {
  const trimmed = rawPayload.trim();
  if (!trimmed.startsWith(QR_PREFIX)) {
    return { ok: false, error: 'Code must start with "OF1:". Ask your cardmate to share from uFree.' };
  }

  let parsed: CompactQrRound;
  try {
    parsed = JSON.parse(trimmed.slice(QR_PREFIX.length)) as CompactQrRound;
  } catch {
    return { ok: false, error: 'Corrupted QR scorecard data. Please scan or copy again.' };
  }

  if (
    parsed.v !== 1 ||
    typeof parsed.c !== 'string' ||
    !parsed.c.trim() ||
    !Array.isArray(parsed.par) ||
    !Array.isArray(parsed.p) ||
    parsed.p.length === 0
  ) {
    return { ok: false, error: 'Invalid uFree scorecard payload.' };
  }

  const courseName = parsed.c.trim();
  const layoutName = (parsed.l ?? 'Main').trim() || 'Main';
  const normalizedDateInput =
    parsed.d && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(parsed.d)
      ? `${parsed.d}:00Z`
      : parsed.d;
  const rawDate =
    normalizedDateInput && !Number.isNaN(new Date(normalizedDateInput).getTime())
      ? new Date(normalizedDateInput).toISOString()
      : new Date().toISOString();

  const players: PlayerRoundScore[] = parsed.p.map(([name, strokesArr]) => {
    const holes = parsed.par.map((parVal, idx) => ({
      holeNumber: idx + 1,
      par: Number.isFinite(parVal) && parVal >= 2 ? parVal : 3,
      strokes:
        Array.isArray(strokesArr) && Number.isFinite(strokesArr[idx]) && strokesArr[idx] > 0
          ? Math.round(strokesArr[idx])
          : 0,
    }));
    const played = holes.filter((h) => h.strokes > 0);
    const totalStrokes = played.reduce((s, h) => s + h.strokes, 0);
    const totalPar = played.reduce((s, h) => s + h.par, 0);
    const relativeScore = totalStrokes - totalPar;
    return {
      playerName: String(name || 'Player').trim(),
      holes,
      totalStrokes,
      totalPar,
      relativeScore,
      roundRating:
        played.length > 0
          ? estimateRoundRating(totalStrokes, totalPar, played.length)
          : undefined,
    };
  });

  const sig = buildImportSignature(
    courseName,
    layoutName,
    rawDate,
    players.map((p) => p.playerName)
  );

  const isDuplicate = existingRounds.some((r) => {
    if (r.importSignature && r.importSignature === sig) return true;
    return (
      buildImportSignature(
        r.courseName,
        r.layoutName,
        r.startedAt,
        r.players.map((p) => p.playerName)
      ) === sig
    );
  });

  const round: Round = {
    id: `qr-${slugify(courseName)}-${Date.now()}`,
    courseId: `course-${slugify(courseName)}`,
    courseName,
    layoutId: `layout-${slugify(courseName)}-${slugify(layoutName)}`,
    layoutName,
    startedAt: rawDate,
    completedAt: rawDate,
    status: 'completed',
    gameMode: parsed.m ?? 'stroke',
    skinValue: parsed.sv,
    leagueName: parsed.lg,
    trackTelemetry: false,
    source: 'openflight',
    importSignature: sig,
    players,
  };

  return { ok: true, round, isDuplicate };
}
