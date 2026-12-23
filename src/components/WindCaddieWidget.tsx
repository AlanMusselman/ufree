import {
  ChevronDown,
  ChevronUp,
  Navigation,
  RefreshCw,
  Thermometer,
  Wind,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Path,
  Polygon,
  Text as SvgText,
} from 'react-native-svg';
import { classifyStability, getEffectiveFlightNumbers } from '../engine/bagEngine';
import {
  ManualWindDirectionPreset,
  WindReading,
  computeBearingDegrees,
  computeWindAdvice,
  fetchLiveWindOpenMeteo,
  getManualWindFromDegrees,
  normalizeDegrees,
} from '../engine/windEngine';
import { Colors, formatDistance } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { BagDisc, DistanceUnit, GeoPoint, ThrowMeasurement } from '../types/models';
import { selectHaptic, successHaptic, tapHaptic } from '../utils/haptics';

export interface WindCaddieWidgetProps {
  holeDistanceFt: number;
  par: number;
  teeCoord?: GeoPoint;
  basketCoord?: GeoPoint;
  fallbackCenter?: GeoPoint;
  distanceUnit: DistanceUnit;
  bag: BagDisc[];
  throwLogs: ThrowMeasurement[];
  onSelectDisc?: (disc: BagDisc) => void;
}

const SPEED_PRESETS = [0, 8, 14, 22] as const;

const DIRECTION_PRESETS: ReadonlyArray<{
  key: ManualWindDirectionPreset;
  label: string;
}> = [
  { key: 'head', label: 'HEAD' },
  { key: 'tail', label: 'TAIL' },
  { key: 'ltr', label: 'L→R' },
  { key: 'rtl', label: 'R→L' },
];

function isValidCoord(pt?: GeoPoint | null): pt is GeoPoint {
  return (
    !!pt &&
    typeof pt.lat === 'number' &&
    typeof pt.lon === 'number' &&
    Number.isFinite(pt.lat) &&
    Number.isFinite(pt.lon)
  );
}

function getDeltaDisplay(deltaFt: number, unit: DistanceUnit): string {
  const val = unit === 'm' ? Math.round(deltaFt * 0.3048) : Math.round(deltaFt);
  if (val === 0) return `0 ${unit.toUpperCase()}`;
  const sign = val > 0 ? '+' : '';
  return `${sign}${val} ${unit.toUpperCase()}`;
}

function getCompactWindBadge(speedMph: number, kind: string): string {
  if (kind === 'calm' || speedMph < 4) return 'CALM';
  const rounded = Math.round(speedMph);
  switch (kind) {
    case 'headwind':
      return `${rounded} MPH HEADWIND`;
    case 'tailwind':
      return `${rounded} MPH TAILWIND`;
    case 'left_to_right':
      return `${rounded} MPH L→R`;
    case 'right_to_left':
      return `${rounded} MPH R→L`;
    default:
      return `${rounded} MPH`;
  }
}

function getStabilityShort(disc: BagDisc): string {
  const s = classifyStability(disc);
  if (s === 'overstable') return 'OS';
  if (s === 'understable') return 'US';
  return 'STABLE';
}

function getWindColor(kind: string): string {
  switch (kind) {
    case 'headwind':
      return Colors.accent;
    case 'tailwind':
      return Colors.pine;
    case 'left_to_right':
    case 'right_to_left':
      return Colors.gold;
    default:
      return Colors.textSecondary;
  }
}

interface CompassDialProps {
  holeBearingDeg: number;
  windFromDeg: number;
  windSpeedMph: number;
  isCalm: boolean;
  hasExactBearing: boolean;
}

const WindCompassDial: React.FC<CompassDialProps> = ({
  holeBearingDeg,
  windFromDeg,
  windSpeedMph,
  isCalm,
  hasExactBearing,
}) => {
  const size = 108;
  const cx = size / 2;
  const cy = size / 2;
  const ringR = 40;

  // Arrow showing hole throw direction (from center outward along holeBearingDeg)
  const holeAngle = holeBearingDeg;
  // Wind blows TOWARD (fromDegrees + 180)
  const windTravelAngle = normalizeDegrees(windFromDeg + 180);

  return (
    <View style={styles.dialWrap}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Outer compass ring */}
        <Circle
          cx={cx}
          cy={cy}
          r={ringR}
          fill={Colors.bg}
          stroke={Colors.borderStrong}
          strokeWidth={1.75}
        />
        <Circle
          cx={cx}
          cy={cy}
          r={24}
          fill="none"
          stroke={Colors.border}
          strokeWidth={1}
          strokeDasharray="3,3"
        />
        {/* Cardinal ticks */}
        <Line x1={cx} y1={cy - ringR} x2={cx} y2={cy - ringR + 5} stroke={Colors.borderStrong} strokeWidth={1.5} />
        <Line x1={cx} y1={cy + ringR - 5} x2={cx} y2={cy + ringR} stroke={Colors.textMuted} strokeWidth={1.2} />
        <Line x1={cx - ringR} y1={cy} x2={cx - ringR + 5} y2={cy} stroke={Colors.textMuted} strokeWidth={1.2} />
        <Line x1={cx + ringR - 5} y1={cy} x2={cx + ringR} y2={cy} stroke={Colors.textMuted} strokeWidth={1.2} />

        {/* Cardinal labels */}
        <SvgText x={cx} y={10} fontSize={8} fontWeight="700" fill={Colors.textPrimary} textAnchor="middle">
          N
        </SvgText>
        <SvgText x={cx} y={size - 3} fontSize={7.5} fontWeight="700" fill={Colors.textMuted} textAnchor="middle">
          S
        </SvgText>
        <SvgText x={size - 6} y={cy + 3} fontSize={7.5} fontWeight="700" fill={Colors.textMuted} textAnchor="middle">
          E
        </SvgText>
        <SvgText x={6} y={cy + 3} fontSize={7.5} fontWeight="700" fill={Colors.textMuted} textAnchor="middle">
          W
        </SvgText>

        {/* Hole direction line (Pine green) */}
        <G transform={`rotate(${holeAngle}, ${cx}, ${cy})`}>
          <Line
            x1={cx}
            y1={cy + 14}
            x2={cx}
            y2={cy - 28}
            stroke={Colors.pine}
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          <Circle cx={cx} cy={cy + 14} r={3} fill={Colors.pine} />
          <Circle cx={cx} cy={cy - 30} r={4} fill={Colors.surface} stroke={Colors.pine} strokeWidth={2} />
        </G>

        {/* Wind vector arrow (Signal orange, pointing direction wind travels) */}
        {!isCalm ? (
          <G transform={`rotate(${windTravelAngle}, ${cx}, ${cy})`}>
            <Line
              x1={cx}
              y1={cy + 32}
              x2={cx}
              y2={cy - 24}
              stroke={Colors.accent}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Polygon
              points={`${cx},${cy - 33} ${cx - 5.5},${cy - 22} ${cx + 5.5},${cy - 22}`}
              fill={Colors.accent}
            />
            {/* Tail feather ticks */}
            <Path
              d={`M ${cx - 4} ${cy + 29} L ${cx} ${cy + 25} L ${cx + 4} ${cy + 29}`}
              fill="none"
              stroke={Colors.accent}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </G>
        ) : (
          <Circle cx={cx} cy={cy} r={5} fill={Colors.surfaceElevated} stroke={Colors.textMuted} strokeWidth={1.5} />
        )}
      </Svg>

      <View style={styles.dialCaptionRow}>
        <Text style={styles.dialCaption}>
          {hasExactBearing ? `BRG ${Math.round(holeBearingDeg)}°` : 'REF N 0°'}
        </Text>
        <Text style={[styles.dialCaption, !isCalm && { color: Colors.accent }]}>
          {isCalm ? '0 MPH' : `${Math.round(windSpeedMph)} MPH`}
        </Text>
      </View>
    </View>
  );
};

export const WindCaddieWidget: React.FC<WindCaddieWidgetProps> = ({
  holeDistanceFt,
  par,
  teeCoord,
  basketCoord,
  fallbackCenter,
  distanceUnit,
  bag,
  throwLogs,
  onSelectDisc,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [manualSpeed, setManualSpeed] = useState<number>(0);
  const [manualDir, setManualDir] = useState<ManualWindDirectionPreset>('head');
  const [liveWind, setLiveWind] = useState<WindReading | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasExactBearing = isValidCoord(teeCoord) && isValidCoord(basketCoord);
  const holeBearingDeg = useMemo(() => {
    if (isValidCoord(teeCoord) && isValidCoord(basketCoord)) {
      return computeBearingDegrees(teeCoord, basketCoord);
    }
    return 0;
  }, [teeCoord, basketCoord]);

  const weatherCoord = useMemo<GeoPoint | null>(() => {
    if (isValidCoord(teeCoord)) return teeCoord;
    if (isValidCoord(basketCoord)) return basketCoord;
    if (isValidCoord(fallbackCenter)) return fallbackCenter;
    return null;
  }, [teeCoord, basketCoord, fallbackCenter]);

  const activeWind = useMemo<WindReading>(() => {
    if (liveWind) return liveWind;
    return {
      speedMph: manualSpeed,
      fromDegrees: getManualWindFromDegrees(holeBearingDeg, manualDir),
      source: 'manual',
      fetchedAt: '',
    };
  }, [liveWind, manualSpeed, manualDir, holeBearingDeg]);

  const advice = useMemo(
    () =>
      computeWindAdvice(
        holeDistanceFt,
        par,
        holeBearingDeg,
        activeWind,
        bag,
        throwLogs
      ),
    [holeDistanceFt, par, holeBearingDeg, activeWind, bag, throwLogs]
  );

  const isCalm = advice.kind === 'calm';
  const windAccent = getWindColor(advice.kind);
  const compactBadge = getCompactWindBadge(activeWind.speedMph, advice.kind);
  const playsLikeLabel = formatDistance(advice.playsLikeFt, distanceUnit).toUpperCase();

  const handleToggle = () => {
    selectHaptic();
    setExpanded((prev) => !prev);
  };

  const handleSelectSpeed = (mph: number) => {
    tapHaptic();
    setLiveWind(null);
    setErrorMsg(null);
    setManualSpeed(mph);
  };

  const handleSelectDirection = (dir: ManualWindDirectionPreset) => {
    tapHaptic();
    setLiveWind(null);
    setErrorMsg(null);
    setManualDir(dir);
  };

  const handleFetchLiveWind = async () => {
    if (!weatherCoord) {
      setErrorMsg('Add hole GPS pins or course center to fetch live wind.');
      return;
    }
    tapHaptic();
    setIsFetching(true);
    setErrorMsg(null);
    try {
      const reading = await fetchLiveWindOpenMeteo(weatherCoord);
      setLiveWind(reading);
      successHaptic();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Live wind unavailable offline.';
      setErrorMsg(message);
    } finally {
      setIsFetching(false);
    }
  };

  return (
    <View style={styles.card}>
      {/* Compact collapsible header strip */}
      <Pressable
        onPress={handleToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [
          styles.headerStrip,
          expanded && styles.headerStripExpanded,
          pressed && styles.headerPressed,
        ]}
      >
        <View style={styles.headerLeft}>
          <View
            style={[
              styles.iconChip,
              {
                backgroundColor: isCalm ? Colors.surfaceElevated : Colors.accentDim,
                borderColor: isCalm ? Colors.border : Colors.accent,
              },
            ]}
          >
            <Wind size={14} color={isCalm ? Colors.textSecondary : Colors.accent} strokeWidth={2.2} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerLabel} numberOfLines={1}>
              {isCalm
                ? 'WIND CADDIE · CALM'
                : `${compactBadge} · PLAYS ${playsLikeLabel}`}
            </Text>
            {!expanded && (
              <Text style={styles.headerSub} numberOfLines={1}>
                {activeWind.source === 'open-meteo'
                  ? `LIVE${activeWind.tempF !== undefined ? ` · ${activeWind.tempF}°F` : ''}${activeWind.gustMph !== undefined ? ` · GUST ${Math.round(activeWind.gustMph)}` : ''}`
                  : isCalm
                  ? 'Tap to fetch live wind or set manual breeze'
                  : `MANUAL · ${getDeltaDisplay(advice.distanceDeltaFt, distanceUnit)}`}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.headerRight}>
          {!isCalm && (
            <View style={[styles.deltaPill, { borderColor: windAccent, backgroundColor: Colors.bg }]}>
              <Text style={[styles.deltaPillText, { color: windAccent }]}>
                {getDeltaDisplay(advice.distanceDeltaFt, distanceUnit)}
              </Text>
            </View>
          )}
          {expanded ? (
            <ChevronUp size={18} color={Colors.textPrimary} strokeWidth={2.2} />
          ) : (
            <ChevronDown size={18} color={Colors.textPrimary} strokeWidth={2.2} />
          )}
        </View>
      </Pressable>

      {/* Expanded body */}
      {expanded && (
        <View style={styles.body}>
          {/* Top Row: Compass Dial + Plays-Like Metrics + Live Wind Fetch */}
          <View style={styles.topRow}>
            <WindCompassDial
              holeBearingDeg={holeBearingDeg}
              windFromDeg={activeWind.fromDegrees}
              windSpeedMph={activeWind.speedMph}
              isCalm={isCalm}
              hasExactBearing={hasExactBearing}
            />

            <View style={styles.metricsCol}>
              <View style={styles.metricsHeaderRow}>
                <View style={styles.sourceBadge}>
                  <Text style={styles.sourceBadgeText}>
                    {activeWind.source === 'open-meteo' ? 'LIVE METEO' : 'MANUAL'}
                  </Text>
                </View>

                <Pressable
                  onPress={handleFetchLiveWind}
                  disabled={isFetching}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.liveBtn,
                    pressed && styles.btnPressed,
                    isFetching && styles.btnDisabled,
                  ]}
                >
                  {isFetching ? (
                    <ActivityIndicator size="small" color={Colors.white} />
                  ) : (
                    <>
                      <RefreshCw size={12} color={Colors.white} strokeWidth={2.3} />
                      <Text style={styles.liveBtnText}>LIVE WIND</Text>
                    </>
                  )}
                </Pressable>
              </View>

              <View style={styles.readoutGrid}>
                <View style={styles.readoutBox}>
                  <Text style={styles.readoutLabel}>HOLE</Text>
                  <Text style={styles.readoutValue}>
                    {formatDistance(holeDistanceFt, distanceUnit).toUpperCase()}
                  </Text>
                </View>
                <View style={[styles.readoutBox, styles.readoutBoxHighlight]}>
                  <Text style={styles.readoutLabel}>PLAYS</Text>
                  <Text style={[styles.readoutValue, { color: windAccent }]}>
                    {playsLikeLabel}
                  </Text>
                </View>
                <View style={styles.readoutBox}>
                  <Text style={styles.readoutLabel}>DELTA</Text>
                  <Text style={[styles.readoutValue, { color: windAccent }]}>
                    {getDeltaDisplay(advice.distanceDeltaFt, distanceUnit)}
                  </Text>
                </View>
              </View>

              <View style={styles.componentRow}>
                <View style={styles.componentPill}>
                  <Navigation size={11} color={Colors.pine} strokeWidth={2.2} />
                  <Text style={styles.componentText}>
                    {advice.headwindComponentMph >= 0
                      ? `HEAD ${Math.abs(advice.headwindComponentMph)}`
                      : `TAIL ${Math.abs(advice.headwindComponentMph)}`}
                  </Text>
                </View>
                <View style={styles.componentPill}>
                  <Wind size={11} color={Colors.gold} strokeWidth={2.2} />
                  <Text style={styles.componentText}>
                    {advice.crosswindComponentMph === 0
                      ? 'CROSS 0'
                      : advice.crosswindComponentMph > 0
                      ? `R→L ${Math.abs(advice.crosswindComponentMph)}`
                      : `L→R ${Math.abs(advice.crosswindComponentMph)}`}
                  </Text>
                </View>
                {activeWind.tempF !== undefined && (
                  <View style={styles.componentPill}>
                    <Thermometer size={11} color={Colors.sky} strokeWidth={2.2} />
                    <Text style={styles.componentText}>{activeWind.tempF}°F</Text>
                  </View>
                )}
              </View>

              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendSwatch, { backgroundColor: Colors.pine }]} />
                  <Text style={styles.legendText}>HOLE</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendSwatch, { backgroundColor: Colors.accent }]} />
                  <Text style={styles.legendText}>WIND</Text>
                </View>
                {activeWind.gustMph !== undefined && activeWind.gustMph > 0 && (
                  <Text style={styles.gustText}>GUST {Math.round(activeWind.gustMph)} MPH</Text>
                )}
              </View>
            </View>
          </View>

          {errorMsg && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {/* Offline Manual Speed + Direction Presets */}
          <View style={styles.presetsSection}>
            <View style={styles.presetGroup}>
              <Text style={styles.presetLabel}>SPEED (MPH)</Text>
              <View style={styles.chipRow}>
                {SPEED_PRESETS.map((mph) => {
                  const selected = activeWind.source === 'manual' && manualSpeed === mph;
                  return (
                    <Pressable
                      key={mph}
                      onPress={() => handleSelectSpeed(mph)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.chip,
                        selected && styles.chipSelected,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                        {mph}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.presetGroup}>
              <Text style={styles.presetLabel}>DIRECTION</Text>
              <View style={styles.chipRow}>
                {DIRECTION_PRESETS.map((preset) => {
                  const selected = activeWind.source === 'manual' && manualDir === preset.key;
                  return (
                    <Pressable
                      key={preset.key}
                      onPress={() => handleSelectDirection(preset.key)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.chip,
                        selected && styles.chipSelectedDir,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.chipTextSelected,
                        ]}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {/* 1-line Stability Cue */}
          <View style={[styles.cueBox, { borderLeftColor: windAccent }]}>
            <Text style={styles.cueLabel}>{advice.label}</Text>
            <Text style={styles.cueText}>{advice.stabilityCue}</Text>
          </View>

          {/* Wind-adjusted bagged disc pills */}
          {advice.recommendedDiscs.length > 0 && (
            <View style={styles.discSection}>
              <Text style={styles.presetLabel}>WIND-ADJUSTED BAG PICKS</Text>
              <View style={styles.discRow}>
                {advice.recommendedDiscs.map((disc) => {
                  const eff = getEffectiveFlightNumbers(disc);
                  return (
                    <Pressable
                      key={disc.id}
                      onPress={() => {
                        selectHaptic();
                        onSelectDisc?.(disc);
                      }}
                      disabled={!onSelectDisc}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.discPill,
                        pressed && onSelectDisc && styles.btnPressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.discDot,
                          { backgroundColor: disc.color || Colors.pine },
                        ]}
                      />
                      <View style={styles.discMeta}>
                        <Text style={styles.discName} numberOfLines={1}>
                          {disc.name}
                        </Text>
                        <Text style={styles.discNumbers}>
                          {eff.speed}|{eff.glide}|{eff.turn}|{eff.fade} · {getStabilityShort(disc)}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.borderStrong,
    borderRadius: 0,
    overflow: 'hidden',
  },
  headerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  headerStripExpanded: {
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.bg,
  },
  headerPressed: {
    opacity: 0.85,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
    minWidth: 0,
  },
  iconChip: {
    width: 28,
    height: 28,
    borderRadius: 0,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerLabel: {
    fontFamily: Fonts.displayBold,
    fontSize: 15,
    letterSpacing: 0.5,
    color: Colors.textPrimary,
  },
  headerSub: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  deltaPill: {
    borderWidth: 1.25,
    borderRadius: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  deltaPillText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    letterSpacing: 0.3,
  },
  body: {
    padding: 12,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  dialWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 112,
  },
  dialCaptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 102,
    marginTop: 2,
  },
  dialCaption: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textSecondary,
  },
  metricsCol: {
    flex: 1,
    gap: 7,
    minWidth: 0,
  },
  metricsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  sourceBadge: {
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  sourceBadgeText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.4,
  },
  liveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.pine,
    borderWidth: 1.5,
    borderColor: Colors.borderStrong,
    borderRadius: 0,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  liveBtnText: {
    fontFamily: Fonts.displayBold,
    fontSize: 12.5,
    letterSpacing: 0.5,
    color: Colors.white,
  },
  btnPressed: {
    opacity: 0.78,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  readoutGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  readoutBox: {
    flex: 1,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingVertical: 5,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  readoutBoxHighlight: {
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surfaceElevated,
  },
  readoutLabel: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.textMuted,
    letterSpacing: 0.4,
  },
  readoutValue: {
    fontFamily: Fonts.monoBold,
    fontSize: 12,
    color: Colors.textPrimary,
    marginTop: 1,
  },
  componentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  componentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  componentText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textPrimary,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendSwatch: {
    width: 9,
    height: 3,
    borderRadius: 0,
  },
  legendText: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.textSecondary,
  },
  gustText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.accent,
    marginLeft: 'auto',
  },
  errorBox: {
    backgroundColor: Colors.doubleDim,
    borderWidth: 1,
    borderColor: Colors.danger,
    borderRadius: 0,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  errorText: {
    fontFamily: Fonts.sansMed,
    fontSize: 11.5,
    color: Colors.danger,
  },
  presetsSection: {
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  presetGroup: {
    gap: 4,
  },
  presetLabel: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    letterSpacing: 0.5,
    color: Colors.textMuted,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  chip: {
    flex: 1,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: {
    backgroundColor: Colors.accent,
    borderColor: Colors.borderStrong,
  },
  chipSelectedDir: {
    backgroundColor: Colors.pine,
    borderColor: Colors.borderStrong,
  },
  chipText: {
    fontFamily: Fonts.monoBold,
    fontSize: 11.5,
    color: Colors.textPrimary,
  },
  chipTextSelected: {
    color: Colors.white,
  },
  cueBox: {
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderLeftWidth: 3.5,
    borderRadius: 0,
    paddingHorizontal: 9,
    paddingVertical: 7,
    gap: 2,
  },
  cueLabel: {
    fontFamily: Fonts.displayBold,
    fontSize: 12,
    letterSpacing: 0.5,
    color: Colors.textPrimary,
  },
  cueText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textSecondary,
  },
  discSection: {
    gap: 5,
  },
  discRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  discPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.borderStrong,
    borderRadius: 0,
    paddingHorizontal: 9,
    paddingVertical: 6,
    minWidth: 96,
  },
  discDot: {
    width: 10,
    height: 10,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  discMeta: {
    gap: 1,
  },
  discName: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  discNumbers: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    color: Colors.textSecondary,
  },
});
