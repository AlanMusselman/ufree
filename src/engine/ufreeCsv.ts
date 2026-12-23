import {
  Course,
  CourseLayout,
  HoleScoreEntry,
  PlayerRoundScore,
  Round,
  UFreeImportPreview,
} from '../types/models';
import { estimateRoundRating } from './statsEngine';

/**
 * RFC-4180 CSV parser: handles UTF-8 BOM, CRLF/LF, quoted fields with commas,
 * and escaped double-quotes ("").
 */
export function parseCsvRows(raw: string): string[][] {
  const cleaned = raw.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      field = '';
      if (row.some((c) => c.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      field = '';
      if (row.some((c) => c.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  row.push(field);
  if (row.some((c) => c.trim().length > 0)) {
    rows.push(row);
  }
  return rows;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function normalizeDateToIso(rawDate: string): string {
  const trimmed = rawDate.trim();
  if (!trimmed) return new Date().toISOString();

  // Matches standard scorecard CSV date formats like "2026-08-14 0930" or "2026-08-14 09:30"
  const compactMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2})(\d{2})$/);
  if (compactMatch) {
    const [, y, m, d, hh, mm] = compactMatch;
    return new Date(`${y}-${m}-${d}T${hh}:${mm}:00`).toISOString();
  }

  const colonMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (colonMatch) {
    const [, y, m, d, hh, mm, ss = '00'] = colonMatch;
    return new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}`).toISOString();
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }
  return trimmed;
}

function formatDateForCsv(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}${pad(d.getMinutes())}`;
}

export function buildImportSignature(
  courseName: string,
  layoutName: string,
  rawDate: string,
  playerNames: string[]
): string {
  const sortedPlayers = [...playerNames]
    .map((p) => p.trim().toLowerCase())
    .sort()
    .join(',');
  return `${courseName.trim().toLowerCase()}|${layoutName
    .trim()
    .toLowerCase()}|${normalizeDateToIso(rawDate).slice(0, 16)}|${sortedPlayers}`;
}

function escapeCsvCell(value: string | number | undefined): string {
  if (value === undefined || value === null) return '';
  const s = String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function parseUFreeCsv(raw: string, existingRounds: Round[]): UFreeImportPreview {
  const rows = parseCsvRows(raw);
  const warnings: string[] = [];

  if (rows.length < 2) {
    return {
      rounds: [],
      skippedDuplicates: 0,
      discoveredPlayers: [],
      discoveredCourses: [],
      warnings: ['CSV does not contain a header row and scorecard rows.'],
    };
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, ''));
  const colIndex = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = headers.indexOf(c);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idxPlayer = colIndex(['playername', 'player']);
  const idxCourse = colIndex(['coursename', 'course']);
  const idxLayout = colIndex(['layoutname', 'layout']);
  const idxStartDate = colIndex(['startdate', 'date']);
  const idxEndDate = colIndex(['enddate']);
  const idxRating = colIndex(['roundrating', 'rating']);

  if (idxPlayer === -1 || idxCourse === -1 || idxStartDate === -1) {
    return {
      rounds: [],
      skippedDuplicates: 0,
      discoveredPlayers: [],
      discoveredCourses: [],
      warnings: [
        'Missing required uFree CSV columns. Expected PlayerName, CourseName, and StartDate/Date.',
      ],
    };
  }

  const holeColumns: Array<{ holeNumber: number; index: number }> = [];
  headers.forEach((h, index) => {
    const m = h.match(/^hole(\d+)$/);
    if (m) {
      const holeNumber = Number.parseInt(m[1], 10);
      if (holeNumber >= 1 && holeNumber <= 54) {
        holeColumns.push({ holeNumber, index });
      }
    }
  });
  holeColumns.sort((a, b) => a.holeNumber - b.holeNumber);

  if (holeColumns.length === 0) {
    return {
      rounds: [],
      skippedDuplicates: 0,
      discoveredPlayers: [],
      discoveredCourses: [],
      warnings: ['No Hole1..HoleN columns found in CSV header.'],
    };
  }

  interface GroupAccumulator {
    key: string;
    courseName: string;
    layoutName: string;
    rawDate: string;
    endDate?: string;
    parsByHole: Map<number, number>;
    playerRows: Array<{
      playerName: string;
      rating?: number;
      scoresByHole: Map<number, number>;
    }>;
  }

  const groups: GroupAccumulator[] = [];
  const groupByKey = new Map<string, GroupAccumulator>();

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    const playerName = (row[idxPlayer] ?? '').trim();
    const courseName = (row[idxCourse] ?? '').trim();
    const layoutName =
      idxLayout !== -1 && (row[idxLayout] ?? '').trim()
        ? (row[idxLayout] ?? '').trim()
        : 'Main';
    const rawDate = (row[idxStartDate] ?? '').trim();
    const endDate = idxEndDate !== -1 ? (row[idxEndDate] ?? '').trim() : undefined;

    if (!playerName || !courseName || !rawDate) {
      warnings.push(`Row ${r + 1}: skipped incomplete row.`);
      continue;
    }

    const groupKey = `${courseName.toLowerCase()}|${layoutName.toLowerCase()}|${rawDate}`;
    let group = groupByKey.get(groupKey);
    if (!group) {
      group = {
        key: groupKey,
        courseName,
        layoutName,
        rawDate,
        endDate: endDate || undefined,
        parsByHole: new Map(),
        playerRows: [],
      };
      groupByKey.set(groupKey, group);
      groups.push(group);
    }

    const numericValues = new Map<number, number>();
    for (const hc of holeColumns) {
      const cell = (row[hc.index] ?? '').trim();
      if (!cell) continue;
      const val = Number.parseInt(cell, 10);
      if (Number.isFinite(val) && val > 0) {
        numericValues.set(hc.holeNumber, val);
      }
    }

    if (playerName.toLowerCase() === 'par') {
      numericValues.forEach((parVal, holeNum) => {
        group!.parsByHole.set(holeNum, parVal);
      });
      continue;
    }

    if (numericValues.size === 0) {
      warnings.push(`Row ${r + 1}: ${playerName} at ${courseName} had no positive hole scores.`);
      continue;
    }

    let rating: number | undefined;
    if (idxRating !== -1) {
      const rawRating = (row[idxRating] ?? '').trim();
      const parsedRating = Number.parseInt(rawRating, 10);
      if (Number.isFinite(parsedRating) && parsedRating > 0) {
        rating = parsedRating;
      }
    }

    group.playerRows.push({
      playerName,
      rating,
      scoresByHole: numericValues,
    });
  }

  const seenSignatures = new Set<string>(
    existingRounds.map((r) => {
      if (r.importSignature) return r.importSignature;
      return buildImportSignature(
        r.courseName,
        r.layoutName,
        r.startedAt,
        r.players.map((p) => p.playerName)
      );
    })
  );

  const importedRounds: Round[] = [];
  let skippedDuplicates = 0;
  const playersSet = new Set<string>();
  const coursesMap = new Map<
    string,
    { courseName: string; layoutName: string; holeCount: number }
  >();

  for (let gi = 0; gi < groups.length; gi += 1) {
    const g = groups[gi];
    if (g.playerRows.length === 0) continue;

    const sig = buildImportSignature(
      g.courseName,
      g.layoutName,
      g.rawDate,
      g.playerRows.map((p) => p.playerName)
    );

    if (seenSignatures.has(sig)) {
      skippedDuplicates += 1;
      continue;
    }
    seenSignatures.add(sig);

    const usedHoleNumbers = new Set<number>();
    g.playerRows.forEach((pr) => pr.scoresByHole.forEach((_, hn) => usedHoleNumbers.add(hn)));
    const sortedHoles = Array.from(usedHoleNumbers).sort((a, b) => a - b);

    if (g.parsByHole.size === 0) {
      warnings.push(
        `${g.courseName} (${g.rawDate.slice(0, 10)}): no Par row found; defaulted holes to Par 3.`
      );
    }

    const players: PlayerRoundScore[] = g.playerRows.map((pr) => {
      playersSet.add(pr.playerName);
      const holes: HoleScoreEntry[] = sortedHoles
        .filter((hn) => pr.scoresByHole.has(hn))
        .map((hn) => ({
          holeNumber: hn,
          par: g.parsByHole.get(hn) ?? 3,
          strokes: pr.scoresByHole.get(hn)!,
        }));

      const totalStrokes = holes.reduce((s, h) => s + h.strokes, 0);
      const totalPar = holes.reduce((s, h) => s + h.par, 0);
      const relativeScore = totalStrokes - totalPar;

      return {
        playerName: pr.playerName,
        holes,
        totalStrokes,
        totalPar,
        relativeScore,
        roundRating:
          pr.rating ?? estimateRoundRating(totalStrokes, totalPar, holes.length),
      };
    });

    const courseId = `course-${slugify(g.courseName)}`;
    const layoutId = `layout-${slugify(g.courseName)}-${slugify(g.layoutName)}`;
    const startedAt = normalizeDateToIso(g.rawDate);
    const completedAt = g.endDate ? normalizeDateToIso(g.endDate) : startedAt;

    importedRounds.push({
      id: `imp-${slugify(g.courseName)}-${startedAt.slice(0, 10)}-${gi}-${Date.now()}`,
      courseId,
      courseName: g.courseName,
      layoutId,
      layoutName: g.layoutName,
      startedAt,
      completedAt,
      status: 'completed',
      trackTelemetry: false,
      source: 'ufree-csv',
      importSignature: sig,
      players,
    });

    const cKey = `${g.courseName.toLowerCase()}|${g.layoutName.toLowerCase()}`;
    const existingMeta = coursesMap.get(cKey);
    if (!existingMeta || sortedHoles.length > existingMeta.holeCount) {
      coursesMap.set(cKey, {
        courseName: g.courseName,
        layoutName: g.layoutName,
        holeCount: sortedHoles.length,
      });
    }
  }

  return {
    rounds: importedRounds,
    skippedDuplicates,
    discoveredPlayers: Array.from(playersSet),
    discoveredCourses: Array.from(coursesMap.values()),
    warnings,
  };
}

export function commitUFreeImport(
  preview: UFreeImportPreview,
  existingCourses: Course[],
  existingRounds: Round[]
): { courses: Course[]; rounds: Round[]; addedCourses: number; addedRounds: number } {
  const courses = existingCourses.map((c) => ({
    ...c,
    layouts: c.layouts.map((l) => ({ ...l, holes: [...l.holes] })),
  }));
  let addedCourses = 0;

  for (const round of preview.rounds) {
    const sampleHoles = round.players[0]?.holes ?? [];
    if (sampleHoles.length === 0) continue;

    let course = courses.find(
      (c) => c.name.trim().toLowerCase() === round.courseName.trim().toLowerCase()
    );

    if (!course) {
      const newLayout: CourseLayout = {
        id: round.layoutId,
        name: round.layoutName,
        holes: sampleHoles.map((h) => ({
          number: h.holeNumber,
          par: h.par,
          distanceFt: h.distanceFt ?? (h.par === 3 ? 285 : h.par === 4 ? 510 : 740),
        })),
      };
      course = {
        id: round.courseId,
        name: round.courseName,
        location: 'Imported from uFree CSV',
        layouts: [newLayout],
        createdAt: new Date().toISOString(),
      };
      courses.push(course);
      addedCourses += 1;
    } else {
      const layout = course.layouts.find(
        (l) => l.name.trim().toLowerCase() === round.layoutName.trim().toLowerCase()
      );
      if (!layout) {
        course.layouts.push({
          id: round.layoutId,
          name: round.layoutName,
          holes: sampleHoles.map((h) => ({
            number: h.holeNumber,
            par: h.par,
            distanceFt: h.distanceFt ?? (h.par === 3 ? 285 : h.par === 4 ? 510 : 740),
          })),
        });
      }
    }
  }

  const rounds = [...preview.rounds, ...existingRounds].sort(
    (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
  );

  return {
    courses,
    rounds,
    addedCourses,
    addedRounds: preview.rounds.length,
  };
}

export function exportRoundsToUFreeCsv(rounds: Round[]): string {
  const completed = rounds.filter((r) => r.players.length > 0);
  let maxHole = 18;
  for (const r of completed) {
    for (const p of r.players) {
      for (const h of p.holes) {
        if (h.holeNumber > maxHole) maxHole = h.holeNumber;
      }
    }
  }

  const holeHeaders = Array.from({ length: maxHole }, (_, i) => `Hole${i + 1}`);
  const header = [
    'PlayerName',
    'CourseName',
    'LayoutName',
    'StartDate',
    'EndDate',
    'Total',
    '+/-',
    'RoundRating',
    ...holeHeaders,
  ];

  const lines: string[] = [header.join(',')];

  for (const r of completed) {
    const startStr = formatDateForCsv(r.startedAt);
    const endStr = formatDateForCsv(r.completedAt ?? r.startedAt);

    // Derive par row from first player with holes
    const parByHole = new Map<number, number>();
    r.players.forEach((p) => {
      p.holes.forEach((h) => {
        if (!parByHole.has(h.holeNumber)) parByHole.set(h.holeNumber, h.par);
      });
    });

    const totalPar = Array.from(parByHole.values()).reduce((s, v) => s + v, 0);
    const parRow = [
      'Par',
      r.courseName,
      r.layoutName,
      startStr,
      endStr,
      totalPar,
      '',
      '',
      ...Array.from({ length: maxHole }, (_, i) => parByHole.get(i + 1) ?? ''),
    ];
    lines.push(parRow.map(escapeCsvCell).join(','));

    for (const p of r.players) {
      const scoreByHole = new Map<number, number>();
      p.holes.forEach((h) => {
        if (h.strokes > 0) scoreByHole.set(h.holeNumber, h.strokes);
      });
      const total = p.totalStrokes || Array.from(scoreByHole.values()).reduce((s, v) => s + v, 0);
      const rel = p.relativeScore;
      const relStr = rel > 0 ? `+${rel}` : String(rel);

      const playerRow = [
        p.playerName,
        r.courseName,
        r.layoutName,
        startStr,
        endStr,
        total,
        relStr,
        p.roundRating ?? '',
        ...Array.from({ length: maxHole }, (_, i) => scoreByHole.get(i + 1) ?? ''),
      ];
      lines.push(playerRow.map(escapeCsvCell).join(','));
    }
  }

  return lines.join('\n');
}
