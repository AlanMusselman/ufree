import { useRouter } from 'expo-router';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Cloud,
  Download,
  FileJson,
  FileSpreadsheet,
  RefreshCcw,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../src/context/AuthContext';
import { useOpenFlight } from '../src/context/OpenFlightContext';
import { SAMPLE_UFREE_CSV } from '../src/data/seedData';
import { exportRoundsToUFreeCsv, parseUFreeCsv } from '../src/engine/ufreeCsv';
import { Colors } from '../src/theme/colors';
import { Fonts } from '../src/theme/typography';
import { ThrowHand, UFreeImportPreview } from '../src/types/models';
import { exportTextFile, pickTextFile } from '../src/utils/fileIO';
import { selectHaptic, successHaptic } from '../src/utils/haptics';

const HANDS: ThrowHand[] = ['RHBH', 'LHBH', 'RHFH', 'LHFH'];

export default function TransferScreen() {
  const router = useRouter();
  const {
    state,
    importUFreeRounds,
    importJsonBackup,
    updateSettings,
    resetAllData,
  } = useOpenFlight();
  const { profile, configured } = useAuth();

  const [preview, setPreview] = useState<UFreeImportPreview | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<string>(
    state.settings.primaryPlayerName
  );
  const [pasteModal, setPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const stageCsv = (raw: string, label: string) => {
    const parsed = parseUFreeCsv(raw, state.rounds);
    setPreview(parsed);
    if (parsed.discoveredPlayers.length > 0) {
      const matchExisting = parsed.discoveredPlayers.find(
        (p) =>
          p.trim().toLowerCase() ===
          state.settings.primaryPlayerName.trim().toLowerCase()
      );
      setSelectedPlayer(matchExisting ?? parsed.discoveredPlayers[0]);
    }
    if (parsed.rounds.length === 0 && parsed.skippedDuplicates === 0) {
      setFeedback({
        kind: 'err',
        text: parsed.warnings[0] ?? `No rounds detected in ${label}.`,
      });
    } else {
      setFeedback({
        kind: 'ok',
        text: `Ready: ${parsed.rounds.length} new round(s) parsed from ${label}.`,
      });
    }
  };

  const handlePickCsv = async () => {
    try {
      const picked = await pickTextFile([
        'text/csv',
        'text/comma-separated-values',
        'text/plain',
        '*/*',
      ]);
      if (!picked) return;
      stageCsv(picked.content, picked.name);
    } catch {
      setFeedback({ kind: 'err', text: 'Could not read selected CSV file.' });
    }
  };

  const handleTryDemo = () => {
    selectHaptic();
    stageCsv(SAMPLE_UFREE_CSV, '12-Round Sample CSV');
  };

  const handleConfirmImport = () => {
    if (!preview || preview.rounds.length === 0) return;
    const result = importUFreeRounds(preview, selectedPlayer);
    successHaptic();
    setPreview(null);
    setFeedback({
      kind: 'ok',
      text: `Imported ${result.addedRounds} round(s) and ${result.addedCourses} new course(s).`,
    });
  };

  const handleExportCsv = async () => {
    const csv = exportRoundsToUFreeCsv(state.rounds);
    const res = await exportTextFile(
      `ufree-scorecards-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv'
    );
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleExportJson = async () => {
    const json = JSON.stringify(state, null, 2);
    const res = await exportTextFile(
      `ufree-backup-${new Date().toISOString().slice(0, 10)}.json`,
      json,
      'application/json'
    );
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleImportJson = async () => {
    try {
      const picked = await pickTextFile(['application/json', 'text/plain', '*/*']);
      if (!picked) return;
      const res = importJsonBackup(picked.content);
      setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
      if (res.ok) successHaptic();
    } catch {
      setFeedback({ kind: 'err', text: 'Could not read JSON backup file.' });
    }
  };

  const handleReset = () => {
    const doReset = () => {
      resetAllData();
      setPreview(null);
      setFeedback({ kind: 'ok', text: 'Local data reset to starter courses & bag.' });
    };
    if (Platform.OS === 'web') {
      doReset();
      return;
    }
    Alert.alert(
      'Reset Local Data',
      'Delete all rounds, throws, practice logs, and custom courses stored on this device?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reset', style: 'destructive', onPress: doReset },
      ]
    );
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
        <Text style={styles.topTitle}>TRANSFER & SETTINGS</Text>
        <View style={styles.iconBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {feedback && (
          <View
            style={[
              styles.banner,
              feedback.kind === 'err' ? styles.bannerErr : styles.bannerOk,
            ]}
          >
            <CheckCircle2
              size={15}
              color={feedback.kind === 'err' ? Colors.danger : Colors.pine}
            />
            <Text
              style={[
                styles.bannerText,
                { color: feedback.kind === 'err' ? Colors.danger : Colors.pine },
              ]}
            >
              {feedback.text}
            </Text>
          </View>
        )}

        {/* 00 — Server Profile & Cloud Sync */}
        <Pressable
          onPress={() => router.push('/profile')}
          style={[styles.stepsSheet, { paddingHorizontal: 12, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 10 }]}
        >
          <Cloud size={18} color={profile ? Colors.pine : Colors.sky} />
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={styles.whyTitle}>
              {profile ? `Signed in as @${profile.handle}` : 'Player Profile & Cloud Backup'}
            </Text>
            <Text style={styles.whyDesc}>
              {profile
                ? 'Manage profile card, public stats lookup, and server backup.'
                : configured
                ? 'Create a free account to back up rounds, bag & caddy book.'
                : 'Optional Firebase cloud sync ready — configure .env to connect.'}
            </Text>
          </View>
          <ChevronRight size={17} color={Colors.ink} />
        </Pressable>

        {/* 01 — uFree CSV Importer */}
        <View style={styles.section}>
          <Text style={styles.sectionIndex}>01 — IMPORT SCORECARDS TO UFREE (CSV)</Text>

          <View style={styles.stepsSheet}>
            <View style={[styles.stepRow, styles.stepBorder]}>
              <Text style={styles.stepNum}>01</Text>
              <Text style={styles.stepText}>Export your scorecards as a standard CSV file.</Text>
            </View>
            <View style={[styles.stepRow, styles.stepBorder]}>
              <Text style={styles.stepNum}>02</Text>
              <Text style={styles.stepText}>Save the CSV file locally or copy its text.</Text>
            </View>
            <View style={styles.stepRow}>
              <Text style={styles.stepNum}>03</Text>
              <Text style={styles.stepText}>Select it below. Duplicate rounds are skipped automatically.</Text>
            </View>
          </View>

          <Pressable
            onPress={handlePickCsv}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && { transform: [{ translateY: 2 }] },
            ]}
          >
            <FileSpreadsheet size={16} color={Colors.surface} />
            <Text style={styles.primaryBtnText}>CHOOSE CSV FILE</Text>
          </Pressable>

          <View style={styles.secondaryRow}>
            <Pressable onPress={() => setPasteModal(true)} style={styles.secondaryBtn}>
              <ClipboardPaste size={14} color={Colors.ink} />
              <Text style={styles.secondaryBtnText}>PASTE CSV</Text>
            </Pressable>
            <Pressable onPress={handleTryDemo} style={styles.demoBtn}>
              <Text style={styles.demoBtnText}>LOAD 12-ROUND SAMPLE</Text>
            </Pressable>
          </View>

          {preview && (
            <View style={styles.previewBox}>
              <View style={styles.previewHeader}>
                <Text style={styles.previewTitle}>IMPORT PREVIEW</Text>
                <Pressable onPress={() => setPreview(null)}>
                  <X size={16} color={Colors.ink} />
                </Pressable>
              </View>

              <Text style={styles.previewStat}>
                {preview.rounds.length} NEW · {preview.discoveredCourses.length} LAYOUTS ·{' '}
                {preview.skippedDuplicates} SKIPPED
              </Text>

              {preview.discoveredPlayers.length > 0 && (
                <View style={styles.playerPickWrap}>
                  <Text style={styles.pickLabel}>SELECT YOUR NAME</Text>
                  <View style={styles.playerChips}>
                    {preview.discoveredPlayers.map((name) => {
                      const active = selectedPlayer === name;
                      return (
                        <Pressable
                          key={name}
                          onPress={() => setSelectedPlayer(name)}
                          style={[styles.pChip, active && styles.pChipActive]}
                        >
                          <Text style={[styles.pChipText, active && styles.pChipTextActive]}>
                            {name.toUpperCase()}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              {preview.warnings.length > 0 && (
                <Text style={styles.warnText}>{preview.warnings[0]}</Text>
              )}

              <Pressable
                onPress={handleConfirmImport}
                disabled={preview.rounds.length === 0}
                style={[
                  styles.confirmBtn,
                  preview.rounds.length === 0 && { opacity: 0.4 },
                ]}
              >
                <Text style={styles.confirmBtnText}>
                  IMPORT {preview.rounds.length} ROUNDS
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* 02 — Backup & Export */}
        <View style={styles.section}>
          <Text style={styles.sectionIndex}>02 — EXPORT & BACKUP</Text>
          <View style={styles.ledgerBox}>
            <Pressable onPress={handleExportCsv} style={[styles.ledgerAction, styles.stepBorder]}>
              <Download size={15} color={Colors.pine} />
              <Text style={styles.ledgerActionText}>Export uFree CSV</Text>
            </Pressable>
            <Pressable onPress={handleExportJson} style={[styles.ledgerAction, styles.stepBorder]}>
              <FileJson size={15} color={Colors.sky} />
              <Text style={styles.ledgerActionText}>Export Full JSON Backup</Text>
            </Pressable>
            <Pressable onPress={handleImportJson} style={styles.ledgerAction}>
              <RefreshCcw size={15} color={Colors.gold} />
              <Text style={styles.ledgerActionText}>Restore JSON Backup</Text>
            </Pressable>
          </View>
        </View>

        {/* 03 — Preferences */}
        <View style={styles.section}>
          <Text style={styles.sectionIndex}>03 — PREFERENCES</Text>

          <Text style={styles.fieldLabel}>PRIMARY PLAYER NAME</Text>
          <TextInput
            style={styles.input}
            value={state.settings.primaryPlayerName}
            onChangeText={(txt) => updateSettings({ primaryPlayerName: txt })}
            placeholder="Your name"
            placeholderTextColor={Colors.textMuted}
          />

          <Text style={styles.fieldLabel}>DEFAULT THROW STYLE (FLIGHT CHART)</Text>
          <View style={styles.unitRow}>
            {HANDS.map((h) => {
              const active = state.settings.throwHand === h;
              return (
                <Pressable
                  key={h}
                  onPress={() => {
                    selectHaptic();
                    updateSettings({ throwHand: h });
                  }}
                  style={[styles.unitBtn, active && styles.unitBtnActive]}
                >
                  <Text style={[styles.unitText, active && styles.unitTextActive]}>
                    {h}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.fieldLabel}>DISTANCE UNITS</Text>
          <View style={styles.unitRow}>
            {(['ft', 'm'] as const).map((unit) => {
              const active = state.settings.distanceUnit === unit;
              return (
                <Pressable
                  key={unit}
                  onPress={() => {
                    selectHaptic();
                    updateSettings({ distanceUnit: unit });
                  }}
                  style={[styles.unitBtn, active && styles.unitBtnActive]}
                >
                  <Text style={[styles.unitText, active && styles.unitTextActive]}>
                    {unit === 'ft' ? 'FEET (FT)' : 'METERS (M)'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchTitle}>Default Shot Tracking</Text>
              <Text style={styles.switchSub}>Enable fairway, putt & disc log on new rounds</Text>
            </View>
            <Switch
              value={state.settings.defaultTrackTelemetry}
              onValueChange={(val) => updateSettings({ defaultTrackTelemetry: val })}
              trackColor={{ false: Colors.border, true: Colors.pineDim }}
              thumbColor={state.settings.defaultTrackTelemetry ? Colors.pine : Colors.textMuted}
            />
          </View>

          <Pressable onPress={handleReset} style={styles.resetBtn}>
            <Trash2 size={14} color={Colors.danger} />
            <Text style={styles.resetBtnText}>RESET LOCAL DATA</Text>
          </Pressable>
        </View>

        {/* 04 — Why No Premium */}
        <View style={[styles.section, styles.sectionLast]}>
          <Text style={styles.sectionIndex}>04 — WHY NO PREMIUM</Text>
          <View style={styles.stepsSheet}>
            <View style={[styles.whyRow, styles.stepBorder]}>
              <Text style={styles.whyTag}>01</Text>
              <View style={styles.whyBody}>
                <Text style={styles.whyTitle}>Local-first storage ($0/mo cloud bill)</Text>
                <Text style={styles.whyDesc}>
                  Scorecards, bags, and stats live directly on your device—no servers to rent or subscriptions needed to keep the lights on.
                </Text>
              </View>
            </View>
            <View style={[styles.whyRow, styles.stepBorder]}>
              <Text style={styles.whyTag}>02</Text>
              <View style={styles.whyBody}>
                <Text style={styles.whyTitle}>Zero data hostage</Text>
                <Text style={styles.whyDesc}>
                  Full CSV, JSON, and offline QR portability means your rounds and course maps are always yours to export or move anytime.
                </Text>
              </View>
            </View>
            <View style={[styles.whyRow, styles.stepBorder]}>
              <Text style={styles.whyTag}>03</Text>
              <View style={styles.whyBody}>
                <Text style={styles.whyTitle}>Open public standards</Text>
                <Text style={styles.whyDesc}>
                  Course discovery uses OpenStreetMap and live wind reads use Open-Meteo—no proprietary map tolls or paid API tiers.
                </Text>
              </View>
            </View>
            <View style={styles.whyRow}>
              <Text style={styles.whyTag}>04</Text>
              <View style={styles.whyBody}>
                <Text style={styles.whyTitle}>All pro stats unlocked</Text>
                <Text style={styles.whyDesc}>
                  Unlimited round history, Strokes Gained, telemetry gauges, bag physics, and leagues stay unlocked for everyone.
                </Text>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Paste CSV Modal */}
      <Modal
        visible={pasteModal}
        transparent
        animationType="slide"
        onRequestClose={() => setPasteModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.previewHeader}>
              <Text style={styles.modalTitle}>PASTE UFREE CSV</Text>
              <Pressable onPress={() => setPasteModal(false)}>
                <X size={20} color={Colors.ink} />
              </Pressable>
            </View>
            <TextInput
              style={styles.pasteInput}
              multiline
              placeholder="PlayerName,CourseName,LayoutName,StartDate,..."
              placeholderTextColor={Colors.textMuted}
              value={pasteText}
              onChangeText={setPasteText}
            />
            <Pressable
              onPress={() => {
                setPasteModal(false);
                stageCsv(pasteText, 'Pasted CSV');
              }}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>PARSE CSV</Text>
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
    gap: 18,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 0,
    borderWidth: 1.5,
  },
  bannerOk: {
    backgroundColor: Colors.pineDim,
    borderColor: Colors.pine,
  },
  bannerErr: {
    backgroundColor: Colors.doubleDim,
    borderColor: Colors.danger,
  },
  bannerText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    flex: 1,
  },
  section: {
    gap: 10,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sectionLast: {
    borderBottomWidth: 0,
    paddingBottom: 4,
  },
  whyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  whyTag: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 11,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  whyBody: {
    flex: 1,
    gap: 2,
  },
  whyTitle: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 13,
  },
  whyDesc: {
    fontFamily: Fonts.sans,
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  sectionIndex: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  stepsSheet: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  stepBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  stepNum: {
    fontFamily: Fonts.monoBold,
    color: Colors.accent,
    fontSize: 11,
  },
  stepText: {
    fontFamily: Fonts.sansMed,
    color: Colors.textPrimary,
    fontSize: 13,
    flex: 1,
  },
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
  primaryBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
    letterSpacing: 0.8,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryBtn: {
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
  secondaryBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  demoBtn: {
    flex: 1.3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.goldDim,
    borderWidth: 1.25,
    borderColor: Colors.gold,
    paddingVertical: 11,
    borderRadius: 0,
  },
  demoBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.gold,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  previewBox: {
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: Colors.pine,
    padding: 13,
    gap: 10,
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 11,
    letterSpacing: 0.7,
  },
  previewStat: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 12,
  },
  playerPickWrap: {
    gap: 6,
  },
  pickLabel: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 10,
  },
  playerChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pChipActive: {
    backgroundColor: Colors.pine,
    borderColor: Colors.ink,
  },
  pChipText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
  },
  pChipTextActive: {
    color: Colors.surface,
  },
  warnText: {
    fontFamily: Fonts.sansMed,
    color: Colors.gold,
    fontSize: 12,
  },
  confirmBtn: {
    backgroundColor: Colors.pine,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    paddingVertical: 12,
    borderRadius: 0,
    alignItems: 'center',
  },
  confirmBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
    letterSpacing: 0.7,
  },
  ledgerBox: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  ledgerAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  ledgerActionText: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 14,
  },
  fieldLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 10,
    letterSpacing: 0.6,
    marginBottom: -6,
  },
  input: {
    fontFamily: Fonts.sansMed,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  unitRow: {
    flexDirection: 'row',
    gap: 7,
  },
  unitBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  unitBtnActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  unitText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  unitTextActive: {
    color: Colors.surface,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  switchTitle: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 14,
  },
  switchSub: {
    fontFamily: Fonts.sans,
    color: Colors.textMuted,
    fontSize: 12,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1.25,
    borderColor: Colors.danger,
    backgroundColor: Colors.doubleDim,
    paddingVertical: 11,
    borderRadius: 0,
    marginTop: 2,
  },
  resetBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.danger,
    fontSize: 11,
    letterSpacing: 0.6,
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
  modalTitle: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 22,
    letterSpacing: 0.5,
  },
  pasteInput: {
    fontFamily: Fonts.mono,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    padding: 12,
    minHeight: 160,
    textAlignVertical: 'top',
    fontSize: 11,
  },
});
