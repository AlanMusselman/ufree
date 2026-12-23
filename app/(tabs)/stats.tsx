import { useRouter } from 'expo-router';
import { ArrowDownToLine, TrendingUp } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RivalryAndStampsSection } from '../../src/components/RivalryAndStampsSection';
import { StrokesGainedCard } from '../../src/components/StrokesGainedCard';
import {
  ScoreDistributionBar,
  ScoringTrendChart,
  TelemetryRingCard,
} from '../../src/components/SvgCharts';
import { useOpenFlight } from '../../src/context/OpenFlightContext';
import {
  computeProStats,
  computePuttingPracticeStats,
} from '../../src/engine/statsEngine';
import { Colors, formatRelativeScore } from '../../src/theme/colors';
import { Fonts } from '../../src/theme/typography';
import { StatsFilter } from '../../src/types/models';

const RANGE_OPTIONS: Array<{ key: NonNullable<StatsFilter['range']>; label: string }> = [
  { key: 'all', label: 'ALL' },
  { key: '10', label: 'LAST 10' },
  { key: '20', label: 'LAST 20' },
  { key: '90d', label: '90 DAYS' },
];

export default function StatsScreen() {
  const router = useRouter();
  const { state } = useOpenFlight();
  const [range, setRange] = useState<NonNullable<StatsFilter['range']>>('all');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [sectionTab, setSectionTab] = useState<'overview' | 'courses' | 'rivals'>('overview');

  const courseNames = useMemo(() => {
    const names = Array.from(
      new Set(state.rounds.filter((r) => r.status === 'completed').map((r) => r.courseName))
    );
    return names.sort();
  }, [state.rounds]);

  const stats = useMemo(
    () =>
      computeProStats(state.rounds, state.settings.primaryPlayerName, {
        range,
        courseName: courseFilter,
      }),
    [state.rounds, state.settings.primaryPlayerName, range, courseFilter]
  );

  const puttingStats = useMemo(
    () => computePuttingPracticeStats(state.practiceSessions),
    [state.practiceSessions]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.masthead}>
          <Text style={styles.title}>STATS</Text>
          <Text style={styles.subtitle}>
            {state.settings.primaryPlayerName.toUpperCase()} · CAREER LEDGER
          </Text>
        </View>

        <View style={styles.filterRow}>
          {RANGE_OPTIONS.map((opt) => {
            const active = range === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setRange(opt.key)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {courseNames.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.courseFilterRow}
          >
            <Pressable
              onPress={() => setCourseFilter('all')}
              style={[styles.courseChip, courseFilter === 'all' && styles.filterPillActive]}
            >
              <Text style={[styles.filterText, courseFilter === 'all' && styles.filterTextActive]}>
                ALL COURSES
              </Text>
            </Pressable>
            {courseNames.map((name) => {
              const active = courseFilter === name;
              return (
                <Pressable
                  key={name}
                  onPress={() => setCourseFilter(name)}
                  style={[styles.courseChip, active && styles.filterPillActive]}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {name.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        <View style={styles.sectionTabRow}>
          {(
            [
              { key: 'overview', label: 'OVERVIEW' },
              { key: 'courses', label: 'BAG & COURSES' },
              { key: 'rivals', label: 'RIVALS & STAMPS' },
            ] as const
          ).map((t) => {
            const active = sectionTab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setSectionTab(t.key)}
                style={[styles.sectionTabBtn, active && styles.sectionTabBtnActive]}
              >
                <Text style={[styles.sectionTabText, active && styles.sectionTabTextActive]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {sectionTab === 'rivals' && (
          <RivalryAndStampsSection state={state} />
        )}

        {sectionTab !== 'rivals' && stats.roundsPlayed === 0 ? (
          <View style={styles.emptyCard}>
            <TrendingUp size={26} color={Colors.accent} />
            <Text style={styles.emptyTitle}>No Stats Yet</Text>
            <Text style={styles.emptySub}>
              Complete a round or import your uFree CSV export to unlock lifetime trends,
              ratings, and course difficulty breakdowns.
            </Text>
            <Pressable
              onPress={() => router.push('/transfer')}
              style={styles.importBtn}
            >
              <ArrowDownToLine size={15} color={Colors.surface} />
              <Text style={styles.importBtnText}>IMPORT CSV</Text>
            </Pressable>
          </View>
        ) : sectionTab === 'overview' ? (
          <>
            {/* 4-Column Newspaper Stat Strip */}
            <View style={styles.kpiStrip}>
              <View style={[styles.kpiCell, styles.kpiBorder]}>
                <Text style={styles.kpiLabel}>RNDS</Text>
                <Text style={styles.kpiVal}>{stats.roundsPlayed}</Text>
                <Text style={styles.kpiSub}>{stats.holesPlayed}H</Text>
              </View>
              <View style={[styles.kpiCell, styles.kpiBorder]}>
                <Text style={styles.kpiLabel}>BEST</Text>
                <Text style={[styles.kpiVal, { color: Colors.pine }]}>
                  {stats.bestRelative !== null ? formatRelativeScore(stats.bestRelative) : '--'}
                </Text>
                <Text style={styles.kpiSub}>PB</Text>
              </View>
              <View style={[styles.kpiCell, styles.kpiBorder]}>
                <Text style={styles.kpiLabel}>AVG</Text>
                <Text style={styles.kpiVal}>
                  {stats.avgRelative !== null ? formatRelativeScore(stats.avgRelative) : '--'}
                </Text>
                <Text style={styles.kpiSub}>VS PAR</Text>
              </View>
              <View style={styles.kpiCell}>
                <Text style={styles.kpiLabel}>EST RTG</Text>
                <Text style={[styles.kpiVal, { color: Colors.sky }]}>
                  {stats.avgRating ?? '--'}
                </Text>
                <Text style={styles.kpiSub}>
                  {stats.ratingDelta !== null
                    ? `${stats.ratingDelta >= 0 ? '+' : ''}${stats.ratingDelta}`
                    : 'AVG'}
                </Text>
              </View>
            </View>

            {/* Score Distribution */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>SCORING DISTRIBUTION</Text>
              <View style={styles.sheetBox}>
                <ScoreDistributionBar distribution={stats.distribution} />
              </View>
            </View>

            {/* Pro Tour Strokes Gained & Streaks */}
            <StrokesGainedCard
              rounds={state.rounds}
              primaryPlayerName={state.settings.primaryPlayerName}
            />

            {/* Scoring Trend */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>SCORING TREND</Text>
              <ScoringTrendChart points={stats.trendPoints} />
            </View>
          </>
        ) : sectionTab === 'courses' ? (
          <>
            {/* Shot Telemetry Gauges */}
            <View style={styles.section}>
              <View style={styles.sectionRow}>
                <Text style={styles.sectionTitle}>SHOT TELEMETRY</Text>
                <Text style={styles.sectionMeta}>{stats.telemetry.trackedHoles} HOLES</Text>
              </View>

              {stats.telemetry.trackedHoles === 0 ? (
                <View style={styles.sheetBox}>
                  <Text style={styles.hintText}>
                    Imported uFree CSV scorecards only include strokes per hole. Log a round with Shot
                    Tracking enabled to populate Fairway, C1X/C2 Putting, Parked, and Scramble
                    gauges.
                  </Text>
                </View>
              ) : (
                <View style={styles.gaugeStack}>
                  <View style={styles.ringRow}>
                    <TelemetryRingCard
                      title="Fairway"
                      ratio={stats.telemetry.fairway}
                      color={Colors.pine}
                    />
                    <TelemetryRingCard
                      title="C1X Putt"
                      ratio={stats.telemetry.c1x}
                      color={Colors.gold}
                    />
                  </View>
                  <View style={styles.ringRow}>
                    <TelemetryRingCard
                      title="C2 Putt"
                      ratio={stats.telemetry.c2}
                      color={Colors.sky}
                    />
                    <TelemetryRingCard
                      title="C1 in Reg"
                      ratio={stats.telemetry.c1Reg}
                      color={Colors.pine}
                    />
                  </View>
                  <View style={styles.ringRow}>
                    <TelemetryRingCard
                      title="Parked"
                      ratio={stats.telemetry.parked}
                      color={Colors.gold}
                    />
                    <TelemetryRingCard
                      title="Scramble"
                      ratio={stats.telemetry.scramble}
                      color={Colors.accent}
                    />
                  </View>
                  <View style={styles.obBanner}>
                    <Text style={styles.obBannerLabel}>OB PENALTIES / 18H</Text>
                    <Text style={styles.obBannerVal}>
                      {stats.telemetry.obPer18 !== null ? stats.telemetry.obPer18 : '0.0'}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            {/* Disc Performance Ledger */}
            {stats.discPerformance.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>DISC PERFORMANCE</Text>
                <View style={styles.masteryTable}>
                  {stats.discPerformance.slice(0, 8).map((dp, idx) => (
                    <View
                      key={dp.discName}
                      style={[
                        styles.masteryItem,
                        idx === Math.min(7, stats.discPerformance.length - 1) && {
                          borderBottomWidth: 0,
                        },
                      ]}
                    >
                      <View style={styles.masteryTop}>
                        <Text style={styles.masteryName}>{dp.discName}</Text>
                        <Text style={styles.masteryRounds}>{dp.uses} THROWS</Text>
                      </View>
                      <View style={styles.masteryStats}>
                        <Text style={[styles.masteryStatText, { color: Colors.pine }]}>
                          BIRDIE {dp.birdiePct}%
                        </Text>
                        {dp.fairwayPct !== null && (
                          <Text style={styles.masteryStatText}>FW {dp.fairwayPct}%</Text>
                        )}
                        <Text style={styles.masteryStatText}>
                          AVG {formatRelativeScore(dp.avgRelative)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Course Mastery Ledger */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>COURSE MASTERY</Text>
              <View style={styles.masteryTable}>
                {stats.courseMastery.map((cm, idx) => (
                  <View
                    key={cm.courseName}
                    style={[
                      styles.masteryItem,
                      idx === stats.courseMastery.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={styles.masteryTop}>
                      <Text style={styles.masteryName} numberOfLines={1}>
                        {cm.courseName}
                      </Text>
                      <Text style={styles.masteryRounds}>{cm.roundsPlayed}R</Text>
                    </View>
                    <View style={styles.masteryStats}>
                      <Text style={styles.masteryStatText}>
                        PB {formatRelativeScore(cm.bestRelative)}
                      </Text>
                      <Text style={styles.masteryStatText}>
                        AVG {formatRelativeScore(cm.avgRelative)}
                      </Text>
                      <Text style={[styles.masteryStatText, { color: Colors.sky }]}>
                        RTG {cm.avgRating}
                      </Text>
                    </View>
                    {cm.easiestHole && cm.toughestHole && (
                      <View style={styles.holeExtremes}>
                        <Text style={styles.extremeEasy}>
                          EASY H{cm.easiestHole.holeNumber} (
                          {formatRelativeScore(cm.easiestHole.avgRelative)})
                        </Text>
                        <Text style={styles.extremeHard}>
                          HARD H{cm.toughestHole.holeNumber} (
                          {formatRelativeScore(cm.toughestHole.avgRelative)})
                        </Text>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : null}

        {/* Putting Practice Summary */}
        {sectionTab === 'overview' && puttingStats.totalSessions > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>PUTTING LAB SUMMARY</Text>
              <Pressable onPress={() => router.push('/tools/practice')}>
                <Text style={styles.openLink}>PRACTICE -&gt;</Text>
              </Pressable>
            </View>
            <View style={styles.sheetBox}>
              <Text style={styles.practiceHeadline}>
                {puttingStats.totalMakes}/{puttingStats.totalAttempts} ({puttingStats.overallPct}%)
                {puttingStats.bestDistanceFt ? ` · Strong to ${puttingStats.bestDistanceFt} ft` : ''}
              </Text>
              <View style={styles.practiceChips}>
                {puttingStats.byDistance.map((d) => (
                  <View key={d.distanceFt} style={styles.pChip}>
                    <Text style={styles.pChipLbl}>{d.distanceFt}′</Text>
                    <Text style={styles.pChipVal}>{Math.round(d.pct)}%</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  container: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 16,
  },
  masthead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingBottom: 10,
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.ink,
  },
  title: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 30,
    letterSpacing: 0.6,
  },
  subtitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  courseFilterRow: {
    gap: 6,
    paddingRight: 4,
    marginTop: -6,
  },
  filterPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  courseChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterPillActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  filterText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  filterTextActive: {
    color: Colors.surface,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontFamily: Fonts.displayBold,
    color: Colors.ink,
    fontSize: 22,
  },
  emptySub: {
    fontFamily: Fonts.sans,
    color: Colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 0,
    marginTop: 4,
  },
  importBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  kpiStrip: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRightWidth: 3,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  kpiCell: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 2,
  },
  kpiBorder: {
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  kpiLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 9,
    letterSpacing: 0.6,
  },
  kpiVal: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 30,
    lineHeight: 32,
    fontVariant: ['tabular-nums'],
  },
  kpiSub: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
  },
  section: {
    gap: 8,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  sectionMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 10,
  },
  openLink: {
    fontFamily: Fonts.monoBold,
    color: Colors.accent,
    fontSize: 10,
  },
  sheetBox: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    padding: 13,
    gap: 10,
  },
  hintText: {
    fontFamily: Fonts.sans,
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  gaugeStack: {
    gap: 8,
  },
  ringRow: {
    flexDirection: 'row',
    gap: 8,
  },
  obBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  obBannerLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  obBannerVal: {
    fontFamily: Fonts.monoBold,
    color: Colors.danger,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  masteryTable: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  masteryItem: {
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 4,
  },
  masteryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  masteryName: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 14,
    flex: 1,
  },
  masteryRounds: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  masteryStats: {
    flexDirection: 'row',
    gap: 14,
  },
  masteryStatText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  holeExtremes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  extremeEasy: {
    fontFamily: Fonts.mono,
    color: Colors.pine,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  extremeHard: {
    fontFamily: Fonts.mono,
    color: Colors.accent,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  practiceHeadline: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 12,
  },
  practiceChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  pChip: {
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  pChipLbl: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 9,
  },
  pChipVal: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 12,
  },
  sectionTabRow: {
    flexDirection: 'row',
    gap: 6,
  },
  sectionTabBtn: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 6,
  },
  sectionTabBtnActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  sectionTabText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.4,
  },
  sectionTabTextActive: {
    color: Colors.surface,
  },
});
