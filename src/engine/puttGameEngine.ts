export const JYLY_TOTAL_ROUNDS = 20;
export const JYLY_PUTTS_PER_ROUND = 5;
export const JYLY_MAX_POINTS = JYLY_TOTAL_ROUNDS * JYLY_PUTTS_PER_ROUND * 10; // 1000

export const LADDER_STATIONS_FT = [15, 20, 25, 30, 35, 40] as const;

export interface JylyRoundEntry {
  roundNumber: number;
  distanceM: number;
  distanceFt: number;
  makes: number;
  points: number;
}

export interface JylyState {
  rounds: JylyRoundEntry[];
  currentDistanceM: number;
  completed: boolean;
}

export interface DistanceBucket {
  distanceFt: number;
  makes: number;
  attempts: number;
}

export interface JylySummary {
  roundsPlayed: number;
  roundsRemaining: number;
  totalPoints: number;
  maxPossibleRemaining: number;
  projectedPoints: number;
  makesTotal: number;
  attemptsTotal: number;
  makePct: number | null;
  currentDistanceM: number;
  currentDistanceFt: number;
  tierLabel: string;
  byDistanceFt: DistanceBucket[];
}

export function metersToFeetRounded(m: number): number {
  return Math.round(m * 3.28084);
}

export function createJylyGame(): JylyState {
  return {
    rounds: [],
    currentDistanceM: 10,
    completed: false,
  };
}

export function recordJylyRound(state: JylyState, rawMakes: number): JylyState {
  if (state.completed) return state;
  const makes = Math.max(0, Math.min(JYLY_PUTTS_PER_ROUND, Math.round(rawMakes)));
  const distanceM = state.currentDistanceM;
  const entry: JylyRoundEntry = {
    roundNumber: state.rounds.length + 1,
    distanceM,
    distanceFt: metersToFeetRounded(distanceM),
    makes,
    points: makes * distanceM,
  };
  const rounds = [...state.rounds, entry];
  const completed = rounds.length >= JYLY_TOTAL_ROUNDS;
  const nextDistanceM = 5 + makes;

  return {
    rounds,
    currentDistanceM: completed ? distanceM : nextDistanceM,
    completed,
  };
}

export function undoJylyRound(state: JylyState): JylyState {
  if (state.rounds.length === 0) return state;
  const last = state.rounds[state.rounds.length - 1];
  return {
    rounds: state.rounds.slice(0, -1),
    currentDistanceM: last.distanceM,
    completed: false,
  };
}

function getJylyTierLabel(points: number): string {
  if (points >= 850) return 'TOURING PRO';
  if (points >= 700) return 'OPEN / MPO';
  if (points >= 550) return 'ADVANCED';
  if (points >= 400) return 'INTERMEDIATE';
  if (points >= 250) return 'RECREATIONAL';
  return 'WARMING UP';
}

export function getJylySummary(state: JylyState): JylySummary {
  const roundsPlayed = state.rounds.length;
  const roundsRemaining = Math.max(0, JYLY_TOTAL_ROUNDS - roundsPlayed);
  const totalPoints = state.rounds.reduce((s, r) => s + r.points, 0);
  const makesTotal = state.rounds.reduce((s, r) => s + r.makes, 0);
  const attemptsTotal = roundsPlayed * JYLY_PUTTS_PER_ROUND;
  const maxPossibleRemaining = roundsRemaining * JYLY_PUTTS_PER_ROUND * 10;
  const projectedPoints =
    roundsPlayed > 0 ? Math.round((totalPoints / roundsPlayed) * JYLY_TOTAL_ROUNDS) : 0;

  const bucketMap = new Map<number, DistanceBucket>();
  for (const r of state.rounds) {
    const existing = bucketMap.get(r.distanceFt) ?? {
      distanceFt: r.distanceFt,
      makes: 0,
      attempts: 0,
    };
    existing.makes += r.makes;
    existing.attempts += JYLY_PUTTS_PER_ROUND;
    bucketMap.set(r.distanceFt, existing);
  }

  return {
    roundsPlayed,
    roundsRemaining,
    totalPoints,
    maxPossibleRemaining,
    projectedPoints,
    makesTotal,
    attemptsTotal,
    makePct: attemptsTotal > 0 ? Math.round((makesTotal / attemptsTotal) * 100) : null,
    currentDistanceM: state.currentDistanceM,
    currentDistanceFt: metersToFeetRounded(state.currentDistanceM),
    tierLabel: getJylyTierLabel(roundsPlayed === JYLY_TOTAL_ROUNDS ? totalPoints : projectedPoints),
    byDistanceFt: Array.from(bucketMap.values()).sort((a, b) => a.distanceFt - b.distanceFt),
  };
}

export interface LadderRackEntry {
  stationIndex: number;
  distanceFt: number;
  makes: number;
  outcome: 'up' | 'hold' | 'down' | 'cleared';
}

export interface LadderState {
  stationIndex: number;
  history: LadderRackEntry[];
  cleared: boolean;
}

export interface LadderSummary {
  currentDistanceFt: number;
  stationIndex: number;
  totalStations: number;
  cleared: boolean;
  racksPlayed: number;
  makesTotal: number;
  attemptsTotal: number;
  makePct: number | null;
  byDistanceFt: DistanceBucket[];
}

export function createLadderGame(): LadderState {
  return {
    stationIndex: 0,
    history: [],
    cleared: false,
  };
}

export function recordLadderRack(state: LadderState, rawMakes: number): LadderState {
  if (state.cleared) return state;
  const makes = Math.max(0, Math.min(5, Math.round(rawMakes)));
  const distanceFt = LADDER_STATIONS_FT[state.stationIndex];
  const isTopStation = state.stationIndex >= LADDER_STATIONS_FT.length - 1;

  let nextStation = state.stationIndex;
  let outcome: LadderRackEntry['outcome'] = 'hold';
  let cleared = false;

  if (makes >= 4) {
    if (isTopStation) {
      outcome = 'cleared';
      cleared = true;
    } else {
      nextStation = state.stationIndex + 1;
      outcome = 'up';
    }
  } else if (makes <= 1) {
    if (state.stationIndex > 0) {
      nextStation = state.stationIndex - 1;
      outcome = 'down';
    }
  }

  return {
    stationIndex: nextStation,
    history: [
      ...state.history,
      {
        stationIndex: state.stationIndex,
        distanceFt,
        makes,
        outcome,
      },
    ],
    cleared,
  };
}

export function undoLadderRack(state: LadderState): LadderState {
  if (state.history.length === 0) return state;
  const last = state.history[state.history.length - 1];
  return {
    stationIndex: last.stationIndex,
    history: state.history.slice(0, -1),
    cleared: false,
  };
}

export function getLadderSummary(state: LadderState): LadderSummary {
  const racksPlayed = state.history.length;
  const makesTotal = state.history.reduce((s, r) => s + r.makes, 0);
  const attemptsTotal = racksPlayed * 5;
  const bucketMap = new Map<number, DistanceBucket>();

  for (const r of state.history) {
    const existing = bucketMap.get(r.distanceFt) ?? {
      distanceFt: r.distanceFt,
      makes: 0,
      attempts: 0,
    };
    existing.makes += r.makes;
    existing.attempts += 5;
    bucketMap.set(r.distanceFt, existing);
  }

  return {
    currentDistanceFt: LADDER_STATIONS_FT[state.stationIndex],
    stationIndex: state.stationIndex,
    totalStations: LADDER_STATIONS_FT.length,
    cleared: state.cleared,
    racksPlayed,
    makesTotal,
    attemptsTotal,
    makePct: attemptsTotal > 0 ? Math.round((makesTotal / attemptsTotal) * 100) : null,
    byDistanceFt: Array.from(bucketMap.values()).sort((a, b) => a.distanceFt - b.distanceFt),
  };
}
