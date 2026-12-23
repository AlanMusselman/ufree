export const Colors = {
  // Paper & Ink — Fieldcraft Scorecard Daylight Palette
  bg: '#F4F0E6',
  surface: '#FCF9F2',
  surfaceElevated: '#EAE3D3',
  tabBar: '#EFEADD',
  border: '#D5CDBA',
  borderStrong: '#171C17',

  // Matte Charcoal-Pine Inks
  textPrimary: '#171C17',
  textSecondary: '#4E574E',
  textMuted: '#7F867B',

  // Heritage Outdoor Accents
  accent: '#C94A1E', // Basket Signal Orange
  accentDim: '#F9E6DE',
  accentBorder: '#C94A1E',
  pine: '#1F5139', // Heritage Forest Green
  pineDim: '#E2EFE8',
  gold: '#A66B14', // Ochre Gold
  goldDim: '#F8EDD2',
  par: '#4E574E',
  parDim: '#EAE3D3',
  bogey: '#C94A1E',
  bogeyDim: '#F9E6DE',
  double: '#A82626',
  doubleDim: '#F6DFDF',
  sky: '#2A5570', // Slate Blue for ratings
  skyDim: '#E2ECF2',

  white: '#FCF9F2',
  danger: '#A82626',
  ink: '#171C17',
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
