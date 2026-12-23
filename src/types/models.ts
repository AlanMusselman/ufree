export type DistanceUnit = 'ft' | 'm';

export type GameMode = 'stroke' | 'skins' | 'match' | 'doubles';

export type ThrowHand = 'RHBH' | 'LHBH' | 'RHFH' | 'LHFH';

export type DiscCategory = 'putter' | 'approach' | 'midrange' | 'fairway' | 'distance';

export type WearLevel = 'new' | 'seasoned' | 'beat_in';

export type TeeOutcome =
  | 'fairway'
  | 'parked'
  | 'c1_reg'
  | 'c2_reg'
  | 'off_fairway'
  | 'ob';

export type PuttOutcome =
  | 'none'
  | 'tap_in'
  | 'c1x_make'
  | 'c1x_miss'
  | 'c2_make'
  | 'c2_miss';

export type WeatherTag = 'calm' | 'windy' | 'rain' | 'hot' | 'cold';

export interface GeoPoint {
  lat: number;
  lon: number;
}

export type LeagueScoringMode = 'tags' | 'points' | 'handicap' | 'strokes';

export interface LeagueMember {
  name: string;
  startingTag?: number;
}

export interface League {
  id: string;
  name: string;
  homeCourse?: string;
  scoringMode: LeagueScoringMode;
  members: LeagueMember[];
  createdAt: string;
}

export interface DiscMold {
  brand: string;
  name: string;
  category: DiscCategory;
  speed: number;
  glide: number;
  turn: number;
  fade: number;
}

export interface BagDisc extends DiscMold {
  id: string;
  plastic: string;
  weightGrams: number;
  wear: WearLevel;
  color: string;
  inBag: boolean;
  notes?: string;
}

export interface ThrowMeasurement {
  id: string;
  date: string;
  distanceFt: number;
  accuracyFt?: number;
  discId?: string;
  discName?: string;
  notes?: string;
}

export interface PuttingSession {
  id: string;
  date: string;
  distanceFt: number;
  makes: number;
  attempts: number;
  notes?: string;
}

export interface HoleSpec {
  number: number;
  par: number;
  distanceFt: number;
  teeCoord?: GeoPoint;
  basketCoord?: GeoPoint;
}

export interface CourseLayout {
  id: string;
  name: string;
  holes: HoleSpec[];
}

export interface Course {
  id: string;
  name: string;
  location: string;
  centerCoord?: GeoPoint;
  layouts: CourseLayout[];
  createdAt: string;
}

export interface HoleTelemetry {
  teeOutcome?: TeeOutcome;
  puttOutcome?: PuttOutcome;
  obStrokes: number;
  scrambleOverride?: boolean;
  throwDistanceFt?: number;
  discId?: string;
  discName?: string;
}

export interface HoleScoreEntry {
  holeNumber: number;
  par: number;
  distanceFt?: number;
  teeCoord?: GeoPoint;
  basketCoord?: GeoPoint;
  strokes: number;
  telemetry?: HoleTelemetry;
}

export interface PlayerRoundScore {
  playerName: string;
  holes: HoleScoreEntry[];
  totalStrokes: number;
  totalPar: number;
  relativeScore: number;
  roundRating?: number;
}

export interface Round {
  id: string;
  courseId: string;
  courseName: string;
  layoutId: string;
  layoutName: string;
  startedAt: string;
  completedAt?: string;
  status: 'in_progress' | 'completed';
  gameMode?: GameMode;
  skinValue?: number;
  leagueId?: string;
  leagueName?: string;
  trackTelemetry: boolean;
  weather?: WeatherTag;
  notes?: string;
  source: 'openflight' | 'ufree-csv';
  importSignature?: string;
  players: PlayerRoundScore[];
}

export interface AppSettings {
  primaryPlayerName: string;
  distanceUnit: DistanceUnit;
  savedPlayers: string[];
  defaultTrackTelemetry: boolean;
  throwHand: ThrowHand;
  defaultSkinValue: number;
}

export interface OpenFlightState {
  version: number;
  settings: AppSettings;
  courses: Course[];
  rounds: Round[];
  bag: BagDisc[];
  throwLogs: ThrowMeasurement[];
  practiceSessions: PuttingSession[];
  leagues: League[];
}

export interface UFreeImportPreview {
  rounds: Round[];
  skippedDuplicates: number;
  discoveredPlayers: string[];
  discoveredCourses: Array<{ courseName: string; layoutName: string; holeCount: number }>;
  warnings: string[];
}

export interface StatsFilter {
  range?: 'all' | '10' | '20' | '30d' | '90d' | '1y';
  courseName?: string;
}

export interface ScoreDistribution {
  aceOrEagle: number;
  birdie: number;
  par: number;
  bogey: number;
  doublePlus: number;
  total: number;
  aceOrEaglePct: number;
  birdiePct: number;
  parPct: number;
  bogeyPct: number;
  doublePlusPct: number;
}

export interface TelemetryRatio {
  numerator: number;
  denominator: number;
  pct: number | null;
}

export interface TelemetrySummary {
  trackedHoles: number;
  fairway: TelemetryRatio;
  parked: TelemetryRatio;
  c1Reg: TelemetryRatio;
  c2Reg: TelemetryRatio;
  c1x: TelemetryRatio;
  c2: TelemetryRatio;
  scramble: TelemetryRatio;
  obStrokesTotal: number;
  obPer18: number | null;
}

export interface TrendPoint {
  roundId: string;
  date: string;
  courseName: string;
  relativeScore: number;
  rating: number;
}

export interface HoleAverage {
  holeNumber: number;
  par: number;
  avgStrokes: number;
  avgRelative: number;
  attempts: number;
}

export interface CourseMastery {
  courseName: string;
  roundsPlayed: number;
  bestRelative: number;
  avgRelative: number;
  avgRating: number;
  easiestHole: HoleAverage | null;
  toughestHole: HoleAverage | null;
}

export interface DiscPerformanceStat {
  discName: string;
  uses: number;
  birdiePct: number;
  fairwayPct: number | null;
  avgRelative: number;
}

export interface PracticeDistanceStat {
  distanceFt: number;
  makes: number;
  attempts: number;
  pct: number;
}

export interface PuttingPracticeSummary {
  totalSessions: number;
  totalMakes: number;
  totalAttempts: number;
  overallPct: number | null;
  bestDistanceFt: number | null;
  byDistance: PracticeDistanceStat[];
}

export interface ProStatsSummary {
  roundsPlayed: number;
  holesPlayed: number;
  bestRelative: number | null;
  avgRelative: number | null;
  avgRating: number | null;
  ratingDelta: number | null;
  distribution: ScoreDistribution;
  telemetry: TelemetrySummary;
  trendPoints: TrendPoint[];
  courseMastery: CourseMastery[];
  discPerformance: DiscPerformanceStat[];
}

export type AvatarColorHex =
  | '#C94A1E'
  | '#1F5139'
  | '#2A5570'
  | '#A66B14'
  | '#171C17'
  | '#7A3E48';

export interface PublicProfileStats {
  roundsPlayed: number;
  avgRating: number | null;
  bestRelative: number | null;
  avgRelative: number | null;
  birdiePct: number;
  c1xPct: number | null;
  coursesPlayed: number;
  discCount: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  handle: string;
  displayName: string;
  pdgaNumber: number | null;
  homeCourse: string | null;
  throwHand: ThrowHand;
  distanceUnit: DistanceUnit;
  bio: string | null;
  avatarColor: AvatarColorHex;
  avatarDataUrl?: string | null;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
  lastBackupAt: string | null;
}

export interface PublicPlayerProfile {
  uid: string;
  handle: string;
  displayName: string;
  pdgaNumber: number | null;
  homeCourse: string | null;
  throwHand: ThrowHand;
  bio: string | null;
  avatarColor: AvatarColorHex;
  avatarDataUrl?: string | null;
  stats: PublicProfileStats;
  updatedAt: string;
}

export interface ProfileFormInput {
  handle: string;
  displayName: string;
  pdgaNumber?: string | number | null;
  homeCourse?: string | null;
  throwHand: ThrowHand;
  distanceUnit: DistanceUnit;
  bio?: string | null;
  avatarColor: AvatarColorHex;
  avatarDataUrl?: string | null;
  isPublic: boolean;
}

export interface CloudBackupCounts {
  courses: number;
  rounds: number;
  bag: number;
  throwLogs: number;
  practiceSessions: number;
  leagues: number;
  caddyBookCourses: number;
}

export interface CloudBackupDocument {
  schemaVersion: 3;
  uid: string;
  updatedAt: string;
  deviceLabel: string;
  counts: CloudBackupCounts;
  payloadJson: string;
}

export interface CloudBackupMeta {
  schemaVersion: number;
  updatedAt: string;
  deviceLabel: string;
  counts: CloudBackupCounts;
  bytes: number;
}
