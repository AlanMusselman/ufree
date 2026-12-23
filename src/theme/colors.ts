export const Colors = {
  // Paper & Ink — High-Contrast Direct-Sunlight Fieldcraft Palette
  bg: '#F7F4EC',
  surface: '#FFFFFF',
  surfaceElevated: '#ECE6D8',
  tabBar: '#F2EEE4',
  border: '#A8A08E',
  borderStrong: '#0B0E0B',

  // Deep Matte Inks (AAA contrast in bright glare)
  textPrimary: '#0B0E0B',
  textSecondary: '#232B23',
  textMuted: '#3D463D',

  // Heritage Outdoor Accents (high-visibility daylight saturation)
  accent: '#C43E12', // Basket Signal Orange
  accentDim: '#FCE8E0',
  accentBorder: '#C43E12',
  pine: '#14472F', // Deep Heritage Forest Green
  pineDim: '#DCEEE5',
  gold: '#8F5706', // Deep Ochre Gold
  goldDim: '#FAF0D6',
  par: '#232B23',
  parDim: '#ECE6D8',
  bogey: '#C43E12',
  bogeyDim: '#FCE8E0',
  double: '#9E1B1B',
  doubleDim: '#F8DDDD',
  sky: '#1B4763', // Deep Slate Blue for ratings
  skyDim: '#DFECF4',

  white: '#FFFFFF',
  danger: '#9E1B1B',
  ink: '#0B0E0B',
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
