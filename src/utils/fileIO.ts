import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export async function pickTextFile(
  mimeTypes: string[]
): Promise<{ name: string; content: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: mimeTypes,
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  let content = '';

  if (Platform.OS === 'web') {
    if (asset.file && typeof asset.file.text === 'function') {
      content = await asset.file.text();
    } else {
      const resp = await fetch(asset.uri);
      content = await resp.text();
    }
  } else {
    const pickedFile = new File(asset.uri);
    content = await pickedFile.text();
  }

  return {
    name: asset.name ?? 'import.txt',
    content,
  };
}

export async function exportTextFile(
  filename: string,
  content: string,
  mimeType: string
): Promise<{ ok: boolean; message: string }> {
  if (Platform.OS === 'web') {
    try {
      const g = globalThis as unknown as {
        document?: {
          createElement: (tag: string) => {
            href: string;
            download: string;
            click: () => void;
            remove: () => void;
          };
          body?: { appendChild: (el: unknown) => void };
        };
        URL?: {
          createObjectURL: (b: Blob) => string;
          revokeObjectURL: (u: string) => void;
        };
      };

      if (g.document && g.URL && typeof Blob !== 'undefined') {
        const blob = new Blob([content], { type: mimeType });
        const url = g.URL.createObjectURL(blob);
        const anchor = g.document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        g.document.body?.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => g.URL?.revokeObjectURL(url), 1000);
        return { ok: true, message: `Downloaded ${filename}` };
      }

      return { ok: false, message: 'Browser download is unavailable in this environment.' };
    } catch {
      return { ok: false, message: 'Could not trigger browser download.' };
    }
  }

  try {
    const target = new File(Paths.cache, filename);
    target.create({ overwrite: true });
    await target.write(content);

    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      return { ok: true, message: `Saved to cache: ${filename}` };
    }
    await Sharing.shareAsync(target.uri, {
      mimeType,
      dialogTitle: `Export ${filename}`,
    });
    return { ok: true, message: `Exported ${filename}` };
  } catch {
    return { ok: false, message: 'Failed to export file on device.' };
  }
}
