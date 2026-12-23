import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  Compass,
  Navigation,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOpenFlight } from '../../src/context/OpenFlightContext';
import { getDiscMeasuredStats } from '../../src/engine/bagEngine';
import { computeFieldworkLab } from '../../src/engine/fieldworkEngine';
import {
  calculateBearingCompass,
  haversineDistanceFt,
  offsetCoordsByFeet,
} from '../../src/engine/geoEngine';
import { Colors, formatDistance, formatShortDate } from '../../src/theme/colors';
import { Fonts } from '../../src/theme/typography';
import { selectHaptic, successHaptic } from '../../src/utils/haptics';

interface Coords {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
}

export default function MeasureThrowScreen() {
  const router = useRouter();
  const { state, addThrowMeasurement, deleteThrowMeasurement } = useOpenFlight();
  const watchRef = useRef<Location.LocationSubscription | null>(null);

  const activeBag = useMemo(() => state.bag.filter((d) => d.inBag), [state.bag]);
  const [selectedDiscId, setSelectedDiscId] = useState<string>(activeBag[0]?.id ?? '');
  const [teeCoords, setTeeCoords] = useState<Coords | null>(null);
  const [currentCoords, setCurrentCoords] = useState<Coords | null>(null);
  const [statusMsg, setStatusMsg] = useState('Stand on the tee pad and tap MARK TEE.');
  const [errorMsg, setErrorMsg] = useState('');
  const [isTracking, setIsTracking] = useState(false);

  const measuredStats = useMemo(
    () => getDiscMeasuredStats(state.throwLogs),
    [state.throwLogs]
  );

  const fieldworkLab = useMemo(
    () => computeFieldworkLab(state.throwLogs, state.bag),
    [state.throwLogs, state.bag]
  );

  useEffect(() => {
    return () => {
      watchRef.current?.remove();
    };
  }, []);

  const liveDistanceFt = useMemo(() => {
    if (!teeCoords || !currentCoords) return 0;
    return haversineDistanceFt(
      teeCoords.latitude,
      teeCoords.longitude,
      currentCoords.latitude,
      currentCoords.longitude
    );
  }, [teeCoords, currentCoords]);

  const bearing = useMemo(() => {
    if (!teeCoords || !currentCoords || liveDistanceFt < 5) return '--';
    return calculateBearingCompass(
      teeCoords.latitude,
      teeCoords.longitude,
      currentCoords.latitude,
      currentCoords.longitude
    );
  }, [teeCoords, currentCoords, liveDistanceFt]);

  const handleMarkTee = async () => {
    setErrorMsg('');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setErrorMsg('Location permission denied. Enable GPS or use Simulate Walk below.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const coords: Coords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
      };
      setTeeCoords(coords);
      setCurrentCoords(coords);
      setIsTracking(true);
      setStatusMsg('Tee marked! Walk to your disc to measure live distance.');
      successHaptic();

      watchRef.current?.remove();
      watchRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 1000,
          distanceInterval: 1,
        },
        (next) => {
          setCurrentCoords({
            latitude: next.coords.latitude,
            longitude: next.coords.longitude,
            accuracy: next.coords.accuracy,
          });
        }
      );
    } catch {
      setErrorMsg('GPS signal unavailable here. Try Simulate Walk to test throw logging.');
    }
  };

  const handleSimulateWalk = () => {
    selectHaptic();
    const base: Coords = teeCoords ?? { latitude: 37.7712, longitude: -122.4902, accuracy: 3 };
    if (!teeCoords) setTeeCoords(base);
    const feetNorth = 220 + Math.round(Math.random() * 145);
    const feetEast = Math.round((Math.random() - 0.5) * 90);
    const dest = offsetCoordsByFeet(base.latitude, base.longitude, feetNorth, feetEast);
    setCurrentCoords({ ...dest, accuracy: 3.5 });
    setStatusMsg('Simulated fieldwork walk complete. Ready to save throw.');
    setErrorMsg('');
  };

  const handleSaveThrow = () => {
    if (liveDistanceFt < 5) {
      setErrorMsg('Move further from tee (at least 5 ft) before saving.');
      return;
    }
    const disc = state.bag.find((d) => d.id === selectedDiscId);
    addThrowMeasurement({
      id: `thr-${Date.now()}`,
      date: new Date().toISOString(),
      distanceFt: Math.round(liveDistanceFt),
      accuracyFt:
        currentCoords?.accuracy != null
          ? Math.round(currentCoords.accuracy * 3.28084)
          : undefined,
      discId: disc?.id,
      discName: disc?.name,
    });
    successHaptic();
    setStatusMsg(
      `Saved ${formatDistance(liveDistanceFt, state.settings.distanceUnit)}${
        disc ? ` with ${disc.name}` : ''
      }.`
    );
  };

  const handleReset = () => {
    watchRef.current?.remove();
    watchRef.current = null;
    setTeeCoords(null);
    setCurrentCoords(null);
    setIsTracking(false);
    setErrorMsg('');
    setStatusMsg('Stand on the tee pad and tap MARK TEE.');
  };

  const displayDist =
    state.settings.distanceUnit === 'm'
      ? Math.round(liveDistanceFt * 0.3048)
      : Math.round(liveDistanceFt);

  const accuracyFt =
    currentCoords?.accuracy != null ? Math.round(currentCoords.accuracy * 3.28084) : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
          style={styles.iconBtn}
        >
          <ChevronLeft size={22} color={Colors.ink} strokeWidth={2.5} />
        </Pressable>
        <Text style={styles.topTitle}>GPS MEASURE</Text>
        <View style={styles.iconBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Instrument Readout */}
        <View style={styles.dialCard}>
          <Text style={styles.dialEyebrow}>
            {isTracking ? 'LIVE GPS TRACKING' : 'RANGEFINDER READY'}
          </Text>
          <View style={styles.dialNumRow}>
            <Text style={styles.dialValue}>{displayDist}</Text>
            <Text style={styles.dialUnit}>{state.settings.distanceUnit.toUpperCase()}</Text>
          </View>
          <View style={styles.dialMetaRow}>
            <View style={styles.dialMetaItem}>
              <Compass size={13} color={Colors.textSecondary} />
              <Text style={styles.dialMetaText}>BEARING {bearing}</Text>
            </View>
            <Text style={styles.dialMetaText}>
              ACC {accuracyFt !== null ? `±${accuracyFt} FT` : '--'}
            </Text>
          </View>
          <Text style={styles.statusText}>{statusMsg}</Text>
          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
        </View>

        {/* Controls */}
        <View style={styles.btnRow}>
          <Pressable
            onPress={handleMarkTee}
            style={({ pressed }) => [
              styles.markBtn,
              pressed && { transform: [{ translateY: 2 }] },
            ]}
          >
            <Navigation size={15} color={Colors.surface} />
            <Text style={styles.markBtnText}>
              {teeCoords ? 'RE-MARK TEE' : 'MARK TEE'}
            </Text>
          </Pressable>
          <Pressable onPress={handleReset} style={styles.resetBtn}>
            <RotateCcw size={15} color={Colors.ink} />
            <Text style={styles.resetBtnText}>RESET</Text>
          </Pressable>
        </View>

        <Pressable onPress={handleSimulateWalk} style={styles.simBtn}>
          <Text style={styles.simBtnText}>SIMULATE WALK (+220–365 FT)</Text>
        </Pressable>

        {/* Disc Selector */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>DISC THROWN</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.discStrip}>
            {activeBag.map((d) => {
              const active = d.id === selectedDiscId;
              const stats = measuredStats.get(d.id);
              return (
                <Pressable
                  key={d.id}
                  onPress={() => {
                    selectHaptic();
                    setSelectedDiscId(d.id);
                  }}
                  style={[
                    styles.discChip,
                    { borderLeftColor: d.color },
                    active && styles.discChipActive,
                  ]}
                >
                  <Text style={[styles.discName, active && { color: Colors.surface }]}>
                    {d.name}
                  </Text>
                  <Text style={[styles.discPb, active && { color: Colors.surfaceElevated }]}>
                    {stats ? `PB ${stats.maxFt} FT` : `${d.speed}/${d.glide}/${d.turn}/${d.fade}`}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <Pressable
          onPress={handleSaveThrow}
          disabled={liveDistanceFt < 5}
          style={[styles.saveBtn, liveDistanceFt < 5 && { opacity: 0.4 }]}
        >
          <Save size={15} color={Colors.surface} />
          <Text style={styles.saveBtnText}>SAVE THROW</Text>
        </Pressable>

        {/* Smart Fieldwork & Arm-Speed Lab */}
        <View style={styles.labCard}>
          <Text style={styles.labEyebrow}>ARM-SPEED &amp; CALIBRATION LAB</Text>
          <View style={styles.labKpiRow}>
            <View style={styles.labKpi}>
              <Text style={styles.labKpiVal}>
                {fieldworkLab.estimatedArmMph !== null
                  ? `${fieldworkLab.estimatedArmMph}`
                  : '--'}
              </Text>
              <Text style={styles.labKpiLbl}>EST MPH</Text>
            </View>
            <View style={styles.labKpi}>
              <Text style={[styles.labKpiVal, { color: Colors.pine }]}>
                {fieldworkLab.optimalSpeedMin !== null
                  ? `${fieldworkLab.optimalSpeedMin}–${fieldworkLab.optimalSpeedMax}`
                  : '--'}
              </Text>
              <Text style={styles.labKpiLbl}>OPT SPEED</Text>
            </View>
            <View style={styles.labKpi}>
              <Text style={[styles.labKpiVal, { color: Colors.accent }]}>
                {fieldworkLab.longestThrowFt !== null
                  ? `${fieldworkLab.longestThrowFt}′`
                  : '--'}
              </Text>
              <Text style={styles.labKpiLbl}>LONGEST</Text>
            </View>
          </View>
          <Text style={styles.labDiag}>{fieldworkLab.powerDiagnosis}</Text>

          {fieldworkLab.discBreakdowns.length > 0 && (
            <View style={styles.spreadList}>
              {fieldworkLab.discBreakdowns.slice(0, 6).map((d) => {
                const maxScale = Math.max(fieldworkLab.longestThrowFt ?? 300, 120);
                const leftPct = Math.max(0, Math.min(92, (d.minFt / maxScale) * 100));
                const widthPct = Math.max(4, ((d.maxFt - d.minFt) / maxScale) * 100);
                const avgPct = Math.max(2, Math.min(98, (d.avgFt / maxScale) * 100));
                return (
                  <View key={d.discKey} style={styles.spreadRow}>
                    <View style={styles.spreadTop}>
                      <Text style={styles.spreadName} numberOfLines={1}>
                        {d.discName}
                        {d.speed !== null ? ` (Spd ${d.speed})` : ''}
                      </Text>
                      <Text style={styles.spreadMeta}>
                        {d.minFt === d.maxFt ? `${d.avgFt}′` : `${d.minFt}–${d.maxFt}′ (avg ${d.avgFt}′)`} ·{' '}
                        {d.consistencyPct}%
                      </Text>
                    </View>
                    <View style={styles.spreadTrack}>
                      <View
                        style={[
                          styles.spreadRange,
                          {
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: d.color,
                          },
                        ]}
                      />
                      <View style={[styles.spreadAvgDot, { left: `${avgPct}%` }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Fieldwork History */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            FIELDWORK LOG ({state.throwLogs.length})
          </Text>
          {state.throwLogs.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Saved throws automatically feed your Bag Caddie distance recommendations.
              </Text>
            </View>
          ) : (
            <View style={styles.logTable}>
              {state.throwLogs.slice(0, 20).map((log, idx) => (
                <View
                  key={log.id}
                  style={[
                    styles.logRow,
                    idx === Math.min(19, state.throwLogs.length - 1) && { borderBottomWidth: 0 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.logDisc}>{log.discName ?? 'Unassigned'}</Text>
                    <Text style={styles.logMeta}>
                      {formatShortDate(log.date).toUpperCase()}
                      {log.accuracyFt ? ` · ±${log.accuracyFt} FT` : ''}
                    </Text>
                  </View>
                  <Text style={styles.logDist}>
                    {formatDistance(log.distanceFt, state.settings.distanceUnit).toUpperCase()}
                  </Text>
                  <Pressable onPress={() => deleteThrowMeasurement(log.id)} style={{ padding: 4 }}>
                    <Trash2 size={14} color={Colors.textMuted} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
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
    gap: 13,
  },
  dialCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  dialEyebrow: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 10,
    letterSpacing: 1,
  },
  dialNumRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  dialValue: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 78,
    lineHeight: 80,
    fontVariant: ['tabular-nums'],
  },
  dialUnit: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 16,
  },
  dialMetaRow: {
    flexDirection: 'row',
    gap: 18,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.border,
    width: '100%',
    justifyContent: 'center',
  },
  dialMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dialMetaText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
  },
  statusText: {
    fontFamily: Fonts.sans,
    color: Colors.textSecondary,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 2,
  },
  errorText: {
    fontFamily: Fonts.sansBold,
    color: Colors.danger,
    fontSize: 12,
    textAlign: 'center',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  markBtn: {
    flex: 1.6,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    paddingVertical: 15,
    borderRadius: 0,
  },
  markBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 13,
    letterSpacing: 0.7,
  },
  resetBtn: {
    flex: 1,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    paddingVertical: 15,
    borderRadius: 0,
  },
  resetBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 12,
  },
  simBtn: {
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingVertical: 9,
    alignItems: 'center',
  },
  simBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  discStrip: {
    gap: 7,
  },
  discChip: {
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderLeftWidth: 4,
    borderRadius: 0,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  discChipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  discName: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 13,
  },
  discPb: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 9,
    marginTop: 1,
  },
  saveBtn: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.pine,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    paddingVertical: 15,
    borderRadius: 0,
  },
  saveBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
    letterSpacing: 0.7,
  },
  emptyBox: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    padding: 14,
  },
  emptyText: {
    fontFamily: Fonts.sans,
    color: Colors.textMuted,
    fontSize: 12,
  },
  logTable: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 10,
  },
  logDisc: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 14,
  },
  logMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 9,
  },
  logDist: {
    fontFamily: Fonts.displayBlack,
    color: Colors.pine,
    fontSize: 22,
    fontVariant: ['tabular-nums'],
  },
  labCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    borderRadius: 0,
    padding: 13,
    gap: 10,
  },
  labEyebrow: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.accent,
    letterSpacing: 0.7,
  },
  labKpiRow: {
    flexDirection: 'row',
    gap: 7,
  },
  labKpi: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingVertical: 8,
  },
  labKpiVal: {
    fontFamily: Fonts.displayBlack,
    fontSize: 24,
    color: Colors.ink,
    fontVariant: ['tabular-nums'],
  },
  labKpiLbl: {
    fontFamily: Fonts.monoBold,
    fontSize: 8.5,
    color: Colors.textMuted,
    letterSpacing: 0.5,
  },
  labDiag: {
    fontFamily: Fonts.sansMed,
    fontSize: 12,
    color: Colors.textPrimary,
    lineHeight: 17,
  },
  spreadList: {
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  spreadRow: {
    gap: 4,
  },
  spreadTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  spreadName: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: Colors.ink,
    flex: 1,
  },
  spreadMeta: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    color: Colors.textSecondary,
  },
  spreadTrack: {
    height: 10,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: Colors.border,
    position: 'relative',
    justifyContent: 'center',
  },
  spreadRange: {
    position: 'absolute',
    height: 6,
    borderRadius: 0,
    opacity: 0.72,
  },
  spreadAvgDot: {
    position: 'absolute',
    width: 4,
    height: 12,
    marginLeft: -2,
    backgroundColor: Colors.ink,
    borderRadius: 0,
  },
});
