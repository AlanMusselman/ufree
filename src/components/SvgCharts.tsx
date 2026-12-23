import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect } from 'react-native-svg';
import { Colors, formatRelativeScore, formatTinyDate } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { ScoreDistribution, TelemetryRatio, TrendPoint } from '../types/models';

export const ScoreDistributionBar: React.FC<{ distribution: ScoreDistribution }> = ({
  distribution,
}) => {
  const segments = [
    { label: 'EAGLE+', count: distribution.aceOrEagle, pct: distribution.aceOrEaglePct, color: Colors.gold },
    { label: 'BIRDIE', count: distribution.birdie, pct: distribution.birdiePct, color: Colors.pine },
    { label: 'PAR', count: distribution.par, pct: distribution.parPct, color: '#8A8F82' },
    { label: 'BOGEY', count: distribution.bogey, pct: distribution.bogeyPct, color: Colors.bogey },
    { label: 'DBL+', count: distribution.doublePlus, pct: distribution.doublePlusPct, color: Colors.double },
  ];

  const total = Math.max(1, distribution.total);
  let cursor = 0;

  return (
    <View>
      <View style={styles.barWrap}>
        <Svg width="100%" height={20} viewBox="0 0 100 20" preserveAspectRatio="none">
          <Rect x={0} y={0} width={100} height={20} fill={Colors.surfaceElevated} />
          {segments.map((seg) => {
            if (seg.count <= 0) return null;
            const w = (seg.count / total) * 100;
            const x = cursor;
            cursor += w;
            return (
              <Rect
                key={seg.label}
                x={x}
                y={0}
                width={w}
                height={20}
                fill={seg.color}
                stroke={Colors.surface}
                strokeWidth={0.5}
              />
            );
          })}
        </Svg>
      </View>
      <View style={styles.distTable}>
        {segments.map((seg, i) => (
          <View
            key={seg.label}
            style={[
              styles.distCol,
              i < segments.length - 1 && styles.distColBorder,
            ]}
          >
            <View style={[styles.distSwatch, { backgroundColor: seg.color }]} />
            <Text style={styles.distPct}>{Math.round(seg.pct)}%</Text>
            <Text style={styles.distLabel}>{seg.label}</Text>
            <Text style={styles.distCount}>{seg.count}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

interface TelemetryRingCardProps {
  title: string;
  ratio: TelemetryRatio;
  color: string;
}

/**
 * Swiss calibrated horizontal meter card (replaces generic glowing circular rings).
 * Exported as TelemetryRingCard so callers stay cleanly typed.
 */
export const TelemetryRingCard: React.FC<TelemetryRingCardProps> = ({
  title,
  ratio,
  color,
}) => {
  const pct = Math.max(0, Math.min(100, ratio.pct ?? 0));

  return (
    <View style={styles.gaugeCard}>
      <View style={styles.gaugeHeader}>
        <Text style={styles.gaugeTitle} numberOfLines={1}>
          {title.toUpperCase()}
        </Text>
        <Text style={styles.gaugeFrac}>
          {ratio.denominator > 0 ? `${ratio.numerator}/${ratio.denominator}` : '--'}
        </Text>
      </View>

      <Text style={styles.gaugeValue}>
        {ratio.pct !== null ? `${Math.round(ratio.pct)}%` : '--'}
      </Text>

      <View style={styles.meterWrap}>
        <Svg width="100%" height={14} viewBox="0 0 100 14" preserveAspectRatio="none">
          <Rect x={0} y={2} width={100} height={8} fill={Colors.surfaceElevated} />
          {ratio.denominator > 0 && (
            <Rect x={0} y={2} width={pct} height={8} fill={color} />
          )}
          {/* Instrument tick marks */}
          <Line x1={25} y1={0} x2={25} y2={14} stroke={Colors.borderStrong} strokeWidth={0.5} strokeOpacity={0.35} />
          <Line x1={50} y1={0} x2={50} y2={14} stroke={Colors.borderStrong} strokeWidth={0.7} strokeOpacity={0.55} />
          <Line x1={75} y1={0} x2={75} y2={14} stroke={Colors.borderStrong} strokeWidth={0.5} strokeOpacity={0.35} />
        </Svg>
      </View>
    </View>
  );
};

export const ScoringTrendChart: React.FC<{ points: TrendPoint[] }> = ({ points }) => {
  if (points.length === 0) return null;

  const width = 320;
  const height = 148;
  const padX = 16;
  const padY = 18;
  const values = points.map((p) => p.relativeScore);
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const minV = rawMin - 1;
  const maxV = rawMax + 1;
  const span = Math.max(2, maxV - minV);

  const toX = (idx: number) =>
    points.length === 1 ? width / 2 : padX + (idx / (points.length - 1)) * (width - padX * 2);
  // Better (lower relative score) renders higher on chart
  const toY = (val: number) => padY + ((val - minV) / span) * (height - padY * 2);

  const polylinePoints = points.map((p, i) => `${toX(i)},${toY(p.relativeScore)}`).join(' ');
  const parY = toY(0);
  const best = Math.min(...values);
  const worst = Math.max(...values);
  const latest = points[points.length - 1];

  // Topographic horizontal grid lines
  const gridSteps = [0.25, 0.5, 0.75];

  return (
    <View>
      <View style={styles.chartMeta}>
        <Text style={styles.chartMetaText}>BEST {formatRelativeScore(best)}</Text>
        <Text style={[styles.chartMetaText, { color: Colors.ink }]}>PAR LINE (E)</Text>
        <Text style={[styles.chartMetaText, { color: Colors.accent }]}>
          LATEST {formatRelativeScore(latest.relativeScore)}
        </Text>
      </View>
      <View style={styles.chartSvgBox}>
        <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
          {gridSteps.map((step) => {
            const y = padY + step * (height - padY * 2);
            return (
              <Line
                key={step}
                x1={0}
                y1={y}
                x2={width}
                y2={y}
                stroke={Colors.border}
                strokeWidth={1}
              />
            );
          })}
          {/* Dashed Par Baseline */}
          <Line
            x1={padX}
            y1={parY}
            x2={width - padX}
            y2={parY}
            stroke={Colors.ink}
            strokeWidth={1.2}
            strokeDasharray="4 4"
            strokeOpacity={0.55}
          />
          {points.length > 1 && (
            <Polyline
              points={polylinePoints}
              fill="none"
              stroke={Colors.pine}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {points.map((p, i) => {
            const isLatest = i === points.length - 1;
            return (
              <Circle
                key={p.roundId}
                cx={toX(i)}
                cy={toY(p.relativeScore)}
                r={isLatest ? 5 : 3.4}
                fill={isLatest ? Colors.accent : Colors.surface}
                stroke={Colors.ink}
                strokeWidth={isLatest ? 2 : 1.6}
              />
            );
          })}
        </Svg>
      </View>
      <View style={styles.chartAxisRow}>
        <Text style={styles.chartAxisText}>{formatTinyDate(points[0].date).toUpperCase()}</Text>
        <Text style={styles.chartAxisText}>HIGH {formatRelativeScore(worst)}</Text>
        <Text style={styles.chartAxisText}>{formatTinyDate(latest.date).toUpperCase()}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  barWrap: {
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
    marginBottom: 12,
  },
  distTable: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 10,
  },
  distCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  distColBorder: {
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  distSwatch: {
    width: 14,
    height: 3,
    marginBottom: 3,
  },
  distPct: {
    fontFamily: Fonts.displayBlack,
    color: Colors.textPrimary,
    fontSize: 20,
    lineHeight: 22,
    fontVariant: ['tabular-nums'],
  },
  distLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 9,
    letterSpacing: 0.4,
  },
  distCount: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  gaugeCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    gap: 6,
  },
  gaugeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  gaugeTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.5,
    flex: 1,
  },
  gaugeFrac: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  gaugeValue: {
    fontFamily: Fonts.displayBlack,
    color: Colors.textPrimary,
    fontSize: 32,
    lineHeight: 34,
    fontVariant: ['tabular-nums'],
  },
  meterWrap: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 2,
  },
  chartMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  chartMetaText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
  },
  chartSvgBox: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    overflow: 'hidden',
  },
  chartAxisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  chartAxisText: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 10,
    letterSpacing: 0.4,
  },
});
