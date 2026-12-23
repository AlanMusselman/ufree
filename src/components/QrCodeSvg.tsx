import QRCode from 'qrcode';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { Colors } from '../theme/colors';

interface QrCodeSvgProps {
  value: string;
  size?: number;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({ value, size = 216 }) => {
  const matrix = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
      const count = qr.modules.size;
      const rects: Array<{ x: number; y: number }> = [];
      for (let r = 0; r < count; r += 1) {
        for (let c = 0; c < count; c += 1) {
          if (qr.modules.get(r, c)) {
            rects.push({ x: c, y: r });
          }
        }
      }
      return { count, rects };
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) return null;

  const quietZone = 3;
  const viewSize = matrix.count + quietZone * 2;

  return (
    <View style={[styles.frame, { width: size + 16, height: size + 16 }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${viewSize} ${viewSize}`}>
        <Rect x={0} y={0} width={viewSize} height={viewSize} fill={Colors.surface} />
        {matrix.rects.map((cell, i) => (
          <Rect
            key={i}
            x={cell.x + quietZone}
            y={cell.y + quietZone}
            width={1.02}
            height={1.02}
            fill={Colors.ink}
          />
        ))}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
});
