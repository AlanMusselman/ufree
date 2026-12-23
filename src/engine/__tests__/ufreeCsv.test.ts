import { describe, expect, it } from 'vitest';
import { SAMPLE_UFREE_CSV } from '../../data/seedData';
import {
  commitUFreeImport,
  exportRoundsToUFreeCsv,
  parseCsvRows,
  parseUFreeCsv,
} from '../ufreeCsv';

describe('ufreeCsv engine', () => {
  it('parses RFC-4180 quoted fields, escaped quotes, and UTF-8 BOM', () => {
    const raw = '\uFEFFPlayerName,CourseName,Note\r\n"Alex","DeLaveaga, Santa Cruz","Best ""birdie"" ever"\n';
    const rows = parseCsvRows(raw);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual(['PlayerName', 'CourseName', 'Note']);
    expect(rows[1]).toEqual(['Alex', 'DeLaveaga, Santa Cruz', 'Best "birdie" ever']);
  });

  it('imports the 12-round demo uFree CSV with mixed 9H/18H rounds and quoted course names', () => {
    const preview = parseUFreeCsv(SAMPLE_UFREE_CSV, []);
    expect(preview.rounds).toHaveLength(12);
    expect(preview.skippedDuplicates).toBe(0);
    expect(preview.discoveredPlayers).toContain('Alex');
    expect(preview.discoveredPlayers).toContain('Jordan');
    expect(preview.discoveredPlayers).toContain('Sam');

    const delaRound = preview.rounds.find(
      (r) => r.courseName === 'DeLaveaga, Santa Cruz'
    );
    expect(delaRound).toBeDefined();
    expect(delaRound!.players[0].holes).toHaveLength(18);
    expect(delaRound!.players[0].totalPar).toBe(56);
    expect(delaRound!.players[0].roundRating).toBe(863);

    const quickNine = preview.rounds.find((r) => r.layoutName === 'Quick 9');
    expect(quickNine).toBeDefined();
    expect(quickNine!.players[0].holes).toHaveLength(9);
    expect(quickNine!.players[0].totalPar).toBe(27);
  });

  it('supports legacy "Date" header and Hole columns with spaces, plus missing Par fallback', () => {
    const csv = [
      'PlayerName,CourseName,LayoutName,Date,Total,+/-,Hole 1,Hole 2,Hole 3',
      'Alex,Backyard Pines,Short,2026-08-14 0930,10,+1,3,4,3',
    ].join('\n');

    const preview = parseUFreeCsv(csv, []);
    expect(preview.rounds).toHaveLength(1);
    expect(preview.rounds[0].players[0].totalPar).toBe(9);
    expect(preview.rounds[0].players[0].totalStrokes).toBe(10);
    expect(preview.rounds[0].players[0].relativeScore).toBe(1);
    expect(preview.warnings.some((w) => w.includes('no Par row'))).toBe(true);
  });

  it('detects and skips duplicate rounds when re-importing', () => {
    const first = parseUFreeCsv(SAMPLE_UFREE_CSV, []);
    const second = parseUFreeCsv(SAMPLE_UFREE_CSV, first.rounds);
    expect(second.rounds).toHaveLength(0);
    expect(second.skippedDuplicates).toBe(12);
  });

  it('commits new courses and layouts without duplicating existing ones', () => {
    const preview = parseUFreeCsv(SAMPLE_UFREE_CSV, []);
    const committed = commitUFreeImport(preview, [], []);
    expect(committed.addedRounds).toBe(12);
    expect(committed.addedCourses).toBe(3);

    const morley = committed.courses.find((c) => c.name === 'Morley Field');
    expect(morley).toBeDefined();
    expect(morley!.layouts).toHaveLength(2); // Main + Quick 9
  });

  it('round-trips exportRoundsToUFreeCsv -> parseUFreeCsv cleanly', () => {
    const initial = parseUFreeCsv(SAMPLE_UFREE_CSV, []);
    const exportedCsv = exportRoundsToUFreeCsv(initial.rounds);
    const reparsed = parseUFreeCsv(exportedCsv, []);

    expect(reparsed.rounds).toHaveLength(initial.rounds.length);
    const sampleOrig = initial.rounds[0];
    const sampleBack = reparsed.rounds.find(
      (r) =>
        r.courseName === sampleOrig.courseName &&
        r.layoutName === sampleOrig.layoutName &&
        r.startedAt.slice(0, 16) === sampleOrig.startedAt.slice(0, 16)
    );
    expect(sampleBack).toBeDefined();
    expect(sampleBack!.players[0].totalStrokes).toBe(sampleOrig.players[0].totalStrokes);
    expect(sampleBack!.players[0].totalPar).toBe(sampleOrig.players[0].totalPar);
  });
});
