import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import {
  MAX_AVATAR_DATA_URL_CHARS,
  validateAvatarDataUrl,
} from '../engine/profileValidation';

export interface AvatarPickResult {
  ok: boolean;
  dataUrl?: string;
  bytes?: number;
  cancelled?: boolean;
  error?: string;
}

const TARGET_SIZE = 220;
const QUALITY_STEPS = [0.82, 0.7, 0.56, 0.42];
const MAX_TARGET_CHARS = 85_000;

function pickAndCompressWeb(): Promise<AvatarPickResult> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve({ ok: false, error: 'File picker unavailable in this environment.' });
      return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp,image/*';
    input.style.display = 'none';
    document.body.appendChild(input);

    let settled = false;
    const finish = (res: AvatarPickResult) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(res);
    };

    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        finish({ ok: false, cancelled: true });
        return;
      }
      if (!file.type.startsWith('image/')) {
        finish({ ok: false, error: 'Choose a JPEG, PNG, or WebP image file.' });
        return;
      }
      if (file.type === 'image/svg+xml') {
        finish({ ok: false, error: 'SVG images are not supported. Use JPEG, PNG, or WebP.' });
        return;
      }

      const reader = new FileReader();
      reader.onerror = () => finish({ ok: false, error: 'Could not read selected image.' });
      reader.onload = () => {
        const img = new Image();
        img.onerror = () =>
          finish({ ok: false, error: 'Could not decode selected image. Try a JPEG or PNG.' });
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = TARGET_SIZE;
            canvas.height = TARGET_SIZE;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              finish({ ok: false, error: 'Image compression unavailable in this browser.' });
              return;
            }

            // Center-crop to square
            const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
            const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
            const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

            ctx.fillStyle = '#FCF9F2';
            ctx.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);
            ctx.drawImage(img, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);

            let bestUrl = '';
            for (const q of QUALITY_STEPS) {
              bestUrl = canvas.toDataURL('image/jpeg', q);
              if (bestUrl.length <= MAX_TARGET_CHARS) break;
            }

            const err = validateAvatarDataUrl(bestUrl);
            if (err) {
              finish({ ok: false, error: err });
              return;
            }

            finish({
              ok: true,
              dataUrl: bestUrl,
              bytes: Math.round((bestUrl.length * 3) / 4),
            });
          } catch {
            finish({ ok: false, error: 'Failed to resize selected photo.' });
          }
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    };

    input.oncancel = () => finish({ ok: false, cancelled: true });
    input.click();
  });
}

async function pickAndCompressNative(): Promise<AvatarPickResult> {
  try {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return {
        ok: false,
        error: 'Photo library permission denied. Enable access in device settings.',
      };
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.35,
      base64: true,
    });

    if (res.canceled || !res.assets?.[0]) {
      return { ok: false, cancelled: true };
    }

    const asset = res.assets[0];
    if (!asset.base64) {
      return { ok: false, error: 'Could not read image bytes from photo library.' };
    }

    const dataUrl = `data:image/jpeg;base64,${asset.base64}`;
    if (dataUrl.length > MAX_AVATAR_DATA_URL_CHARS) {
      return {
        ok: false,
        error: 'Selected photo is too large after compression. Try a smaller photo.',
      };
    }

    const err = validateAvatarDataUrl(dataUrl);
    if (err) {
      return { ok: false, error: err };
    }

    return {
      ok: true,
      dataUrl,
      bytes: Math.round((dataUrl.length * 3) / 4),
    };
  } catch {
    return { ok: false, error: 'Could not open photo library.' };
  }
}

export function pickAndCompressAvatar(): Promise<AvatarPickResult> {
  if (Platform.OS === 'web') {
    return pickAndCompressWeb();
  }
  return pickAndCompressNative();
}
