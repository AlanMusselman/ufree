import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { getInitials } from '../engine/profileValidation';
import { Colors } from '../theme/colors';
import { Fonts } from '../theme/typography';

interface PlayerAvatarProps {
  displayName: string;
  avatarColor: string;
  avatarDataUrl?: string | null;
  size?: number;
  borderRadius?: number;
  borderWidth?: number;
  fontSize?: number;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  displayName,
  avatarColor,
  avatarDataUrl,
  size = 44,
  borderRadius = 0,
  borderWidth = 1.5,
  fontSize,
}) => {
  const computedFontSize = fontSize ?? Math.max(9, Math.round(size * 0.44));
  const hasPhoto = Boolean(avatarDataUrl && avatarDataUrl.startsWith('data:image/'));

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius,
          borderWidth,
          backgroundColor: avatarColor,
        },
      ]}
    >
      {hasPhoto ? (
        <Image
          source={{ uri: avatarDataUrl! }}
          style={styles.img}
          resizeMode="cover"
          accessibilityLabel={`${displayName} avatar`}
        />
      ) : (
        <Text style={[styles.initials, { fontSize: computedFontSize }]}>
          {getInitials(displayName || 'OF')}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    borderColor: Colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  img: {
    width: '100%',
    height: '100%',
  },
  initials: {
    fontFamily: Fonts.displayBlack,
    color: Colors.surface,
    letterSpacing: 0.4,
  },
});
