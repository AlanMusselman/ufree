import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../data/seedData';
import {
  applyLiveStrokeDelta,
  buildLiveRoomDocument,
  encodeLiveRoomQr,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  parseLiveRoomRound,
} from '../liveRoomEngine';

describe('liveRoomEngine', () => {
  it('generates and normalizes unambiguous 6-char room codes and QR payloads', () => {
    const code = generateRoomCode(() => 0.42);
    expect(code).toHaveLength(6);
    expect(isValidRoomCode(code)).toBe(true);
    expect(normalizeRoomCode(`  ${encodeLiveRoomQr(code)}  `)).toBe(code);
    expect(isValidRoomCode('BAD01I')).toBe(false);
    expect(isValidRoomCode('ABC')).toBe(false);
  });

  it('builds Firestore-compliant room doc and parses round JSON', () => {
    const state = createInitialState();
    const course = state.courses[0];
    const round = {
      id: 'rnd-live-test',
      courseId: course.id,
      courseName: course.name,
      layoutId: course.layouts[0].id,
      layoutName: course.layouts[0].name,
      startedAt: '2026-12-22T22:00:00.000Z',
      status: 'in_progress' as const,
      gameMode: 'stroke' as const,
      trackTelemetry: false,
      source: 'openflight' as const,
      players: [
        {
          playerName: 'Alex',
          totalStrokes: 0,
          totalPar: 0,
          relativeScore: 0,
          holes: course.layouts[0].holes.map((h) => ({
            holeNumber: h.number,
            par: h.par,
            distanceFt: h.distanceFt,
            strokes: 0,
          })),
        },
      ],
    };

    const built = buildLiveRoomDocument(round, {
      code: 'K7P4RM',
      hostUid: 'host-uid-1',
      hostName: 'Alex',
      allowAnyoneScore: true,
      currentHole: 1,
      nowIso: '2026-12-22T22:05:00.000Z',
    });
    expect(built.ok).toBe(true);
    expect(built.doc?.code).toBe('K7P4RM');
    expect(built.doc?.hostUid).toBe('host-uid-1');

    const parsed = parseLiveRoomRound(built.doc!.roundJson);
    expect(parsed?.id).toBe('rnd-live-test');

    const scored = applyLiveStrokeDelta(parsed!, 'Alex', 1, -1);
    expect(scored.players[0].holes[0].strokes).toBe(round.players[0].holes[0].par - 1);
    expect(scored.players[0].relativeScore).toBe(-1);

    const incremented = applyLiveStrokeDelta(scored, 'Alex', 1, 2);
    expect(incremented.players[0].holes[0].strokes).toBe(round.players[0].holes[0].par + 1);
    expect(incremented.players[0].relativeScore).toBe(1);
  });
});
