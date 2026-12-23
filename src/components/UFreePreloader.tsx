import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { Colors } from '../theme/colors';
import { Fonts } from '../theme/typography';

interface UFreePreloaderProps {
  ready: boolean;
  onFinished: () => void;
}

const MIN_DISPLAY_MS = 820;

function sampleFlightCurve(t: number): { x: number; y: number } {
  const p0 = { x: 30, y: 92 };
  const p1 = { x: 92, y: 12 };
  const p2 = { x: 168, y: 84 };
  const p3 = { x: 214, y: 50 };
  const u = 1 - t;
  const x =
    u * u * u * p0.x +
    3 * u * u * t * p1.x +
    3 * u * t * t * p2.x +
    t * t * t * p3.x;
  const y =
    u * u * u * p0.y +
    3 * u * u * t * p1.y +
    3 * u * t * t * p2.y +
    t * t * t * p3.y;
  return { x, y };
}

export const UFreePreloader: React.FC<UFreePreloaderProps> = ({ ready, onFinished }) => {
  const flightAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const minElapsedRef = useRef(false);
  const readyRef = useRef(ready);
  const doneRef = useRef(false);
  const onFinishedRef = useRef(onFinished);
  const [progress, setProgress] = useState(0);
  const [fading, setFading] = useState(false);

  readyRef.current = ready;
  onFinishedRef.current = onFinished;

  const tryDismiss = () => {
    if (doneRef.current || !minElapsedRef.current || !readyRef.current) return;
    doneRef.current = true;
    setFading(true);
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 220,
      easing: Easing.in(Easing.quad),
      useNativeDriver: false,
    }).start(() => onFinishedRef.current());
  };

  useEffect(() => {
    const id = flightAnim.addListener(({ value }) => {
      setProgress(value);
    });

    const anim = Animated.timing(flightAnim, {
      toValue: 1,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();

    const timer = setTimeout(() => {
      minElapsedRef.current = true;
      tryDismiss();
    }, MIN_DISPLAY_MS);

    return () => {
      flightAnim.removeListener(id);
      anim.stop();
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    tryDismiss();
  }, [ready]);

  const discT = Math.min(1, progress * 1.12);
  const discPos = sampleFlightCurve(discT);
  const rippleT = Math.max(0, (progress - 0.68) / 0.32);
  const dashTotal = 235;
  const dashOffset = Math.max(0, dashTotal * (1 - discT));
  const titleOpacity = Math.max(0, Math.min(1, (progress - 0.15) / 0.45));
  const barPct = Math.round(Math.min(100, Math.max(8, progress * 100)));

  return (
    <Animated.View
      pointerEvents={fading ? 'none' : 'auto'}
      style={[styles.overlay, { opacity: fadeAnim }]}
      accessibilityLabel="uFree Loading"
    >
      {/* Sharp Architectural Survey Grid Frame */}
      <View style={styles.surveyFrame} pointerEvents="none">
        <Svg width={420} height={420} viewBox="0 0 420 420">
          <Rect x={14} y={14} width={392} height={392} stroke={Colors.border} strokeWidth={1} strokeDasharray="6 6" fill="none" />
          <Rect x={46} y={46} width={328} height={328} stroke={Colors.surfaceElevated} strokeWidth={1.5} fill="none" />
          <Line x1={210} y1={0} x2={210} y2={420} stroke={Colors.border} strokeWidth={1} strokeDasharray="3 9" />
          <Line x1={0} y1={210} x2={420} y2={210} stroke={Colors.border} strokeWidth={1} strokeDasharray="3 9" />
        </Svg>
      </View>

      {/* Center Zero-Radius Swiss Fieldcraft Plate */}
      <View style={styles.card}>
        {/* Architectural Corner Registration Brackets */}
        <View style={[styles.tick, styles.tickTL]} />
        <View style={[styles.tick, styles.tickTR]} />
        <View style={[styles.tick, styles.tickBL]} />
        <View style={[styles.tick, styles.tickBR]} />

        <View style={styles.eyebrowBar}>
          <Text style={styles.eyebrow}>SAN FRANCISCO · 37.77°N</Text>
        </View>

        {/* Animated Disc Flight Across the Bay -> GGP Basket */}
        <View style={styles.svgBox}>
          <Svg width={250} height={116} viewBox="0 0 250 116">
            {/* Subtle Marin Headlands ridge line */}
            <Path
              d="M12 102 L44 74 L74 84 L112 62 L152 80 L190 70 L238 102"
              stroke={Colors.border}
              strokeWidth={1.2}
              strokeDasharray="3 4"
              fill="none"
            />
            {/* Subtle Golden Gate Bridge twin pier tower */}
            <Line x1={62} y1={24} x2={62} y2={101} stroke={Colors.accent} strokeWidth={2} opacity={0.38} />
            <Line x1={78} y1={24} x2={78} y2={101} stroke={Colors.accent} strokeWidth={2} opacity={0.38} />
            <Line x1={58} y1={40} x2={82} y2={40} stroke={Colors.accent} strokeWidth={1.8} opacity={0.38} />
            <Line x1={58} y1={62} x2={82} y2={62} stroke={Colors.accent} strokeWidth={1.8} opacity={0.38} />
            <Line x1={12} y1={84} x2={122} y2={84} stroke={Colors.border} strokeWidth={1.2} opacity={0.6} />

            <Line x1={12} y1={102} x2={238} y2={102} stroke={Colors.ink} strokeWidth={1.5} />
            {/* Sharp 0px Tee Pad */}
            <Rect x={14} y={91} width={28} height={11} rx={0} fill={Colors.ink} />

            {/* Basket & Chains */}
            <Line x1={216} y1={32} x2={216} y2={101} stroke={Colors.ink} strokeWidth={3} />
            <Rect x={197} y={30} width={38} height={8} rx={0} fill={Colors.pine} stroke={Colors.ink} strokeWidth={1.5} />
            <Path d="M203 38L205 63H227L229 38" stroke={Colors.textSecondary} strokeWidth={1.5} fill="none" />
            <Line x1={209} y1={38} x2={211} y2={62} stroke={Colors.textSecondary} strokeWidth={1.2} />
            <Line x1={223} y1={38} x2={221} y2={62} stroke={Colors.textSecondary} strokeWidth={1.2} />
            <Path d="M198 63H234L229 73H203Z" stroke={Colors.ink} strokeWidth={2.2} fill="none" />
            <Line x1={204} y1={101} x2={228} y2={101} stroke={Colors.ink} strokeWidth={3.5} />

            {/* S-Curve Flight Path Trail */}
            <Path
              d="M30 92 C 92 12, 168 84, 214 50"
              stroke={Colors.accent}
              strokeWidth={3}
              strokeDasharray={`${dashTotal} ${dashTotal}`}
              strokeDashoffset={dashOffset}
              fill="none"
            />

            {/* Sharp Geometric Chain-Hit Shockwave */}
            {rippleT > 0 && (
              <>
                <Rect
                  x={216 - (10 + rippleT * 24)}
                  y={50 - (10 + rippleT * 24)}
                  width={(10 + rippleT * 24) * 2}
                  height={(10 + rippleT * 24) * 2}
                  rx={0}
                  stroke={Colors.pine}
                  strokeWidth={2}
                  opacity={1 - rippleT}
                  fill="none"
                />
                <Circle
                  cx={216}
                  cy={50}
                  r={4 + rippleT * 16}
                  stroke={Colors.gold}
                  strokeWidth={1.6}
                  opacity={1 - rippleT * 0.85}
                  fill="none"
                />
              </>
            )}

            {/* Flying Disc */}
            <Circle
              cx={discPos.x}
              cy={discPos.y}
              r={discT >= 0.99 ? 5.5 : 7}
              fill={Colors.accent}
              stroke={Colors.ink}
              strokeWidth={2.4}
            />
          </Svg>
        </View>

        {/* Wordmark */}
        <View style={[styles.brandWrap, { opacity: titleOpacity }]}>
          <Text style={styles.wordmark}>uFree</Text>
          <View style={styles.accentRule} />
          <Text style={styles.tagline}>
            SAN FRANCISCO DISC GOLF · $0 FOREVER · OFFLINE
          </Text>
        </View>

        {/* Razor-Sharp Progress Track */}
        <View style={styles.trackWrap}>
          <View style={styles.track}>
            <View style={[styles.trackFill, { width: `${barPct}%` }]} />
          </View>
          <Text style={styles.statusText}>
            {ready && progress >= 0.92 ? 'READY AT GOLDEN GATE PARK' : 'LOADING SF FIELD LEDGER...'}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    backgroundColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  surveyFrame: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 324,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderBottomWidth: 6,
    borderRightWidth: 4,
    borderRadius: 0,
    paddingHorizontal: 22,
    paddingVertical: 26,
    alignItems: 'center',
    gap: 12,
    position: 'relative',
  },
  tick: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderColor: Colors.accent,
  },
  tickTL: {
    top: 6,
    left: 6,
    borderTopWidth: 2,
    borderLeftWidth: 2,
  },
  tickTR: {
    top: 6,
    right: 6,
    borderTopWidth: 2,
    borderRightWidth: 2,
  },
  tickBL: {
    bottom: 6,
    left: 6,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
  },
  tickBR: {
    bottom: 6,
    right: 6,
    borderBottomWidth: 2,
    borderRightWidth: 2,
  },
  eyebrowBar: {
    borderWidth: 1.5,
    borderColor: Colors.accent,
    backgroundColor: Colors.accentDim,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 0,
  },
  eyebrow: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.accent,
    letterSpacing: 1.4,
  },
  svgBox: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
  brandWrap: {
    alignItems: 'center',
    gap: 7,
  },
  wordmark: {
    fontFamily: Fonts.displayBlack,
    fontSize: 52,
    lineHeight: 54,
    color: Colors.ink,
    letterSpacing: 1.2,
  },
  accentRule: {
    width: 120,
    height: 3,
    backgroundColor: Colors.accent,
    borderRadius: 0,
  },
  tagline: {
    fontFamily: Fonts.monoBold,
    fontSize: 8.5,
    color: Colors.textSecondary,
    letterSpacing: 0.7,
    textAlign: 'center',
  },
  trackWrap: {
    width: '100%',
    gap: 6,
    marginTop: 6,
  },
  track: {
    width: '100%',
    height: 9,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    backgroundColor: Colors.pine,
  },
  statusText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textMuted,
    letterSpacing: 0.9,
    textAlign: 'center',
  },
});
