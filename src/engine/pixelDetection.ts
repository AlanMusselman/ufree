export interface PixelParseResult {
  isPixel: boolean;
  modelLabel: string | null;
}

function normalizePixelLabel(raw: string): string {
  const cleaned = raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^google\s+/i, '');
  if (!cleaned) return 'Google Pixel';
  if (/^pixel\b/i.test(cleaned)) {
    return cleaned.replace(/^pixel/i, 'Pixel');
  }
  return `Pixel ${cleaned}`;
}

/**
 * Pure UA matcher for Google Pixel phones, Fold, and Tablet.
 */
export function parsePixelUserAgent(ua: string): PixelParseResult {
  if (!ua || typeof ua !== 'string') return { isPixel: false, modelLabel: null };
  const match = ua.match(
    /\b(Pixel(?:\s+(?:\d{1,2}(?:\s*Pro(?:\s*XL)?|\s*a)?|Fold|Tablet))?)\b/i
  );
  if (!match) return { isPixel: false, modelLabel: null };
  return { isPixel: true, modelLabel: normalizePixelLabel(match[1]) };
}

/**
 * Pure matcher for Chromium Client Hints (`Sec-CH-UA-Model`) and Android Platform.constants.
 */
export function parsePixelModelHint(model?: string, brand?: string): PixelParseResult {
  const m = (model ?? '').trim();
  const b = (brand ?? '').trim().toLowerCase();

  if (m && /pixel/i.test(m)) {
    return { isPixel: true, modelLabel: normalizePixelLabel(m) };
  }
  if (b === 'google' && m) {
    return { isPixel: true, modelLabel: normalizePixelLabel(m) };
  }
  return { isPixel: false, modelLabel: null };
}
