import { Target } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import {
  computeStrokesGainedAndStreaks,
  DIVISION_BENCHMARKS,
  DIVISION_ORDER,
  TargetDivision,
} from '../engine/strokesGainedEngine';
import { Colors } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { Round } from '../types/models';

export interface StrokesGainedCardProps {
  rounds: Round[];
  primaryPlayerName: string;
}

function formatSg(val: number): string {
  const safe = Object.is(val, -0) ? 0 : val;
  if (safe > 0) return `+${safe.toFixed(1)}`;
  return safe.toFixed(1);
}

function formatRelPace(val: number): string {
  const safe = Object.is(val, -0) ? 0 : val;
  if (safe === 0) return 'E';
  return safe > 0 ? `+${safe.toFixed(1)}` : safe.toFixed(1);
}

interface DivergingRowProps {
  label: string;
  value: number;
  axisMax: number;
  highlight?: boolean;
  hasData: boolean;
}

const DivergingBarRow: React.FC<DivergingRowProps> = ({
  label,
  value,
  axisMax,
  highlight = false,
  hasData,
}) => {
  const viewW = 160;
  const viewH = 16;
  const centerX = viewW / 2;
  const maxBarW = centerX - 4;
  const clamped = Math.max(-axisMax, Math.min(axisMax, value));
  const barW = axisMax > 0 ? (Math.abs(clamped) / axisMax) * maxBarW : 0;
  const isPositive = clamped > 0;
  const isNegative = clamped < 0;
  const barColor = isPositive ? Colors.pine : isNegative ? Colors.accent : Colors.textMuted;
  const barX = isPositive ? centerX : centerX - barW;

  const valueColor = !hasData
    ? Colors.textMuted
    : value > 0
    ? Colors.pine
    : value < 0
    ? Colors.accent
    : Colors.textSecondary;

  return (
    <View style={[styles.barRow, highlight && styles.barRowHighlight]}>
      <Text style={[styles.barLabel, highlight && styles.barLabelHighlight]} numberOfLines={1}>
        {label}
      </Text>

      <View style={styles.barSvgWrap}>
        <Svg width="100%" height={viewH} viewBox={`0 0 ${viewW} ${viewH}`}>
          <Rect x={0} y={3} width={viewW} height={10} fill={Colors.surfaceElevated} />
          {/* Quarter tick marks */}
          <Line
            x1={centerX - maxBarW * 0.5}
            y1={2}
            x2={centerX - maxBarW * 0.5}
            y2={14}
            stroke={Colors.borderStrong}
            strokeWidth={0.5}
            strokeOpacity={0.28}
          />
          <Line
            x1={centerX + maxBarW * 0.5}
            y1={2}
            x2={centerX + maxBarW * 0.5}
            y2={14}
            stroke={Colors.borderStrong}
            strokeWidth={0.5}
            strokeOpacity={0.28}
          />
          {/* Diverging value bar */}
          {hasData && barW > 0.3 && (
            <Rect
              x={barX}
              y={highlight ? 2.5 : 3.5}
              width={barW}
              height={highlight ? 11 : 9}
              fill={barColor}
            />
          )}
          {/* Zero baseline */}
          <Line
            x1={centerX}
            y1={0}
            x2={centerX}
            y2={viewH}
            stroke={Colors.ink}
            strokeWidth={1.5}
          />
        </Svg>
      </View>

      <Text style={[styles.barValue, highlight && styles.barValueHighlight, { color: valueColor }]}>
        {hasData ? formatSg(value) : '--'}
      </Text>
    </View>
  );
};

export const StrokesGainedCard: React.FC<StrokesGainedCardProps> = ({
  rounds,
  primaryPlayerName,
}) => {
  const [division, setDivision] = useState<TargetDivision>('int_900');

  const sg = useMemo(
    () => computeStrokesGainedAndStreaks(rounds, primaryPlayerName, division),
    [rounds, primaryPlayerName, division]
  );

  const hasData = sg.roundsPlayed > 0;
  const maxAbs = Math.max(
    Math.abs(sg.sgTotal),
    Math.abs(sg.sgTeeToGreen),
    Math.abs(sg.sgPutting),
    Math.abs(sg.sgScramble)
  );
  const axisMax = Math.max(4, Math.ceil(maxAbs * 1.15));

  const eagleAceTotal = sg.streaks.eaglesCount + sg.streaks.acesCount;
  const isPositiveTotal = sg.sgTotal >= 0;

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerTextCol}>
          <Text style={styles.eyebrow}>TOUR BENCHMARK · PER 18 HOLES</Text>
          <Text style={styles.title}>STROKES GAINED</Text>
        </View>
        <View
          style={[
            styles.modeBadge,
            hasData && sg.hasTelemetryBreakdown ? styles.modeBadgeLive : styles.modeBadgeProxy,
          ]}
        >
          <Text
            style={[
              styles.modeBadgeText,
              hasData && sg.hasTelemetryBreakdown
                ? styles.modeBadgeTextLive
                : styles.modeBadgeTextProxy,
            ]}
          >
            {!hasData
              ? `VS ${sg.benchmark.shortLabel}`
              : sg.hasTelemetryBreakdown
              ? 'TELEMETRY'
              : 'PROXY'}
          </Text>
        </View>
      </View>

      {/* Division Selector Tabs */}
      <View style={styles.tabRow}>
        {DIVISION_ORDER.map((divKey, idx) => {
          const bench = DIVISION_BENCHMARKS[divKey];
          const active = division === divKey;
          return (
            <Pressable
              key={divKey}
              onPress={() => setDivision(divKey)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Compare against ${bench.label}`}
              style={[
                styles.tabBtn,
                idx < DIVISION_ORDER.length - 1 && styles.tabBtnBorder,
                active && styles.tabBtnActive,
              ]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {bench.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Pace Comparison Sub-strip */}
      <View style={styles.paceStrip}>
        <Text style={styles.paceText}>
          TARGET {formatRelPace(sg.benchmark.expectedRelPer18)} / 18
        </Text>
        <Text style={styles.paceDot}>·</Text>
        <Text style={styles.paceText}>
          YOU {sg.actualRelPer18 !== null ? `${formatRelPace(sg.actualRelPer18)} / 18` : '--'}
        </Text>
      </View>

      {/* Diverging Center-Zero Bar Chart */}
      <View style={styles.chartSection}>
        <DivergingBarRow
          label="TOTAL"
          value={sg.sgTotal}
          axisMax={axisMax}
          highlight
          hasData={hasData}
        />
        <View style={styles.totalDivider} />
        <DivergingBarRow
          label="TEE-TO-GREEN"
          value={sg.sgTeeToGreen}
          axisMax={axisMax}
          hasData={hasData}
        />
        <DivergingBarRow
          label="PUTTING"
          value={sg.sgPutting}
          axisMax={axisMax}
          hasData={hasData}
        />
        <DivergingBarRow
          label="SCRAMBLE"
          value={sg.sgScramble}
          axisMax={axisMax}
          hasData={hasData}
        />

        <View style={styles.axisRow}>
          <View style={styles.axisLabelSpacer} />
          <View style={styles.axisScaleRow}>
            <Text style={styles.axisTick}>-{axisMax.toFixed(0)}</Text>
            <Text style={styles.axisTickCenter}>0.0</Text>
            <Text style={styles.axisTick}>+{axisMax.toFixed(0)}</Text>
          </View>
          <View style={styles.axisValueSpacer} />
        </View>
      </View>

      {/* 4-Column Streaks & Milestones Strip */}
      <View style={styles.streaksStrip}>
        <View style={[styles.streakCol, styles.streakColBorder]}>
          <Text style={styles.streakValue}>{sg.streaks.longestBirdieStreak}</Text>
          <Text style={styles.streakLabel}>BIRDIE STRK</Text>
          <Text style={styles.streakSub}>LONGEST</Text>
        </View>

        <View style={[styles.streakCol, styles.streakColBorder]}>
          <Text style={styles.streakValue}>{sg.streaks.longestBogeyFreeStreak}</Text>
          <Text style={styles.streakLabel}>BOGEY-FREE</Text>
          <Text style={styles.streakSub}>
            {sg.streaks.currentBogeyFreeStreak > 0
              ? `NOW ${sg.streaks.currentBogeyFreeStreak}`
              : 'HOLES'}
          </Text>
        </View>

        <View style={[styles.streakCol, styles.streakColBorder]}>
          <Text style={styles.streakValue}>{sg.streaks.bogeyFreeRounds}</Text>
          <Text style={styles.streakLabel}>BF ROUNDS</Text>
          <Text style={styles.streakSub}>
            {sg.streaks.personalBestCount > 0 ? `${sg.streaks.personalBestCount} PB` : 'CLEAN'}
          </Text>
        </View>

        <View style={styles.streakCol}>
          <Text style={styles.streakValue}>{eagleAceTotal}</Text>
          <Text style={styles.streakLabel}>EAGLE/ACE</Text>
          <Text style={styles.streakSub}>
            {sg.streaks.acesCount > 0 ? `${sg.streaks.acesCount} ACE` : 'CAREER'}
          </Text>
        </View>
      </View>

      {/* Coaching Diagnosis */}
      <View
        style={[
          styles.diagnosisBar,
          { borderLeftColor: !hasData ? Colors.borderStrong : isPositiveTotal ? Colors.pine : Colors.accent },
        ]}
      >
        <Target
          size={14}
          color={!hasData ? Colors.textSecondary : isPositiveTotal ? Colors.pine : Colors.accent}
        />
        <Text style={styles.diagnosisText}>{sg.diagnosis}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 8,
  },
  headerTextCol: {
    flex: 1,
    gap: 1,
  },
  eyebrow: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textMuted,
    letterSpacing: 0.7,
  },
  title: {
    fontFamily: Fonts.displayBlack,
    fontSize: 22,
    lineHeight: 24,
    color: Colors.textPrimary,
    letterSpacing: 0.6,
  },
  modeBadge: {
    borderWidth: 1,
    borderRadius: 0,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  modeBadgeLive: {
    backgroundColor: Colors.pineDim,
    borderColor: Colors.pine,
  },
  modeBadgeProxy: {
    backgroundColor: Colors.surfaceElevated,
    borderColor: Colors.border,
  },
  modeBadgeText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    letterSpacing: 0.5,
  },
  modeBadgeTextLive: {
    color: Colors.pine,
  },
  modeBadgeTextProxy: {
    color: Colors.textSecondary,
  },
  tabRow: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    borderBottomWidth: 1,
    borderTopColor: Colors.ink,
    borderBottomColor: Colors.ink,
    backgroundColor: Colors.surfaceElevated,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnBorder: {
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  tabBtnActive: {
    backgroundColor: Colors.ink,
  },
  tabText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textSecondary,
    letterSpacing: 0.3,
  },
  tabTextActive: {
    color: Colors.surface,
  },
  paceStrip: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  paceText: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.textMuted,
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'],
  },
  paceDot: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.border,
  },
  chartSection: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 6,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  barRowHighlight: {
    backgroundColor: Colors.bg,
    marginHorizontal: -6,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 0,
  },
  barLabel: {
    width: 82,
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.35,
  },
  barLabelHighlight: {
    color: Colors.textPrimary,
    fontSize: 10,
  },
  barSvgWrap: {
    flex: 1,
  },
  barValue: {
    width: 40,
    textAlign: 'right',
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  barValueHighlight: {
    fontFamily: Fonts.displayBlack,
    fontSize: 16,
    lineHeight: 18,
  },
  totalDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 1,
  },
  axisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 1,
  },
  axisLabelSpacer: {
    width: 82,
  },
  axisScaleRow: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  axisValueSpacer: {
    width: 40,
  },
  axisTick: {
    fontFamily: Fonts.mono,
    fontSize: 8.5,
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  axisTickCenter: {
    fontFamily: Fonts.monoBold,
    fontSize: 8.5,
    color: Colors.ink,
    fontVariant: ['tabular-nums'],
  },
  streaksStrip: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    borderTopColor: Colors.ink,
    backgroundColor: Colors.surface,
  },
  streakCol: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    gap: 1,
  },
  streakColBorder: {
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  streakValue: {
    fontFamily: Fonts.displayBlack,
    fontSize: 22,
    lineHeight: 24,
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  streakLabel: {
    fontFamily: Fonts.monoBold,
    fontSize: 8.5,
    color: Colors.textSecondary,
    letterSpacing: 0.35,
  },
  streakSub: {
    fontFamily: Fonts.mono,
    fontSize: 8,
    color: Colors.textMuted,
    letterSpacing: 0.3,
  },
  diagnosisBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Colors.surfaceElevated,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    borderLeftWidth: 3.5,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  diagnosisText: {
    flex: 1,
    fontFamily: Fonts.sansMed,
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textPrimary,
  },
});
