import { describe, expect, it } from 'vitest';
import { Round } from '../../types/models';
import { decodeQrPayloadToRound, encodeRoundToQrPayload } from '../qrHandoff';

const SAMPLE_ROUND: Round = {
  id: 'rnd-qr-1',
  courseId: 'c1',
  courseName: 'DeLaveaga DGC',
  layoutId: 'l1',
  layoutName: '18-Hole Classic',
  startedAt: '2026-12-22T15:30:00.000Z',
  completedAt: '2026-12-22T17:45:00.000Z',
  status: 'completed',
  gameMode: 'skins',
  skinValue: 5,
  leagueName: 'Sunday Tag Club',
  trackTelemetry: false,
  source: 'openflight',
  players: [
    {
      playerName: 'Alex',
      totalStrokes: 56,
      totalPar: 56,
      relativeScore: 0,
      holes: [3, 3, 2, 3, 3, 3, 4, 3, 3, 3, 3, 4, 3, 3, 3, 3, 4, 3].map((s, i) => ({
        holeNumber: i + 1,
        par: i === 6 || i === 16 ? 4 : 3,
        strokes: s,
      })),
    },
    {
      playerName: 'Jordan',
      totalStrokes: 59,
      totalPar: 56,
      relativeScore: 3,
      holes: [3, 4, 3, 3, 3, 4, 4, 3, 3, 3, 3, 4, 3, 3, 3, 3, 4, 3].map((s, i) => ({
        holeNumber: i + 1,
        par: i === 6 || i === 16 ? 4 : 3,
        strokes: s,
      })),
    },
  ],
};

describe('qrHandoff engine', () => {
  it('encodes an 18-hole multi-player round compactly and decodes identically', () => {
    const payload = encodeRoundToQrPayload(SAMPLE_ROUND);
    expect(payload.startsWith('OF1:')).toBe(true);
    expect(payload.length).toBeLessThan(350); // easily fits QR v10-v14

    const decoded = decodeQrPayloadToRound(payload, []);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.isDuplicate).toBe(false);
    expect(decoded.round.courseName).toBe('DeLaveaga DGC');
    expect(decoded.round.gameMode).toBe('skins');
    expect(decoded.round.skinValue).toBe(5);
    expect(decoded.round.leagueName).toBe('Sunday Tag Club');
    expect(decoded.round.players[0].totalStrokes).toBe(56);
    expect(decoded.round.players[1].totalStrokes).toBe(59);
  });

  it('flags duplicates and rejects invalid strings gracefully', () => {
    const payload = encodeRoundToQrPayload(SAMPLE_ROUND);
    const dupCheck = decodeQrPayloadToRound(payload, [SAMPLE_ROUND]);
    expect(dupCheck.ok && dupCheck.isDuplicate).toBe(true);

    expect(decodeQrPayloadToRound('not-a-code', []).ok).toBe(false);
    expect(decodeQrPayloadToRound('OF1:{broken-json', []).ok).toBe(false);
  });
});
