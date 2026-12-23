import * as Location from 'expo-location';
import { Minus, Navigation, Plus, Target } from 'lucide-react-native';
import React, { ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  Image,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import {
  computeRangefinderReadout,
  getTileGridForCenter,
  offsetCoordsByFeet,
  projectPointToMap,
  unprojectMapTap,
} from '../engine/geoEngine';
import { Colors, formatDistance, padHole } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { DistanceUnit, GeoPoint } from '../types/models';
import { selectHaptic, successHaptic } from '../utils/haptics';

interface HoleGpsMapProps {
  holeNumber: number;
  par: number;
  distanceUnit: DistanceUnit;
  teeCoord?: GeoPoint;
  basketCoord?: GeoPoint;
  fallbackCenter?: GeoPoint;
  onChangePins: (patch: { teeCoord?: GeoPoint; basketCoord?: GeoPoint }) => void;
}

type LayerMode = 'sat' | 'map' | 'grid';
type PinMode = 'view' | 'tee' | 'pin';

const MAP_HEIGHT = 310;
const DEFAULT_CENTER: GeoPoint = { lat: 37.7712, lon: -122.4902 };

function isValidCoord(pt?: GeoPoint | null): pt is GeoPoint {
  return (
    !!pt &&
    typeof pt.lat === 'number' &&
    typeof pt.lon === 'number' &&
    Number.isFinite(pt.lat) &&
    Number.isFinite(pt.lon)
  );
}

function getTileUrl(layer: LayerMode, z: number, x: number, y: number): string {
  if (layer === 'sat') {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}

export const HoleGpsMap: React.FC<HoleGpsMapProps> = ({
  holeNumber,
  par,
  distanceUnit,
  teeCoord,
  basketCoord,
  fallbackCenter,
  onChangePins,
}) => {
  const [layer, setLayer] = useState<LayerMode>('sat');
  const [zoom, setZoom] = useState(18);
  const [pinMode, setPinMode] = useState<PinMode>('view');
  const [mapWidth, setMapWidth] = useState(340);
  const [playerPos, setPlayerPos] = useState<GeoPoint | null>(null);
  const [isWatching, setIsWatching] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Tap SET TEE or SET PIN to place pins on map.');
  const watchRef = useRef<Location.LocationSubscription | null>(null);

  useEffect(() => {
    return () => {
      watchRef.current?.remove();
    };
  }, []);

  const safeTee = isValidCoord(teeCoord) ? teeCoord : undefined;
  const safeBasket = isValidCoord(basketCoord) ? basketCoord : undefined;
  const safePlayer = isValidCoord(playerPos) ? playerPos : null;
  const safeFallback = isValidCoord(fallbackCenter) ? fallbackCenter : DEFAULT_CENTER;

  const mapFrameRef = useRef<ComponentRef<typeof View> | null>(null);

  const center = useMemo<GeoPoint>(() => {
    if (safeTee && safeBasket) {
      return {
        lat: (safeTee.lat + safeBasket.lat) / 2,
        lon: (safeTee.lon + safeBasket.lon) / 2,
      };
    }
    if (safeTee) return safeTee;
    if (safeBasket) return safeBasket;
    if (safePlayer) return safePlayer;
    return safeFallback;
  }, [safeTee, safeBasket, safePlayer, safeFallback]);

  const tiles = useMemo(
    () =>
      layer === 'grid'
        ? []
        : getTileGridForCenter(center, zoom, mapWidth, MAP_HEIGHT),
    [layer, center, zoom, mapWidth]
  );

  const readout = useMemo(
    () => computeRangefinderReadout(safePlayer, safeTee ?? null, safeBasket ?? null),
    [safePlayer, safeTee, safeBasket]
  );

  const teePx = safeTee
    ? projectPointToMap(safeTee, center, zoom, mapWidth, MAP_HEIGHT)
    : null;
  const basketPx = safeBasket
    ? projectPointToMap(safeBasket, center, zoom, mapWidth, MAP_HEIGHT)
    : null;
  const playerPx = safePlayer
    ? projectPointToMap(safePlayer, center, zoom, mapWidth, MAP_HEIGHT)
    : null;

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 100 && Math.abs(w - mapWidth) > 2) {
      setMapWidth(w);
    }
  };

  const handleMapTap = (e: GestureResponderEvent) => {
    if (pinMode === 'view') return;
    const ne = e.nativeEvent as unknown as {
      locationX?: number;
      locationY?: number;
      offsetX?: number;
      offsetY?: number;
      clientX?: number;
      clientY?: number;
      currentTarget?: { getBoundingClientRect?: () => { left: number; top: number } };
    };

    let tapX: number | undefined =
      typeof ne.locationX === 'number' && Number.isFinite(ne.locationX)
        ? ne.locationX
        : undefined;
    let tapY: number | undefined =
      typeof ne.locationY === 'number' && Number.isFinite(ne.locationY)
        ? ne.locationY
        : undefined;

    if (
      (tapX === undefined || tapY === undefined) &&
      typeof ne.offsetX === 'number' &&
      Number.isFinite(ne.offsetX) &&
      typeof ne.offsetY === 'number' &&
      Number.isFinite(ne.offsetY)
    ) {
      tapX = ne.offsetX;
      tapY = ne.offsetY;
    }

    if (
      (tapX === undefined || tapY === undefined) &&
      typeof ne.clientX === 'number' &&
      typeof ne.clientY === 'number'
    ) {
      const node = mapFrameRef.current as unknown as {
        getBoundingClientRect?: () => { left: number; top: number };
      } | null;
      const rect = node?.getBoundingClientRect?.() ?? ne.currentTarget?.getBoundingClientRect?.();
      if (rect) {
        tapX = ne.clientX - rect.left;
        tapY = ne.clientY - rect.top;
      }
    }

    if (tapX === undefined || tapY === undefined) {
      // Fallback: place slightly offset from center so tap never emits NaN
      tapX = mapWidth / 2;
      tapY = MAP_HEIGHT / 2;
    }

    const clampedX = Math.max(8, Math.min(mapWidth - 8, tapX));
    const clampedY = Math.max(8, Math.min(MAP_HEIGHT - 8, tapY));
    const tappedCoord = unprojectMapTap(
      clampedX,
      clampedY,
      center,
      zoom,
      mapWidth,
      MAP_HEIGHT
    );
    if (!isValidCoord(tappedCoord)) return;

    selectHaptic();
    if (pinMode === 'tee') {
      onChangePins({ teeCoord: tappedCoord });
      setStatusMsg(`Hole ${padHole(holeNumber)} Tee pin updated.`);
      setPinMode('view');
    } else {
      onChangePins({ basketCoord: tappedCoord });
      setStatusMsg(`Hole ${padHole(holeNumber)} Basket pin updated.`);
      setPinMode('view');
    }
  };

  const dropGpsPin = async (kind: 'tee' | 'pin') => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setStatusMsg('GPS denied — use SET TEE / SET PIN tap mode instead.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const pt: GeoPoint = {
        lat: Math.round(pos.coords.latitude * 1e6) / 1e6,
        lon: Math.round(pos.coords.longitude * 1e6) / 1e6,
      };
      successHaptic();
      setPlayerPos(pt);
      if (kind === 'tee') {
        onChangePins({ teeCoord: pt });
        setStatusMsg(`GPS Tee saved for Hole ${padHole(holeNumber)}.`);
      } else {
        onChangePins({ basketCoord: pt });
        setStatusMsg(`GPS Basket pin saved for Hole ${padHole(holeNumber)}.`);
      }
    } catch {
      setStatusMsg('GPS unavailable — use SET TEE / SET PIN tap mode.');
    }
  };

  const toggleLiveGps = async () => {
    if (isWatching) {
      watchRef.current?.remove();
      watchRef.current = null;
      setIsWatching(false);
      setStatusMsg('Live GPS tracking paused.');
      return;
    }
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setStatusMsg('GPS denied — tap SIM WALK to preview rangefinder.');
        return;
      }
      setIsWatching(true);
      setStatusMsg('Live GPS tracking active.');
      watchRef.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 1500, distanceInterval: 2 },
        (pos) => {
          setPlayerPos({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          });
        }
      );
    } catch {
      setIsWatching(false);
      setStatusMsg('GPS unavailable — tap SIM WALK to preview rangefinder.');
    }
  };

  const handleSimulateWalk = () => {
    selectHaptic();
    if (safeTee && safeBasket) {
      // Place player ~42% down the fairway with slight offset
      setPlayerPos({
        lat: Math.round((safeTee.lat + (safeBasket.lat - safeTee.lat) * 0.42) * 1e6) / 1e6,
        lon: Math.round((safeTee.lon + (safeBasket.lon - safeTee.lon) * 0.42 + 0.00009) * 1e6) / 1e6,
      });
      setStatusMsg('Simulated fairway lie — showing live rangefinder distance.');
    } else {
      const dest = offsetCoordsByFeet(center.lat, center.lon, 110, 45);
      setPlayerPos({ lat: dest.latitude, lon: dest.longitude });
      setStatusMsg('Simulated player position placed on map.');
    }
  };

  return (
    <View style={styles.wrap}>
      {/* Layer + Zoom + Mode bar */}
      <View style={styles.topControls}>
        <View style={styles.segRow}>
          {(['sat', 'map', 'grid'] as const).map((l) => {
            const active = layer === l;
            return (
              <Pressable
                key={l}
                onPress={() => setLayer(l)}
                style={[styles.segBtn, active && styles.segBtnActive]}
              >
                <Text style={[styles.segText, active && styles.segTextActive]}>
                  {l.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.zoomRow}>
          <Pressable
            onPress={() => setZoom((z) => Math.max(16, z - 1))}
            style={styles.zoomBtn}
          >
            <Minus size={13} color={Colors.ink} />
          </Pressable>
          <Text style={styles.zoomLbl}>Z{zoom}</Text>
          <Pressable
            onPress={() => setZoom((z) => Math.min(19, z + 1))}
            style={styles.zoomBtn}
          >
            <Plus size={13} color={Colors.ink} />
          </Pressable>
        </View>
      </View>

      {/* Interactive Pin Mode Strip */}
      <View style={styles.pinModeRow}>
        {([
          { key: 'view', label: 'VIEW' },
          { key: 'tee', label: 'TAP: SET TEE' },
          { key: 'pin', label: 'TAP: SET PIN' },
        ] as const).map((m) => {
          const active = pinMode === m.key;
          return (
            <Pressable
              key={m.key}
              onPress={() => {
                selectHaptic();
                setPinMode(m.key);
                if (m.key === 'tee') setStatusMsg('Tap the map to place Tee pad.');
                else if (m.key === 'pin') setStatusMsg('Tap the map to place Basket pin.');
                else setStatusMsg('Viewing hole layout.');
              }}
              style={[
                styles.modeBtn,
                active && (m.key === 'pin' ? styles.modeBtnOrange : styles.modeBtnInk),
              ]}
            >
              <Text style={[styles.modeBtnText, active && { color: Colors.surface }]}>
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Map Canvas */}
      <View ref={mapFrameRef} style={styles.mapFrame} onLayout={handleLayout}>
        {/* Topo grid fallback background always sits underneath */}
        <Svg
          width={mapWidth}
          height={MAP_HEIGHT}
          style={StyleSheet.absoluteFill}
        >
          <Rect x={0} y={0} width={mapWidth} height={MAP_HEIGHT} fill="#E4E6D9" />
          {[0.2, 0.4, 0.6, 0.8].map((frac) => (
            <React.Fragment key={frac}>
              <Line
                x1={0}
                y1={MAP_HEIGHT * frac}
                x2={mapWidth}
                y2={MAP_HEIGHT * frac}
                stroke="#C9CEBC"
                strokeWidth={1}
              />
              <Line
                x1={mapWidth * frac}
                y1={0}
                x2={mapWidth * frac}
                y2={MAP_HEIGHT}
                stroke="#C9CEBC"
                strokeWidth={1}
              />
            </React.Fragment>
          ))}
        </Svg>

        {/* Stitched Slippy Tiles */}
        {tiles.map((t) => (
          <Image
            key={t.key}
            source={{ uri: getTileUrl(layer, t.z, t.x, t.y) }}
            style={{
              position: 'absolute',
              left: t.left,
              top: t.top,
              width: 256,
              height: 256,
            }}
          />
        ))}

        {/* Vector Pins & Flight Line Overlay */}
        <Pressable
          onPress={handleMapTap}
          style={StyleSheet.absoluteFill}
          accessibilityLabel="Hole GPS Map"
        >
          <Svg width={mapWidth} height={MAP_HEIGHT} pointerEvents="none">
            {/* Tee -> Basket Flight Line */}
            {teePx && basketPx && (
              <>
                <Line
                  x1={teePx.x}
                  y1={teePx.y}
                  x2={basketPx.x}
                  y2={basketPx.y}
                  stroke={Colors.ink}
                  strokeWidth={4}
                  strokeOpacity={0.5}
                  strokeDasharray="6 5"
                />
                <Line
                  x1={teePx.x}
                  y1={teePx.y}
                  x2={basketPx.x}
                  y2={basketPx.y}
                  stroke={Colors.surface}
                  strokeWidth={2}
                  strokeDasharray="6 5"
                />
                {readout.teeToPinFt !== null && (
                  <G
                    x={(teePx.x + basketPx.x) / 2}
                    y={(teePx.y + basketPx.y) / 2}
                  >
                    <Rect
                      x={-30}
                      y={-11}
                      width={60}
                      height={20}
                      rx={0}
                      fill={Colors.ink}
                      stroke={Colors.surface}
                      strokeWidth={1.2}
                    />
                    <SvgText
                      x={0}
                      y={3}
                      fill={Colors.surface}
                      fontSize={9}
                      fontFamily={Fonts.monoBold}
                      textAnchor="middle"
                    >
                      {formatDistance(readout.teeToPinFt, distanceUnit).toUpperCase()}
                    </SvgText>
                  </G>
                )}
              </>
            )}

            {/* Player -> Basket live range line */}
            {playerPx && basketPx && (
              <Line
                x1={playerPx.x}
                y1={playerPx.y}
                x2={basketPx.x}
                y2={basketPx.y}
                stroke={Colors.pine}
                strokeWidth={2.5}
                strokeDasharray="4 3"
              />
            )}

            {/* Tee Pad Marker */}
            {teePx && (
              <G x={teePx.x} y={teePx.y}>
                <Rect
                  x={-11}
                  y={-11}
                  width={22}
                  height={22}
                  rx={0}
                  fill={Colors.ink}
                  stroke={Colors.surface}
                  strokeWidth={2}
                />
                <SvgText
                  x={0}
                  y={4}
                  fill={Colors.surface}
                  fontSize={11}
                  fontFamily={Fonts.monoBold}
                  textAnchor="middle"
                >
                  T
                </SvgText>
              </G>
            )}

            {/* Basket Pin Marker */}
            {basketPx && (
              <G x={basketPx.x} y={basketPx.y}>
                <Circle
                  cx={0}
                  cy={0}
                  r={12}
                  fill={Colors.accent}
                  stroke={Colors.surface}
                  strokeWidth={2.2}
                />
                <SvgText
                  x={0}
                  y={4}
                  fill={Colors.surface}
                  fontSize={10}
                  fontFamily={Fonts.monoBold}
                  textAnchor="middle"
                >
                  P
                </SvgText>
              </G>
            )}

            {/* Player Live GPS Dot */}
            {playerPx && (
              <G x={playerPx.x} y={playerPx.y}>
                <Circle cx={0} cy={0} r={11} fill={Colors.pine} fillOpacity={0.28} />
                <Circle
                  cx={0}
                  cy={0}
                  r={6.5}
                  fill={Colors.pine}
                  stroke={Colors.surface}
                  strokeWidth={2}
                />
              </G>
            )}
          </Svg>
        </Pressable>

        {/* Active Hole badge inside corner */}
        <View style={styles.cornerBadge}>
          <Text style={styles.cornerText}>
            H{padHole(holeNumber)} · P{par}
          </Text>
        </View>
      </View>

      {/* Rangefinder Readout Strip */}
      <View style={styles.readoutStrip}>
        <View style={[styles.readoutCell, styles.readoutDivider]}>
          <Text style={styles.rLabel}>HOLE DIST</Text>
          <Text style={styles.rVal}>
            {readout.teeToPinFt !== null
              ? formatDistance(readout.teeToPinFt, distanceUnit).toUpperCase()
              : '--'}
          </Text>
        </View>
        <View style={[styles.readoutCell, styles.readoutDivider]}>
          <Text style={styles.rLabel}>TO PIN</Text>
          <Text style={[styles.rVal, { color: Colors.accent }]}>
            {readout.playerToPinFt !== null
              ? `${formatDistance(readout.playerToPinFt, distanceUnit).toUpperCase()}${
                  readout.bearingToPin ? ` ${readout.bearingToPin}` : ''
                }`
              : '--'}
          </Text>
        </View>
        <View style={styles.readoutCell}>
          <Text style={styles.rLabel}>FROM TEE</Text>
          <Text style={[styles.rVal, { color: Colors.pine }]}>
            {readout.playerToTeeFt !== null
              ? formatDistance(readout.playerToTeeFt, distanceUnit).toUpperCase()
              : '--'}
          </Text>
        </View>
      </View>

      <Text style={styles.statusMsg}>{statusMsg}</Text>

      {/* GPS Action Buttons */}
      <View style={styles.gpsBtnRow}>
        <Pressable onPress={() => dropGpsPin('tee')} style={styles.gpsAction}>
          <Text style={styles.gpsActionText}>GPS TEE</Text>
        </Pressable>
        <Pressable onPress={() => dropGpsPin('pin')} style={styles.gpsAction}>
          <Target size={12} color={Colors.ink} />
          <Text style={styles.gpsActionText}>GPS PIN</Text>
        </Pressable>
        <Pressable
          onPress={toggleLiveGps}
          style={[styles.gpsAction, isWatching && styles.gpsActionOn]}
        >
          <Navigation size={12} color={isWatching ? Colors.surface : Colors.ink} />
          <Text style={[styles.gpsActionText, isWatching && { color: Colors.surface }]}>
            {isWatching ? 'LIVE ON' : 'LIVE GPS'}
          </Text>
        </Pressable>
        <Pressable onPress={handleSimulateWalk} style={styles.gpsAction}>
          <Text style={styles.gpsActionText}>SIM WALK</Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    gap: 9,
  },
  topControls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  segRow: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  segBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    backgroundColor: Colors.surface,
  },
  segBtnActive: {
    backgroundColor: Colors.ink,
  },
  segText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  segTextActive: {
    color: Colors.surface,
  },
  zoomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  zoomBtn: {
    width: 28,
    height: 28,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomLbl: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.ink,
    minWidth: 26,
    textAlign: 'center',
  },
  pinModeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
  },
  modeBtnInk: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  modeBtnOrange: {
    backgroundColor: Colors.accent,
    borderColor: Colors.ink,
  },
  modeBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.4,
  },
  mapFrame: {
    height: MAP_HEIGHT,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
    backgroundColor: '#E4E6D9',
  },
  cornerBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(23,28,23,0.88)',
    borderRadius: 0,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  cornerText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  readoutStrip: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  readoutCell: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    gap: 2,
  },
  readoutDivider: {
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  rLabel: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textMuted,
    letterSpacing: 0.5,
  },
  rVal: {
    fontFamily: Fonts.displayBlack,
    fontSize: 20,
    color: Colors.ink,
    fontVariant: ['tabular-nums'],
  },
  statusMsg: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
    textAlign: 'center',
  },
  gpsBtnRow: {
    flexDirection: 'row',
    gap: 6,
  },
  gpsAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    backgroundColor: Colors.surface,
  },
  gpsActionOn: {
    backgroundColor: Colors.pine,
  },
  gpsActionText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.ink,
    letterSpacing: 0.3,
  },
});
