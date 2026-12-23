import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Minus,
  Plus,
  QrCode,
  Radio,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { QrCodeSvg } from '../../src/components/QrCodeSvg';
import { ScoreBadge } from '../../src/components/ScoreBadge';
import { useAuth } from '../../src/context/AuthContext';
import { useOpenFlight } from '../../src/context/OpenFlightContext';
import {
  applyLiveStrokeDelta,
  encodeLiveRoomQr,
  LiveRoomDoc,
  normalizeRoomCode,
  parseLiveRoomRound,
} from '../../src/engine/liveRoomEngine';
import {
  closeLiveRoom,
  deleteLiveRoom,
  subscribeToLiveRoom,
  toggleLiveRoomOpenScoring,
  updateLiveRoomScore,
} from '../../src/services/liveRoomService';
import { Colors, formatRelativeScore, padHole } from '../../src/theme/colors';
import { Fonts } from '../../src/theme/typography';
import { selectHaptic, successHaptic, tapHaptic } from '../../src/utils/haptics';

export default function LiveRoomScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { importSingleRound } = useOpenFlight();

  const roomCode = normalizeRoomCode(code ?? '');
  const [room, setRoom] = useState<LiveRoomDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedback, setFeedback] = useState('');
  const [selectedHole, setSelectedHole] = useState(1);
  const [qrVisible, setQrVisible] = useState(false);

  useEffect(() => {
    if (!roomCode) {
      setErrorMsg('Invalid live room code.');
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribeToLiveRoom(
      roomCode,
      (nextRoom) => {
        setRoom(nextRoom);
        setLoading(false);
        if (nextRoom) {
          setSelectedHole((h) => (h === 1 ? nextRoom.currentHole : h));
          setErrorMsg('');
        } else {
          setErrorMsg(`No active live scorecard found for code "${roomCode}".`);
        }
      },
      (err) => {
        setErrorMsg(err.message || 'Could not connect to live room.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [roomCode]);

  const round = useMemo(
    () => (room ? parseLiveRoomRound(room.roundJson) : null),
    [room?.roundJson]
  );

  const isHost = Boolean(user && room && user.uid === room.hostUid);
  const canScore = Boolean(
    user && room && room.status === 'live' && (isHost || room.allowAnyoneScore)
  );

  const leaderboard = useMemo(() => {
    if (!round) return [];
    return [...round.players]
      .map((p) => {
        const thru = p.holes.filter((h) => h.strokes > 0).length;
        return { player: p, thru };
      })
      .sort((a, b) => a.player.relativeScore - b.player.relativeScore || b.thru - a.thru);
  }, [round]);

  const holeCount = round?.players[0]?.holes.length ?? 18;
  const safeHole = Math.max(1, Math.min(holeCount, selectedHole));

  const handleCopyCode = async () => {
    await Clipboard.setStringAsync(roomCode);
    successHaptic();
    setFeedback(`Copied code ${roomCode} to clipboard.`);
  };

  const handleScoreDelta = async (playerName: string, delta: number) => {
    if (!room || !round || !canScore) return;
    tapHaptic();
    const nextRound = applyLiveStrokeDelta(round, playerName, safeHole, delta);
    try {
      await updateLiveRoomScore(roomCode, nextRound, safeHole);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Score update failed.');
    }
  };

  const handleSaveToHistory = () => {
    if (!round) return;
    importSingleRound({
      ...round,
      status: room?.status === 'finished' ? 'completed' : 'in_progress',
      completedAt:
        room?.status === 'finished' ? round.completedAt ?? new Date().toISOString() : undefined,
    });
    successHaptic();
    setFeedback('Saved live scorecard to your local uFree history.');
  };

  const handleToggleOpenScoring = async (next: boolean) => {
    if (!isHost || !room) return;
    selectHaptic();
    try {
      await toggleLiveRoomOpenScoring(roomCode, next);
      setFeedback(next ? 'Anyone signed in can now score.' : 'Host-only scoring enabled.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update room permissions.');
    }
  };

  const handleEndLive = async () => {
    if (!isHost || !room || !round) return;
    try {
      await closeLiveRoom(roomCode, {
        ...round,
        status: 'completed',
        completedAt: round.completedAt ?? new Date().toISOString(),
      });
      successHaptic();
      setFeedback('Live scorecard marked FINAL.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not close live room.');
    }
  };

  const handleDeleteRoom = async () => {
    if (!isHost) return;
    try {
      await deleteLiveRoom(roomCode);
      successHaptic();
      router.back();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete room.');
    }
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
        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text style={styles.topTitle}>LIVE ROOM · {roomCode}</Text>
          <Text style={styles.topSub} numberOfLines={1}>
            {room ? room.courseName.toUpperCase() : 'SYNCING'}
          </Text>
        </View>
        <Pressable onPress={() => setQrVisible(true)} style={styles.qrBtn}>
          <QrCode size={16} color={Colors.ink} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {loading && (
          <View style={styles.centerBox}>
            <ActivityIndicator color={Colors.ink} />
            <Text style={styles.mutedText}>Connecting to live scorecard {roomCode}...</Text>
          </View>
        )}

        {errorMsg ? (
          <View style={styles.errBanner}>
            <Text style={styles.errText}>{errorMsg}</Text>
          </View>
        ) : null}

        {feedback ? (
          <View style={styles.okBanner}>
            <Check size={14} color={Colors.pine} />
            <Text style={styles.okText}>{feedback}</Text>
          </View>
        ) : null}

        {room && round && (
          <>
            {/* Broadcast Status Strip */}
            <View style={styles.statusCard}>
              <View style={styles.statusTop}>
                <View style={styles.liveTag}>
                  <Radio
                    size={13}
                    color={room.status === 'live' ? Colors.accent : Colors.pine}
                  />
                  <Text
                    style={[
                      styles.liveTagText,
                      { color: room.status === 'live' ? Colors.accent : Colors.pine },
                    ]}
                  >
                    {room.status === 'live' ? 'BROADCASTING LIVE' : 'FINAL SCORECARD'}
                  </Text>
                </View>
                <Pressable onPress={handleCopyCode} style={styles.copyBtn}>
                  <Copy size={12} color={Colors.ink} />
                  <Text style={styles.copyBtnText}>{roomCode}</Text>
                </Pressable>
              </View>

              <Text style={styles.courseHeadline}>{room.courseName}</Text>
              <Text style={styles.courseMeta}>
                {room.layoutName.toUpperCase()} · {room.gameMode.toUpperCase()} · HOST:{' '}
                {room.hostName.toUpperCase()}
              </Text>
            </View>

            {/* Live Leaderboard */}
            <View style={styles.section}>
              <Text style={styles.sectionIndex}>LIVE LEADERBOARD</Text>
              <View style={styles.table}>
                {leaderboard.map(({ player, thru }, idx) => (
                  <View
                    key={player.playerName}
                    style={[
                      styles.lbRow,
                      idx === leaderboard.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <Text style={styles.lbRank}>{idx + 1}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lbName}>{player.playerName}</Text>
                      <Text style={styles.lbMeta}>
                        THRU {thru}/{holeCount} · {player.totalStrokes} STRK
                      </Text>
                    </View>
                    <ScoreBadge relativeScore={player.relativeScore} size="sm" />
                  </View>
                ))}
              </View>
            </View>

            {/* Hole-by-Hole Scoring (Host or Everyone if enabled) */}
            <View style={styles.section}>
              <View style={styles.holeHeaderRow}>
                <Text style={styles.sectionIndex}>
                  HOLE {padHole(safeHole)} / {holeCount}
                </Text>
                <View style={styles.holeNav}>
                  <Pressable
                    onPress={() => setSelectedHole((h) => Math.max(1, h - 1))}
                    style={styles.navBtn}
                  >
                    <ChevronLeft size={16} color={Colors.ink} />
                  </Pressable>
                  <Pressable
                    onPress={() => setSelectedHole((h) => Math.min(holeCount, h + 1))}
                    style={styles.navBtn}
                  >
                    <ChevronRight size={16} color={Colors.ink} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.table}>
                {round.players.map((p, idx) => {
                  const hole = p.holes.find((h) => h.holeNumber === safeHole);
                  const strokes = hole?.strokes ?? 0;
                  const par = hole?.par ?? 3;
                  return (
                    <View
                      key={p.playerName}
                      style={[
                        styles.scoreRow,
                        idx === round.players.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lbName}>{p.playerName}</Text>
                        <Text style={styles.lbMeta}>PAR {par}</Text>
                      </View>
                      {canScore ? (
                        <View style={styles.stepper}>
                          <Pressable
                            onPress={() => handleScoreDelta(p.playerName, -1)}
                            style={styles.stepBtn}
                          >
                            <Minus size={14} color={Colors.ink} />
                          </Pressable>
                          <Text style={styles.stepVal}>{strokes > 0 ? strokes : '–'}</Text>
                          <Pressable
                            onPress={() => handleScoreDelta(p.playerName, 1)}
                            style={styles.stepBtn}
                          >
                            <Plus size={14} color={Colors.ink} />
                          </Pressable>
                        </View>
                      ) : (
                        <Text style={styles.spectatorScore}>
                          {strokes > 0
                            ? `${strokes} (${formatRelativeScore(strokes - par)})`
                            : '–'}
                        </Text>
                      )}
                    </View>
                  );
                })}
              </View>
              {!canScore && room.status === 'live' && (
                <Text style={styles.mutedText}>
                  {room.allowAnyoneScore
                    ? 'Spectating live. Sign in on Player Profile to help enter scores.'
                    : 'Spectator view. Host controls live scoring.'}
                </Text>
              )}
            </View>

            {/* Save to Device */}
            <Pressable onPress={handleSaveToHistory} style={styles.primaryBtn}>
              <Download size={15} color={Colors.surface} />
              <Text style={styles.primaryBtnText}>SAVE SCORECARD TO MY HISTORY</Text>
            </Pressable>

            {/* Host Controls */}
            {isHost && (
              <View style={styles.section}>
                <Text style={styles.sectionIndex}>HOST CONTROLS</Text>
                <View style={styles.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.switchTitle}>Everyone Can Score</Text>
                    <Text style={styles.switchSub}>
                      Signed-in cardmates with code {roomCode} can tap live scores.
                    </Text>
                  </View>
                  <Switch
                    value={room.allowAnyoneScore}
                    onValueChange={handleToggleOpenScoring}
                    trackColor={{ false: Colors.border, true: Colors.pineDim }}
                    thumbColor={room.allowAnyoneScore ? Colors.pine : Colors.textMuted}
                  />
                </View>

                <View style={styles.hostBtnRow}>
                  {room.status === 'live' && (
                    <Pressable onPress={handleEndLive} style={styles.secondaryBtn}>
                      <Text style={styles.secondaryBtnText}>END LIVE (FINAL)</Text>
                    </Pressable>
                  )}
                  <Pressable onPress={handleDeleteRoom} style={styles.deleteBtn}>
                    <Trash2 size={13} color={Colors.danger} />
                    <Text style={styles.deleteBtnText}>DELETE ROOM</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* QR Share Modal */}
      <Modal visible={qrVisible} transparent animationType="fade" onRequestClose={() => setQrVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>LIVE CODE · {roomCode}</Text>
              <Pressable onPress={() => setQrVisible(false)}>
                <X size={20} color={Colors.ink} />
              </Pressable>
            </View>
            <View style={{ alignItems: 'center', paddingVertical: 8 }}>
              <QrCodeSvg value={encodeLiveRoomQr(roomCode)} size={200} />
            </View>
            <Text style={styles.modalHint}>
              Cardmates can enter {roomCode} under Play -&gt; LIVE to follow or co-score in real time.
            </Text>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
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
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontFamily: Fonts.displayBlack, fontSize: 20, color: Colors.ink, letterSpacing: 0.8 },
  topSub: { fontFamily: Fonts.monoBold, fontSize: 9.5, color: Colors.textSecondary },
  qrBtn: {
    width: 34,
    height: 34,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 34, gap: 14 },
  centerBox: { alignItems: 'center', paddingVertical: 32, gap: 8 },
  mutedText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.textSecondary },
  errBanner: {
    backgroundColor: Colors.doubleDim,
    borderWidth: 1.25,
    borderColor: Colors.danger,
    borderRadius: 0,
    padding: 11,
  },
  errText: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: Colors.danger },
  okBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Colors.pineDim,
    borderWidth: 1.25,
    borderColor: Colors.pine,
    borderRadius: 0,
    padding: 10,
  },
  okText: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: Colors.pine, flex: 1 },
  statusCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    borderRadius: 0,
    padding: 14,
    gap: 5,
  },
  statusTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  liveTagText: { fontFamily: Fonts.monoBold, fontSize: 10, letterSpacing: 0.6 },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  copyBtnText: { fontFamily: Fonts.monoBold, fontSize: 11, color: Colors.ink, letterSpacing: 0.7 },
  courseHeadline: { fontFamily: Fonts.displayBlack, fontSize: 25, color: Colors.ink },
  courseMeta: { fontFamily: Fonts.mono, fontSize: 10, color: Colors.textSecondary },
  section: { gap: 8 },
  sectionIndex: { fontFamily: Fonts.monoBold, fontSize: 10.5, color: Colors.textSecondary, letterSpacing: 0.8 },
  table: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  lbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 10,
  },
  lbRank: { fontFamily: Fonts.displayBlack, fontSize: 20, color: Colors.textMuted, width: 20, textAlign: 'center' },
  lbName: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  lbMeta: { fontFamily: Fonts.mono, fontSize: 10, color: Colors.textSecondary },
  holeHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  holeNav: { flexDirection: 'row', gap: 6 },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    backgroundColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: { fontFamily: Fonts.displayBlack, fontSize: 22, color: Colors.ink, minWidth: 26, textAlign: 'center' },
  spectatorScore: { fontFamily: Fonts.monoBold, fontSize: 13, color: Colors.ink },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    paddingVertical: 13,
    borderRadius: 0,
  },
  primaryBtnText: { fontFamily: Fonts.monoBold, fontSize: 11.5, color: Colors.surface, letterSpacing: 0.6 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    padding: 12,
  },
  switchTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  switchSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.textMuted },
  hostBtnRow: { flexDirection: 'row', gap: 8 },
  secondaryBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    backgroundColor: Colors.surface,
  },
  secondaryBtnText: { fontFamily: Fonts.monoBold, fontSize: 10, color: Colors.ink, letterSpacing: 0.5 },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.danger,
    backgroundColor: Colors.doubleDim,
  },
  deleteBtnText: { fontFamily: Fonts.monoBold, fontSize: 10, color: Colors.danger, letterSpacing: 0.5 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(23,28,23,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: Colors.surface,
    borderWidth: 1.75,
    borderColor: Colors.ink,
    borderRadius: 0,
    padding: 16,
    gap: 10,
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontFamily: Fonts.displayBlack, fontSize: 20, color: Colors.ink },
  modalHint: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.textSecondary, textAlign: 'center', lineHeight: 17 },
});
