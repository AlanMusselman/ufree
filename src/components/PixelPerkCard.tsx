import AsyncStorage from '@react-native-async-storage/async-storage';
import { CheckCircle2, Download, Shield, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { selectHaptic, successHaptic } from '../utils/haptics';
import {
  claimPixelBayPerks,
  detectGooglePixelAsync,
  PIXEL_BANNER_HIDDEN_KEY,
  PixelDeviceInfo,
} from '../utils/pixelDevice';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PixelPerkCardProps {
  onClaimed?: (modelLabel: string) => void;
}

export const PixelPerkCard: React.FC<PixelPerkCardProps> = ({ onClaimed }) => {
  const [info, setInfo] = useState<PixelDeviceInfo | null>(null);
  const [hidden, setHidden] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      detectGooglePixelAsync(),
      AsyncStorage.getItem(PIXEL_BANNER_HIDDEN_KEY).catch(() => null),
    ]).then(([detected, hiddenVal]) => {
      if (!alive) return;
      setInfo(detected);
      setHidden(hiddenVal === '1' && detected.claimed);
      if (detected.isPixel && detected.claimed && detected.modelLabel) {
        onClaimed?.(detected.modelLabel);
      }
    });

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const onBeforeInstall = (e: Event) => {
        e.preventDefault();
        if (alive) setDeferredPrompt(e as BeforeInstallPromptEvent);
      };
      const onInstalled = () => {
        if (alive) setDeferredPrompt(null);
      };
      window.addEventListener('beforeinstallprompt', onBeforeInstall);
      window.addEventListener('appinstalled', onInstalled);
      return () => {
        alive = false;
        window.removeEventListener('beforeinstallprompt', onBeforeInstall);
        window.removeEventListener('appinstalled', onInstalled);
      };
    }

    return () => {
      alive = false;
    };
  }, []);

  if (!info?.isPixel || hidden) return null;

  const label = (info.modelLabel ?? 'Google Pixel').toUpperCase();

  const handleClaim = async () => {
    if (claiming) return;
    setClaiming(true);
    try {
      const res = await claimPixelBayPerks(info.modelLabel);
      successHaptic();
      setInfo({ ...info, claimed: true, modelLabel: res.modelLabel });
      onClaimed?.(res.modelLabel);
    } finally {
      setClaiming(false);
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    selectHaptic();
    try {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } catch {
      // dismissed
    } finally {
      setDeferredPrompt(null);
    }
  };

  const handleHideClaimed = () => {
    selectHaptic();
    setHidden(true);
    AsyncStorage.setItem(PIXEL_BANNER_HIDDEN_KEY, '1').catch(() => {});
  };

  if (info.claimed) {
    return (
      <View style={styles.claimedBanner}>
        <View style={styles.pixelStripeRow}>
          <View style={[styles.stripe, { backgroundColor: '#4285F4' }]} />
          <View style={[styles.stripe, { backgroundColor: Colors.accent }]} />
          <View style={[styles.stripe, { backgroundColor: '#F4B400' }]} />
          <View style={[styles.stripe, { backgroundColor: Colors.pine }]} />
        </View>
        <View style={styles.claimedInner}>
          <CheckCircle2 size={16} color={Colors.pine} strokeWidth={2.5} />
          <Text style={styles.claimedText} numberOfLines={2}>
            PIXEL BAY CLUB · 18H GGP CADDY LOADED · STAMP #00 ACTIVE
          </Text>
          <Pressable
            onPress={handleHideClaimed}
            accessibilityLabel="Dismiss Pixel banner"
            hitSlop={8}
            style={styles.closeBtn}
          >
            <X size={15} color={Colors.ink} strokeWidth={2.5} />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.pixelStripeRow}>
        <View style={[styles.stripe, { backgroundColor: '#4285F4' }]} />
        <View style={[styles.stripe, { backgroundColor: Colors.accent }]} />
        <View style={[styles.stripe, { backgroundColor: '#F4B400' }]} />
        <View style={[styles.stripe, { backgroundColor: Colors.pine }]} />
      </View>
      <View style={styles.body}>
        <View style={styles.eyebrowRow}>
          <Shield size={12} color={Colors.sky} strokeWidth={2.6} />
          <Text style={styles.eyebrow} numberOfLines={1}>
            GOOGLE PIXEL DETECTED · {label}
          </Text>
        </View>
        <Text style={styles.title}>PIXEL BAY PERKS UNLOCKED</Text>
        <View style={styles.perkList}>
          <View style={styles.perkRow}>
            <View style={[styles.bullet, { backgroundColor: '#4285F4' }]} />
            <Text style={styles.perkText}>
              18-Hole Golden Gate Park Pro Caddy Book (auto-loaded on every tee sign)
            </Text>
          </View>
          <View style={styles.perkRow}>
            <View style={[styles.bullet, { backgroundColor: Colors.accent }]} />
            <Text style={styles.perkText}>
              Pixel Founder Stamp (NO. 00) on your Stats Passport &amp; Player Card
            </Text>
          </View>
          <View style={styles.perkRow}>
            <View style={[styles.bullet, { backgroundColor: Colors.pine }]} />
            <Text style={styles.perkText}>
              Dual-Band GPS + 1-Tap Chrome Home Screen Install ($0 forever)
            </Text>
          </View>
        </View>

        <View style={styles.btnRow}>
          <Pressable
            onPress={handleClaim}
            disabled={claiming}
            style={({ pressed }) => [
              styles.claimBtn,
              pressed && { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
            ]}
          >
            {claiming ? (
              <ActivityIndicator size="small" color={Colors.surface} />
            ) : (
              <Text style={styles.claimText}>CLAIM PIXEL PERKS (FREE)</Text>
            )}
          </Pressable>
          {deferredPrompt && (
            <Pressable onPress={handleInstall} style={styles.installBtn}>
              <Download size={14} color={Colors.ink} strokeWidth={2.5} />
              <Text style={styles.installText}>INSTALL</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderBottomWidth: 4,
    borderRightWidth: 3,
    borderRadius: 0,
    overflow: 'hidden',
  },
  claimedBanner: {
    backgroundColor: Colors.pineDim,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    borderRadius: 0,
    overflow: 'hidden',
  },
  pixelStripeRow: {
    flexDirection: 'row',
    height: 4,
    width: '100%',
  },
  stripe: {
    flex: 1,
    height: 4,
  },
  claimedInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  claimedText: {
    flex: 1,
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.pine,
    letterSpacing: 0.4,
  },
  closeBtn: {
    padding: 2,
    borderRadius: 0,
  },
  body: {
    padding: 13,
    gap: 9,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  eyebrow: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.sky,
    letterSpacing: 0.6,
    flex: 1,
  },
  title: {
    fontFamily: Fonts.displayBlack,
    fontSize: 19,
    color: Colors.ink,
    letterSpacing: 0.3,
  },
  perkList: {
    gap: 6,
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bullet: {
    width: 7,
    height: 7,
    marginTop: 5,
    borderRadius: 0,
  },
  perkText: {
    flex: 1,
    fontFamily: Fonts.sansMed,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.textSecondary,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  claimBtn: {
    flex: 1,
    backgroundColor: Colors.ink,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 4,
    borderRadius: 0,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimText: {
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    color: Colors.surface,
    letterSpacing: 0.6,
  },
  installBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 4,
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  installText: {
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    color: Colors.ink,
    letterSpacing: 0.5,
  },
});
