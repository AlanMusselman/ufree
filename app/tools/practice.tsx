import { useRouter } from 'expo-router';
import { ChevronLeft, RotateCcw, Save, Trash2, Undo2 } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOpenFlight } from '../../src/context/OpenFlightContext';
import {
  createJylyGame,
  createLadderGame,
  getJylySummary,
  getLadderSummary,
  JYLY_TOTAL_ROUNDS,
  LADDER_STATIONS_FT,
  recordJylyRound,
  recordLadderRack,
  undoJylyRound,
  undoLadderRack,
} from '../../src/engine/puttGameEngine';
import { computePuttingPracticeStats } from '../../src/engine/statsEngine';
import { Colors, formatShortDate } from '../../src/theme/colors';
import { Fonts } from '../../src/theme/typography';
import { selectHaptic, successHaptic, tapHaptic } from '../../src/utils/haptics';

const DISTANCES_FT = [15, 20, 25, 30, 33, 45];

export default function PuttingPracticeScreen() {
  const router = useRouter();
  const { state, addPuttingSession, deletePuttingSession } = useOpenFlight();
  const [mode, setMode] = useState<'free' | 'jyly' | 'ladder'>('free');
  const [distanceFt, setDistanceFt] = useState(25);
  const [makes, setMakes] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [savedBanner, setSavedBanner] = useState('');
  const [jyly, setJyly] = useState(createJylyGame);
  const [ladder, setLadder] = useState(createLadderGame);

  const jylySummary = useMemo(() => getJylySummary(jyly), [jyly]);
  const ladderSummary = useMemo(() => getLadderSummary(ladder), [ladder]);

  const summary = useMemo(
    () => computePuttingPracticeStats(state.practiceSessions),
    [state.practiceSessions]
  );

  const livePct = attempts > 0 ? Math.round((makes / attempts) * 100) : null;

  const logRack = (rackMakes: number) => {
    tapHaptic();
    setMakes((m) => m + rackMakes);
    setAttempts((a) => a + 5);
    setSavedBanner('');
  };

  const handleSave = () => {
    if (attempts === 0) return;
    addPuttingSession({
      id: `putt-${Date.now()}`,
      date: new Date().toISOString(),
      distanceFt,
      makes,
      attempts,
    });
    successHaptic();
    setSavedBanner(`Saved ${makes}/${attempts} (${Math.round((makes / attempts) * 100)}%) at ${distanceFt} ft.`);
    setMakes(0);
    setAttempts(0);
  };

  const handleSaveJyly = () => {
    if (jylySummary.attemptsTotal === 0) return;
    const now = Date.now();
    jylySummary.byDistanceFt.forEach((b, idx) => {
      addPuttingSession({
        id: `jyly-${now}-${idx}`,
        date: new Date().toISOString(),
        distanceFt: b.distanceFt,
        makes: b.makes,
        attempts: b.attempts,
        notes: `JYLY ${jylySummary.totalPoints}/1000`,
      });
    });
    successHaptic();
    setSavedBanner(
      `Saved JYLY game: ${jylySummary.totalPoints}/1000 pts (${jylySummary.tierLabel}).`
    );
    setJyly(createJylyGame());
  };

  const handleSaveLadder = () => {
    if (ladderSummary.attemptsTotal === 0) return;
    const now = Date.now();
    ladderSummary.byDistanceFt.forEach((b, idx) => {
      addPuttingSession({
        id: `ladder-${now}-${idx}`,
        date: new Date().toISOString(),
        distanceFt: b.distanceFt,
        makes: b.makes,
        attempts: b.attempts,
        notes: ladderSummary.cleared ? 'Circle Ladder CLEARED' : 'Circle Ladder',
      });
    });
    successHaptic();
    setSavedBanner(
      `Saved Circle Ladder (${ladderSummary.makesTotal}/${ladderSummary.attemptsTotal}, ${ladderSummary.makePct ?? 0}%).`
    );
    setLadder(createLadderGame());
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
        <Text style={styles.topTitle}>PUTTING LAB</Text>
        <View style={styles.iconBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Mode Switcher */}
        <View style={styles.modeSwitchRow}>
          {(
            [
              { key: 'free', label: 'FREE RACK' },
              { key: 'jyly', label: 'JYLY (1000)' },
              { key: 'ladder', label: 'LADDER' },
            ] as const
          ).map((tab) => {
            const active = mode === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => {
                  selectHaptic();
                  setMode(tab.key);
                  setSavedBanner('');
                }}
                style={[styles.modeTab, active && styles.modeTabActive]}
              >
                <Text style={[styles.modeTabText, active && styles.modeTabTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {savedBanner ? <Text style={styles.savedMsg}>{savedBanner}</Text> : null}

        {mode === 'jyly' && (
          <>
            <View style={styles.readoutCard}>
              <Text style={styles.readoutEyebrow}>
                {jyly.completed
                  ? `FINAL · ${jylySummary.tierLabel}`
                  : `ROUND ${jylySummary.roundsPlayed + 1} / ${JYLY_TOTAL_ROUNDS} · SHOOT FROM ${jylySummary.currentDistanceM}M (${jylySummary.currentDistanceFt} FT)`}
              </Text>
              <Text style={styles.readoutBig}>{jylySummary.totalPoints} / 1000</Text>
              <Text style={styles.readoutPct}>
                {jylySummary.roundsPlayed > 0
                  ? `PACE ${jylySummary.projectedPoints} · ${jylySummary.makePct}% (${jylySummary.makesTotal}/${jylySummary.attemptsTotal}) · ${jylySummary.tierLabel}`
                  : 'MAKE 0→5M, 1→6M, 2→7M, 3→8M, 4→9M, 5→10M'}
              </Text>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                {jyly.completed
                  ? 'GAME COMPLETE — SAVE YOUR SCORE'
                  : `HOW MANY MADE AT ${jylySummary.currentDistanceM}M (${jylySummary.currentDistanceFt}′)?`}
              </Text>
              <View style={styles.rackRow}>
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <Pressable
                    key={n}
                    disabled={jyly.completed}
                    onPress={() => {
                      tapHaptic();
                      setJyly((s) => recordJylyRound(s, n));
                    }}
                    style={[
                      styles.rackBtn,
                      n >= 4 && styles.rackBtnGood,
                      jyly.completed && { opacity: 0.45 },
                    ]}
                  >
                    <Text style={[styles.rackVal, n >= 4 && { color: Colors.pine }]}>{n}</Text>
                    <Text style={styles.rackSub}>→{5 + n}m</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.actionRow}>
              <Pressable
                onPress={() => setJyly((s) => undoJylyRound(s))}
                disabled={jyly.rounds.length === 0}
                style={[styles.resetBtn, jyly.rounds.length === 0 && { opacity: 0.4 }]}
              >
                <Undo2 size={14} color={Colors.ink} />
                <Text style={styles.resetText}>UNDO</Text>
              </Pressable>
              <Pressable onPress={() => setJyly(createJylyGame())} style={styles.resetBtn}>
                <RotateCcw size={14} color={Colors.ink} />
                <Text style={styles.resetText}>NEW</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveJyly}
                disabled={jylySummary.attemptsTotal === 0}
                style={[styles.saveBtn, jylySummary.attemptsTotal === 0 && { opacity: 0.4 }]}
              >
                <Save size={15} color={Colors.surface} />
                <Text style={styles.saveText}>SAVE TO LAB</Text>
              </Pressable>
            </View>
          </>
        )}

        {mode === 'ladder' && (
          <>
            <View style={styles.rungRow}>
              {LADDER_STATIONS_FT.map((ft, idx) => {
                const active = !ladder.cleared && idx === ladder.stationIndex;
                const passed = ladder.cleared || idx < ladder.stationIndex;
                return (
                  <View
                    key={ft}
                    style={[
                      styles.rungBox,
                      passed && styles.rungPassed,
                      active && styles.rungActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.rungText,
                        (passed || active) && { color: Colors.surface },
                      ]}
                    >
                      {ft}′
                    </Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.readoutCard}>
              <Text style={styles.readoutEyebrow}>
                {ladder.cleared ? 'LADDER CLEARED!' : 'CURRENT STATION'}
              </Text>
              <Text style={styles.readoutBig}>{ladderSummary.currentDistanceFt} FT</Text>
              <Text style={styles.readoutPct}>
                {ladderSummary.racksPlayed > 0
                  ? `${ladderSummary.makesTotal}/${ladderSummary.attemptsTotal} (${ladderSummary.makePct}%) · 4+ UP · 0–1 DOWN`
                  : 'MAKE 4+/5 TO CLIMB · 0–1/5 DROPS BACK ONE RUNG'}
              </Text>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>LOG 5-PUTT RACK AT {ladderSummary.currentDistanceFt} FT</Text>
              <View style={styles.rackRow}>
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <Pressable
                    key={n}
                    disabled={ladder.cleared}
                    onPress={() => {
                      tapHaptic();
                      setLadder((s) => recordLadderRack(s, n));
                    }}
                    style={[
                      styles.rackBtn,
                      n >= 4 && styles.rackBtnGood,
                      ladder.cleared && { opacity: 0.45 },
                    ]}
                  >
                    <Text style={[styles.rackVal, n >= 4 && { color: Colors.pine }]}>{n}</Text>
                    <Text style={styles.rackSub}>
                      {n >= 4 ? 'UP' : n <= 1 ? 'DN' : 'HOLD'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.actionRow}>
              <Pressable
                onPress={() => setLadder((s) => undoLadderRack(s))}
                disabled={ladder.history.length === 0}
                style={[styles.resetBtn, ladder.history.length === 0 && { opacity: 0.4 }]}
              >
                <Undo2 size={14} color={Colors.ink} />
                <Text style={styles.resetText}>UNDO</Text>
              </Pressable>
              <Pressable onPress={() => setLadder(createLadderGame())} style={styles.resetBtn}>
                <RotateCcw size={14} color={Colors.ink} />
                <Text style={styles.resetText}>NEW</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveLadder}
                disabled={ladderSummary.attemptsTotal === 0}
                style={[styles.saveBtn, ladderSummary.attemptsTotal === 0 && { opacity: 0.4 }]}
              >
                <Save size={15} color={Colors.surface} />
                <Text style={styles.saveText}>SAVE TO LAB</Text>
              </Pressable>
            </View>
          </>
        )}

        {mode === 'free' && (
          <>
        {/* Distance Selector */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>DISTANCE</Text>
          <View style={styles.distRow}>
            {DISTANCES_FT.map((d) => {
              const active = distanceFt === d;
              return (
                <Pressable
                  key={d}
                  onPress={() => {
                    selectHaptic();
                    setDistanceFt(d);
                  }}
                  style={[styles.distChip, active && styles.distChipActive]}
                >
                  <Text style={[styles.distText, active && styles.distTextActive]}>
                    {d}′
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Live Session Readout */}
        <View style={styles.readoutCard}>
          <Text style={styles.readoutEyebrow}>{distanceFt} FT SESSION</Text>
          <Text style={styles.readoutBig}>
            {makes} / {attempts}
          </Text>
          <Text style={styles.readoutPct}>
            {livePct !== null ? `${livePct}% MAKE RATE` : 'TAP A 5-PUTT RACK OR SINGLE PUTT'}
          </Text>
        </View>

        {/* Rapid 5-Putt Rack Input */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>QUICK 5-PUTT RACK</Text>
          <View style={styles.rackRow}>
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <Pressable
                key={n}
                onPress={() => logRack(n)}
                style={({ pressed }) => [
                  styles.rackBtn,
                  n >= 4 && styles.rackBtnGood,
                  pressed && { transform: [{ translateY: 2 }] },
                ]}
              >
                <Text style={[styles.rackVal, n >= 4 && { color: Colors.pine }]}>{n}</Text>
                <Text style={styles.rackSub}>/5</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Single Putt Buttons */}
        <View style={styles.singleRow}>
          <Pressable
            onPress={() => {
              tapHaptic();
              setAttempts((a) => a + 1);
            }}
            style={styles.missBtn}
          >
            <Text style={styles.missBtnText}>+ MISS</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              tapHaptic();
              setMakes((m) => m + 1);
              setAttempts((a) => a + 1);
            }}
            style={styles.makeBtn}
          >
            <Text style={styles.makeBtnText}>+ MAKE</Text>
          </Pressable>
        </View>

        <View style={styles.actionRow}>
          <Pressable
            onPress={() => {
              setMakes(0);
              setAttempts(0);
            }}
            style={styles.resetBtn}
          >
            <RotateCcw size={14} color={Colors.ink} />
            <Text style={styles.resetText}>CLEAR</Text>
          </Pressable>
          <Pressable
            onPress={handleSave}
            disabled={attempts === 0}
            style={[styles.saveBtn, attempts === 0 && { opacity: 0.4 }]}
          >
            <Save size={15} color={Colors.surface} />
            <Text style={styles.saveText}>SAVE SESSION</Text>
          </Pressable>
        </View>
          </>
        )}

        {/* Distance Mastery Summary */}
        {summary.byDistance.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              DISTANCE MASTERY · {summary.totalMakes}/{summary.totalAttempts} ({summary.overallPct}%)
            </Text>
            <View style={styles.masteryTable}>
              {summary.byDistance.map((row, idx) => (
                <View
                  key={row.distanceFt}
                  style={[
                    styles.masteryRow,
                    idx === summary.byDistance.length - 1 && { borderBottomWidth: 0 },
                  ]}
                >
                  <Text style={styles.mDist}>{row.distanceFt} FT</Text>
                  <View style={styles.mBarTrack}>
                    <View
                      style={[
                        styles.mBarFill,
                        {
                          width: `${Math.min(100, row.pct)}%`,
                          backgroundColor: row.pct >= 75 ? Colors.pine : row.pct >= 50 ? Colors.gold : Colors.accent,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.mPct}>{Math.round(row.pct)}%</Text>
                  <Text style={styles.mFrac}>{row.makes}/{row.attempts}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Recent Sessions */}
        {state.practiceSessions.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>RECENT SESSIONS</Text>
            <View style={styles.masteryTable}>
              {state.practiceSessions.slice(0, 10).map((s, idx) => (
                <View
                  key={s.id}
                  style={[
                    styles.sessRow,
                    idx === Math.min(9, state.practiceSessions.length - 1) && { borderBottomWidth: 0 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sessTitle}>{s.distanceFt} FT</Text>
                    <Text style={styles.sessDate}>{formatShortDate(s.date).toUpperCase()}</Text>
                  </View>
                  <Text style={styles.sessScore}>
                    {s.makes}/{s.attempts} ({Math.round((s.makes / s.attempts) * 100)}%)
                  </Text>
                  <Pressable onPress={() => deletePuttingSession(s.id)} style={{ padding: 4 }}>
                    <Trash2 size={14} color={Colors.textMuted} />
                  </Pressable>
                </View>
              ))}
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
    letterSpacing: 0.8,
  },
  container: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 32,
    gap: 14,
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
  distRow: {
    flexDirection: 'row',
    gap: 6,
  },
  distChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  distChipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  distText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 13,
  },
  distTextActive: {
    color: Colors.surface,
  },
  readoutCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    padding: 18,
    alignItems: 'center',
    gap: 3,
  },
  readoutEyebrow: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 10,
    letterSpacing: 1,
  },
  readoutBig: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 56,
    lineHeight: 58,
    fontVariant: ['tabular-nums'],
  },
  readoutPct: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  savedMsg: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 11,
    textAlign: 'center',
  },
  rackRow: {
    flexDirection: 'row',
    gap: 6,
  },
  rackBtn: {
    flex: 1,
    minHeight: 62,
    paddingVertical: 13,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rackBtnGood: {
    backgroundColor: Colors.pineDim,
    borderColor: Colors.pine,
  },
  rackVal: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 26,
    lineHeight: 27,
  },
  rackSub: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 9,
  },
  singleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  missBtn: {
    flex: 1,
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 0,
    backgroundColor: Colors.doubleDim,
    borderWidth: 1.5,
    borderColor: Colors.danger,
    borderBottomWidth: 3.5,
    alignItems: 'center',
  },
  missBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.danger,
    fontSize: 13,
    letterSpacing: 0.7,
  },
  makeBtn: {
    flex: 1.4,
    minHeight: 56,
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 0,
    backgroundColor: Colors.pine,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    alignItems: 'center',
  },
  makeBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 13,
    letterSpacing: 0.7,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  resetBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    paddingVertical: 11,
    borderRadius: 0,
  },
  resetText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11,
  },
  saveBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    paddingVertical: 11,
    borderRadius: 0,
  },
  saveText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
    letterSpacing: 0.7,
  },
  masteryTable: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  masteryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  mDist: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11,
    width: 44,
  },
  mBarTrack: {
    flex: 1,
    height: 10,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 0,
    overflow: 'hidden',
  },
  mBarFill: {
    height: '100%',
  },
  mPct: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11,
    width: 34,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  mFrac: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 10,
    width: 36,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  sessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 8,
  },
  sessTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 12,
  },
  sessDate: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 9,
  },
  sessScore: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  modeSwitchRow: {
    flexDirection: 'row',
    gap: 6,
  },
  modeTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
  },
  modeTabActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  modeTabText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  modeTabTextActive: {
    color: Colors.surface,
  },
  rungRow: {
    flexDirection: 'row',
    gap: 5,
  },
  rungBox: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
  },
  rungPassed: {
    backgroundColor: Colors.pine,
    borderColor: Colors.ink,
  },
  rungActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
  },
  rungText: {
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    color: Colors.textSecondary,
  },
});
