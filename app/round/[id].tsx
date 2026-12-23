import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Grid3x3,
  MapPin,
  Minus,
  Plus,
  Radio,
  X,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HoleCaddyNoteModal } from '../../src/components/CaddyBookSheet';
import { HoleGpsMap } from '../../src/components/HoleGpsMap';
import { QrCodeSvg } from '../../src/components/QrCodeSvg';
import { ScoreMark } from '../../src/components/ScoreBadge';
import { ScorecardGrid } from '../../src/components/ScorecardGrid';
import { WindCaddieWidget } from '../../src/components/WindCaddieWidget';
import { useAuth } from '../../src/context/AuthContext';
import { useOpenFlight } from '../../src/context/OpenFlightContext';
import { suggestDiscsForHole } from '../../src/engine/bagEngine';
import { HoleCaddyNote, isNoteEmpty } from '../../src/engine/coursePackEngine';
import { computeMatchPlayResult, computeSkinsResult } from '../../src/engine/gameModes';
import { encodeLiveRoomQr } from '../../src/engine/liveRoomEngine';
import {
  closeLiveRoom,
  createLiveRoom,
  syncHostRoundToLiveRoom,
  toggleLiveRoomOpenScoring,
} from '../../src/services/liveRoomService';
import {
  computeRoundTelemetrySummary,
  deriveHoleTelemetryMetrics,
  findMatchingPlayer,
} from '../../src/engine/statsEngine';
import { getCourseHoleNotes, loadCaddyBook } from '../../src/storage/caddyBookStorage';
import {
  Colors,
  formatDistance,
  formatRelativeScore,
  getScoreColor,
  getScoreLabel,
  padHole,
} from '../../src/theme/colors';
import { Fonts } from '../../src/theme/typography';
import { PuttOutcome, TeeOutcome, WeatherTag } from '../../src/types/models';
import { selectHaptic, successHaptic, tapHaptic } from '../../src/utils/haptics';

const TEE_OPTIONS: Array<{ key: TeeOutcome; label: string }> = [
  { key: 'fairway', label: 'FW HIT' },
  { key: 'parked', label: 'PARKED' },
  { key: 'c1_reg', label: 'C1 REG' },
  { key: 'c2_reg', label: 'C2 REG' },
  { key: 'off_fairway', label: 'OFF FW' },
  { key: 'ob', label: 'OB' },
];

const PUTT_OPTIONS: Array<{ key: PuttOutcome; label: string }> = [
  { key: 'tap_in', label: 'TAP-IN' },
  { key: 'c1x_make', label: 'C1X IN' },
  { key: 'c1x_miss', label: 'C1X OUT' },
  { key: 'c2_make', label: 'C2 IN' },
  { key: 'c2_miss', label: 'C2 OUT' },
];

const WEATHER_TAGS: Array<{ key: WeatherTag; label: string }> = [
  { key: 'calm', label: 'CALM' },
  { key: 'windy', label: 'WINDY' },
  { key: 'rain', label: 'RAIN' },
  { key: 'hot', label: 'HOT' },
  { key: 'cold', label: 'COLD' },
];

export default function LiveRoundScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const {
    state,
    updateHoleScore,
    updateHolePar,
    updateHoleCoords,
    updateHoleTelemetry,
    toggleRoundTelemetry,
    finishRound,
  } = useOpenFlight();
  const { user, profile, configured } = useAuth();

  const round = useMemo(
    () => state.rounds.find((r) => r.id === id),
    [state.rounds, id]
  );

  const [currentHole, setCurrentHole] = useState(1);
  const [viewMode, setViewMode] = useState<'hole' | 'map' | 'grid'>('hole');
  const [telemetryPlayerName, setTelemetryPlayerName] = useState<string>('');
  const [finishModal, setFinishModal] = useState(false);
  const [caddyModal, setCaddyModal] = useState(false);
  const [caddyNotes, setCaddyNotes] = useState<Record<number, HoleCaddyNote>>({});
  const [weather, setWeather] = useState<WeatherTag | undefined>(round?.weather);
  const [notes, setNotes] = useState(round?.notes ?? '');
  const [liveModal, setLiveModal] = useState(false);
  const [liveCode, setLiveCode] = useState<string | null>(null);
  const [liveAllowAnyone, setLiveAllowAnyone] = useState(true);
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveMsg, setLiveMsg] = useState('');
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'wind' | 'caddy' | 'shot'>('none');

  useEffect(() => {
    if (!liveCode || !round || !user) return;
    const t = setTimeout(() => {
      syncHostRoundToLiveRoom(liveCode, round, currentHole, {
        hostUid: user.uid,
        hostName: profile?.displayName ?? state.settings.primaryPlayerName,
        allowAnyoneScore: liveAllowAnyone,
        status: round.status === 'completed' ? 'finished' : 'live',
      }).catch(() => {});
    }, 320);
    return () => clearTimeout(t);
  }, [liveCode, round, currentHole, user, profile?.displayName, state.settings.primaryPlayerName, liveAllowAnyone]);

  useEffect(() => {
    if (!round) return;
    let cancelled = false;
    loadCaddyBook().then((book) => {
      if (cancelled) return;
      setCaddyNotes(getCourseHoleNotes(book, round.courseId, round.layoutId));
    });
    return () => {
      cancelled = true;
    };
  }, [round?.courseId, round?.layoutId]);

  if (!round) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.missingWrap}>
          <Text style={styles.missingTitle}>Round not found</Text>
          <Pressable onPress={() => router.back()} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>GO BACK</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const primaryPlayer =
    findMatchingPlayer(round, state.settings.primaryPlayerName) ?? round.players[0];
  const matchedCourse = state.courses.find((c) => c.id === round.courseId);
  const telemetryPlayer =
    round.players.find((p) => p.playerName === telemetryPlayerName) ?? primaryPlayer;

  const holeCount = primaryPlayer.holes.length;
  const safeHoleNum = Math.max(1, Math.min(holeCount, currentHole));
  const primaryHole =
    primaryPlayer.holes.find((h) => h.holeNumber === safeHoleNum) ?? primaryPlayer.holes[0];
  const teleHole =
    telemetryPlayer.holes.find((h) => h.holeNumber === safeHoleNum) ?? telemetryPlayer.holes[0];

  const playedCount = primaryPlayer.holes.filter((h) => h.strokes > 0).length;
  const unplayedCount = holeCount - playedCount;
  const allScoredThisHole = round.players.every(
    (p) => (p.holes.find((h) => h.holeNumber === safeHoleNum)?.strokes ?? 0) > 0
  );
  const handleParAllUnplayed = () => {
    selectHaptic();
    for (const p of round.players) {
      const h = p.holes.find((x) => x.holeNumber === safeHoleNum);
      if (h && h.strokes <= 0) {
        updateHoleScore(round.id, p.playerName, safeHoleNum, h.par);
      }
    }
  };
  const holeDerived = deriveHoleTelemetryMetrics(teleHole);
  const roundTelemetry = computeRoundTelemetrySummary(primaryPlayer);
  const activeCaddyNote = caddyNotes[safeHoleNum];
  const caddyPreviewParts = activeCaddyNote
    ? [
        activeCaddyNote.preferredDisc,
        activeCaddyNote.shotShape ? activeCaddyNote.shotShape.toUpperCase() : undefined,
        activeCaddyNote.mandoOrOb ? `OB: ${activeCaddyNote.mandoOrOb}` : undefined,
        activeCaddyNote.strategy,
      ].filter(Boolean)
    : [];
  const caddyPreviewLine = caddyPreviewParts.join(' · ');

  const activeBag = state.bag.filter((d) => d.inBag);
  const suggestedDiscs = primaryHole.distanceFt
    ? suggestDiscsForHole(state.bag, primaryHole.distanceFt, primaryHole.par, state.throwLogs)
    : [];

  const skinsSummary =
    round.gameMode === 'skins' && round.players.length >= 2
      ? computeSkinsResult(round)
      : null;
  const matchSummary =
    round.gameMode === 'match' && round.players.length >= 2
      ? computeMatchPlayResult(round)
      : null;

  const cyclePar = () => {
    selectHaptic();
    const nextPar = primaryHole.par >= 5 ? 3 : primaryHole.par + 1;
    updateHolePar(round.id, safeHoleNum, nextPar);
  };

  const handleConfirmFinish = (fillRemainingPar: boolean) => {
    finishRound(round.id, { weather, notes, fillRemainingPar });
    setFinishModal(false);
    successHaptic();
    router.replace(`/round/summary/${round.id}`);
  };

  const setTeeOutcome = (key: TeeOutcome) => {
    selectHaptic();
    const current = teleHole.telemetry?.teeOutcome;
    const next = current === key ? undefined : key;
    const patch: { teeOutcome?: TeeOutcome; obStrokes?: number } = { teeOutcome: next };
    if (next === 'ob' && (teleHole.telemetry?.obStrokes ?? 0) === 0) {
      patch.obStrokes = 1;
    }
    updateHoleTelemetry(round.id, telemetryPlayer.playerName, safeHoleNum, patch);
  };

  const setPuttOutcome = (key: PuttOutcome) => {
    selectHaptic();
    const current = teleHole.telemetry?.puttOutcome;
    updateHoleTelemetry(round.id, telemetryPlayer.playerName, safeHoleNum, {
      puttOutcome: current === key ? 'none' : key,
    });
  };

  const setDiscThrown = (discId: string, discName: string) => {
    selectHaptic();
    const isSame = teleHole.telemetry?.discId === discId;
    updateHoleTelemetry(round.id, telemetryPlayer.playerName, safeHoleNum, {
      discId: isSame ? undefined : discId,
      discName: isSame ? undefined : discName,
    });
  };

  const adjustOb = (delta: number) => {
    tapHaptic();
    const cur = teleHole.telemetry?.obStrokes ?? 0;
    updateHoleTelemetry(round.id, telemetryPlayer.playerName, safeHoleNum, {
      obStrokes: Math.max(0, cur + delta),
    });
  };

  const toggleScrambleOverride = () => {
    selectHaptic();
    const cur = teleHole.telemetry?.scrambleOverride;
    const autoSaved = holeDerived.scrambleSaved;
    updateHoleTelemetry(round.id, telemetryPlayer.playerName, safeHoleNum, {
      scrambleOverride: cur === undefined ? !autoSaved : !cur,
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* Clean 3-Item Top Bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={styles.topIconBtn}
          accessibilityLabel="Back"
        >
          <ChevronLeft size={24} color={Colors.ink} strokeWidth={2.5} />
        </Pressable>
        <View style={styles.topCenter}>
          <Text style={styles.topCourse} numberOfLines={1}>
            {round.courseName.toUpperCase()}
          </Text>
          <Text style={styles.topSub} numberOfLines={1}>
            THRU {playedCount}/{holeCount} ·{' '}
            {playedCount > 0 ? formatRelativeScore(primaryPlayer.relativeScore) : 'E'} (
            {primaryPlayer.totalStrokes})
          </Text>
        </View>
        <Pressable onPress={() => setFinishModal(true)} style={styles.finishBtn}>
          <Check size={15} color={Colors.surface} strokeWidth={2.8} />
          <Text style={styles.finishBtnText}>SAVE</Text>
        </Pressable>
      </View>

      {/* Spacious 4-Segment Mode Strip */}
      <View style={styles.modeStrip}>
        <Pressable
          onPress={() => {
            selectHaptic();
            setViewMode('hole');
          }}
          style={[styles.modeSeg, viewMode === 'hole' && styles.modeSegActive]}
        >
          <Text style={[styles.modeSegText, viewMode === 'hole' && styles.modeSegTextActive]}>
            SCORE
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            selectHaptic();
            setViewMode('map');
          }}
          style={[styles.modeSeg, viewMode === 'map' && styles.modeSegActive]}
        >
          <MapPin size={13} color={viewMode === 'map' ? Colors.surface : Colors.ink} />
          <Text style={[styles.modeSegText, viewMode === 'map' && styles.modeSegTextActive]}>
            MAP
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            selectHaptic();
            setViewMode('grid');
          }}
          style={[styles.modeSeg, viewMode === 'grid' && styles.modeSegActive]}
        >
          <Grid3x3 size={13} color={viewMode === 'grid' ? Colors.surface : Colors.ink} />
          <Text style={[styles.modeSegText, viewMode === 'grid' && styles.modeSegTextActive]}>
            CARD
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setLiveModal(true)}
          style={[
            styles.modeSeg,
            liveCode && { backgroundColor: Colors.accent, borderColor: Colors.ink },
          ]}
        >
          <Radio size={13} color={liveCode ? Colors.surface : Colors.accent} />
          <Text style={[styles.modeSegText, liveCode && { color: Colors.surface }]}>
            {liveCode ?? 'LIVE'}
          </Text>
        </Pressable>
      </View>

      {/* Live Game Mode Banner */}
      {skinsSummary && (
        <View style={styles.modeBannerGold}>
          <Text style={styles.modeBannerTextGold}>
            SKINS (${skinsSummary.skinValue}) · ACTIVE POT: {skinsSummary.activePot} SKIN
            {skinsSummary.activePot === 1 ? '' : 'S'} ($
            {skinsSummary.activePot * skinsSummary.skinValue})
          </Text>
          <Text style={styles.modeBannerSub}>
            {skinsSummary.playerTotals
              .slice(0, 3)
              .map((t) => `${t.playerName}: ${t.skinsWon}`)
              .join('  ·  ')}
          </Text>
        </View>
      )}

      {matchSummary && (
        <View style={styles.modeBannerPine}>
          <Text style={styles.modeBannerTextPine}>
            MATCH PLAY · {matchSummary.statusText}
          </Text>
        </View>
      )}

      {viewMode === 'map' ? (
        <>
          <ScrollView contentContainerStyle={styles.gridScroll} showsVerticalScrollIndicator={false}>
            <HoleGpsMap
              holeNumber={safeHoleNum}
              par={primaryHole.par}
              distanceUnit={state.settings.distanceUnit}
              teeCoord={primaryHole.teeCoord}
              basketCoord={primaryHole.basketCoord}
              fallbackCenter={matchedCourse?.centerCoord}
              onChangePins={(patch) => updateHoleCoords(round.id, safeHoleNum, patch)}
            />
          </ScrollView>
          <View style={styles.bottomNav}>
            <Pressable
              onPress={() => setCurrentHole((h) => Math.max(1, h - 1))}
              disabled={safeHoleNum <= 1}
              style={[styles.bottomBtn, safeHoleNum <= 1 && styles.bottomBtnDisabled]}
            >
              <ChevronLeft size={18} color={Colors.ink} strokeWidth={2.5} />
              <Text style={styles.bottomBtnText}>PREV</Text>
            </Pressable>
            <Pressable
              onPress={() => setViewMode('hole')}
              style={styles.bottomBtnPrimary}
            >
              <Text style={styles.bottomBtnPrimaryText}>SCORE H{padHole(safeHoleNum)}</Text>
            </Pressable>
            <Pressable
              onPress={() => setCurrentHole((h) => Math.min(holeCount, h + 1))}
              disabled={safeHoleNum >= holeCount}
              style={[styles.bottomBtn, safeHoleNum >= holeCount && styles.bottomBtnDisabled]}
            >
              <Text style={styles.bottomBtnText}>NEXT</Text>
              <ChevronRight size={18} color={Colors.ink} strokeWidth={2.5} />
            </Pressable>
          </View>
        </>
      ) : viewMode === 'grid' ? (
        <ScrollView contentContainerStyle={styles.gridScroll}>
          <ScorecardGrid
            round={round}
            onSelectHole={(holeNum) => {
              setCurrentHole(holeNum);
              setViewMode('hole');
            }}
          />
        </ScrollView>
      ) : (
        <>
          {/* Hole Scrubber Strip */}
          <View style={styles.holeStripWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.holeStrip}
            >
              {primaryPlayer.holes.map((h) => {
                const isActive = h.holeNumber === safeHoleNum;
                const played = h.strokes > 0;
                const diff = h.strokes - h.par;
                const accentBarColor = !played
                  ? 'transparent'
                  : diff === 0
                  ? Colors.border
                  : getScoreColor(diff);
                return (
                  <Pressable
                    key={h.holeNumber}
                    onPress={() => {
                      selectHaptic();
                      setCurrentHole(h.holeNumber);
                    }}
                    style={[
                      styles.holeCell,
                      isActive && styles.holeCellActive,
                      !played && !isActive && { opacity: 0.72 },
                    ]}
                  >
                    <View
                      style={[
                        styles.holeCellBar,
                        { backgroundColor: isActive ? Colors.accent : accentBarColor },
                      ]}
                    />
                    <Text
                      style={[
                        styles.holeCellNum,
                        isActive && styles.holeCellNumActive,
                      ]}
                    >
                      {padHole(h.holeNumber)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {/* Compact 1-Row Walking Hole Plate */}
            <View style={styles.teeSign}>
              <View style={styles.teeRowCompact}>
                <View style={styles.teeLeftCompact}>
                  <Text style={styles.teeHoleLabel}>HOLE</Text>
                  <Text style={styles.teeHoleNum}>{padHole(safeHoleNum)}</Text>
                </View>
                <View style={styles.teeMetaRightCompact}>
                  {round.players.length >= 2 && !allScoredThisHole && (
                    <Pressable onPress={handleParAllUnplayed} style={styles.parAllPill}>
                      <Text style={styles.parAllText}>PAR ALL</Text>
                    </Pressable>
                  )}
                  <Pressable onPress={cyclePar} style={styles.parStamp}>
                    <Text style={styles.parStampText}>PAR {primaryHole.par}</Text>
                  </Pressable>
                  {primaryHole.distanceFt ? (
                    <Text style={styles.distStamp}>
                      {formatDistance(primaryHole.distanceFt, state.settings.distanceUnit).toUpperCase()}
                    </Text>
                  ) : null}
                </View>
              </View>

              {Boolean(caddyPreviewLine) && (
                <Pressable
                  onPress={() => setCaddyModal(true)}
                  style={styles.caddyPreviewBar}
                >
                  <Text style={styles.caddyPreviewTag}>BOOK</Text>
                  <Text style={styles.caddyPreviewText} numberOfLines={1}>
                    {caddyPreviewLine}
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Player Ledger — Big Walking Steppers Immediately Above the Fold */}
            <View style={styles.playersSheet}>
              {round.players.map((p, idx) => {
                const entry =
                  p.holes.find((h) => h.holeNumber === safeHoleNum) ?? p.holes[0];
                const isPlayed = entry.strokes > 0;
                const diff = isPlayed ? entry.strokes - entry.par : 0;
                const scoreColor = isPlayed ? getScoreColor(diff) : Colors.textMuted;
                const pThru = p.holes.filter((h) => h.strokes > 0).length;
                const isLast = idx === round.players.length - 1;
                return (
                  <View
                    key={p.playerName}
                    style={[styles.playerRow, isLast && { borderBottomWidth: 0 }]}
                  >
                    <View style={styles.playerMeta}>
                      <Text style={styles.playerName} numberOfLines={1}>
                        {p.playerName}
                      </Text>
                      <Text style={styles.playerRunning}>
                        THRU {pThru} · {pThru > 0 ? formatRelativeScore(p.relativeScore) : 'E'} ({p.totalStrokes})
                      </Text>
                    </View>

                    <View style={styles.stepper}>
                      <Pressable
                        onPress={() => {
                          tapHaptic();
                          const next = isPlayed ? Math.max(1, entry.strokes - 1) : Math.max(1, entry.par - 1);
                          updateHoleScore(round.id, p.playerName, safeHoleNum, next);
                        }}
                        style={({ pressed }) => [
                          styles.tallyBtn,
                          pressed && styles.tallyBtnPressed,
                        ]}
                        accessibilityLabel={`Decrease ${p.playerName} score`}
                      >
                        <Minus size={24} color={Colors.ink} strokeWidth={2.8} />
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          if (!isPlayed) {
                            tapHaptic();
                            updateHoleScore(round.id, p.playerName, safeHoleNum, entry.par);
                          }
                        }}
                        style={styles.markCenter}
                      >
                        {isPlayed ? (
                          <>
                            <ScoreMark strokes={entry.strokes} par={entry.par} size="hero" />
                            <Text style={[styles.scoreTag, { color: scoreColor }]}>
                              {getScoreLabel(diff).toUpperCase()}
                            </Text>
                          </>
                        ) : (
                          <View style={styles.unplayedBox}>
                            <Text style={styles.unplayedPar}>P{entry.par}</Text>
                            <Text style={styles.unplayedHint}>TAP = PAR</Text>
                          </View>
                        )}
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          tapHaptic();
                          const next = isPlayed ? entry.strokes + 1 : entry.par + 1;
                          updateHoleScore(round.id, p.playerName, safeHoleNum, next);
                        }}
                        style={({ pressed }) => [
                          styles.tallyBtn,
                          styles.tallyBtnPlus,
                          pressed && styles.tallyBtnPressed,
                        ]}
                        accessibilityLabel={`Increase ${p.playerName} score`}
                      >
                        <Plus size={24} color={Colors.surface} strokeWidth={2.8} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* 1-Tap Collapsible Utility Bar (Default Collapsed While Walking) */}
            <View style={styles.drawerBar}>
              {(
                [
                  { key: 'wind', label: 'WIND' },
                  { key: 'caddy', label: 'CADDY' },
                  { key: 'shot', label: 'SHOT LOG' },
                ] as const
              ).map((tab) => {
                const active = activeDrawer === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    onPress={() => {
                      selectHaptic();
                      setActiveDrawer((cur) => (cur === tab.key ? 'none' : tab.key));
                      if (tab.key === 'shot' && !round.trackTelemetry) {
                        toggleRoundTelemetry(round.id);
                      }
                    }}
                    style={[styles.drawerBtn, active && styles.drawerBtnActive]}
                  >
                    <Text style={[styles.drawerBtnText, active && styles.drawerBtnTextActive]}>
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {activeDrawer === 'wind' && (
              <WindCaddieWidget
                holeDistanceFt={primaryHole.distanceFt ?? 300}
                par={primaryHole.par}
                teeCoord={primaryHole.teeCoord}
                basketCoord={primaryHole.basketCoord}
                fallbackCenter={matchedCourse?.centerCoord}
                distanceUnit={state.settings.distanceUnit}
                bag={state.bag}
                throwLogs={state.throwLogs}
                onSelectDisc={(disc) => setDiscThrown(disc.id, disc.name)}
              />
            )}

            {activeDrawer === 'caddy' && (
              <View style={styles.caddyDrawerCard}>
                {suggestedDiscs.length > 0 && (
                  <View style={styles.caddieStrip}>
                    <Text style={styles.caddieLabel}>SUGGESTED:</Text>
                    {suggestedDiscs.map((d) => (
                      <Pressable
                        key={d.id}
                        onPress={() => setDiscThrown(d.id, d.name)}
                        style={[
                          styles.caddieChip,
                          { borderLeftColor: d.color },
                          teleHole.telemetry?.discId === d.id && styles.caddieChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.caddieChipText,
                            teleHole.telemetry?.discId === d.id && { color: Colors.surface },
                          ]}
                        >
                          {d.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
                <Pressable
                  onPress={() => {
                    selectHaptic();
                    setCaddyModal(true);
                  }}
                  style={styles.openNoteBtn}
                >
                  <BookOpen size={14} color={Colors.ink} />
                  <Text style={styles.openNoteBtnText}>
                    {caddyPreviewLine ? 'EDIT HOLE CADDY NOTE' : 'ADD HOLE CADDY NOTE'}
                  </Text>
                </Pressable>
              </View>
            )}

            {/* Compact Caddie Shot Matrix (shown when SHOT LOG drawer is tapped) */}
            {activeDrawer === 'shot' && (
            <View style={styles.matrixCard}>
              <View style={styles.matrixHeader}>
                <Text style={styles.matrixTitle}>
                  SHOT LOG · {telemetryPlayer.playerName.toUpperCase()}
                </Text>
                <Pressable
                  onPress={() => {
                    selectHaptic();
                    setActiveDrawer('none');
                  }}
                  style={styles.toggleMini}
                >
                  <Text style={styles.toggleMiniText}>CLOSE</Text>
                </Pressable>
              </View>

              {(
                <View style={styles.matrixBody}>
                  {round.players.length > 1 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipGrid}>
                      {round.players.map((p) => {
                        const active = p.playerName === telemetryPlayer.playerName;
                        return (
                          <Pressable
                            key={p.playerName}
                            onPress={() => setTelemetryPlayerName(p.playerName)}
                            style={[styles.pSwitchChip, active && styles.pSwitchChipActive]}
                          >
                            <Text style={[styles.pSwitchText, active && { color: Colors.surface }]}>
                              {p.playerName.toUpperCase()}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  )}

                  <Text style={styles.mLabel}>TEE SHOT</Text>
                  <View style={styles.chipGrid}>
                    {TEE_OPTIONS.map((opt) => {
                      const active = teleHole.telemetry?.teeOutcome === opt.key;
                      const isPenalty = opt.key === 'ob' || opt.key === 'off_fairway';
                      return (
                        <Pressable
                          key={opt.key}
                          onPress={() => setTeeOutcome(opt.key)}
                          style={[
                            styles.mChip,
                            active && (isPenalty ? styles.mChipPenalty : styles.mChipGood),
                          ]}
                        >
                          <Text style={[styles.mChipText, active && styles.mChipTextActive]}>
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Text style={styles.mLabel}>PUTT</Text>
                  <View style={styles.chipGrid}>
                    {PUTT_OPTIONS.map((opt) => {
                      const active = teleHole.telemetry?.puttOutcome === opt.key;
                      const isMiss = opt.key === 'c1x_miss' || opt.key === 'c2_miss';
                      return (
                        <Pressable
                          key={opt.key}
                          onPress={() => setPuttOutcome(opt.key)}
                          style={[
                            styles.mChip,
                            active && (isMiss ? styles.mChipPenalty : styles.mChipGood),
                          ]}
                        >
                          <Text style={[styles.mChipText, active && styles.mChipTextActive]}>
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {activeBag.length > 0 && (
                    <>
                      <Text style={styles.mLabel}>DISC THROWN</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipGrid}>
                        {activeBag.map((d) => {
                          const active = teleHole.telemetry?.discId === d.id;
                          return (
                            <Pressable
                              key={d.id}
                              onPress={() => setDiscThrown(d.id, d.name)}
                              style={[
                                styles.discTagChip,
                                { borderLeftColor: d.color },
                                active && styles.discTagChipActive,
                              ]}
                            >
                              <Text style={[styles.discTagText, active && { color: Colors.surface }]}>
                                {d.name}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </>
                  )}

                  <View style={styles.bottomMatrixRow}>
                    <View style={styles.obBox}>
                      <Text style={styles.mLabel}>OB</Text>
                      <View style={styles.obControls}>
                        <Pressable onPress={() => adjustOb(-1)} style={styles.obBtn}>
                          <Minus size={14} color={Colors.ink} strokeWidth={2.5} />
                        </Pressable>
                        <Text style={styles.obVal}>{teleHole.telemetry?.obStrokes ?? 0}</Text>
                        <Pressable onPress={() => adjustOb(1)} style={styles.obBtn}>
                          <Plus size={14} color={Colors.ink} strokeWidth={2.5} />
                        </Pressable>
                      </View>
                    </View>

                    <View style={styles.scrambleBox}>
                      <Text style={styles.mLabel}>SCRAMBLE</Text>
                      <Pressable
                        onPress={toggleScrambleOverride}
                        disabled={!holeDerived.scrambleOpp}
                        style={[
                          styles.scrambleBadge,
                          holeDerived.scrambleOpp &&
                            (holeDerived.scrambleSaved ? styles.mChipGood : styles.mChipPenalty),
                        ]}
                      >
                        <Text
                          style={[
                            styles.scrambleText,
                            holeDerived.scrambleOpp && styles.mChipTextActive,
                          ]}
                        >
                          {holeDerived.scrambleOpp
                            ? holeDerived.scrambleSaved
                              ? 'SAVED · FLIP'
                              : 'MISSED · FLIP'
                            : 'N/A'}
                        </Text>
                      </Pressable>
                    </View>

                    <View style={styles.driveBox}>
                      <Text style={styles.mLabel}>
                        DRIVE ({state.settings.distanceUnit.toUpperCase()})
                      </Text>
                      <TextInput
                        style={styles.throwInput}
                        keyboardType="number-pad"
                        placeholder="--"
                        placeholderTextColor={Colors.textMuted}
                        value={
                          teleHole.telemetry?.throwDistanceFt
                            ? String(teleHole.telemetry.throwDistanceFt)
                            : ''
                        }
                        onChangeText={(txt) => {
                          const parsed = Number.parseInt(txt.replace(/[^0-9]/g, ''), 10);
                          updateHoleTelemetry(round.id, telemetryPlayer.playerName, safeHoleNum, {
                            throwDistanceFt: Number.isFinite(parsed) ? parsed : undefined,
                          });
                        }}
                      />
                    </View>
                  </View>
                </View>
              )}
            </View>
            )}
          </ScrollView>

          {/* Bottom Prev/Next */}
          <View style={styles.bottomNav}>
            <Pressable
              onPress={() => {
                selectHaptic();
                setCurrentHole((h) => Math.max(1, h - 1));
              }}
              disabled={safeHoleNum <= 1}
              style={[styles.bottomBtn, safeHoleNum <= 1 && styles.bottomBtnDisabled]}
            >
              <ChevronLeft size={18} color={Colors.ink} strokeWidth={2.5} />
              <Text style={styles.bottomBtnText}>PREV</Text>
            </Pressable>

            {safeHoleNum < holeCount ? (
              <Pressable
                onPress={() => {
                  selectHaptic();
                  setCurrentHole((h) => Math.min(holeCount, h + 1));
                }}
                style={({ pressed }) => [
                  styles.bottomBtnPrimary,
                  allScoredThisHole && { backgroundColor: Colors.pine },
                  pressed && { transform: [{ translateY: 2 }] },
                ]}
              >
                <Text style={styles.bottomBtnPrimaryText}>
                  HOLE {padHole(safeHoleNum + 1)}
                </Text>
                <ChevronRight size={18} color={Colors.surface} strokeWidth={2.5} />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => setFinishModal(true)}
                style={({ pressed }) => [
                  styles.bottomBtnFinish,
                  pressed && { transform: [{ translateY: 2 }] },
                ]}
              >
                <Check size={18} color={Colors.surface} strokeWidth={2.8} />
                <Text style={styles.bottomBtnPrimaryText}>FINISH ROUND</Text>
              </Pressable>
            )}
          </View>
        </>
      )}

      {/* Finish Round Modal */}
      <Modal
        visible={finishModal}
        transparent
        animationType="slide"
        onRequestClose={() => setFinishModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>SIGN & SAVE CARD</Text>
              <Pressable onPress={() => setFinishModal(false)}>
                <X size={20} color={Colors.ink} />
              </Pressable>
            </View>

            <View style={styles.finishStatsStrip}>
              <View style={[styles.finishStat, styles.finishStatDivider]}>
                <Text style={styles.finishStatVal}>
                  {playedCount > 0 ? formatRelativeScore(primaryPlayer.relativeScore) : '--'}
                </Text>
                <Text style={styles.finishStatLbl}>THRU {playedCount}</Text>
              </View>
              <View style={[styles.finishStat, styles.finishStatDivider]}>
                <Text style={[styles.finishStatVal, { color: Colors.sky }]}>
                  {primaryPlayer.roundRating ?? '--'}
                </Text>
                <Text style={styles.finishStatLbl}>EST RTG</Text>
              </View>
              <View style={[styles.finishStat, styles.finishStatDivider]}>
                <Text style={styles.finishStatVal}>
                  {roundTelemetry.c1x.pct !== null ? `${Math.round(roundTelemetry.c1x.pct)}%` : '--'}
                </Text>
                <Text style={styles.finishStatLbl}>C1X</Text>
              </View>
              <View style={styles.finishStat}>
                <Text style={styles.finishStatVal}>
                  {roundTelemetry.fairway.pct !== null
                    ? `${Math.round(roundTelemetry.fairway.pct)}%`
                    : '--'}
                </Text>
                <Text style={styles.finishStatLbl}>FW</Text>
              </View>
            </View>

            {unplayedCount > 0 && (
              <Text style={styles.unplayedWarn}>
                {unplayedCount} unplayed hole{unplayedCount === 1 ? '' : 's'} left. Fill them with Par or save just the {playedCount} played hole{playedCount === 1 ? '' : 's'}.
              </Text>
            )}

            <Text style={styles.mLabel}>CONDITIONS</Text>
            <View style={styles.chipGrid}>
              {WEATHER_TAGS.map((w) => {
                const active = weather === w.key;
                return (
                  <Pressable
                    key={w.key}
                    onPress={() => setWeather(active ? undefined : w.key)}
                    style={[styles.mChip, active && styles.mChipGood]}
                  >
                    <Text style={[styles.mChipText, active && styles.mChipTextActive]}>
                      {w.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.mLabel}>FIELD NOTES</Text>
            <TextInput
              style={styles.notesInput}
              placeholder="Wind read, disc notes, memorable lines..."
              placeholderTextColor={Colors.textMuted}
              multiline
              value={notes}
              onChangeText={setNotes}
            />

            {unplayedCount > 0 ? (
              <View style={styles.finishBtnPair}>
                <Pressable
                  onPress={() => handleConfirmFinish(true)}
                  style={styles.fillParBtn}
                >
                  <Text style={styles.fillParBtnText}>FILL PARS & SAVE</Text>
                </Pressable>
                {playedCount > 0 && (
                  <Pressable
                    onPress={() => handleConfirmFinish(false)}
                    style={styles.savePartialBtn}
                  >
                    <Text style={styles.savePartialText}>SAVE {playedCount}H ONLY</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <Pressable
                onPress={() => handleConfirmFinish(false)}
                style={styles.saveRoundBtn}
              >
                <Text style={styles.saveRoundBtnText}>SAVE SCORECARD</Text>
              </Pressable>
            )}
          </View>
        </View>
      </Modal>

      <HoleCaddyNoteModal
        visible={caddyModal}
        courseId={round.courseId}
        layoutId={round.layoutId}
        courseName={round.courseName}
        holeNumber={safeHoleNum}
        par={primaryHole.par}
        bag={state.bag}
        onClose={() => setCaddyModal(false)}
        onSaved={(savedNote) => {
          setCaddyNotes((prev) => {
            const next = { ...prev };
            if (isNoteEmpty(savedNote)) {
              delete next[safeHoleNum];
            } else {
              next[safeHoleNum] = savedNote;
            }
            return next;
          });
        }}
      />

      {/* Live Multi-Phone Broadcast Modal */}
      <Modal
        visible={liveModal}
        transparent
        animationType="slide"
        onRequestClose={() => setLiveModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>LIVE SCORECARD ROOM</Text>
              <Pressable onPress={() => setLiveModal(false)}>
                <X size={20} color={Colors.ink} />
              </Pressable>
            </View>

            {liveMsg ? <Text style={styles.liveNoteText}>{liveMsg}</Text> : null}

            {!user ? (
              <View style={{ gap: 10 }}>
                <Text style={styles.liveNoteText}>
                  {configured
                    ? 'Sign in on Player Profile (Google or Email/Password) to broadcast a live room with a 6-character join code.'
                    : 'Configure Firebase in .env to enable Live Scorecard Rooms.'}
                </Text>
                <Pressable
                  onPress={() => {
                    setLiveModal(false);
                    router.push('/profile');
                  }}
                  style={styles.saveRoundBtn}
                >
                  <Text style={styles.saveRoundBtnText}>OPEN PLAYER PROFILE</Text>
                </Pressable>
              </View>
            ) : !liveCode ? (
              <View style={{ gap: 11 }}>
                <Text style={styles.liveNoteText}>
                  Share a 6-character code or QR so cardmates and spectators follow every hole live on their own phone.
                </Text>
                <View style={styles.liveSwitchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.liveSwitchTitle}>Everyone Can Score</Text>
                    <Text style={styles.liveSwitchSub}>
                      Allow signed-in cardmates to tap scores
                    </Text>
                  </View>
                  <Switch
                    value={liveAllowAnyone}
                    onValueChange={setLiveAllowAnyone}
                    trackColor={{ false: Colors.border, true: Colors.pineDim }}
                    thumbColor={liveAllowAnyone ? Colors.pine : Colors.textMuted}
                  />
                </View>
                <Pressable
                  disabled={liveBusy}
                  onPress={async () => {
                    setLiveBusy(true);
                    setLiveMsg('');
                    try {
                      const doc = await createLiveRoom(round, {
                        hostUid: user.uid,
                        hostName: profile?.displayName ?? state.settings.primaryPlayerName,
                        allowAnyoneScore: liveAllowAnyone,
                        currentHole: safeHoleNum,
                      });
                      setLiveCode(doc.code);
                      successHaptic();
                      setLiveMsg(`Live room ${doc.code} is broadcasting.`);
                    } catch (err) {
                      setLiveMsg(err instanceof Error ? err.message : 'Failed to start live room.');
                    } finally {
                      setLiveBusy(false);
                    }
                  }}
                  style={[styles.saveRoundBtn, liveBusy && { opacity: 0.6 }]}
                >
                  <Text style={styles.saveRoundBtnText}>
                    {liveBusy ? 'STARTING...' : 'START LIVE BROADCAST'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={{ gap: 11, alignItems: 'center' }}>
                <Text style={styles.liveCodeBig}>{liveCode}</Text>
                <QrCodeSvg value={encodeLiveRoomQr(liveCode)} size={170} />
                <View style={[styles.liveSwitchRow, { width: '100%' }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.liveSwitchTitle}>Everyone Can Score</Text>
                  </View>
                  <Switch
                    value={liveAllowAnyone}
                    onValueChange={async (val) => {
                      setLiveAllowAnyone(val);
                      await toggleLiveRoomOpenScoring(liveCode, val).catch(() => {});
                    }}
                    trackColor={{ false: Colors.border, true: Colors.pineDim }}
                    thumbColor={liveAllowAnyone ? Colors.pine : Colors.textMuted}
                  />
                </View>
                <Pressable
                  onPress={() => {
                    setLiveModal(false);
                    router.push(`/live/${liveCode}`);
                  }}
                  style={[styles.saveRoundBtn, { width: '100%' }]}
                >
                  <Text style={styles.saveRoundBtnText}>OPEN LIVE BOARD</Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await closeLiveRoom(liveCode, round).catch(() => {});
                    setLiveCode(null);
                    setLiveMsg('Live broadcast stopped.');
                  }}
                  style={styles.liveStopBtn}
                >
                  <Text style={styles.liveStopText}>STOP LIVE BROADCAST</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  missingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  missingTitle: {
    fontFamily: Fonts.displayBold,
    color: Colors.ink,
    fontSize: 22,
  },
  primaryBtn: {
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 0,
  },
  primaryBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: Colors.tabBar,
    borderBottomWidth: 2,
    borderBottomColor: Colors.ink,
    gap: 8,
  },
  topIconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topCenter: {
    flex: 1,
  },
  topCourse: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 18,
    letterSpacing: 0.4,
  },
  topSub: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  topPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.ink,
  },
  topPillBtnActive: {
    backgroundColor: Colors.ink,
  },
  topPillText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  finishBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 0,
    backgroundColor: Colors.pine,
    borderWidth: 2,
    borderBottomWidth: 3.5,
    borderRightWidth: 2.5,
    borderColor: Colors.ink,
  },
  modeStrip: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modeSeg: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
  },
  modeSegActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  modeSegText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10.5,
    color: Colors.ink,
    letterSpacing: 0.5,
  },
  modeSegTextActive: {
    color: Colors.surface,
  },
  teeRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  teeLeftCompact: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  teeMetaRightCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  drawerBar: {
    flexDirection: 'row',
    gap: 7,
  },
  drawerBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.ink,
  },
  drawerBtnActive: {
    backgroundColor: Colors.ink,
  },
  drawerBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10.5,
    color: Colors.ink,
    letterSpacing: 0.5,
  },
  drawerBtnTextActive: {
    color: Colors.surface,
  },
  caddyDrawerCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    padding: 12,
    gap: 10,
  },
  openNoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    backgroundColor: Colors.bg,
  },
  openNoteBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    color: Colors.ink,
    letterSpacing: 0.5,
  },
  finishBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  modeBannerGold: {
    backgroundColor: Colors.goldDim,
    borderBottomWidth: 1.25,
    borderBottomColor: Colors.gold,
    paddingHorizontal: 14,
    paddingVertical: 6,
    alignItems: 'center',
  },
  modeBannerTextGold: {
    fontFamily: Fonts.monoBold,
    color: Colors.gold,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  modeBannerSub: {
    fontFamily: Fonts.mono,
    color: Colors.textPrimary,
    fontSize: 9,
    marginTop: 1,
  },
  modeBannerPine: {
    backgroundColor: Colors.pine,
    borderBottomWidth: 1.25,
    borderBottomColor: Colors.ink,
    paddingHorizontal: 14,
    paddingVertical: 6,
    alignItems: 'center',
  },
  modeBannerTextPine: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 10,
    letterSpacing: 0.7,
  },
  gridScroll: {
    padding: 16,
  },
  holeStripWrap: {
    backgroundColor: Colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  holeStrip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 6,
  },
  holeCell: {
    width: 36,
    height: 36,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  holeCellActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  holeCellBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3.5,
  },
  holeCellNum: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  holeCellNumActive: {
    color: Colors.surface,
  },
  content: {
    padding: 14,
    gap: 12,
    paddingBottom: 24,
  },
  teeSign: {
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRightWidth: 3,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 9,
    gap: 8,
  },
  teeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  teeSignLeft: {
    alignItems: 'center',
    paddingRight: 16,
  },
  teeHoleLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 9,
    letterSpacing: 1.2,
  },
  teeHoleNum: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 48,
    lineHeight: 48,
    fontVariant: ['tabular-nums'],
  },
  teeDivider: {
    width: 1.5,
    height: 52,
    backgroundColor: Colors.border,
    marginRight: 14,
  },
  teeSignRight: {
    flex: 1,
    gap: 6,
  },
  teeMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  parStamp: {
    backgroundColor: Colors.ink,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 0,
  },
  parAllPill: {
    backgroundColor: Colors.pineDim,
    borderWidth: 1.25,
    borderColor: Colors.pine,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 0,
  },
  parAllText: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  parStampText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  distStamp: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  pinStamp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
  },
  pinStampMapped: {
    borderColor: Colors.pine,
    backgroundColor: Colors.pineDim,
  },
  pinStampText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 9,
    letterSpacing: 0.4,
  },
  caddyStampSaved: {
    borderColor: Colors.gold,
    backgroundColor: Colors.goldDim,
  },
  caddyPreviewBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 0,
    backgroundColor: Colors.goldDim,
    borderWidth: 1,
    borderColor: Colors.gold,
  },
  caddyPreviewTag: {
    fontFamily: Fonts.monoBold,
    color: Colors.gold,
    fontSize: 9,
    letterSpacing: 0.6,
    marginTop: 1,
  },
  caddyPreviewText: {
    flex: 1,
    fontFamily: Fonts.sansMed,
    color: Colors.ink,
    fontSize: 11,
    lineHeight: 15,
  },
  caddieStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    flexWrap: 'wrap',
  },
  caddieLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 9,
    letterSpacing: 0.5,
  },
  caddieChip: {
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderLeftWidth: 3.5,
    borderRadius: 0,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  caddieChipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  caddieChipText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
  },
  playersSheet: {
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRightWidth: 3,
    borderColor: Colors.ink,
    overflow: 'hidden',
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 8,
  },
  playerMeta: {
    flex: 1,
  },
  playerName: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 18,
  },
  playerRunning: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tallyBtn: {
    width: 58,
    height: 58,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderBottomWidth: 5,
    borderRightWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tallyBtnPlus: {
    backgroundColor: Colors.accent,
  },
  tallyBtnPressed: {
    transform: [{ translateY: 2 }],
    borderBottomWidth: 1.5,
  },
  markCenter: {
    width: 78,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  scoreTag: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    letterSpacing: 0.6,
  },
  unplayedBox: {
    width: 74,
    height: 58,
    borderRadius: 0,
    borderWidth: 1.25,
    borderStyle: 'dashed',
    borderColor: Colors.textMuted,
    backgroundColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unplayedPar: {
    fontFamily: Fonts.displayBlack,
    color: Colors.textSecondary,
    fontSize: 22,
    lineHeight: 24,
  },
  unplayedHint: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 7.5,
    letterSpacing: 0.3,
  },
  matrixCard: {
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    overflow: 'hidden',
  },
  matrixHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.surfaceElevated,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  matrixTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  toggleMini: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.ink,
  },
  toggleMiniText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 9,
    letterSpacing: 0.5,
  },
  matrixBody: {
    padding: 12,
    gap: 9,
  },
  pSwitchChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pSwitchChipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  pSwitchText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 9,
  },
  mLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  mChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
  },
  mChipGood: {
    backgroundColor: Colors.pine,
    borderColor: Colors.ink,
  },
  mChipPenalty: {
    backgroundColor: Colors.danger,
    borderColor: Colors.ink,
  },
  mChipText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  mChipTextActive: {
    color: Colors.surface,
  },
  discTagChip: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderLeftWidth: 3.5,
    borderColor: Colors.border,
  },
  discTagChipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  discTagText: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 11,
  },
  bottomMatrixRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
    alignItems: 'flex-end',
  },
  obBox: {
    gap: 5,
  },
  obControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.bg,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.border,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  obBtn: {
    width: 26,
    height: 26,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  obVal: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 13,
    minWidth: 16,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  scrambleBox: {
    flex: 1,
    gap: 5,
  },
  scrambleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 9,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  scrambleText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 10,
    letterSpacing: 0.3,
  },
  driveBox: {
    width: 82,
    gap: 5,
  },
  throwInput: {
    fontFamily: Fonts.monoBold,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    paddingHorizontal: 8,
    paddingVertical: 7,
    fontSize: 12,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  bottomNav: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1.5,
    borderTopColor: Colors.ink,
    backgroundColor: Colors.tabBar,
  },
  bottomBtn: {
    flex: 1,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 14,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRightWidth: 2.5,
    borderColor: Colors.ink,
  },
  bottomBtnDisabled: {
    opacity: 0.35,
  },
  bottomBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 13.5,
    letterSpacing: 0.6,
  },
  bottomBtnPrimary: {
    flex: 1.5,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 0,
    backgroundColor: Colors.ink,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
  },
  bottomBtnFinish: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 0,
    backgroundColor: Colors.pine,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
  },
  bottomBtnPrimaryText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
    letterSpacing: 0.7,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(23,28,23,0.48)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderTopWidth: 2,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: Colors.ink,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 22,
    letterSpacing: 0.6,
  },
  finishStatsStrip: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    overflow: 'hidden',
  },
  finishStat: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  finishStatDivider: {
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  finishStatVal: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 26,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  finishStatLbl: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 9,
    letterSpacing: 0.5,
    marginTop: 2,
  },
  unplayedWarn: {
    fontFamily: Fonts.sansMed,
    color: Colors.accent,
    fontSize: 12,
    backgroundColor: Colors.accentDim,
    borderWidth: 1,
    borderColor: Colors.accent,
    borderRadius: 0,
    padding: 9,
  },
  notesInput: {
    fontFamily: Fonts.sans,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 74,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  finishBtnPair: {
    flexDirection: 'row',
    gap: 8,
  },
  fillParBtn: {
    flex: 1.3,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    paddingVertical: 13,
    borderRadius: 0,
    alignItems: 'center',
  },
  fillParBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  savePartialBtn: {
    flex: 1,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    paddingVertical: 13,
    borderRadius: 0,
    alignItems: 'center',
  },
  savePartialText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11,
  },
  saveRoundBtn: {
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    paddingVertical: 14,
    borderRadius: 0,
    alignItems: 'center',
    marginTop: 2,
  },
  saveRoundBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 13,
    letterSpacing: 0.9,
  },
  liveNoteText: {
    fontFamily: Fonts.sansMed,
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  liveSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  liveSwitchTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Colors.ink,
  },
  liveSwitchSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Colors.textMuted,
  },
  liveCodeBig: {
    fontFamily: Fonts.monoBold,
    fontSize: 32,
    letterSpacing: 5,
    color: Colors.accent,
  },
  liveStopBtn: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.danger,
    backgroundColor: Colors.doubleDim,
  },
  liveStopText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10.5,
    color: Colors.danger,
    letterSpacing: 0.6,
  },
});
