import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, formatRelativeScore, getScoreColor } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { Round } from '../types/models';
import { ScoreMark } from './ScoreBadge';

interface ScorecardGridProps {
  round: Round;
  onSelectHole?: (holeNumber: number) => void;
}

export const ScorecardGrid: React.FC<ScorecardGridProps> = ({ round, onSelectHole }) => {
  const basePlayer = round.players[0];
  if (!basePlayer) return null;

  const holes = basePlayer.holes;
  const hasBackNine = holes.length > 9;
  const frontHoles = holes.slice(0, 9);
  const backHoles = hasBackNine ? holes.slice(9) : [];

  const renderSegment = (label: string, segHoles: typeof holes) => {
    const segPar = segHoles.reduce((s, h) => s + h.par, 0);
    return (
      <View key={label} style={styles.sheet}>
        <View style={styles.sheetLabelBar}>
          <Text style={styles.sheetLabel}>{label}</Text>
          <Text style={styles.sheetMeta}>PAR {segPar}</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1 }}
        >
          <View style={{ flex: 1, minWidth: 84 + segHoles.length * 34 + 44 }}>
            {/* Hole Number Header */}
            <View style={styles.row}>
              <View style={[styles.nameCell, styles.headerCell]}>
                <Text style={styles.headerText}>HOLE</Text>
              </View>
              {segHoles.map((h) => (
                <Pressable
                  key={h.holeNumber}
                  onPress={() => onSelectHole?.(h.holeNumber)}
                  style={[styles.scoreCell, styles.headerCell]}
                >
                  <Text style={styles.headerText}>{h.holeNumber}</Text>
                </Pressable>
              ))}
              <View style={[styles.totalCell, styles.headerCell]}>
                <Text style={styles.headerText}>TOT</Text>
              </View>
            </View>

            {/* Par row */}
            <View style={styles.row}>
              <View style={[styles.nameCell, styles.parCell]}>
                <Text style={styles.parText}>PAR</Text>
              </View>
              {segHoles.map((h) => (
                <View key={h.holeNumber} style={[styles.scoreCell, styles.parCell]}>
                  <Text style={styles.parText}>{h.par}</Text>
                </View>
              ))}
              <View style={[styles.totalCell, styles.parCell]}>
                <Text style={styles.parText}>{segPar}</Text>
              </View>
            </View>

            {/* Player rows with authentic circle/square notation */}
            {round.players.map((p, pIdx) => {
              const map = new Map(p.holes.map((h) => [h.holeNumber, h]));
              const segTotal = segHoles.reduce((s, h) => s + (map.get(h.holeNumber)?.strokes ?? 0), 0);
              const isLast = pIdx === round.players.length - 1;
              return (
                <View
                  key={p.playerName}
                  style={[styles.row, isLast && { borderBottomWidth: 0 }]}
                >
                  <View style={styles.nameCell}>
                    <Text style={styles.playerName} numberOfLines={1}>
                      {p.playerName}
                    </Text>
                  </View>
                  {segHoles.map((h) => {
                    const entry = map.get(h.holeNumber);
                    const strokes = entry?.strokes ?? 0;
                    return (
                      <Pressable
                        key={h.holeNumber}
                        onPress={() => onSelectHole?.(h.holeNumber)}
                        style={styles.scoreCell}
                      >
                        {strokes > 0 ? (
                          <ScoreMark strokes={strokes} par={h.par} size="grid" />
                        ) : (
                          <Text style={styles.unplayedDash}>-</Text>
                        )}
                      </Pressable>
                    );
                  })}
                  <View style={styles.totalCell}>
                    <Text style={styles.totalText}>{segTotal}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      </View>
    );
  };

  return (
    <View style={styles.wrap}>
      {renderSegment(hasBackNine ? 'FRONT 09' : 'SCORECARD', frontHoles)}
      {hasBackNine && renderSegment('BACK 09+', backHoles)}

      {/* Notation key */}
      <View style={styles.legendKey}>
        <Text style={styles.legendKeyText}>O = BIRDIE   ◎ = EAGLE   □ = BOGEY   ▣ = DBL+</Text>
      </View>

      {/* Newspaper box-score totals */}
      <View style={styles.totalsSheet}>
        <View style={styles.totalsHeader}>
          <Text style={styles.totalsHdrLabel}>PLAYER</Text>
          <View style={styles.totalsHdrRight}>
            <Text style={[styles.totalsHdrLabel, { width: 42, textAlign: 'right' }]}>TOT</Text>
            <Text style={[styles.totalsHdrLabel, { width: 40, textAlign: 'right' }]}>+/-</Text>
            <Text style={[styles.totalsHdrLabel, { width: 48, textAlign: 'right' }]}>RTG</Text>
          </View>
        </View>
        {round.players.map((p, idx) => (
          <View
            key={p.playerName}
            style={[
              styles.finalRow,
              idx === round.players.length - 1 && { borderBottomWidth: 0 },
            ]}
          >
            <Text style={styles.finalName} numberOfLines={1}>
              {p.playerName}
            </Text>
            <View style={styles.totalsHdrRight}>
              <Text style={styles.finalStrokes}>{p.totalStrokes}</Text>
              <Text style={[styles.finalRel, { color: getScoreColor(p.relativeScore) }]}>
                {formatRelativeScore(p.relativeScore)}
              </Text>
              <Text style={styles.finalRating}>
                {p.roundRating !== undefined ? p.roundRating : '--'}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    gap: 12,
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    overflow: 'hidden',
  },
  sheetLabelBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.ink,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  sheetLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 10,
    letterSpacing: 1,
  },
  sheetMeta: {
    fontFamily: Fonts.mono,
    color: Colors.surfaceElevated,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  nameCell: {
    width: 84,
    paddingVertical: 9,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  scoreCell: {
    flex: 1,
    minWidth: 34,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: Colors.border,
  },
  totalCell: {
    width: 44,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1.5,
    borderLeftColor: Colors.ink,
    backgroundColor: Colors.surfaceElevated,
  },
  headerCell: {
    backgroundColor: Colors.surfaceElevated,
    height: 28,
    paddingVertical: 0,
  },
  headerText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textPrimary,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  parCell: {
    backgroundColor: '#F6F2E8',
    height: 26,
    paddingVertical: 0,
  },
  parText: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
  },
  playerName: {
    fontFamily: Fonts.sansBold,
    color: Colors.textPrimary,
    fontSize: 12,
  },
  totalText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textPrimary,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  unplayedDash: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 13,
  },
  legendKey: {
    alignItems: 'center',
    paddingVertical: 2,
  },
  legendKeyText: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  totalsSheet: {
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    overflow: 'hidden',
  },
  totalsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: Colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: Colors.ink,
  },
  totalsHdrLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  totalsHdrRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  finalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  finalName: {
    fontFamily: Fonts.sansBold,
    color: Colors.textPrimary,
    fontSize: 15,
    flex: 1,
  },
  finalStrokes: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 14,
    width: 42,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  finalRel: {
    fontFamily: Fonts.monoBold,
    fontSize: 14,
    width: 40,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  finalRating: {
    fontFamily: Fonts.monoBold,
    color: Colors.sky,
    fontSize: 13,
    width: 48,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
