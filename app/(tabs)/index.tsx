import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  ChevronRight,
  Navigation,
  Plus,
  Radio,
  Settings2,
  Target,
  Trophy,
  User,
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
import { BrandMark } from '../../src/components/BrandMark';
import { CourseEditorModal } from '../../src/components/CourseEditorModal';
import { InstallAppBanner } from '../../src/components/InstallAppBanner';
import { PixelPerkCard } from '../../src/components/PixelPerkCard';
import { PlayerAvatar } from '../../src/components/PlayerAvatar';
import { ScoreBadge } from '../../src/components/ScoreBadge';
import { SfBayWindStrip } from '../../src/components/SfBayWindStrip';
import { useAuth } from '../../src/context/AuthContext';
import { useOpenFlight } from '../../src/context/OpenFlightContext';
import { isValidRoomCode, normalizeRoomCode } from '../../src/engine/liveRoomEngine';
import { findMatchingPlayer } from '../../src/engine/statsEngine';
import {
  Colors,
  formatDistance,
  formatRelativeScore,
  formatShortDate,
} from '../../src/theme/colors';
import { Fonts } from '../../src/theme/typography';
import { Course, GameMode } from '../../src/types/models';
import { selectHaptic, successHaptic } from '../../src/utils/haptics';

const GAME_MODES: Array<{ key: GameMode; label: string }> = [
  { key: 'stroke', label: 'STROKE' },
  { key: 'skins', label: 'SKINS' },
  { key: 'match', label: 'MATCH' },
  { key: 'doubles', label: 'DOUBLES' },
];

const SKIN_VALUES = [1, 2, 5, 10];
const ONBOARDED_KEY = 'ufree:v1:onboarded';

export default function PlayScreen() {
  const router = useRouter();
  const {
    state,
    activeRound,
    importNotice,
    dismissImportNotice,
    startRound,
    saveCourse,
    deleteCourse,
    updateSettings,
  } = useOpenFlight();
  const { profile } = useAuth();

  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [pixelClaimed, setPixelClaimed] = useState(false);
  const [quickName, setQuickName] = useState(
    state.settings.primaryPlayerName === 'Alex' ? '' : state.settings.primaryPlayerName
  );

  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    state.courses[0]?.id ?? ''
  );
  const [selectedLayoutId, setSelectedLayoutId] = useState<string>(
    state.courses[0]?.layouts[0]?.id ?? ''
  );
  const [extraPlayers, setExtraPlayers] = useState<string[]>([]);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [gameMode, setGameMode] = useState<GameMode>('stroke');
  const [skinValue, setSkinValue] = useState<number>(state.settings.defaultSkinValue || 1);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string | undefined>(undefined);
  const [trackTelemetry, setTrackTelemetry] = useState(
    state.settings.defaultTrackTelemetry
  );
  const [editorVisible, setEditorVisible] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [liveJoinModal, setLiveJoinModal] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinErr, setJoinErr] = useState('');

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(ONBOARDED_KEY)
      .then((val) => {
        if (alive) setOnboarded(val === '1');
      })
      .catch(() => {
        if (alive) setOnboarded(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const dismissOnboarding = () => {
    setOnboarded(true);
    AsyncStorage.setItem(ONBOARDED_KEY, '1').catch(() => {});
  };

  const selectedCourse = useMemo(
    () => state.courses.find((c) => c.id === selectedCourseId) ?? state.courses[0],
    [state.courses, selectedCourseId]
  );

  const selectedLayout = useMemo(
    () =>
      selectedCourse?.layouts.find((l) => l.id === selectedLayoutId) ??
      selectedCourse?.layouts[0],
    [selectedCourse, selectedLayoutId]
  );

  const recentRounds = useMemo(
    () => state.rounds.filter((r) => r.status === 'completed').slice(0, 3),
    [state.rounds]
  );

  const cardPlayers = useMemo(() => {
    const primary = state.settings.primaryPlayerName.trim() || 'Player 1';
    return [primary, ...extraPlayers.filter((p) => p.toLowerCase() !== primary.toLowerCase())];
  }, [state.settings.primaryPlayerName, extraPlayers]);

  const toggleSavedPlayer = (name: string) => {
    selectHaptic();
    setExtraPlayers((prev) =>
      prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]
    );
  };

  const handleAddCardmate = () => {
    const cleaned = newPlayerName.trim();
    if (!cleaned) return;
    if (cleaned.toLowerCase() === state.settings.primaryPlayerName.trim().toLowerCase()) {
      setNewPlayerName('');
      return;
    }
    if (!extraPlayers.some((p) => p.toLowerCase() === cleaned.toLowerCase())) {
      setExtraPlayers((prev) => [...prev, cleaned]);
    }
    setNewPlayerName('');
    selectHaptic();
  };

  const handleQuickPlayNow = () => {
    if (!selectedCourse || !selectedLayout) return;
    const effectiveName =
      quickName.trim() || state.settings.primaryPlayerName.trim() || 'Player 1';
    if (quickName.trim() && effectiveName !== state.settings.primaryPlayerName) {
      updateSettings({ primaryPlayerName: effectiveName });
    }
    dismissOnboarding();
    const roundId = startRound({
      courseId: selectedCourse.id,
      layoutId: selectedLayout.id,
      playerNames: [effectiveName],
      trackTelemetry,
      gameMode: 'stroke',
      skinValue,
      leagueId: selectedLeagueId,
    });
    if (roundId) {
      successHaptic();
      router.push(`/round/${roundId}`);
    }
  };

  const handleQuickProfile = () => {
    if (quickName.trim()) {
      updateSettings({ primaryPlayerName: quickName.trim() });
    }
    dismissOnboarding();
    router.push('/profile');
  };

  const handleStartRound = () => {
    if (!selectedCourse || !selectedLayout) return;
    dismissOnboarding();
    const roundId = startRound({
      courseId: selectedCourse.id,
      layoutId: selectedLayout.id,
      playerNames: cardPlayers,
      trackTelemetry,
      gameMode,
      skinValue,
      leagueId: selectedLeagueId,
    });
    if (roundId) {
      successHaptic();
      router.push(`/round/${roundId}`);
    }
  };

  const handleSaveNewCourse = (course: Course) => {
    saveCourse(course);
    setSelectedCourseId(course.id);
    setSelectedLayoutId(course.layouts[0]?.id ?? '');
  };

  const totalPar = selectedLayout?.holes.reduce((s, h) => s + h.par, 0) ?? 54;
  const totalDist = selectedLayout?.holes.reduce((s, h) => s + h.distanceFt, 0) ?? 0;
  const activePrimary = activeRound
    ? findMatchingPlayer(activeRound, state.settings.primaryPlayerName) ??
      activeRound.players[0]
    : null;
  const activeThru = activePrimary
    ? activePrimary.holes.filter((h) => h.strokes > 0).length
    : 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Editorial Masthead */}
        <View style={styles.masthead}>
          <View style={styles.brandRow}>
            <BrandMark size={30} />
            <Text style={styles.brand}>uFree</Text>
            <View style={styles.sfBadge}>
              <Text style={styles.sfBadgeText}>SF</Text>
            </View>
            {pixelClaimed && (
              <View style={styles.pixelMastBadge}>
                <Text style={styles.pixelMastBadgeText}>PIXEL</Text>
              </View>
            )}
          </View>
          <View style={styles.mastheadActions}>
            <Pressable
              onPress={() => router.push('/profile')}
              style={[
                styles.transferBtn,
                profile && { borderColor: Colors.ink, backgroundColor: Colors.pineDim },
              ]}
            >
              {profile ? (
                <PlayerAvatar
                  displayName={profile.displayName}
                  avatarColor={profile.avatarColor}
                  avatarDataUrl={profile.avatarDataUrl}
                  size={18}
                  borderRadius={0}
                  borderWidth={1}
                  fontSize={8.5}
                />
              ) : (
                <User size={14} color={Colors.ink} />
              )}
              <Text style={styles.transferBtnText}>
                {profile ? `@${profile.handle.slice(0, 8).toUpperCase()}` : 'PROFILE'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/transfer')}
              style={styles.transferBtn}
            >
              <Settings2 size={14} color={Colors.ink} />
              <Text style={styles.transferBtnText}>DATA</Text>
            </Pressable>
          </View>
        </View>

        {/* Mobile PWA 1-Tap Install Banner (Web only) */}
        <InstallAppBanner />

        {/* Google Pixel Bay Perks Card (Auto-detected Pixel or ?pixel=1 preview) */}
        <PixelPerkCard onClaimed={() => setPixelClaimed(true)} />

        {/* CSV Handoff Auto-Import Confirmation Banner */}
        {importNotice && (
          <View style={styles.importNoticeBanner}>
            <Text style={styles.importNoticeText}>{importNotice}</Text>
            <Pressable
              onPress={dismissImportNotice}
              accessibilityLabel="Dismiss import notice"
              hitSlop={8}
              style={styles.importNoticeClose}
            >
              <X size={15} color={Colors.pine} strokeWidth={2.5} />
            </Pressable>
          </View>
        )}

        {/* First-Time 1-Tap Welcome Hook Card */}
        {onboarded === false && state.rounds.length === 0 && !activeRound && (
          <View style={styles.welcomeCard}>
            <View style={styles.welcomeTopRow}>
              <View style={styles.welcomeTag}>
                <Text style={styles.welcomeTagText}>SAN FRANCISCO · 100% FREE FOREVER</Text>
              </View>
              <Pressable
                onPress={dismissOnboarding}
                accessibilityLabel="Dismiss welcome"
                hitSlop={8}
                style={styles.welcomeClose}
              >
                <X size={16} color={Colors.ink} strokeWidth={2.5} />
              </Pressable>
            </View>
            <Text style={styles.welcomeTitle}>TEE OFF IN SF · 1 TAP</Text>
            <Text style={styles.welcomeSub}>
              Golden Gate Park to the Bay. Zero paywalls. Offline ready.
            </Text>
            <TextInput
              style={styles.welcomeInput}
              value={quickName}
              onChangeText={setQuickName}
              placeholder="Your name (optional)"
              placeholderTextColor={Colors.textMuted}
              maxLength={40}
              returnKeyType="done"
            />
            <View style={styles.welcomeBtnRow}>
              <Pressable
                onPress={handleQuickPlayNow}
                style={({ pressed }) => [
                  styles.welcomePlayBtn,
                  pressed && { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
                ]}
              >
                <Text style={styles.welcomePlayText}>PLAY NOW</Text>
                <ArrowRight size={16} color={Colors.surface} strokeWidth={2.5} />
              </Pressable>
              <Pressable
                onPress={handleQuickProfile}
                style={({ pressed }) => [
                  styles.welcomeProfileBtn,
                  pressed && { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
                ]}
              >
                <Text style={styles.welcomeProfileText}>FREE PROFILE</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Active Round Ticket (Instant Resume Above the Fold) */}
        {activeRound && activePrimary && (
          <Pressable
            onPress={() => router.push(`/round/${activeRound.id}`)}
            style={({ pressed }) => [
              styles.activeTicket,
              pressed && { transform: [{ translateY: 2 }] },
            ]}
          >
            <View style={styles.activeLeft}>
              <Text style={styles.activeEyebrow}>
                IN PLAY · THRU {activeThru}/{activePrimary.holes.length}
              </Text>
              <Text style={styles.activeCourse} numberOfLines={1}>
                {activeRound.courseName}
              </Text>
              <Text style={styles.activeMeta}>
                {(activeRound.gameMode ?? 'stroke').toUpperCase()} ·{' '}
                {activeThru > 0 ? formatRelativeScore(activePrimary.relativeScore) : 'E'}
              </Text>
            </View>
            <View style={styles.resumeArrow}>
              <ArrowRight size={20} color={Colors.surface} strokeWidth={2.5} />
            </View>
          </Pressable>
        )}

        {/* Live SF Bay Pacific Wind Telemetry Strip */}
        <SfBayWindStrip
          courseName={selectedCourse?.name ?? 'Golden Gate Park DGC'}
          coord={selectedCourse?.centerCoord}
        />

        {/* 01 — COURSE */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionIndex}>01 — COURSE & LAYOUT</Text>
            <Pressable
              onPress={() => setEditorVisible(true)}
              style={styles.inlineBtn}
            >
              <Plus size={13} color={Colors.ink} strokeWidth={2.5} />
              <Text style={styles.inlineBtnText}>NEW</Text>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.courseStrip}
          >
            {state.courses.map((course) => {
              const active = course.id === selectedCourse?.id;
              const l0 = course.layouts[0];
              const par = l0?.holes.reduce((s, h) => s + h.par, 0) ?? 0;
              return (
                <Pressable
                  key={course.id}
                  onPress={() => {
                    selectHaptic();
                    setSelectedCourseId(course.id);
                    setSelectedLayoutId(course.layouts[0]?.id ?? '');
                  }}
                  style={[styles.courseTab, active && styles.courseTabActive]}
                >
                  <Text
                    style={[styles.courseTabName, active && styles.courseTabNameActive]}
                    numberOfLines={1}
                  >
                    {course.name}
                  </Text>
                  <Text
                    style={[styles.courseTabMeta, active && { color: Colors.surfaceElevated }]}
                    numberOfLines={1}
                  >
                    {course.location} · PAR {par}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {selectedCourse && selectedLayout && (
            <View style={styles.layoutRow}>
              {selectedCourse.layouts.map((layout) => {
                const active = layout.id === selectedLayout.id;
                const par = layout.holes.reduce((s, h) => s + h.par, 0);
                return (
                  <Pressable
                    key={layout.id}
                    onPress={() => {
                      selectHaptic();
                      setSelectedLayoutId(layout.id);
                    }}
                    style={[styles.layoutTag, active && styles.layoutTagActive]}
                  >
                    <Text style={[styles.layoutTagText, active && styles.layoutTagTextActive]}>
                      {layout.name.toUpperCase()} · {layout.holes.length}H · P{par}
                    </Text>
                  </Pressable>
                );
              })}
              <View style={styles.distSpecPill}>
                <Text style={styles.distSpecText}>
                  {formatDistance(totalDist, state.settings.distanceUnit).toUpperCase()}
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Collapsible Card & Options Summary Strip */}
        <Pressable
          onPress={() => {
            selectHaptic();
            setOptionsOpen((v) => !v);
          }}
          style={styles.optionsSummaryBar}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.optionsSummaryLabel}>CARD &amp; OPTIONS</Text>
            <Text style={styles.optionsSummaryValue} numberOfLines={1}>
              {cardPlayers.length} PLAYER{cardPlayers.length === 1 ? '' : 'S'} ·{' '}
              {gameMode.toUpperCase()} · {trackTelemetry ? 'SHOT LOG ON' : 'SIMPLE SCORE'}
            </Text>
          </View>
          <Text style={styles.optionsSummaryToggle}>{optionsOpen ? 'HIDE' : 'EDIT'}</Text>
        </Pressable>

        {optionsOpen && (
          <>
        {/* 02 — CARD */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionIndex}>02 — CARD ({cardPlayers.length})</Text>
          </View>

          <View style={styles.playerWrap}>
            <View style={[styles.playerStamp, styles.playerStampPrimary]}>
              <Text style={styles.playerStampPrimaryText}>
                {state.settings.primaryPlayerName.toUpperCase()}
              </Text>
            </View>
            {state.settings.savedPlayers
              .filter(
                (p) =>
                  p.toLowerCase() !==
                  state.settings.primaryPlayerName.trim().toLowerCase()
              )
              .slice(0, 8)
              .map((name) => {
                const selected = extraPlayers.includes(name);
                return (
                  <Pressable
                    key={name}
                    onPress={() => toggleSavedPlayer(name)}
                    style={[styles.playerStamp, selected && styles.playerStampActive]}
                  >
                    <Text
                      style={[
                        styles.playerStampText,
                        selected && styles.playerStampTextActive,
                      ]}
                    >
                      {name.toUpperCase()}
                    </Text>
                  </Pressable>
                );
              })}
            {extraPlayers
              .filter((p) => !state.settings.savedPlayers.includes(p))
              .map((name) => (
                <Pressable
                  key={name}
                  onPress={() => toggleSavedPlayer(name)}
                  style={[styles.playerStamp, styles.playerStampActive]}
                >
                  <Text style={styles.playerStampTextActive}>{name.toUpperCase()}</Text>
                </Pressable>
              ))}
          </View>

          <View style={styles.addRow}>
            <TextInput
              style={styles.addInput}
              placeholder="Add cardmate..."
              placeholderTextColor={Colors.textMuted}
              value={newPlayerName}
              onChangeText={setNewPlayerName}
              onSubmitEditing={handleAddCardmate}
              returnKeyType="done"
            />
            <Pressable onPress={handleAddCardmate} style={styles.addBtn}>
              <Text style={styles.addBtnText}>ADD</Text>
            </Pressable>
          </View>
        </View>

        {/* 03 — FORMAT & LOGGING */}
        <View style={styles.section}>
          <Text style={styles.sectionIndex}>03 — FORMAT & LOGGING</Text>
          <View style={styles.modeRow}>
            {GAME_MODES.map((m) => {
              const active = gameMode === m.key;
              return (
                <Pressable
                  key={m.key}
                  onPress={() => {
                    selectHaptic();
                    setGameMode(m.key);
                  }}
                  style={[styles.modeChip, active && styles.modeChipActive]}
                >
                  <Text style={[styles.modeText, active && styles.modeTextActive]}>
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {gameMode === 'skins' && (
            <View style={styles.skinRow}>
              <Text style={styles.skinLabel}>VALUE / SKIN:</Text>
              {SKIN_VALUES.map((v) => {
                const active = skinValue === v;
                return (
                  <Pressable
                    key={v}
                    onPress={() => setSkinValue(v)}
                    style={[styles.skinChip, active && styles.skinChipActive]}
                  >
                    <Text style={[styles.skinChipText, active && { color: Colors.surface }]}>
                      ${v}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {(gameMode === 'skins' || gameMode === 'match') && cardPlayers.length < 2 && (
            <Text style={styles.modeHint}>
              Add at least one cardmate above to track {gameMode.toUpperCase()} scoring.
            </Text>
          )}

          {state.leagues.length > 0 && (
            <View style={styles.skinRow}>
              <Text style={styles.skinLabel}>LEAGUE:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                <Pressable
                  onPress={() => setSelectedLeagueId(undefined)}
                  style={[styles.skinChip, selectedLeagueId === undefined && styles.modeChipActive]}
                >
                  <Text style={[styles.skinChipText, selectedLeagueId === undefined && { color: Colors.surface }]}>
                    NONE
                  </Text>
                </Pressable>
                {state.leagues.map((l) => {
                  const active = selectedLeagueId === l.id;
                  return (
                    <Pressable
                      key={l.id}
                      onPress={() => setSelectedLeagueId(l.id)}
                      style={[styles.skinChip, active && styles.modeChipActive]}
                    >
                      <Text style={[styles.skinChipText, active && { color: Colors.surface }]}>
                        {l.name.toUpperCase()}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          <View style={styles.toggleStrip}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleTitle}>Shot & Disc Tracking</Text>
              <Text style={styles.toggleSub}>
                Fairway, C1X/C2 putt, OB, scramble & disc thrown
              </Text>
            </View>
            <Switch
              value={trackTelemetry}
              onValueChange={(val) => {
                selectHaptic();
                setTrackTelemetry(val);
              }}
              trackColor={{ false: Colors.border, true: Colors.pineDim }}
              thumbColor={trackTelemetry ? Colors.pine : Colors.textMuted}
            />
          </View>
        </View>
          </>
        )}

        {/* Mechanical Primary CTA */}
        <Pressable
          onPress={handleStartRound}
          disabled={!selectedCourse || !selectedLayout}
          style={({ pressed }) => [
            styles.startBtn,
            pressed && styles.startBtnPressed,
          ]}
        >
          <Text style={styles.startBtnText}>
            TEE OFF · {gameMode === 'stroke' ? `PAR ${totalPar}` : gameMode.toUpperCase()}
          </Text>
          <ArrowRight size={20} color={Colors.surface} strokeWidth={2.5} />
        </Pressable>

        {/* Quick Field Tools Strip */}
        <View style={styles.toolsRow}>
          <Pressable
            onPress={() => router.push('/tools/measure')}
            style={({ pressed }) => [styles.toolCard, pressed && { opacity: 0.8 }]}
          >
            <Navigation size={15} color={Colors.accent} />
            <Text style={styles.toolTitle} numberOfLines={1}>GPS</Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/tools/practice')}
            style={({ pressed }) => [styles.toolCard, pressed && { opacity: 0.8 }]}
          >
            <Target size={15} color={Colors.pine} />
            <Text style={styles.toolTitle} numberOfLines={1}>PUTT</Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/leagues')}
            style={({ pressed }) => [styles.toolCard, pressed && { opacity: 0.8 }]}
          >
            <Trophy size={15} color={Colors.gold} />
            <Text style={styles.toolTitle} numberOfLines={1}>LEAGUES</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setJoinErr('');
              setLiveJoinModal(true);
            }}
            style={({ pressed }) => [styles.toolCard, pressed && { opacity: 0.8 }]}
          >
            <Radio size={15} color={Colors.accent} />
            <Text style={styles.toolTitle} numberOfLines={1}>LIVE</Text>
          </Pressable>
        </View>

        {/* Recent Ledger */}
        <View style={styles.ledgerSection}>
          <View style={styles.ledgerHeader}>
            <Text style={styles.sectionIndex}>RECENT LEDGER</Text>
            {recentRounds.length > 0 && (
              <Pressable onPress={() => router.push('/(tabs)/history')}>
                <Text style={styles.ledgerLink}>ALL ROUNDS</Text>
              </Pressable>
            )}
          </View>

          {recentRounds.length === 0 ? (
            <Pressable
              onPress={() => router.push('/transfer')}
              style={styles.importStrip}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.importTitle}>Bring scorecards to uFree</Text>
                <Text style={styles.importSub}>
                  Import your CSV file directly on this device.
                </Text>
              </View>
              <ChevronRight size={18} color={Colors.accent} strokeWidth={2.5} />
            </Pressable>
          ) : (
            <View style={styles.ledgerTable}>
              {recentRounds.map((r, idx) => {
                const player =
                  findMatchingPlayer(r, state.settings.primaryPlayerName) ?? r.players[0];
                if (!player) return null;
                return (
                  <Pressable
                    key={r.id}
                    onPress={() => router.push(`/round/summary/${r.id}`)}
                    style={[
                      styles.ledgerRow,
                      idx === recentRounds.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={styles.ledgerRowLeft}>
                      <Text style={styles.ledgerCourse} numberOfLines={1}>
                        {r.courseName}
                      </Text>
                      <Text style={styles.ledgerMeta}>
                        {formatShortDate(r.startedAt).toUpperCase()} · {r.layoutName.toUpperCase()}
                        {r.gameMode && r.gameMode !== 'stroke' ? ` · ${r.gameMode.toUpperCase()}` : ''}
                      </Text>
                    </View>
                    <View style={styles.ledgerRowRight}>
                      {player.roundRating !== undefined && (
                        <Text style={styles.ledgerRating}>{player.roundRating}</Text>
                      )}
                      <ScoreBadge relativeScore={player.relativeScore} size="sm" />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <CourseEditorModal
        visible={editorVisible}
        onClose={() => setEditorVisible(false)}
        onSave={handleSaveNewCourse}
        onDelete={deleteCourse}
      />

      {/* Join Live Scorecard Modal */}
      <Modal
        visible={liveJoinModal}
        transparent
        animationType="fade"
        onRequestClose={() => setLiveJoinModal(false)}
      >
        <View style={styles.liveBackdrop}>
          <View style={styles.liveCard}>
            <View style={styles.liveHead}>
              <Text style={styles.liveTitle}>JOIN LIVE SCORECARD</Text>
              <Pressable onPress={() => setLiveJoinModal(false)}>
                <X size={20} color={Colors.ink} />
              </Pressable>
            </View>
            <Text style={styles.liveHint}>
              Enter the 6-character code from your cardmate&apos;s LIVE button to watch or co-score in real time.
            </Text>
            <TextInput
              style={styles.liveInput}
              placeholder="e.g. K7P4RM"
              placeholderTextColor={Colors.textMuted}
              value={joinCode}
              onChangeText={(txt) => {
                setJoinCode(normalizeRoomCode(txt));
                setJoinErr('');
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={14}
            />
            {joinErr ? <Text style={styles.liveErr}>{joinErr}</Text> : null}
            <Pressable
              onPress={() => {
                const cleaned = normalizeRoomCode(joinCode);
                if (!isValidRoomCode(cleaned)) {
                  setJoinErr('Enter a valid 6-character room code (A–Z, 2–9).');
                  return;
                }
                setLiveJoinModal(false);
                setJoinCode('');
                router.push(`/live/${cleaned}`);
              }}
              style={styles.liveGoBtn}
            >
              <Text style={styles.liveGoText}>OPEN LIVE BOARD</Text>
            </Pressable>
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
  container: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 15,
  },
  masthead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
    borderBottomWidth: 2,
    borderBottomColor: Colors.ink,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mastheadActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniAvatar: {
    width: 16,
    height: 16,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniAvatarText: {
    fontFamily: Fonts.displayBlack,
    color: Colors.surface,
    fontSize: 8.5,
  },
  brand: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 28,
    letterSpacing: 0.8,
  },
  sfBadge: {
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 5,
    paddingVertical: 2,
    marginLeft: 2,
  },
  sfBadgeText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  pixelMastBadge: {
    backgroundColor: '#4285F4',
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  pixelMastBadgeText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 8.5,
    letterSpacing: 0.4,
  },
  transferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  transferBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  toolsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  toolCard: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    borderRightWidth: 2.5,
    borderRadius: 0,
    paddingHorizontal: 6,
    paddingVertical: 10,
  },
  optionsSummaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: 50,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderLeftWidth: 5,
    borderBottomWidth: 3,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  optionsSummaryLabel: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textMuted,
    letterSpacing: 0.7,
  },
  optionsSummaryValue: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Colors.ink,
    marginTop: 1,
  },
  optionsSummaryToggle: {
    fontFamily: Fonts.monoBold,
    fontSize: 10.5,
    color: Colors.accent,
    letterSpacing: 0.6,
  },
  toolTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 9.5,
    letterSpacing: 0.5,
    marginTop: 2,
  },
  toolSub: {
    fontFamily: Fonts.sans,
    color: Colors.textMuted,
    fontSize: 9.5,
  },
  activeTicket: {
    backgroundColor: Colors.accent,
    borderRadius: 0,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderBottomWidth: 5,
    borderRightWidth: 3.5,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeLeft: {
    flex: 1,
    gap: 1,
  },
  activeEyebrow: {
    fontFamily: Fonts.monoBold,
    color: '#FDE8DF',
    fontSize: 10,
    letterSpacing: 0.9,
  },
  activeCourse: {
    fontFamily: Fonts.displayBold,
    color: Colors.surface,
    fontSize: 22,
    letterSpacing: 0.2,
  },
  activeMeta: {
    fontFamily: Fonts.mono,
    color: '#FDE8DF',
    fontSize: 11,
  },
  resumeArrow: {
    paddingLeft: 10,
  },
  section: {
    gap: 9,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionIndex: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 11,
    letterSpacing: 0.9,
  },
  inlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    backgroundColor: Colors.surface,
  },
  inlineBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  courseStrip: {
    gap: 8,
    paddingRight: 4,
  },
  courseTab: {
    width: 196,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 3,
  },
  courseTabActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  courseTabName: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 14,
  },
  courseTabNameActive: {
    color: Colors.surface,
  },
  courseTabMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 9.2,
    letterSpacing: 0.1,
  },
  layoutRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    alignItems: 'center',
  },
  layoutTag: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  layoutTagActive: {
    backgroundColor: Colors.pineDim,
    borderColor: Colors.pine,
    borderWidth: 1.5,
  },
  layoutTagText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  layoutTagTextActive: {
    color: Colors.pine,
  },
  distSpecPill: {
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  distSpecText: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 10,
  },
  playerWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  playerStamp: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
  },
  playerStampPrimary: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  playerStampActive: {
    backgroundColor: Colors.pineDim,
    borderColor: Colors.pine,
  },
  playerStampPrimaryText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  playerStampText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  playerStampTextActive: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
  },
  addInput: {
    flex: 1,
    fontFamily: Fonts.sansMed,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  addBtn: {
    paddingHorizontal: 16,
    borderRadius: 0,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  modeChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  modeChipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  modeText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  modeTextActive: {
    color: Colors.surface,
  },
  skinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  skinLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 10,
  },
  skinChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  skinChipActive: {
    backgroundColor: Colors.gold,
    borderColor: Colors.ink,
  },
  skinChipText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textPrimary,
    fontSize: 11,
  },
  modeHint: {
    fontFamily: Fonts.sans,
    color: Colors.accent,
    fontSize: 12,
  },
  toggleStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  toggleTitle: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 14,
  },
  toggleSub: {
    fontFamily: Fonts.sans,
    color: Colors.textMuted,
    fontSize: 11,
    marginTop: 1,
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: Colors.accent,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderBottomWidth: 5,
    borderRightWidth: 3.5,
    paddingVertical: 15,
    borderRadius: 0,
  },
  startBtnPressed: {
    transform: [{ translateY: 2 }],
    borderBottomWidth: 2,
  },
  startBtnText: {
    fontFamily: Fonts.displayBlack,
    color: Colors.surface,
    fontSize: 22,
    letterSpacing: 1,
  },
  ledgerSection: {
    gap: 10,
  },
  ledgerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ledgerLink: {
    fontFamily: Fonts.monoBold,
    color: Colors.accent,
    fontSize: 10,
    letterSpacing: 0.7,
  },
  importStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderLeftWidth: 4,
    borderLeftColor: Colors.accent,
    borderRadius: 0,
    padding: 14,
  },
  importTitle: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 14,
  },
  importSub: {
    fontFamily: Fonts.sans,
    color: Colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  ledgerTable: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 10,
  },
  ledgerRowLeft: {
    flex: 1,
  },
  ledgerCourse: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 14,
  },
  ledgerMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 10,
    marginTop: 2,
    letterSpacing: 0.3,
  },
  ledgerRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ledgerRating: {
    fontFamily: Fonts.monoBold,
    color: Colors.sky,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  liveBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(23,28,23,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  liveCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.surface,
    borderWidth: 1.75,
    borderColor: Colors.ink,
    borderBottomWidth: 4,
    borderRadius: 0,
    padding: 16,
    gap: 11,
  },
  liveHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  liveTitle: {
    fontFamily: Fonts.displayBlack,
    fontSize: 22,
    color: Colors.ink,
    letterSpacing: 0.5,
  },
  liveHint: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  liveInput: {
    fontFamily: Fonts.monoBold,
    fontSize: 22,
    letterSpacing: 3,
    textAlign: 'center',
    color: Colors.ink,
    backgroundColor: Colors.bg,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  liveErr: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.danger,
  },
  liveGoBtn: {
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    borderRadius: 0,
    paddingVertical: 12,
    alignItems: 'center',
  },
  importNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: Colors.pineDim,
    borderWidth: 2,
    borderColor: Colors.pine,
    borderBottomWidth: 4,
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  importNoticeText: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: Colors.pine,
    lineHeight: 17,
  },
  importNoticeClose: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.25,
    borderColor: Colors.pine,
    borderRadius: 0,
    backgroundColor: Colors.surface,
  },
  welcomeCard: {
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderRightWidth: 3,
    borderColor: Colors.ink,
    borderTopColor: Colors.accent,
    borderRadius: 0,
    padding: 14,
    gap: 10,
  },
  welcomeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  welcomeTag: {
    backgroundColor: Colors.pineDim,
    borderWidth: 1.25,
    borderColor: Colors.pine,
    borderRadius: 0,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  welcomeTagText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.pine,
    letterSpacing: 0.7,
  },
  welcomeClose: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    backgroundColor: Colors.bg,
  },
  welcomeTitle: {
    fontFamily: Fonts.displayBlack,
    fontSize: 26,
    lineHeight: 28,
    color: Colors.ink,
    letterSpacing: 0.6,
  },
  welcomeSub: {
    fontFamily: Fonts.sansMed,
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: -5,
  },
  welcomeInput: {
    minHeight: 42,
    fontFamily: Fonts.sansMed,
    fontSize: 14,
    color: Colors.ink,
    backgroundColor: Colors.bg,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  welcomeBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  welcomePlayBtn: {
    flex: 1.25,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.accent,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRightWidth: 3,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 12,
  },
  welcomePlayText: {
    fontFamily: Fonts.monoBold,
    fontSize: 12,
    color: Colors.surface,
    letterSpacing: 0.7,
  },
  welcomeProfileBtn: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRightWidth: 3,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 10,
  },
  welcomeProfileText: {
    fontFamily: Fonts.monoBold,
    fontSize: 11.5,
    color: Colors.ink,
    letterSpacing: 0.6,
  },
  liveGoText: {
    fontFamily: Fonts.monoBold,
    fontSize: 12,
    color: Colors.surface,
    letterSpacing: 0.7,
  },
});
