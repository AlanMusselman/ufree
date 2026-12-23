import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ChevronLeft,
  Copy,
  Download,
  Edit3,
  Play,
  QrCode,
  Trash2,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { QrHandoffModal } from '../../../src/components/QrHandoffModal';
import { ScoreBadge } from '../../../src/components/ScoreBadge';
import { ScorecardGrid } from '../../../src/components/ScorecardGrid';
import { TelemetryRingCard } from '../../../src/components/SvgCharts';
import { useOpenFlight } from '../../../src/context/OpenFlightContext';
import {
  computeMatchPlayResult,
  computeSkinsResult,
  formatRoundShareRecap,
} from '../../../src/engine/gameModes';
import {
  computeRoundTelemetrySummary,
  findMatchingPlayer,
} from '../../../src/engine/statsEngine';
import { exportRoundsToUFreeCsv } from '../../../src/engine/ufreeCsv';
import { Colors, formatShortDate } from '../../../src/theme/colors';
import { Fonts } from '../../../src/theme/typography';
import { exportTextFile } from '../../../src/utils/fileIO';
import { successHaptic } from '../../../src/utils/haptics';

export default function RoundSummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { state, startRound, reopenRound, deleteRound } = useOpenFlight();
  const [statusMsg, setStatusMsg] = useState('');
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const round = useMemo(
    () => state.rounds.find((r) => r.id === id),
    [state.rounds, id]
  );

  if (!round) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>Round not found</Text>
          <Pressable onPress={() => router.replace('/(tabs)/history')} style={styles.btnPrimary}>
            <Text style={styles.btnPrimaryText}>BACK TO HISTORY</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const primaryPlayer =
    findMatchingPlayer(round, state.settings.primaryPlayerName) ?? round.players[0];
  const telemetry = computeRoundTelemetrySummary(primaryPlayer);
  const skinsSummary =
    round.gameMode === 'skins' && round.players.length >= 2
      ? computeSkinsResult(round)
      : null;
  const matchSummary =
    round.gameMode === 'match' && round.players.length >= 2
      ? computeMatchPlayResult(round)
      : null;

  const handleCopyRecap = async () => {
    try {
      const recap = formatRoundShareRecap(round);
      await Clipboard.setStringAsync(recap);
      successHaptic();
      setStatusMsg('Copied text recap to clipboard.');
    } catch {
      setStatusMsg('Clipboard copy unavailable.');
    }
  };

  const handleExportCsv = async () => {
    const csv = exportRoundsToUFreeCsv([round]);
    const safeCourse = round.courseName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const filename = `ufree-${safeCourse}-${round.startedAt.slice(0, 10)}.csv`;
    const res = await exportTextFile(filename, csv, 'text/csv');
    setStatusMsg(res.message);
  };

  const handleResumeEdit = () => {
    reopenRound(round.id);
    router.replace(`/round/${round.id}`);
  };

  const handlePlayAgain = () => {
    const nextId = startRound({
      courseId: round.courseId,
      layoutId: round.layoutId,
      playerNames: round.players.map((p) => p.playerName),
      trackTelemetry: round.trackTelemetry,
      gameMode: round.gameMode,
      skinValue: round.skinValue,
      leagueId: round.leagueId,
    });
    if (nextId) {
      successHaptic();
      router.replace(`/round/${nextId}`);
    }
  };

  const handleDelete = () => {
    const execute = () => {
      deleteRound(round.id);
      router.replace('/(tabs)/history');
    };
    if (Platform.OS === 'web') {
      if (!confirmDelete) {
        setConfirmDelete(true);
        return;
      }
      execute();
      return;
    }
    Alert.alert(
      'Delete Round',
      `Remove your round at ${round.courseName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: execute },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <ChevronLeft size={22} color={Colors.ink} strokeWidth={2.5} />
        </Pressable>
        <Text style={styles.topTitle}>SCORECARD</Text>
        <View style={styles.iconBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Printed Tournament Header */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroLeft}>
              <Text style={styles.courseName}>{round.courseName.toUpperCase()}</Text>
              <Text style={styles.courseMeta}>
                {round.layoutName.toUpperCase()} · {formatShortDate(round.startedAt).toUpperCase()}
                {round.gameMode && round.gameMode !== 'stroke'
                  ? ` · ${round.gameMode.toUpperCase()}`
                  : ''}
                {round.leagueName ? ` · ${round.leagueName.toUpperCase()}` : ''}
              </Text>
            </View>
            <ScoreBadge relativeScore={primaryPlayer.relativeScore} size="lg" />
          </View>

          <View style={styles.metaStrip}>
            <View style={[styles.metaCell, styles.metaCellBorder]}>
              <Text style={styles.metaVal}>{primaryPlayer.totalStrokes}</Text>
              <Text style={styles.metaLbl}>STROKES</Text>
            </View>
            <View style={[styles.metaCell, styles.metaCellBorder]}>
              <Text style={[styles.metaVal, { color: Colors.sky }]}>
                {primaryPlayer.roundRating ?? '--'}
              </Text>
              <Text style={styles.metaLbl}>EST RTG</Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={styles.metaValSmall}>
                {round.source === 'ufree-csv' ? 'UFREE CSV' : 'LOCAL'}
              </Text>
              <Text style={styles.metaLbl}>
                {round.weather ? round.weather.toUpperCase() : 'SOURCE'}
              </Text>
            </View>
          </View>

          {round.notes ? <Text style={styles.notes}>"{round.notes}"</Text> : null}
        </View>

        {/* Skins Leaderboard */}
        {skinsSummary && (
          <View style={styles.gameResultCard}>
            <Text style={styles.gameResultTitle}>
              SKINS STANDINGS (${skinsSummary.skinValue} / SKIN)
            </Text>
            {skinsSummary.playerTotals.map((t) => (
              <View key={t.playerName} style={styles.skinStandingRow}>
                <Text style={styles.skinStandingName}>{t.playerName}</Text>
                <Text style={styles.skinStandingVal}>
                  {t.skinsWon} skin{t.skinsWon === 1 ? '' : 's'} · ${t.payout}
                </Text>
              </View>
            ))}
            {skinsSummary.carryoverRemaining > 0 && (
              <Text style={styles.carryoverNote}>
                {skinsSummary.carryoverRemaining} push skin(s) left unclaimed on final hole.
              </Text>
            )}
          </View>
        )}

        {/* Match Play Result */}
        {matchSummary && (
          <View style={styles.matchBanner}>
            <Text style={styles.matchTitle}>MATCH PLAY RESULT</Text>
            <Text style={styles.matchStatus}>{matchSummary.statusText}</Text>
            <Text style={styles.matchBreakdown}>
              {matchSummary.playerA}: {matchSummary.holesWonA}W · {matchSummary.playerB}:{' '}
              {matchSummary.holesWonB}W · {matchSummary.halved} HALVED
            </Text>
          </View>
        )}

        {/* Scorecard Grid */}
        <ScorecardGrid round={round} />

        {/* Telemetry Gauges */}
        {telemetry.trackedHoles > 0 && (
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>
              SHOT TELEMETRY · {telemetry.trackedHoles} HOLE
              {telemetry.trackedHoles === 1 ? '' : 'S'}
            </Text>
            <View style={styles.ringGrid}>
              <TelemetryRingCard title="Fairway" ratio={telemetry.fairway} color={Colors.pine} />
              <TelemetryRingCard title="C1X Putt" ratio={telemetry.c1x} color={Colors.gold} />
            </View>
            <View style={styles.ringGrid}>
              <TelemetryRingCard title="C1 in Reg" ratio={telemetry.c1Reg} color={Colors.sky} />
              <TelemetryRingCard title="Scramble" ratio={telemetry.scramble} color={Colors.accent} />
            </View>
            <Text style={styles.obFooter}>
              OB PENALTIES: {telemetry.obStrokesTotal}
              {telemetry.obPer18 !== null ? ` (${telemetry.obPer18} / 18H)` : ''}
            </Text>
          </View>
        )}

        {/* 1-Tap Rematch */}
        <Pressable onPress={handlePlayAgain} style={styles.playAgainBtn}>
          <Play size={16} color={Colors.surface} fill={Colors.surface} />
          <Text style={styles.playAgainText}>PLAY AGAIN</Text>
        </Pressable>

        {/* Actions */}
        <View style={styles.actions}>
          <Pressable onPress={() => setQrModalVisible(true)} style={[styles.actionBtn, styles.copyBtn]}>
            <QrCode size={14} color={Colors.surface} />
            <Text style={[styles.actionBtnText, { color: Colors.surface }]}>QR</Text>
          </Pressable>
          <Pressable onPress={handleCopyRecap} style={styles.actionBtn}>
            <Copy size={14} color={Colors.ink} />
            <Text style={styles.actionBtnText}>RECAP</Text>
          </Pressable>
          <Pressable onPress={handleExportCsv} style={styles.actionBtn}>
            <Download size={14} color={Colors.ink} />
            <Text style={styles.actionBtnText}>CSV</Text>
          </Pressable>
          <Pressable onPress={handleResumeEdit} style={styles.actionBtn}>
            <Edit3 size={14} color={Colors.ink} />
            <Text style={styles.actionBtnText}>EDIT</Text>
          </Pressable>
          <Pressable
            onPress={handleDelete}
            style={[
              styles.actionBtn,
              styles.deleteBtn,
              confirmDelete && styles.deleteBtnArmed,
            ]}
          >
            <Trash2 size={14} color={confirmDelete ? Colors.surface : Colors.danger} />
            {confirmDelete && (
              <Text style={[styles.actionBtnText, { color: Colors.surface }]}>
                CONFIRM?
              </Text>
            )}
          </Pressable>
        </View>

        {statusMsg ? <Text style={styles.statusMsg}>{statusMsg}</Text> : null}
      </ScrollView>

      <QrHandoffModal
        visible={qrModalVisible}
        mode="share"
        round={round}
        leagues={state.leagues}
        existingRounds={state.rounds}
        onClose={() => setQrModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  emptyTitle: {
    fontFamily: Fonts.displayBold,
    color: Colors.ink,
    fontSize: 22,
  },
  btnPrimary: {
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 0,
  },
  btnPrimaryText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: Colors.tabBar,
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.ink,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 20,
    letterSpacing: 1,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  heroCard: {
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    padding: 16,
    gap: 12,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  heroLeft: {
    flex: 1,
  },
  courseName: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 26,
    lineHeight: 28,
    letterSpacing: 0.3,
  },
  courseMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
    marginTop: 3,
    letterSpacing: 0.4,
  },
  metaStrip: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 8,
  },
  metaCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metaCellBorder: {
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  metaVal: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 24,
    lineHeight: 26,
    fontVariant: ['tabular-nums'],
  },
  metaValSmall: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 13,
    lineHeight: 26,
  },
  metaLbl: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 9,
    letterSpacing: 0.6,
  },
  notes: {
    fontFamily: Fonts.sans,
    color: Colors.textSecondary,
    fontSize: 13,
    fontStyle: 'italic',
    lineHeight: 19,
  },
  gameResultCard: {
    backgroundColor: Colors.goldDim,
    borderWidth: 1.5,
    borderColor: Colors.gold,
    borderRadius: 0,
    padding: 13,
    gap: 6,
  },
  gameResultTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.gold,
    fontSize: 10,
    letterSpacing: 0.7,
  },
  skinStandingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  skinStandingName: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 14,
  },
  skinStandingVal: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 12,
  },
  carryoverNote: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
    marginTop: 2,
  },
  matchBanner: {
    backgroundColor: Colors.pine,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    padding: 14,
    alignItems: 'center',
    gap: 2,
  },
  matchTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.pineDim,
    fontSize: 9,
    letterSpacing: 0.9,
  },
  matchStatus: {
    fontFamily: Fonts.displayBlack,
    color: Colors.surface,
    fontSize: 26,
    letterSpacing: 0.5,
  },
  matchBreakdown: {
    fontFamily: Fonts.mono,
    color: Colors.pineDim,
    fontSize: 10,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  ringGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  obFooter: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 11,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    gap: 7,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    paddingVertical: 11,
    borderRadius: 0,
  },
  copyBtn: {
    flex: 1.25,
    backgroundColor: Colors.ink,
  },
  deleteBtn: {
    backgroundColor: Colors.doubleDim,
    borderColor: Colors.danger,
  },
  deleteBtnArmed: {
    flex: 1.5,
    backgroundColor: Colors.danger,
    borderColor: Colors.ink,
  },
  playAgainBtn: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.pine,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    borderRadius: 0,
  },
  playAgainText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 13,
    letterSpacing: 0.8,
  },
  actionBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  statusMsg: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 11,
    textAlign: 'center',
  },
});
