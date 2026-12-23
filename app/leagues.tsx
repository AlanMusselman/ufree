import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  Edit3,
  Link2,
  Play,
  Plus,
  QrCode,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { QrHandoffModal } from '../src/components/QrHandoffModal';
import { useOpenFlight } from '../src/context/OpenFlightContext';
import { computeLeagueStandings } from '../src/engine/leagueEngine';
import { Colors, formatRelativeScore, formatShortDate } from '../src/theme/colors';
import { Fonts } from '../src/theme/typography';
import { League, LeagueScoringMode } from '../src/types/models';
import { selectHaptic, successHaptic } from '../src/utils/haptics';

const SCORING_MODES: Array<{ key: LeagueScoringMode; label: string }> = [
  { key: 'tags', label: 'TAGS' },
  { key: 'points', label: 'POINTS' },
  { key: 'handicap', label: 'HANDICAP' },
  { key: 'strokes', label: 'STROKES' },
];

export default function LeaguesScreen() {
  const router = useRouter();
  const {
    state,
    saveLeague,
    deleteLeague,
    assignRoundToLeague,
    startRound,
    importSingleRound,
  } = useOpenFlight();

  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(
    state.leagues[0]?.id ?? ''
  );
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [assignModalVisible, setAssignModalVisible] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingLeague, setEditingLeague] = useState<League | null>(null);

  // League editor fields
  const [clubName, setClubName] = useState('');
  const [homeCourse, setHomeCourse] = useState('');
  const [scoringMode, setScoringMode] = useState<LeagueScoringMode>('tags');
  const [rosterText, setRosterText] = useState('');

  const selectedLeague = useMemo(
    () => state.leagues.find((l) => l.id === selectedLeagueId) ?? state.leagues[0] ?? null,
    [state.leagues, selectedLeagueId]
  );

  const standingsData = useMemo(
    () =>
      selectedLeague
        ? computeLeagueStandings(selectedLeague, state.rounds)
        : { leagueRounds: [], standings: [] },
    [selectedLeague, state.rounds]
  );

  const completedRounds = useMemo(
    () =>
      state.rounds
        .filter((r) => r.status === 'completed')
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()),
    [state.rounds]
  );

  const openEditor = (league: League | null) => {
    setEditingLeague(league);
    if (league) {
      setClubName(league.name);
      setHomeCourse(league.homeCourse ?? '');
      setScoringMode(league.scoringMode);
      setRosterText(league.members.map((m) => m.name).join(', '));
    } else {
      setClubName('');
      setHomeCourse(state.courses[0]?.name ?? '');
      setScoringMode('tags');
      setRosterText(
        [state.settings.primaryPlayerName, ...state.settings.savedPlayers.slice(0, 3)].join(', ')
      );
    }
    setEditModalVisible(true);
  };

  const handleSaveClub = () => {
    if (!clubName.trim()) return;
    const names = rosterText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const id = editingLeague?.id ?? `league-${Date.now()}`;
    const league: League = {
      id,
      name: clubName.trim(),
      homeCourse: homeCourse.trim() || undefined,
      scoringMode,
      members: names.map((name, idx) => ({ name, startingTag: idx + 1 })),
      createdAt: editingLeague?.createdAt ?? new Date().toISOString(),
    };
    saveLeague(league);
    setSelectedLeagueId(id);
    setEditModalVisible(false);
    successHaptic();
  };

  const handleStartLeagueRound = () => {
    if (!selectedLeague) return;
    const course =
      state.courses.find(
        (c) =>
          selectedLeague.homeCourse &&
          c.name.toLowerCase() === selectedLeague.homeCourse.toLowerCase()
      ) ?? state.courses[0];
    const layout = course?.layouts[0];
    if (!course || !layout) return;

    const playerNames =
      selectedLeague.members.length > 0
        ? selectedLeague.members.map((m) => m.name)
        : [state.settings.primaryPlayerName];

    const roundId = startRound({
      courseId: course.id,
      layoutId: layout.id,
      playerNames,
      trackTelemetry: state.settings.defaultTrackTelemetry,
      leagueId: selectedLeague.id,
    });
    if (roundId) {
      successHaptic();
      router.push(`/round/${roundId}`);
    }
  };

  const switchModeQuick = (mode: LeagueScoringMode) => {
    if (!selectedLeague) return;
    selectHaptic();
    saveLeague({ ...selectedLeague, scoringMode: mode });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
          style={styles.iconBtn}
        >
          <ChevronLeft size={22} color={Colors.ink} strokeWidth={2.5} />
        </Pressable>
        <Text style={styles.topTitle}>CLUBS &amp; LEAGUES</Text>
        <Pressable onPress={() => setQrModalVisible(true)} style={styles.qrBtn}>
          <QrCode size={14} color={Colors.ink} />
          <Text style={styles.qrBtnText}>QR</Text>
        </Pressable>
        <Pressable onPress={() => openEditor(null)} style={styles.newBtn}>
          <Plus size={14} color={Colors.surface} strokeWidth={2.8} />
          <Text style={styles.newBtnText}>NEW</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Club Selector Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.clubTabs}>
          {state.leagues.map((l) => {
            const active = selectedLeague?.id === l.id;
            return (
              <Pressable
                key={l.id}
                onPress={() => setSelectedLeagueId(l.id)}
                style={[styles.clubTab, active && styles.clubTabActive]}
              >
                <Text style={[styles.clubTabText, active && { color: Colors.surface }]}>
                  {l.name.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {!selectedLeague ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No Clubs Yet</Text>
            <Text style={styles.emptySub}>
              Create a tag club or weekly league to track automatic Bag Tag swaps,
              points, and handicaps.
            </Text>
            <Pressable onPress={() => openEditor(null)} style={styles.primaryCta}>
              <Text style={styles.primaryCtaText}>CREATE FIRST CLUB</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Club Header Strip */}
            <View style={styles.clubHeaderCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.clubName}>{selectedLeague.name.toUpperCase()}</Text>
                <Text style={styles.clubMeta}>
                  {selectedLeague.homeCourse ? `${selectedLeague.homeCourse.toUpperCase()} · ` : ''}
                  {selectedLeague.members.length} MEMBERS · {standingsData.leagueRounds.length} ROUNDS
                </Text>
              </View>
              <Pressable onPress={() => openEditor(selectedLeague)} style={styles.editIconBtn}>
                <Edit3 size={15} color={Colors.ink} />
              </Pressable>
            </View>

            {/* Scoring Mode Switcher */}
            <View style={styles.modeRow}>
              {SCORING_MODES.map((m) => {
                const active = selectedLeague.scoringMode === m.key;
                return (
                  <Pressable
                    key={m.key}
                    onPress={() => switchModeQuick(m.key)}
                    style={[styles.modeBtn, active && styles.modeBtnActive]}
                  >
                    <Text style={[styles.modeBtnText, active && { color: Colors.surface }]}>
                      {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Printed Leaderboard Sheet */}
            <View style={styles.boardSheet}>
              <View style={styles.boardHdr}>
                <Text style={[styles.hdrText, { width: 42 }]}>
                  {selectedLeague.scoringMode === 'tags' ? 'TAG' : '#'}
                </Text>
                <Text style={[styles.hdrText, { flex: 1 }]}>PLAYER</Text>
                <Text style={[styles.hdrText, { width: 32, textAlign: 'right' }]}>R</Text>
                <Text style={[styles.hdrText, { width: 44, textAlign: 'right' }]}>AVG</Text>
                <Text style={[styles.hdrText, { width: 52, textAlign: 'right' }]}>
                  {selectedLeague.scoringMode === 'points'
                    ? 'PTS'
                    : selectedLeague.scoringMode === 'handicap'
                    ? 'NET'
                    : 'BEST'}
                </Text>
              </View>

              {standingsData.standings.map((row, idx) => {
                const last = idx === standingsData.standings.length - 1;
                const badgeText =
                  selectedLeague.scoringMode === 'tags' && row.currentTag !== null
                    ? `#${row.currentTag}`
                    : `${row.rank}`;
                const rightVal =
                  selectedLeague.scoringMode === 'points'
                    ? `${row.points}`
                    : selectedLeague.scoringMode === 'handicap'
                    ? row.netAvg !== null
                      ? formatRelativeScore(row.netAvg)
                      : '--'
                    : row.bestRelative !== null
                    ? formatRelativeScore(row.bestRelative)
                    : '--';
                return (
                  <View
                    key={row.playerName}
                    style={[styles.boardRow, last && { borderBottomWidth: 0 }]}
                  >
                    <View style={styles.tagCell}>
                      <View
                        style={[
                          styles.tagBadge,
                          row.currentTag === 1 && selectedLeague.scoringMode === 'tags' && styles.tagBadgeTop,
                        ]}
                      >
                        <Text
                          style={[
                            styles.tagBadgeText,
                            row.currentTag === 1 && selectedLeague.scoringMode === 'tags' && { color: Colors.surface },
                          ]}
                        >
                          {badgeText}
                        </Text>
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pName} numberOfLines={1}>
                        {row.playerName}
                      </Text>
                      {row.tagDelta !== null && row.tagDelta !== 0 && (
                        <Text
                          style={[
                            styles.deltaText,
                            { color: row.tagDelta > 0 ? Colors.pine : Colors.accent },
                          ]}
                        >
                          {row.tagDelta > 0 ? `↑${row.tagDelta}` : `↓${Math.abs(row.tagDelta)}`} from #{row.startingTag}
                        </Text>
                      )}
                    </View>
                    <Text style={[styles.numCell, { width: 32 }]}>{row.roundsPlayed}</Text>
                    <Text style={[styles.numCell, { width: 44 }]}>
                      {row.avgRelative !== null ? formatRelativeScore(row.avgRelative) : '--'}
                    </Text>
                    <Text style={[styles.numCellBold, { width: 52 }]}>{rightVal}</Text>
                  </View>
                );
              })}
            </View>

            {/* Quick League Actions */}
            <View style={styles.actionRow}>
              <Pressable onPress={handleStartLeagueRound} style={styles.startBtn}>
                <Play size={14} color={Colors.surface} fill={Colors.surface} />
                <Text style={styles.startBtnText}>PLAY LEAGUE ROUND</Text>
              </Pressable>
              <Pressable
                onPress={() => setAssignModalVisible(true)}
                style={styles.assignBtn}
              >
                <Link2 size={14} color={Colors.ink} />
                <Text style={styles.assignBtnText}>LINK ROUND</Text>
              </Pressable>
            </View>

            {/* Recent League Events */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                LEAGUE ROUNDS ({standingsData.leagueRounds.length})
              </Text>
              {standingsData.leagueRounds.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyNote}>
                    Start a league round or link a past round from History to trigger automatic
                    Bag Tag swaps and standings updates.
                  </Text>
                </View>
              ) : (
                <View style={styles.eventsSheet}>
                  {standingsData.leagueRounds.map((r, idx) => (
                    <Pressable
                      key={r.id}
                      onPress={() => router.push(`/round/summary/${r.id}`)}
                      style={[
                        styles.eventRow,
                        idx === standingsData.leagueRounds.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.eventCourse}>{r.courseName}</Text>
                        <Text style={styles.eventMeta}>
                          {formatShortDate(r.startedAt).toUpperCase()} · {r.players.length}P
                        </Text>
                      </View>
                      <Text style={styles.eventWinner}>
                        {[...r.players]
                          .sort((a, b) => a.relativeScore - b.relativeScore)[0]
                          ?.playerName.toUpperCase()}{' '}
                        {formatRelativeScore(
                          [...r.players].sort((a, b) => a.relativeScore - b.relativeScore)[0]
                            ?.relativeScore ?? 0
                        )}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Link Past Round Modal */}
      <Modal
        visible={assignModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAssignModalVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>LINK PAST ROUNDS</Text>
              <Pressable onPress={() => setAssignModalVisible(false)}>
                <X size={20} color={Colors.ink} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.modalBody}>
              {completedRounds.length === 0 ? (
                <Text style={styles.emptyNote}>No completed rounds available yet.</Text>
              ) : (
                completedRounds.map((r) => {
                  const linked = r.leagueId === selectedLeague?.id;
                  return (
                    <Pressable
                      key={r.id}
                      onPress={() => {
                        selectHaptic();
                        assignRoundToLeague(r.id, linked ? undefined : selectedLeague?.id);
                      }}
                      style={[styles.assignRow, linked && styles.assignRowActive]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.eventCourse}>{r.courseName}</Text>
                        <Text style={styles.eventMeta}>
                          {formatShortDate(r.startedAt).toUpperCase()} ·{' '}
                          {r.players.map((p) => p.playerName).join(', ')}
                        </Text>
                      </View>
                      <Text style={[styles.linkPill, linked && { color: Colors.pine }]}>
                        {linked ? 'LINKED' : 'LINK'}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Create/Edit Club Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingLeague ? 'EDIT CLUB' : 'NEW CLUB'}
              </Text>
              <Pressable onPress={() => setEditModalVisible(false)}>
                <X size={20} color={Colors.ink} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.modalBody}>
              <Text style={styles.fieldLbl}>CLUB / LEAGUE NAME</Text>
              <TextInput
                style={styles.input}
                value={clubName}
                onChangeText={setClubName}
                placeholder="SFGDC Sunday Tags"
                placeholderTextColor={Colors.textMuted}
              />
              <Text style={styles.fieldLbl}>HOME COURSE</Text>
              <TextInput
                style={styles.input}
                value={homeCourse}
                onChangeText={setHomeCourse}
                placeholder="Golden Gate Park DGC"
                placeholderTextColor={Colors.textMuted}
              />
              <Text style={styles.fieldLbl}>SCORING MODE</Text>
              <View style={styles.modeRow}>
                {SCORING_MODES.map((m) => (
                  <Pressable
                    key={m.key}
                    onPress={() => setScoringMode(m.key)}
                    style={[styles.modeBtn, scoringMode === m.key && styles.modeBtnActive]}
                  >
                    <Text style={[styles.modeBtnText, scoringMode === m.key && { color: Colors.surface }]}>
                      {m.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.fieldLbl}>MEMBERS (COMMA-SEPARATED, TAG ORDER #1..#N)</Text>
              <TextInput
                style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                multiline
                value={rosterText}
                onChangeText={setRosterText}
                placeholder="Alex, Jordan, Sam, Maya"
                placeholderTextColor={Colors.textMuted}
              />
              <View style={styles.editorFooter}>
                {editingLeague && (
                  <Pressable
                    onPress={() => {
                      deleteLeague(editingLeague.id);
                      setEditModalVisible(false);
                    }}
                    style={styles.deleteBtn}
                  >
                    <Trash2 size={16} color={Colors.danger} />
                  </Pressable>
                )}
                <Pressable onPress={handleSaveClub} style={[styles.startBtn, { flex: 1 }]}>
                  <Text style={styles.startBtnText}>SAVE CLUB</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* QR Scan / Paste Import Modal */}
      <QrHandoffModal
        visible={qrModalVisible}
        mode="scan"
        leagues={state.leagues}
        existingRounds={state.rounds}
        onClose={() => setQrModalVisible(false)}
        onImportRound={(round, lId) => {
          importSingleRound(round, lId ?? selectedLeague?.id);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: Colors.tabBar,
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.ink,
    gap: 7,
  },
  iconBtn: {
    padding: 4,
  },
  topTitle: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 19,
    letterSpacing: 0.6,
    flex: 1,
  },
  qrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  qrBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.accent,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  newBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 10,
  },
  container: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 13,
  },
  clubTabs: {
    gap: 6,
  },
  clubTab: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
  },
  clubTabActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  clubTabText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  clubHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderLeftWidth: 4,
    borderLeftColor: Colors.pine,
    borderRadius: 0,
    padding: 13,
    gap: 10,
  },
  clubName: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 22,
    letterSpacing: 0.3,
  },
  clubMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
    marginTop: 2,
  },
  editIconBtn: {
    padding: 6,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 5,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
  },
  modeBtnActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  modeBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 9.5,
    letterSpacing: 0.4,
  },
  boardSheet: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  boardHdr: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.ink,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  hdrText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 9.5,
    letterSpacing: 0.5,
  },
  boardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tagCell: {
    width: 42,
  },
  tagBadge: {
    alignSelf: 'flex-start',
    minWidth: 28,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    backgroundColor: Colors.bg,
    alignItems: 'center',
  },
  tagBadgeTop: {
    backgroundColor: Colors.gold,
    borderColor: Colors.ink,
  },
  tagBadgeText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.ink,
  },
  pName: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 14,
  },
  deltaText: {
    fontFamily: Fonts.mono,
    fontSize: 9,
  },
  numCell: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 12,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  numCellBold: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 13,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  startBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    paddingVertical: 12,
    borderRadius: 0,
  },
  startBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  assignBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    paddingVertical: 12,
    borderRadius: 0,
  },
  assignBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  emptyBox: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    padding: 14,
  },
  emptyNote: {
    fontFamily: Fonts.sans,
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  eventsSheet: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  eventCourse: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 13,
  },
  eventMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 9.5,
  },
  eventWinner: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 11,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    padding: 22,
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
  },
  primaryCta: {
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 0,
  },
  primaryCtaText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(23,28,23,0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderTopWidth: 2,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: Colors.ink,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: Colors.bg,
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.ink,
  },
  modalTitle: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 22,
  },
  modalBody: {
    padding: 16,
    gap: 10,
  },
  assignRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    padding: 11,
    backgroundColor: Colors.bg,
  },
  assignRowActive: {
    borderColor: Colors.pine,
    backgroundColor: Colors.pineDim,
  },
  linkPill: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  fieldLbl: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textMuted,
    marginBottom: -4,
  },
  input: {
    fontFamily: Fonts.sansMed,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 14,
  },
  editorFooter: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  deleteBtn: {
    width: 46,
    borderRadius: 0,
    backgroundColor: Colors.doubleDim,
    borderWidth: 1.5,
    borderColor: Colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
