import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { Colors } from '../theme/colors';

interface BrandMarkProps {
  size?: number;
}

/**
 * San Francisco uFree emblem: Golden Gate Bridge Art Deco tower (#C0362C) +
 * suspension flight arc into a Monterey Cypress disc golf basket (#124532).
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ size = 30 }) => {
  return (
    <Svg width={size} height={size} viewBox="0 0 36 36">
      <Rect
        x={1.5}
        y={1.5}
        width={33}
        height={33}
        rx={0}
        fill={Colors.surface}
        stroke={Colors.ink}
        strokeWidth={2.4}
      />
      {/* Golden Gate Art Deco Twin Pier Tower (left) */}
      <Line x1={7.8} y1={8.5} x2={7.8} y2={28.5} stroke={Colors.accent} strokeWidth={2.2} strokeLinecap="square" />
      <Line x1={12.6} y1={8.5} x2={12.6} y2={28.5} stroke={Colors.accent} strokeWidth={2.2} strokeLinecap="square" />
      <Line x1={6.6} y1={13.0} x2={13.8} y2={13.0} stroke={Colors.accent} strokeWidth={1.8} strokeLinecap="square" />
      <Line x1={6.6} y1={19.0} x2={13.8} y2={19.0} stroke={Colors.accent} strokeWidth={1.8} strokeLinecap="square" />
      {/* Roadway deck anchor */}
      <Line x1={4.5} y1={24.8} x2={16.0} y2={24.8} stroke={Colors.ink} strokeWidth={1.6} strokeLinecap="square" />

      {/* Suspension / Flight S-curve from tower into GGP basket */}
      <Path
        d="M12.6 11.2 C 16.2 18.8, 17.6 13.0, 21.8 14.2"
        stroke={Colors.accent}
        strokeWidth={2.1}
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx={19.6} cy={14.5} r={1.8} fill={Colors.accent} stroke={Colors.ink} strokeWidth={0.9} />

      {/* Golden Gate Park Basket (right) */}
      <Line x1={26.2} y1={10.2} x2={26.2} y2={28.5} stroke={Colors.ink} strokeWidth={2.0} strokeLinecap="square" />
      <Rect
        x={21.4}
        y={9.4}
        width={9.6}
        height={3.2}
        rx={0}
        fill={Colors.pine}
        stroke={Colors.ink}
        strokeWidth={1.1}
      />
      <Path d="M22.4 12.8L23.4 19.2H29.0L30.0 12.8" stroke={Colors.ink} strokeWidth={1.2} strokeLinejoin="round" fill="none" />
      <Line x1={21.0} y1={19.6} x2={31.4} y2={19.6} stroke={Colors.ink} strokeWidth={1.9} strokeLinecap="square" />
      <Line x1={23.2} y1={28.2} x2={29.2} y2={28.2} stroke={Colors.ink} strokeWidth={2.0} strokeLinecap="square" />
    </Svg>
  );
};

interface FairwayLineRuleProps {
  width?: number;
}

/**
 * Minimalist tee-pad -> dashed flight arc -> basket flag graphic for the live Tee-Sign plate.
 */
export const FairwayLineRule: React.FC<FairwayLineRuleProps> = ({ width = 170 }) => {
  const endX = width - 12;
  const midX = width / 2;
  return (
    <Svg width={width} height={24} viewBox={`0 0 ${width} 24`}>
      {/* Tee pad */}
      <Rect x={2} y={13} width={11} height={6} rx={0} fill={Colors.ink} />
      {/* Flight arc */}
      <Path
        d={`M14 16 C ${midX * 0.6} 3, ${midX * 1.35} 21, ${endX - 6} 11`}
        stroke={Colors.accent}
        strokeWidth={2}
        strokeDasharray="4 3"
        strokeLinecap="round"
        fill="none"
      />
      {/* Pin / Basket */}
      <Line x1={endX} y1={4} x2={endX} y2={20} stroke={Colors.ink} strokeWidth={1.8} strokeLinecap="round" />
      <Line x1={endX - 5} y1={6} x2={endX + 5} y2={6} stroke={Colors.pine} strokeWidth={2.2} strokeLinecap="round" />
      <Line x1={endX - 4} y1={13} x2={endX + 4} y2={13} stroke={Colors.ink} strokeWidth={1.6} strokeLinecap="round" />
      <Line x1={endX - 3} y1={20} x2={endX + 3} y2={20} stroke={Colors.ink} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
};
