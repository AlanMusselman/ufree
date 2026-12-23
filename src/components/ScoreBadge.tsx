import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Colors, formatRelativeScore, getScoreBgColor, getScoreColor } from '../theme/colors';
import { Fonts } from '../theme/typography';

interface ScoreBadgeProps {
  relativeScore: number;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Razor-sharp zero-radius ink-stamped round total block (monospace tabular numeral).
 */
export const ScoreBadge: React.FC<ScoreBadgeProps> = ({ relativeScore, size = 'md' }) => {
  const color = getScoreColor(relativeScore);
  const bg = relativeScore === 0 ? Colors.surface : getScoreBgColor(relativeScore);
  const borderColor = relativeScore === 0 ? Colors.ink : color;

  return (
    <View
      style={[
        styles.stampBase,
        size === 'sm' && styles.stampSm,
        size === 'lg' && styles.stampLg,
        { backgroundColor: bg, borderColor },
      ]}
    >
      <Text
        style={[
          styles.stampText,
          size === 'sm' && styles.stampTextSm,
          size === 'lg' && styles.stampTextLg,
          { color },
        ]}
      >
        {formatRelativeScore(relativeScore)}
      </Text>
    </View>
  );
};

interface ScoreMarkProps {
  strokes: number;
  par: number;
  size?: 'grid' | 'hero';
}

/**
 * Authentic printed golf/disc-golf scorecard notation with zero CSS border-radius:
 * - Eagle/Ace (<= -2): double SVG circle in ochre gold
 * - Birdie (-1): single SVG circle in forest pine
 * - Par (0): clean unboxed ink numeral
 * - Bogey (+1): sharp 0px single square in signal orange
 * - Double+ (>= +2): sharp 0px double square in crimson
 */
export const ScoreMark: React.FC<ScoreMarkProps> = ({ strokes, par, size = 'grid' }) => {
  const diff = strokes - par;
  const isHero = size === 'hero';
  const outer = isHero ? 58 : 26;
  const inner = isHero ? 48 : 20;

  const textStyle = isHero
    ? [styles.heroNum, { color: getScoreColor(diff) }]
    : [styles.gridNum, { color: getScoreColor(diff) }];

  if (diff === 0) {
    return (
      <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={textStyle}>{strokes}</Text>
      </View>
    );
  }

  if (diff === -1) {
    const sw = isHero ? 2.5 : 1.5;
    const r = inner / 2 - sw / 2;
    return (
      <View style={{ width: inner, height: inner, alignItems: 'center', justifyContent: 'center' }}>
        <Svg
          width={inner}
          height={inner}
          viewBox={`0 0 ${inner} ${inner}`}
          style={{ position: 'absolute', top: 0, left: 0 }}
        >
          <Circle
            cx={inner / 2}
            cy={inner / 2}
            r={r}
            fill={Colors.pineDim}
            stroke={Colors.pine}
            strokeWidth={sw}
          />
        </Svg>
        <Text style={textStyle}>{strokes}</Text>
      </View>
    );
  }

  if (diff <= -2) {
    const swOuter = isHero ? 2.2 : 1.3;
    const swInner = isHero ? 2 : 1.1;
    const rOuter = outer / 2 - swOuter / 2;
    const rInner = inner / 2 - swInner / 2;
    return (
      <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
        <Svg
          width={outer}
          height={outer}
          viewBox={`0 0 ${outer} ${outer}`}
          style={{ position: 'absolute', top: 0, left: 0 }}
        >
          <Circle
            cx={outer / 2}
            cy={outer / 2}
            r={rOuter}
            fill={Colors.goldDim}
            stroke={Colors.gold}
            strokeWidth={swOuter}
          />
          <Circle
            cx={outer / 2}
            cy={outer / 2}
            r={rInner}
            fill="none"
            stroke={Colors.gold}
            strokeWidth={swInner}
          />
        </Svg>
        <Text style={textStyle}>{strokes}</Text>
      </View>
    );
  }

  if (diff === 1) {
    return (
      <View
        style={{
          width: inner,
          height: inner,
          borderRadius: 0,
          borderWidth: isHero ? 2.5 : 1.5,
          borderColor: Colors.bogey,
          backgroundColor: Colors.bogeyDim,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={textStyle}>{strokes}</Text>
      </View>
    );
  }

  // Double+ (>= +2) — razor-sharp double ink square
  return (
    <View
      style={{
        width: outer,
        height: outer,
        borderRadius: 0,
        borderWidth: isHero ? 2.2 : 1.3,
        borderColor: Colors.double,
        backgroundColor: Colors.doubleDim,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: inner,
          height: inner,
          borderRadius: 0,
          borderWidth: isHero ? 2 : 1.2,
          borderColor: Colors.double,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={textStyle}>{strokes}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  stampBase: {
    minWidth: 46,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 0,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampSm: {
    minWidth: 36,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 0,
    borderWidth: 1.5,
    borderBottomWidth: 2.5,
  },
  stampLg: {
    minWidth: 70,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 0,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRightWidth: 3,
  },
  stampText: {
    fontFamily: Fonts.monoBold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  stampTextSm: {
    fontSize: 12,
  },
  stampTextLg: {
    fontFamily: Fonts.displayBlack,
    fontSize: 28,
    lineHeight: 30,
  },
  gridNum: {
    fontFamily: Fonts.monoBold,
    fontSize: 12,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
  },
  heroNum: {
    fontFamily: Fonts.displayBlack,
    fontSize: 34,
    lineHeight: 36,
    fontVariant: ['tabular-nums'],
  },
});
