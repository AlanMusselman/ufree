import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import {
  classifyStability,
  computeFlightPathPoints,
  getEffectiveFlightNumbers,
} from '../engine/bagEngine';
import { Colors } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { BagDisc, ThrowHand } from '../types/models';

const HANDS: ThrowHand[] = ['RHBH', 'LHBH', 'RHFH', 'LHFH'];
const SPEED_BANDS: Array<{ label: string; min: number; max: number }> = [
  { label: '11–14', min: 10.5, max: 16 },
  { label: '9–10', min: 8.5, max: 10.4 },
  { label: '6–8', min: 6, max: 8.4 },
  { label: '4–5', min: 3.5, max: 5.9 },
  { label: '1–3', min: 0, max: 3.4 },
];

interface BagFlightChartProps {
  discs: BagDisc[];
  hand: ThrowHand;
  selectedDiscId: string | null;
  onChangeHand: (hand: ThrowHand) => void;
  onSelectDisc: (discId: string | null) => void;
}

export const BagFlightChart: React.FC<BagFlightChartProps> = ({
  discs,
  hand,
  selectedDiscId,
  onChangeHand,
  onSelectDisc,
}) => {
  const [view, setView] = useState<'chart' | 'grid'>('chart');
  const activeDiscs = useMemo(() => discs.filter((d) => d.inBag), [discs]);
  const selectedDisc = useMemo(
    () => activeDiscs.find((d) => d.id === selectedDiscId) ?? null,
    [activeDiscs, selectedDiscId]
  );

  const svgW = 320;
  const svgH = 260;
  const padX = 28;
  const padTop = 18;
  const padBot = 22;
  const maxY = 460;

  const toX = (x: number) => svgW / 2 + (x / 100) * (svgW / 2 - padX);
  const toY = (yFt: number) => svgH - padBot - (Math.min(maxY, yFt) / maxY) * (svgH - padTop - padBot);

  const gridLines = [100, 200, 300, 400];

  return (
    <View style={styles.wrap}>
      {/* Toolbar: View Switch + Hand Switch */}
      <View style={styles.toolbar}>
        <View style={styles.viewTabs}>
          <Pressable
            onPress={() => setView('chart')}
            style={[styles.vTab, view === 'chart' && styles.vTabActive]}
          >
            <Text style={[styles.vTabText, view === 'chart' && styles.vTabTextActive]}>
              FLIGHT
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setView('grid')}
            style={[styles.vTab, view === 'grid' && styles.vTabActive]}
          >
            <Text style={[styles.vTabText, view === 'grid' && styles.vTabTextActive]}>
              MATRIX
            </Text>
          </Pressable>
        </View>

        <View style={styles.handRow}>
          {HANDS.map((h) => {
            const active = hand === h;
            return (
              <Pressable
                key={h}
                onPress={() => onChangeHand(h)}
                style={[styles.hChip, active && styles.hChipActive]}
              >
                <Text style={[styles.hChipText, active && styles.hChipTextActive]}>
                  {h}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {view === 'chart' ? (
        <View style={styles.chartBox}>
          <Svg width="100%" height={svgH} viewBox={`0 0 ${svgW} ${svgH}`}>
            {/* Distance rings / grid lines */}
            {gridLines.map((ft) => {
              const y = toY(ft);
              return (
                <React.Fragment key={ft}>
                  <Line
                    x1={10}
                    y1={y}
                    x2={svgW - 10}
                    y2={y}
                    stroke={Colors.border}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  <SvgText
                    x={12}
                    y={y - 3}
                    fill={Colors.textMuted}
                    fontSize={8}
                    fontFamily={Fonts.monoBold}
                  >
                    {ft} FT
                  </SvgText>
                </React.Fragment>
              );
            })}

            {/* Center aiming line */}
            <Line
              x1={svgW / 2}
              y1={padTop}
              x2={svgW / 2}
              y2={svgH - padBot}
              stroke={Colors.ink}
              strokeWidth={1}
              strokeOpacity={0.25}
              strokeDasharray="4 4"
            />

            {/* Disc flight paths */}
            {activeDiscs.map((disc) => {
              const pts = computeFlightPathPoints(disc, hand);
              const isSelected = selectedDiscId === disc.id;
              const dimmed = selectedDiscId !== null && !isSelected;
              const polyStr = pts.map((p) => `${toX(p.x)},${toY(p.y)}`).join(' ');
              const last = pts[pts.length - 1];
              return (
                <React.Fragment key={disc.id}>
                  <Polyline
                    points={polyStr}
                    fill="none"
                    stroke={disc.color}
                    strokeWidth={isSelected ? 3.4 : 2}
                    strokeOpacity={dimmed ? 0.2 : 0.92}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <Circle
                    cx={toX(last.x)}
                    cy={toY(last.y)}
                    r={isSelected ? 5 : 3.2}
                    fill={disc.color}
                    fillOpacity={dimmed ? 0.25 : 1}
                    stroke={Colors.surface}
                    strokeWidth={1}
                  />
                </React.Fragment>
              );
            })}

            {/* Tee pad release marker */}
            <Circle cx={svgW / 2} cy={svgH - padBot} r={4.5} fill={Colors.ink} />
            <SvgText
              x={svgW / 2 + 8}
              y={svgH - padBot + 3}
              fill={Colors.textMuted}
              fontSize={8}
              fontFamily={Fonts.monoBold}
            >
              TEE · {hand}
            </SvgText>
          </Svg>

          {/* Selected disc inspector footer */}
          <View style={styles.inspectorBar}>
            {selectedDisc ? (
              <>
                <View style={styles.inspLeft}>
                  <View style={[styles.swatch, { backgroundColor: selectedDisc.color }]} />
                  <Text style={styles.inspTitle}>
                    {selectedDisc.name} ({selectedDisc.brand})
                  </Text>
                </View>
                <Text style={styles.inspMeta}>
                  {(() => {
                    const eff = getEffectiveFlightNumbers(selectedDisc);
                    return `${eff.speed} · ${eff.glide} · ${eff.turn} · ${eff.fade}  (~${eff.estimatedDistanceFt} FT)`;
                  })()}
                </Text>
                <Pressable onPress={() => onSelectDisc(null)}>
                  <Text style={styles.clearLink}>ALL</Text>
                </Pressable>
              </>
            ) : (
              <Text style={styles.inspHint}>
                Tap any disc below to isolate its flight path ({activeDiscs.length} bagged).
              </Text>
            )}
          </View>
        </View>
      ) : (
        <View style={styles.matrixBox}>
          <View style={styles.matrixHeader}>
            <Text style={[styles.mHdr, { width: 44 }]}>SPD</Text>
            <Text style={[styles.mHdr, { flex: 1, textAlign: 'center' }]}>UNDER</Text>
            <Text style={[styles.mHdr, { flex: 1, textAlign: 'center' }]}>NEUTRAL</Text>
            <Text style={[styles.mHdr, { flex: 1, textAlign: 'center' }]}>OVER</Text>
          </View>
          {SPEED_BANDS.map((band, bIdx) => {
            const bandDiscs = activeDiscs.filter(
              (d) => d.speed >= band.min && d.speed <= band.max
            );
            const cols: Array<'understable' | 'neutral' | 'overstable'> = [
              'understable',
              'neutral',
              'overstable',
            ];
            return (
              <View
                key={band.label}
                style={[
                  styles.matrixRow,
                  bIdx === SPEED_BANDS.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <View style={styles.spdCell}>
                  <Text style={styles.spdText}>{band.label}</Text>
                </View>
                {cols.map((stab) => {
                  const items = bandDiscs.filter((d) => classifyStability(d) === stab);
                  return (
                    <View key={stab} style={styles.stabCell}>
                      {items.length === 0 ? (
                        <Text style={styles.emptyDash}>—</Text>
                      ) : (
                        items.map((d) => (
                          <Pressable
                            key={d.id}
                            onPress={() => onSelectDisc(d.id === selectedDiscId ? null : d.id)}
                            style={[
                              styles.matrixPill,
                              { borderColor: d.color },
                              selectedDiscId === d.id && { backgroundColor: Colors.ink },
                            ]}
                          >
                            <Text
                              style={[
                                styles.matrixPillText,
                                selectedDiscId === d.id && { color: Colors.surface },
                              ]}
                              numberOfLines={1}
                            >
                              {d.name}
                            </Text>
                          </Pressable>
                        ))
                      )}
                    </View>
                  );
                })}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  viewTabs: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  vTab: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: Colors.surface,
  },
  vTabActive: {
    backgroundColor: Colors.ink,
  },
  vTabText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  vTabTextActive: {
    color: Colors.surface,
  },
  handRow: {
    flexDirection: 'row',
    gap: 4,
  },
  hChip: {
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  hChipActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.ink,
  },
  hChipText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textSecondary,
  },
  hChipTextActive: {
    color: Colors.surface,
  },
  chartBox: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  inspectorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    backgroundColor: Colors.surfaceElevated,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  inspLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: Colors.ink,
  },
  inspTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.ink,
  },
  inspMeta: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  clearLink: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.accent,
  },
  inspHint: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.textMuted,
  },
  matrixBox: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  matrixHeader: {
    flexDirection: 'row',
    backgroundColor: Colors.ink,
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
  mHdr: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.surface,
    letterSpacing: 0.6,
  },
  matrixRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    minHeight: 42,
  },
  spdCell: {
    width: 48,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  spdText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.ink,
  },
  stabCell: {
    flex: 1,
    padding: 4,
    gap: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  emptyDash: {
    fontFamily: Fonts.mono,
    color: Colors.border,
    fontSize: 11,
  },
  matrixPill: {
    width: '100%',
    borderWidth: 1.25,
    borderLeftWidth: 3.5,
    borderRadius: 0,
    paddingHorizontal: 4,
    paddingVertical: 3,
    backgroundColor: Colors.bg,
  },
  matrixPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: Colors.ink,
    textAlign: 'center',
  },
});
