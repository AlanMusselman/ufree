import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { buildPixelGgpCaddyNotes } from '../data/pixelGgpCaddyPack';
import {
  parsePixelModelHint,
  parsePixelUserAgent,
  PixelParseResult,
} from '../engine/pixelDetection';
import { mergeCourseHoleNotes } from '../storage/caddyBookStorage';

export { parsePixelModelHint, parsePixelUserAgent, PixelParseResult };

export const PIXEL_VERIFIED_KEY = 'ufree:v1:pixel_verified';
export const PIXEL_CLAIMED_KEY = 'ufree:v1:pixel_perks_claimed';
export const PIXEL_BANNER_HIDDEN_KEY = 'ufree:v1:pixel_banner_hidden';

export interface PixelDeviceInfo {
  isPixel: boolean;
  modelLabel: string | null;
  isPreview: boolean;
  claimed: boolean;
}

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    brands?: Array<{ brand: string; version: string }>;
    getHighEntropyValues?: (hints: string[]) => Promise<{ model?: string; platform?: string }>;
  };
}

function hasPixelPreviewQuery(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('pixel') === '1';
  } catch {
    return false;
  }
}

export async function detectGooglePixelAsync(): Promise<PixelDeviceInfo> {
  const isPreview = hasPixelPreviewQuery();
  let claimed = false;
  let storedLabel: string | null = null;

  try {
    const [claimedRaw, verifiedRaw] = await Promise.all([
      AsyncStorage.getItem(PIXEL_CLAIMED_KEY),
      AsyncStorage.getItem(PIXEL_VERIFIED_KEY),
    ]);
    claimed = claimedRaw === '1';
    if (verifiedRaw && verifiedRaw.trim().length > 0) {
      storedLabel = verifiedRaw.trim();
    }
  } catch {
    // Non-fatal
  }

  if (isPreview) {
    return {
      isPixel: true,
      modelLabel: storedLabel ?? 'Google Pixel',
      isPreview: true,
      claimed,
    };
  }

  if (storedLabel) {
    return {
      isPixel: true,
      modelLabel: storedLabel,
      isPreview: false,
      claimed,
    };
  }

  let detected: PixelParseResult = { isPixel: false, modelLabel: null };

  if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
    detected = parsePixelUserAgent(navigator.userAgent || '');

    if (!detected.isPixel) {
      const nav = navigator as NavigatorWithUAData;
      if (nav.userAgentData?.getHighEntropyValues) {
        try {
          const hints = await nav.userAgentData.getHighEntropyValues(['model']);
          if (hints?.model) {
            detected = parsePixelModelHint(hints.model);
          }
        } catch {
          // Browser denied high-entropy hints
        }
      }
    }
  } else if (Platform.OS === 'android') {
    const constants = Platform.constants as
      | { Brand?: string; Manufacturer?: string; Model?: string }
      | undefined;
    detected = parsePixelModelHint(
      constants?.Model,
      constants?.Brand ?? constants?.Manufacturer
    );
  }

  if (detected.isPixel && detected.modelLabel) {
    AsyncStorage.setItem(PIXEL_VERIFIED_KEY, detected.modelLabel).catch(() => {});
  }

  return {
    isPixel: detected.isPixel,
    modelLabel: detected.modelLabel,
    isPreview: false,
    claimed,
  };
}

export async function claimPixelBayPerks(
  modelLabel?: string | null
): Promise<{ holesLoaded: number; modelLabel: string }> {
  const effectiveLabel = modelLabel?.trim() || 'Google Pixel';
  const notes = buildPixelGgpCaddyNotes();
  await Promise.all([
    AsyncStorage.setItem(PIXEL_CLAIMED_KEY, '1'),
    AsyncStorage.setItem(PIXEL_VERIFIED_KEY, effectiveLabel),
    AsyncStorage.removeItem(PIXEL_BANNER_HIDDEN_KEY),
    mergeCourseHoleNotes('course-golden-gate-park', 'layout-ggp-main', notes),
  ]);
  return {
    holesLoaded: Object.keys(notes).length,
    modelLabel: effectiveLabel,
  };
}
