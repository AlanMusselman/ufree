import { useRouter } from 'expo-router';
import { ArrowDownToLine, Flag, QrCode, Search } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { QrHandoffModal } from '../../src/components/QrHandoffModal';
import { ScoreBadge } from '../../src/components/ScoreBadge';
import { useOpenFlight } from '../../src/context/OpenFlightContext';
import {
  computeRoundTelemetrySummary,
  findMatchingPlayer,
} from '../../src/engine/statsEngine';
import { Colors, formatShortDate } from '../../src/theme/colors';
import { Fonts } from '../../src/theme/typography';

export default function HistoryScreen() {
  const router = useRouter();
  const { state, importSingleRound } = useOpenFlight();
  const [query, setQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [qrModalVisible, setQrModalVisible] = useState(false);

  const completedRounds = useMemo(
    () =>
      state.rounds
        .filter((r) => r.status === 'completed')
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()),
    [state.rounds]
  );

  const uniqueCourses = useMemo(() => {
    const names = Array.from(new Set(completedRounds.map((r) => r.courseName)));
    return names.sort();
  }, [completedRounds]);

  const filteredRounds = useMemo(() => {
    const q = query.trim().toLowerCase();
    return completedRounds.filter((r) => {
      if (courseFilter !== 'all' && r.courseName !== courseFilter) return false;
      if (!q) return true;
      const inCourse = r.courseName.toLowerCase().includes(q);
      const inLayout = r.layoutName.toLowerCase().includes(q);
      const inNotes = (r.notes ?? '').toLowerCase().includes(q);
      const inPlayers = r.players.some((p) => p.playerName.toLowerCase().includes(q));
      return inCourse || inLayout || inNotes || inPlayers;
    });
  }, [completedRounds, courseFilter, query]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.masthead}>
        <View>
          <Text style={styles.title}>HISTORY</Text>
          <Text style={styles.subtitle}>{completedRounds.length} LOGGED</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable
            onPress={() => setQrModalVisible(true)}
            style={styles.importBtnTop}
          >
            <QrCode size={13} color={Colors.ink} />
            <Text style={styles.importBtnTopText}>QR</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/transfer')}
            style={styles.importBtnTop}
          >
            <ArrowDownToLine size={13} color={Colors.ink} />
            <Text style={styles.importBtnTopText}>IMPORT</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.searchWrap}>
        <Search size={15} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search courses, layouts, players..."
          placeholderTextColor={Colors.textMuted}
          value={query}
          onChangeText={setQuery}
        />
      </View>

      {uniqueCourses.length > 0 && (
        <View style={styles.filterBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterPills}
          >
            <Pressable
              onPress={() => setCourseFilter('all')}
              style={[styles.chip, courseFilter === 'all' && styles.chipActive]}
            >
              <Text style={[styles.chipText, courseFilter === 'all' && styles.chipTextActive]}>
                ALL
              </Text>
            </Pressable>
            {uniqueCourses.map((name) => {
              const active = courseFilter === name;
              return (
                <Pressable
                  key={name}
                  onPress={() => setCourseFilter(name)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {name.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      <FlatList
        data={filteredRounds}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => {
          const primary =
            findMatchingPlayer(item, state.settings.primaryPlayerName) ?? item.players[0];
          if (!primary) return null;
          const t = computeRoundTelemetrySummary(primary);
          const isFirst = index === 0;
          const isLast = index === filteredRounds.length - 1;
          return (
            <Pressable
              onPress={() => router.push(`/round/summary/${item.id}`)}
              style={[
                styles.rowCard,
                isFirst && styles.rowFirst,
                isLast && styles.rowLast,
              ]}
            >
              <View style={styles.rowMain}>
                <Text style={styles.courseName} numberOfLines={1}>
                  {item.courseName}
                </Text>
                <Text style={styles.meta}>
                  {formatShortDate(item.startedAt).toUpperCase()} · {item.layoutName.toUpperCase()} ·{' '}
                  {item.players.length > 1 ? `${item.players.length}P` : 'SOLO'}
                </Text>
                <View style={styles.miniRow}>
                  <Text style={styles.miniTag}>{primary.totalStrokes} STR</Text>
                  {primary.roundRating !== undefined && (
                    <Text style={[styles.miniTag, { color: Colors.sky }]}>
                      RTG {primary.roundRating}
                    </Text>
                  )}
                  {t.trackedHoles > 0 && t.c1x.pct !== null && (
                    <Text style={[styles.miniTag, { color: Colors.gold }]}>
                      C1X {Math.round(t.c1x.pct)}%
                    </Text>
                  )}
                  {item.source === 'ufree-csv' && (
                    <Text style={styles.sourceTag}>UFREE CSV</Text>
                  )}
                  {item.gameMode && item.gameMode !== 'stroke' && (
                    <Text style={[styles.sourceTag, { color: Colors.gold, borderColor: Colors.gold }]}>
                      {item.gameMode.toUpperCase()}
                    </Text>
                  )}
                  {item.leagueName && (
                    <Text style={[styles.sourceTag, { color: Colors.pine, borderColor: Colors.pine }]}>
                      {item.leagueName.toUpperCase()}
                    </Text>
                  )}
                </View>
              </View>
              <ScoreBadge relativeScore={primary.relativeScore} size="md" />
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No rounds recorded</Text>
            <Text style={styles.emptySub}>
              Play a round offline or import a scorecard CSV file into uFree to build your ledger.
            </Text>
            <View style={styles.emptyActions}>
              <Pressable
                onPress={() => router.push('/(tabs)')}
                style={styles.emptyPrimary}
              >
                <Flag size={14} color={Colors.surface} />
                <Text style={styles.emptyPrimaryText}>TEE OFF</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/transfer')}
                style={styles.emptySecondary}
              >
                <ArrowDownToLine size={14} color={Colors.ink} />
                <Text style={styles.emptySecondaryText}>IMPORT CSV</Text>
              </Pressable>
            </View>
          </View>
        }
      />
      <QrHandoffModal
        visible={qrModalVisible}
        mode="scan"
        leagues={state.leagues}
        existingRounds={state.rounds}
        onClose={() => setQrModalVisible(false)}
        onImportRound={importSingleRound}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  masthead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginHorizontal: 18,
    paddingTop: 10,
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
    letterSpacing: 0.7,
  },
  importBtnTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  importBtnTopText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.border,
    marginHorizontal: 18,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sansMed,
    color: Colors.ink,
    fontSize: 14,
    padding: 0,
  },
  filterBar: {
    marginTop: 10,
  },
  filterPills: {
    paddingHorizontal: 18,
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  chipText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  chipTextActive: {
    color: Colors.surface,
  },
  list: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderBottomWidth: 1,
    borderColor: Colors.border,
    borderLeftColor: Colors.ink,
    borderRightColor: Colors.ink,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  rowFirst: {
    borderTopWidth: 1.5,
    borderTopColor: Colors.ink,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  },
  rowLast: {
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.ink,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  rowMain: {
    flex: 1,
    gap: 3,
  },
  courseName: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 15,
  },
  meta: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.3,
  },
  miniRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
    alignItems: 'center',
  },
  miniTag: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  sourceTag: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 9,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 0,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    padding: 22,
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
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
  emptyActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  emptyPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 0,
  },
  emptyPrimaryText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  emptySecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 0,
  },
  emptySecondaryText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11,
    letterSpacing: 0.6,
  },
});
