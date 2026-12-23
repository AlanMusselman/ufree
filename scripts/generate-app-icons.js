/**
 * Zero-dependency supersampled anti-aliased PNG generator for uFree (San Francisco Edition).
 * Palette:
 *   Pacific Fog:          #F4F3EF
 *   Surface:              #FFFFFF
 *   Basalt Ink:           #0A0D0E
 *   International Orange: #C0362C
 *   Monterey Cypress:     #124532
 *   Concrete Fog:         #E6E7E3
 *
 * Generates:
 *   assets/icon.png                     (1024x1024 opaque full-bleed)
 *   assets/android-icon-foreground.png  (1024x1024 transparent bg, emblem inside 66% safe zone)
 *   assets/android-icon-background.png  (1024x1024 solid #F4F3EF)
 *   assets/android-icon-monochrome.png  (1024x1024 transparent bg, solid #0A0D0E silhouette)
 *   assets/splash-icon.png              (512x512 transparent bg, centered emblem)
 *   assets/favicon.png                  (48x48 opaque)
 *   web-landing/icon-192.png            (192x192 opaque)
 *   web-landing/icon-512.png            (512x512 opaque)
 *   web-landing/apple-touch-icon.png    (180x180 opaque)
 *   web-landing/og-card.png             (1200x630 opaque SF social share card)
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');

function hex(str) {
  const clean = str.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
    255,
  ];
}

const C = {
  fog: hex('#F4F3EF'),
  fogLine: hex('#D8DBD6'),
  surface: hex('#FFFFFF'),
  ink: hex('#0A0D0E'),
  cypress: hex('#124532'),
  orange: hex('#C0362C'),
  orangeDim: hex('#FBE7E5'),
  slate: hex('#164A66'),
  clear: [0, 0, 0, 0],
};

// CRC32 table for valid PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(px - x1, py - y1);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - x2, py - y2);
  const t = c1 / c2;
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function sampleCubicBezier(p0, p1, p2, p3, steps) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x =
      u * u * u * p0[0] +
      3 * u * u * t * p1[0] +
      3 * u * t * t * p2[0] +
      t * t * t * p3[0];
    const y =
      u * u * u * p0[1] +
      3 * u * u * t * p1[1] +
      3 * u * t * t * p2[1] +
      t * t * t * p3[1];
    pts.push([x, y]);
  }
  return pts;
}

function distToPolyline(px, py, pts) {
  let minD = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = distToSegment(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (d < minD) minD = d;
  }
  return minD;
}

function pointInPolygon(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Golden Gate flight arc soaring UP and forward from the Art Deco tower into the GGP basket
const FLIGHT_PTS = sampleCubicBezier(
  [12.8, 13.4],
  [15.6, 7.6],
  [18.8, 9.6],
  [21.6, 14.0],
  80
);

// Subtle cable descending to left edge of plate
const LEFT_CABLE_PTS = sampleCubicBezier(
  [4.3, 21.8],
  [6.3, 20.6],
  [7.4, 15.8],
  [8.4, 11.4],
  40
);

const CAGE_POLY = [
  [21.5, 19.0],
  [29.3, 19.0],
  [28.0, 22.8],
  [22.8, 22.8],
];

function sampleIcon(u, v, mode) {
  if (mode === 'solidBg') return C.fog;

  let out = mode === 'full' ? C.fog : C.clear;

  let scale = 1.0;
  if (mode === 'full') scale = 0.78;
  else if (mode === 'foreground' || mode === 'monochrome') scale = 0.56;
  else if (mode === 'splash') scale = 0.84;

  const x = (u - 0.5) / scale * 36 + 18;
  const y = (v - 0.5) / scale * 36 + 18;

  if (mode === 'monochrome') {
    const insideFrame = x >= 2.0 && x <= 34.0 && y >= 2.0 && y <= 34.0;
    if (insideFrame && (x < 4.5 || x > 31.5 || y < 4.5 || y > 31.5)) return C.ink;

    // Golden Gate Bridge Art Deco tower
    if (x >= 7.5 && x <= 9.7 && y >= 7.6 && y <= 27.6) return C.ink;
    if (x >= 11.8 && x <= 14.0 && y >= 7.6 && y <= 27.6) return C.ink;
    if (x >= 7.5 && x <= 14.0 && y >= 11.8 && y <= 13.8) return C.ink;
    if (x >= 7.5 && x <= 14.0 && y >= 17.6 && y <= 19.6) return C.ink;
    if (x >= 4.5 && x <= 16.4 && y >= 23.8 && y <= 25.4) return C.ink;
    if (distToPolyline(x, y, LEFT_CABLE_PTS) <= 0.75) return C.ink;

    // Flight arc + flying disc
    if (distToPolyline(x, y, FLIGHT_PTS) <= 1.25) return C.ink;
    if (Math.hypot(x - 19.6, y - 12.6) <= 2.2) return C.ink;

    // GGP basket
    if (x >= 20.6 && x <= 30.2 && y >= 8.4 && y <= 12.2) return C.ink;
    if (distToSegment(x, y, 25.4, 8.0, 25.4, 27.8) <= 1.05) return C.ink;
    if (distToSegment(x, y, 22.4, 27.5, 28.4, 27.5) <= 1.05) return C.ink;
    if (distToSegment(x, y, 20.8, 19.0, 30.0, 19.0) <= 0.95) return C.ink;
    if (distToSegment(x, y, 22.8, 22.8, 28.0, 22.8) <= 0.9) return C.ink;
    if (distToSegment(x, y, 21.4, 19.0, 22.8, 22.8) <= 0.85) return C.ink;
    if (distToSegment(x, y, 29.4, 19.0, 28.0, 22.8) <= 0.85) return C.ink;
    for (const cx of [22.2, 23.8, 27.0, 28.6]) {
      if (distToSegment(x, y, cx, 12.2, 25.4 + (cx - 25.4) * 0.52, 19.0) <= 0.45) {
        return C.ink;
      }
    }
    return C.clear;
  }

  // Hard offset shadow (architectural stamp)
  if (x >= 3.2 && x <= 34.8 && y >= 3.2 && y <= 34.8) {
    if (mode === 'full') out = C.ink;
    else if (x > 33.2 || y > 33.2) out = C.ink;
  }

  // White plate + sharp Basalt Ink border
  if (x >= 1.8 && x <= 33.2 && y >= 1.8 && y <= 33.2) {
    out = C.surface;
    if (x <= 4.3 || x >= 30.7 || y <= 4.3 || y >= 30.7) {
      out = C.ink;
    }
  }

  // Subtle architectural Bay grid crosshairs
  if (x > 4.3 && x < 30.7 && y > 4.3 && y < 30.7) {
    if (
      (Math.abs(x - 17.5) < 0.14 && y > 4.8 && y < 30.2) ||
      (Math.abs(y - 24.6) < 0.14 && x > 16.4 && x < 30.2)
    ) {
      out = C.fogLine;
    }
  }

  // Left suspension cable
  if (x > 4.3 && x < 8.8 && distToPolyline(x, y, LEFT_CABLE_PTS) <= 0.72) {
    out = C.orange;
  }

  // Golden Gate Bridge Art Deco Twin-Pier Tower (International Orange #C0362C)
  const onLeftPier = x >= 7.6 && x <= 9.8 && y >= 7.8 && y <= 27.2;
  const onRightPier = x >= 11.8 && x <= 14.0 && y >= 7.8 && y <= 27.2;
  const onUpperStrut = x >= 7.6 && x <= 14.0 && y >= 11.9 && y <= 13.7;
  const onLowerStrut = x >= 7.6 && x <= 14.0 && y >= 17.6 && y <= 19.4;
  if (onLeftPier || onRightPier || onUpperStrut || onLowerStrut) {
    out = C.orange;
  }
  // Tiny stepped Deco pier caps
  if ((x >= 8.0 && x <= 9.4 && y >= 7.0 && y < 7.8) || (x >= 12.2 && x <= 13.6 && y >= 7.0 && y < 7.8)) {
    out = C.ink;
  }
  // Roadway deck bar anchoring the bridge tower
  if (x >= 4.3 && x <= 16.8 && y >= 23.8 && y <= 25.4) {
    out = C.ink;
  }
  // Subtle cypress bay band on lower ground line (base horizon)
  if (x > 4.3 && x < 30.7 && y >= 27.2 && y <= 28.4) {
    out = C.ink;
  }

  // Basket pole & base
  if (distToSegment(x, y, 25.4, 8.6, 25.4, 27.2) <= 0.95) out = C.ink;
  if (distToSegment(x, y, 22.0, 27.2, 28.8, 27.2) <= 0.95) out = C.ink;

  // Basket chains
  for (const cx of [22.2, 23.8, 27.0, 28.6]) {
    if (distToSegment(x, y, cx, 12.2, 25.4 + (cx - 25.4) * 0.52, 19.0) <= 0.42) {
      out = C.ink;
    }
  }

  // Basket cage interior + rim
  if (pointInPolygon(x, y, CAGE_POLY)) out = C.surface;
  if (distToSegment(x, y, 20.8, 19.0, 30.0, 19.0) <= 0.9) out = C.ink;
  if (distToSegment(x, y, 22.8, 22.8, 28.0, 22.8) <= 0.8) out = C.ink;
  if (distToSegment(x, y, 21.4, 19.0, 22.8, 22.8) <= 0.78) out = C.ink;
  if (distToSegment(x, y, 29.4, 19.0, 28.0, 22.8) <= 0.78) out = C.ink;
  if (distToSegment(x, y, 25.4, 19.0, 25.4, 22.8) <= 0.58) out = C.ink;

  // Monterey Cypress top band (#124532) with crisp Basalt Ink outline
  if (x >= 20.5 && x <= 30.3 && y >= 8.4 && y <= 12.2) {
    if (x <= 21.5 || x >= 29.3 || y <= 9.3 || y >= 11.3) out = C.ink;
    else out = C.cypress;
  }

  // Sweeping International Orange flight arc from bridge into basket
  const dArc = distToPolyline(x, y, FLIGHT_PTS);
  if (dArc <= 1.38) {
    out = dArc <= 0.95 ? C.orange : C.ink;
  }

  // Flying disc mid-flight near chains
  const dDisc = Math.hypot(x - 19.6, y - 12.6);
  if (dDisc <= 2.2) {
    out = dDisc <= 1.35 ? C.orange : C.ink;
  }

  // Small Monterey Cypress SF coordinate marker square in top-left corner
  if (x >= 5.6 && x <= 7.4 && y >= 5.6 && y <= 7.4) {
    out = C.cypress;
  }

  return out;
}

function renderSupersampled(size, mode, ssaa) {
  const rgba = Buffer.alloc(size * size * 4);
  const invTotal = 1 / (ssaa * ssaa);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let pr = 0;
      let pg = 0;
      let pb = 0;
      let pa = 0;

      for (let sy = 0; sy < ssaa; sy++) {
        const v = (y + (sy + 0.5) / ssaa) / size;
        for (let sx = 0; sx < ssaa; sx++) {
          const u = (x + (sx + 0.5) / ssaa) / size;
          const px = sampleIcon(u, v, mode);
          const a = px[3] / 255;
          pr += px[0] * a;
          pg += px[1] * a;
          pb += px[2] * a;
          pa += a;
        }
      }

      const avgA = pa * invTotal;
      const idx = (y * size + x) * 4;
      if (avgA <= 0) {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      } else {
        rgba[idx] = Math.round(pr / pa);
        rgba[idx + 1] = Math.round(pg / pa);
        rgba[idx + 2] = Math.round(pb / pa);
        rgba[idx + 3] = Math.round(avgA * 255);
      }
    }
  }
  return encodePng(size, size, rgba);
}

// 5x7 crisp architectural bitmap font for zero-dependency 1200x630 OG card typography
const GLYPHS = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '$': ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  'C': ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  'F': ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  'G': ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  'I': ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  'r': ['00000', '00000', '10110', '11001', '10000', '10000', '10000'],
  'e': ['00000', '00000', '01110', '10001', '11111', '10000', '01111'],
  'u': ['00000', '00000', '10001', '10001', '10001', '10011', '01101'],
};

function drawRect(rgba, w, h, x0, y0, rw, rh, col) {
  const sx = Math.max(0, Math.floor(x0));
  const sy = Math.max(0, Math.floor(y0));
  const ex = Math.min(w, Math.ceil(x0 + rw));
  const ey = Math.min(h, Math.ceil(y0 + rh));
  for (let y = sy; y < ey; y++) {
    for (let x = sx; x < ex; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = col[0];
      rgba[idx + 1] = col[1];
      rgba[idx + 2] = col[2];
      rgba[idx + 3] = col[3];
    }
  }
}

function drawText(rgba, w, h, text, x0, y0, scale, col, track = 1) {
  let cursor = x0;
  for (const ch of text) {
    const g = GLYPHS[ch] || GLYPHS[ch.toUpperCase()] || GLYPHS[' '];
    for (let ry = 0; ry < 7; ry++) {
      for (let rx = 0; rx < 5; rx++) {
        if (g[ry][rx] === '1') {
          drawRect(rgba, w, h, cursor + rx * scale, y0 + ry * scale, scale, scale, col);
        }
      }
    }
    cursor += (5 + track) * scale;
  }
}

function renderOgCard() {
  const W = 1200;
  const H = 630;
  const rgba = Buffer.alloc(W * H * 4);

  // Pacific Fog background + crisp architectural grid
  drawRect(rgba, W, H, 0, 0, W, H, C.fog);
  for (let gx = 0; gx < W; gx += 48) drawRect(rgba, W, H, gx, 0, 1, H, C.fogLine);
  for (let gy = 0; gy < H; gy += 48) drawRect(rgba, W, H, 0, gy, W, 1, C.fogLine);

  // Top International Orange stripe + bottom Monterey Cypress bar
  drawRect(rgba, W, H, 0, 0, W, 16, C.orange);
  drawRect(rgba, W, H, 0, H - 14, W, 14, C.cypress);

  // Hard offset shadow + white card plate
  drawRect(rgba, W, H, 76, 80, 1064, 480, C.ink);
  drawRect(rgba, W, H, 60, 64, 1064, 480, C.surface);
  // 5px ink frame
  drawRect(rgba, W, H, 60, 64, 1064, 5, C.ink);
  drawRect(rgba, W, H, 60, 539, 1064, 5, C.ink);
  drawRect(rgba, W, H, 60, 64, 5, 480, C.ink);
  drawRect(rgba, W, H, 1119, 64, 5, 480, C.ink);

  // Eyebrow badge: SAN FRANCISCO
  drawRect(rgba, W, H, 112, 114, 412, 42, C.orangeDim);
  drawRect(rgba, W, H, 112, 114, 412, 2, C.orange);
  drawRect(rgba, W, H, 112, 154, 412, 2, C.orange);
  drawRect(rgba, W, H, 112, 114, 2, 42, C.orange);
  drawRect(rgba, W, H, 522, 114, 2, 42, C.orange);
  drawText(rgba, W, H, 'SAN FRANCISCO 37.77N', 132, 125, 3, C.orange, 1);

  // Wordmark uFree + SF pill
  drawText(rgba, W, H, 'uFree', 112, 186, 18, C.ink, 1);
  drawRect(rgba, W, H, 680, 198, 104, 62, C.orange);
  drawText(rgba, W, H, 'SF', 704, 212, 5, C.surface, 1);

  // Divider rule
  drawRect(rgba, W, H, 112, 344, 580, 6, C.orange);

  // Headline + subline
  drawText(rgba, W, H, 'GOLDEN GATE TO THE BAY', 112, 380, 4, C.ink, 1);
  drawText(rgba, W, H, '$0 FOREVER  OFFLINE READY', 112, 434, 3, C.cypress, 1);
  drawText(rgba, W, H, 'UFREEDISCGOLF.COM', 112, 482, 3, C.slate, 1);

  // Embed supersampled SF emblem on the right side (transparent background on crisp white card)
  const iconSize = 264;
  const ix0 = 804;
  const iy0 = 190;
  for (let y = 0; y < iconSize; y++) {
    const v = (y + 0.5) / iconSize;
    for (let x = 0; x < iconSize; x++) {
      const u = (x + 0.5) / iconSize;
      const px = sampleIcon(u, v, 'splash');
      if (px[3] > 0) {
        const a = px[3] / 255;
        const idx = ((iy0 + y) * W + (ix0 + x)) * 4;
        rgba[idx] = Math.round(px[0] * a + rgba[idx] * (1 - a));
        rgba[idx + 1] = Math.round(px[1] * a + rgba[idx + 1] * (1 - a));
        rgba[idx + 2] = Math.round(px[2] * a + rgba[idx + 2] * (1 - a));
        rgba[idx + 3] = 255;
      }
    }
  }

  return encodePng(W, H, rgba);
}

const targets = [
  { out: 'assets/icon.png', size: 1024, mode: 'full', ssaa: 2 },
  { out: 'assets/android-icon-foreground.png', size: 1024, mode: 'foreground', ssaa: 2 },
  { out: 'assets/android-icon-background.png', size: 1024, mode: 'solidBg', ssaa: 1 },
  { out: 'assets/android-icon-monochrome.png', size: 1024, mode: 'monochrome', ssaa: 2 },
  { out: 'assets/splash-icon.png', size: 512, mode: 'splash', ssaa: 3 },
  { out: 'assets/favicon.png', size: 48, mode: 'full', ssaa: 4 },
  { out: 'web-landing/icon-192.png', size: 192, mode: 'full', ssaa: 4 },
  { out: 'web-landing/icon-512.png', size: 512, mode: 'full', ssaa: 3 },
  { out: 'web-landing/apple-touch-icon.png', size: 180, mode: 'full', ssaa: 4 },
];

for (const t of targets) {
  const fullPath = path.join(ROOT, t.out);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  const buf = renderSupersampled(t.size, t.mode, t.ssaa);
  fs.writeFileSync(fullPath, buf);
  console.log(`[generate-app-icons] wrote ${t.out} (${t.size}x${t.size}, ${(buf.length / 1024).toFixed(1)} KB)`);
}

const ogBuf = renderOgCard();
fs.writeFileSync(path.join(ROOT, 'web-landing/og-card.png'), ogBuf);
console.log(`[generate-app-icons] wrote web-landing/og-card.png (1200x630, ${(ogBuf.length / 1024).toFixed(1)} KB)`);
