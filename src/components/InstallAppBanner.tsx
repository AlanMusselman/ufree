import AsyncStorage from '@react-native-async-storage/async-storage';
import { Download, Smartphone, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { selectHaptic, successHaptic } from '../utils/haptics';

const DISMISS_KEY = 'ufree:v1:install_dismissed';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isRunningStandalone(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return true;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
    return true;
  }
  return false;
}

function detectIosSafari(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isIos && isSafari;
}

export const InstallAppBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIosSafari, setIsIosSafari] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (isRunningStandalone()) return;

    let alive = true;
    setIsIosSafari(detectIosSafari());

    AsyncStorage.getItem(DISMISS_KEY)
      .then((val) => {
        if (!alive) return;
        const alreadyDismissed = val === '1';
        setDismissed(alreadyDismissed);
        if (!alreadyDismissed && detectIosSafari()) {
          setVisible(true);
        }
      })
      .catch(() => {
        if (alive) setDismissed(false);
      });

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      if (!alive) return;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const onAppInstalled = () => {
      if (!alive) return;
      setVisible(false);
      setDeferredPrompt(null);
      AsyncStorage.setItem(DISMISS_KEY, '1').catch(() => {});
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      alive = false;
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (Platform.OS !== 'web' || dismissed || !visible) return null;

  const handleDismiss = () => {
    selectHaptic();
    setDismissed(true);
    setVisible(false);
    AsyncStorage.setItem(DISMISS_KEY, '1').catch(() => {});
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    selectHaptic();
    try {
      await deferredPrompt.prompt();
      const res = await deferredPrompt.userChoice;
      if (res.outcome === 'accepted') {
        successHaptic();
        setVisible(false);
        AsyncStorage.setItem(DISMISS_KEY, '1').catch(() => {});
      }
    } catch {
      // Prompt dismissed or unsupported
    } finally {
      setDeferredPrompt(null);
    }
  };

  return (
    <View style={styles.banner}>
      <View style={styles.iconBox}>
        <Smartphone size={18} color={Colors.surface} strokeWidth={2.5} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title}>ADD uFree TO HOME SCREEN</Text>
        <Text style={styles.sub}>
          {deferredPrompt
            ? 'Full-screen offline app. Works with zero cell signal.'
            : isIosSafari
            ? 'Tap Share in Safari, then Add to Home Screen.'
            : 'Open browser menu, then Install App.'}
        </Text>
      </View>
      {deferredPrompt && (
        <Pressable
          onPress={handleInstall}
          style={({ pressed }) => [
            styles.installBtn,
            pressed && { transform: [{ translateY: 1 }] },
          ]}
        >
          <Download size={14} color={Colors.surface} strokeWidth={2.6} />
          <Text style={styles.installText}>INSTALL</Text>
        </Pressable>
      )}
      <Pressable
        onPress={handleDismiss}
        accessibilityLabel="Dismiss install banner"
        hitSlop={8}
        style={styles.closeBtn}
      >
        <X size={16} color={Colors.ink} strokeWidth={2.6} />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderBottomWidth: 4,
    borderRadius: 0,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginBottom: 14,
  },
  iconBox: {
    width: 34,
    height: 34,
    backgroundColor: Colors.pine,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: Fonts.displayBold,
    fontSize: 13,
    letterSpacing: 0.4,
    color: Colors.ink,
  },
  sub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    lineHeight: 15,
    color: Colors.textMuted,
  },
  installBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    borderRadius: 0,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  installText: {
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    letterSpacing: 0.5,
    color: Colors.surface,
  },
  closeBtn: {
    padding: 4,
    borderRadius: 0,
  },
});
