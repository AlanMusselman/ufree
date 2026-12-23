/**
 * Zero-dependency supersampled anti-aliased PNG generator for uFree app icons.
 * Matches the Daylight Fieldcraft palette:
 *   Paper:   #F7F4EC
 *   Surface: #FFFFFF
 *   Ink:     #0B0E0B
 *   Pine:    #14472F
 *   Accent:  #C43E12
 *
 * Generates:
 *   assets/icon.png                     (1024x1024 opaque full-bleed)
 *   assets/android-icon-foreground.png  (1024x1024 transparent bg, emblem inside 66% safe zone)
 *   assets/android-icon-background.png  (1024x1024 solid #F7F4EC)
 *   assets/android-icon-monochrome.png  (1024x1024 transparent bg, solid #0B0E0B silhouette)
 *   assets/splash-icon.png              (512x512 transparent bg, centered emblem)
 *   assets/favicon.png                  (48x48 opaque)
 *   web-landing/icon-192.png            (192x192 opaque)
 *   web-landing/icon-512.png            (512x512 opaque)
 *   web-landing/apple-touch-icon.png    (180x180 opaque)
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
  paper: hex('#F7F4EC'),
  surface: hex('#FFFFFF'),
  ink: hex('#0B0E0B'),
  pine: hex('#14472F'),
  accent: hex('#C43E12'),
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type None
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

// Geometry helpers in normalized [0..1] or arbitrary coordinate space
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

function blendOver(dst, src) {
  const sa = src[3] / 255;
  if (sa <= 0) return dst;
  if (sa >= 1) return [src[0], src[1], src[2], 255];
  const da = dst[3] / 255;
  const oa = sa + da * (1 - sa);
  if (oa <= 0) return [0, 0, 0, 0];
  return [
    Math.round((src[0] * sa + dst[0] * da * (1 - sa)) / oa),
    Math.round((src[1] * sa + dst[1] * da * (1 - sa)) / oa),
    Math.round((src[2] * sa + dst[2] * da * (1 - sa)) / oa),
    Math.round(oa * 255),
  ];
}

// Precompute smooth S-curve flight arc in 36x36 viewBox coordinates
const FLIGHT_PTS = sampleCubicBezier(
  [7.8, 25.0],
  [11.4, 24.4],
  [10.2, 13.0],
  [18.0, 14.3],
  80
);

// Basket cage trapezoid polygon
const CAGE_POLY = [
  [19.0, 18.8],
  [28.2, 18.8],
  [26.7, 22.8],
  [20.5, 22.8],
];

/**
 * Sample the uFree icon at canonical normalized pixel coordinates (u, v) in [0..1].
 *
 * mode:
 *   'full'       -> opaque #F7F4EC paper, bold framed #FFFFFF plate, #0B0E0B / #14472F / #C43E12 emblem
 *   'foreground' -> transparent bg, crisp framed emblem scaled inside Android 66% safe zone
 *   'monochrome' -> transparent bg, solid #0B0E0B silhouette inside Android 66% safe zone
 *   'splash'     -> transparent bg, crisp framed emblem scaled generously (82%)
 *   'solidBg'    -> opaque #F7F4EC paper
 */
function sampleIcon(u, v, mode) {
  if (mode === 'solidBg') {
    return C.paper;
  }

  let out = mode === 'full' ? C.paper : C.clear;

  // Map normalized (u,v) into 36x36 emblem coordinate space
  let scale = 1.0;
  if (mode === 'full') scale = 0.78;
  else if (mode === 'foreground' || mode === 'monochrome') scale = 0.56;
  else if (mode === 'splash') scale = 0.84;

  const x = (u - 0.5) / scale * 36 + 18;
  const y = (v - 0.5) / scale * 36 + 18;

  if (mode === 'monochrome') {
    const insideFrame = x >= 2.0 && x <= 34.0 && y >= 2.0 && y <= 34.0;
    const onBorder =
      insideFrame && (x < 4.5 || x > 31.5 || y < 4.5 || y > 31.5);
    if (onBorder) return C.ink;

    // Top pine band solid silhouette
    if (x >= 17.8 && x <= 29.4 && y >= 7.6 && y <= 11.6) return C.ink;
    // Pole
    if (distToSegment(x, y, 23.6, 7.2, 23.6, 28.0) <= 1.15) return C.ink;
    // Base bar
    if (distToSegment(x, y, 20.0, 27.8, 27.2, 27.8) <= 1.15) return C.ink;
    // Basket rim + bottom
    if (distToSegment(x, y, 18.2, 18.8, 29.0, 18.8) <= 1.05) return C.ink;
    if (distToSegment(x, y, 20.2, 22.8, 27.0, 22.8) <= 0.95) return C.ink;
    if (distToSegment(x, y, 18.8, 18.8, 20.4, 22.8) <= 0.9) return C.ink;
    if (distToSegment(x, y, 28.4, 18.8, 26.8, 22.8) <= 0.9) return C.ink;
    // Inner chains
    for (const cx of [19.8, 21.7, 25.5, 27.4]) {
      if (distToSegment(x, y, cx, 11.6, 23.6 + (cx - 23.6) * 0.55, 18.8) <= 0.5) {
        return C.ink;
      }
    }
    // Flight arc
    if (distToPolyline(x, y, FLIGHT_PTS) <= 1.3) return C.ink;
    // Tee release dot
    if (Math.hypot(x - 8.1, y - 25.0) <= 2.15) return C.ink;
    // Flying disc dot
    if (Math.hypot(x - 18.0, y - 14.3) <= 2.35) return C.ink;
    return C.clear;
  }

  // Full / Foreground / Splash layered rendering
  // Crisp hard offset shadow (Daylight Fieldcraft stamp)
  if (x >= 3.2 && x <= 34.8 && y >= 3.2 && y <= 34.8) {
    if (mode === 'full') {
      out = C.ink;
    } else if (x > 33.2 || y > 33.2) {
      out = C.ink;
    }
  }

  // White square plate + thick #0B0E0B frame (0px sharp corners)
  if (x >= 1.8 && x <= 33.2 && y >= 1.8 && y <= 33.2) {
    out = C.surface;
    if (x <= 4.3 || x >= 30.7 || y <= 4.3 || y >= 30.7) {
      out = C.ink;
    }
  }

  // Subtle architectural grid crosshair ticks inside plate
  if (x > 4.3 && x < 30.7 && y > 4.3 && y < 30.7) {
    const onSubGrid =
      (Math.abs(x - 11.4) < 0.14 && y > 5.0 && y < 30.0) ||
      (Math.abs(y - 18.8) < 0.14 && x > 5.0 && x < 17.6);
    if (onSubGrid) {
      out = blendOver(out, [11, 14, 11, 20]);
    }
  }

  // Basket pole & base
  if (distToSegment(x, y, 23.6, 7.6, 23.6, 27.2) <= 1.0) {
    out = C.ink;
  }
  if (distToSegment(x, y, 20.0, 27.1, 27.2, 27.1) <= 1.0) {
    out = C.ink;
  }

  // Basket chains
  for (const cx of [19.8, 21.7, 25.5, 27.4]) {
    if (distToSegment(x, y, cx, 11.6, 23.6 + (cx - 23.6) * 0.55, 18.8) <= 0.45) {
      out = C.ink;
    }
  }

  // Basket cage trapezoid (crisp white interior fill over chains)
  if (pointInPolygon(x, y, CAGE_POLY)) {
    out = C.surface;
  }
  // Cage wireframe + rim
  if (distToSegment(x, y, 18.2, 18.8, 29.0, 18.8) <= 0.95) out = C.ink;
  if (distToSegment(x, y, 20.4, 22.8, 26.8, 22.8) <= 0.85) out = C.ink;
  if (distToSegment(x, y, 18.8, 18.8, 20.4, 22.8) <= 0.8) out = C.ink;
  if (distToSegment(x, y, 28.4, 18.8, 26.8, 22.8) <= 0.8) out = C.ink;
  // Cage center vertical rib
  if (distToSegment(x, y, 23.6, 18.8, 23.6, 22.8) <= 0.6) out = C.ink;

  // Pine top band with sharp #0B0E0B border
  if (x >= 17.8 && x <= 29.4 && y >= 7.6 && y <= 11.6) {
    if (x <= 18.8 || x >= 28.4 || y <= 8.6 || y >= 10.6) {
      out = C.ink;
    } else {
      out = C.pine;
    }
  }

  // Signal-orange S-curve flight path
  const dArc = distToPolyline(x, y, FLIGHT_PTS);
  if (dArc <= 1.65) {
    out = dArc <= 1.15 ? C.accent : C.ink;
  }

  // Release tee disc (bold #0B0E0B anchor dot)
  const dStart = Math.hypot(x - 8.1, y - 25.0);
  if (dStart <= 2.1) {
    out = C.ink;
  }

  // Flying disc near basket (signal orange fill + bold #0B0E0B rim)
  const dEnd = Math.hypot(x - 18.0, y - 14.3);
  if (dEnd <= 2.5) {
    out = dEnd <= 1.55 ? C.accent : C.ink;
  }

  // Tiny crisp pine registration corner block inside top-left plate
  if (x >= 6.0 && x <= 8.5 && y >= 6.0 && y <= 8.5) {
    out = C.pine;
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
