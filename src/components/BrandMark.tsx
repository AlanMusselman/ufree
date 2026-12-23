import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { Colors } from '../theme/colors';

interface BrandMarkProps {
  size?: number;
}

/**
 * Custom uFree disc-flight emblem: matte ink basket silhouette + signal orange S-curve flight path.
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
      {/* Basket pole & cage */}
      <Line x1={25.5} y1={9.5} x2={25.5} y2={28.5} stroke={Colors.ink} strokeWidth={2} strokeLinecap="round" />
      <Line x1={20.5} y1={11} x2={30.5} y2={11} stroke={Colors.ink} strokeWidth={2.2} strokeLinecap="round" />
      <Path d="M21.5 11.5L22.5 19H28.5L29.5 11.5" stroke={Colors.ink} strokeWidth={1.3} strokeLinejoin="round" fill="none" />
      <Line x1={20} y1={19.5} x2={31} y2={19.5} stroke={Colors.ink} strokeWidth={2} strokeLinecap="round" />
      <Line x1={22.5} y1={28.5} x2={28.5} y2={28.5} stroke={Colors.ink} strokeWidth={2} strokeLinecap="round" />
      {/* Flight S-curve */}
      <Path
        d="M5.5 25.5C9.5 25 10.5 13.5 16.5 13.5C18.5 13.5 19.8 14.5 21 15"
        stroke={Colors.accent}
        strokeWidth={2.2}
        strokeLinecap="round"
        fill="none"
      />
      {/* Disc release dot */}
      <Circle cx={6} cy={25.5} r={2.2} fill={Colors.ink} />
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
