export const Colors = {
  // Pacific Fog & Basalt Ink — San Francisco High-Contrast Daylight Palette
  bg: '#F4F3EF',
  surface: '#FFFFFF',
  surfaceElevated: '#E6E7E3',
  tabBar: '#ECECE7',
  border: '#989E9D',
  borderStrong: '#0A0D0E',

  // Deep Basalt Inks (AAA contrast in bright SF glare & fog)
  textPrimary: '#0A0D0E',
  textSecondary: '#1F2726',
  textMuted: '#3B4544',

  // San Francisco Architectural Accents
  accent: '#C0362C', // Golden Gate International Orange
  accentDim: '#FBE7E5',
  accentBorder: '#C0362C',
  pine: '#124532', // Golden Gate Park Monterey Cypress
  pineDim: '#DAECE4',
  gold: '#945605', // Presidio Ochre
  goldDim: '#FAF0D6',
  par: '#1F2726',
  parDim: '#E6E7E3',
  bogey: '#C0362C',
  bogeyDim: '#FBE7E5',
  double: '#991B1B',
  doubleDim: '#F8DDDD',
  sky: '#164A66', // San Francisco Bay Slate
  skyDim: '#DCEAF2',

  white: '#FFFFFF',
  danger: '#991B1B',
  ink: '#0A0D0E',
} as const;

export function getScoreColor(diff: number): string {
  if (diff <= -2) return Colors.gold;
  if (diff === -1) return Colors.pine;
  if (diff === 0) return Colors.textPrimary;
  if (diff === 1) return Colors.bogey;
  return Colors.double;
}

export function getScoreBgColor(diff: number): string {
  if (diff <= -2) return Colors.goldDim;
  if (diff === -1) return Colors.pineDim;
  if (diff === 0) return Colors.surfaceElevated;
  if (diff === 1) return Colors.bogeyDim;
  return Colors.doubleDim;
}

export function getScoreLabel(diff: number): string {
  if (diff <= -3) return 'Albatross';
  if (diff === -2) return 'Eagle';
  if (diff === -1) return 'Birdie';
  if (diff === 0) return 'Par';
  if (diff === 1) return 'Bogey';
  if (diff === 2) return 'Double';
  return `+${diff}`;
}

export function formatRelativeScore(diff: number): string {
  if (diff === 0) return 'E';
  return diff > 0 ? `+${diff}` : `${diff}`;
}

export function formatDistance(ft: number, unit: 'ft' | 'm'): string {
  if (unit === 'm') {
    return `${Math.round(ft * 0.3048)} m`;
  }
  return `${Math.round(ft)} ft`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatTinyDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(5, 10);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function padHole(n: number): string {
  return String(n).padStart(2, '0');
}
