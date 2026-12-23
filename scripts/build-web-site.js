const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'dist-site');
const appOutDir = path.join(outDir, 'app');
const landingDir = path.join(root, 'web-landing');

console.log('[build-web-site] Cleaning dist-site/...');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(appOutDir, { recursive: true });

const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
console.log('[build-web-site] Exporting Expo web app under baseUrl=/app...');
execSync(`${npxCmd} expo export --platform web --output-dir dist-site/app`, {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    EXPO_PUBLIC_BASE_URL: '/app',
  },
});

const appIndexPath = path.join(appOutDir, 'index.html');
if (!fs.existsSync(appIndexPath)) {
  throw new Error('Missing dist-site/app/index.html after Expo export.');
}
let appIndex = fs.readFileSync(appIndexPath, 'utf8');
if (!appIndex.includes('/app/_expo/static/js/web/')) {
  throw new Error('dist-site/app/index.html does not reference /app/_expo/static/js/web/.');
}

// Upgrade /app/index.html into a full-screen standalone mobile PWA shell
const pwaMeta = [
  '<meta name="theme-color" content="#0A0D0E" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  '<meta name="apple-mobile-web-app-title" content="uFree" />',
  '<link rel="manifest" href="/manifest.json" />',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
  '<style id="ufree-pwa-shell">html,body{background:#F4F3EF;overscroll-behavior-y:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;}#root{padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right);}</style>',
].join('\n');

const swScript = `<script>if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){});});}</script>`;

// Ensure viewport-fit=cover for notched iPhones & Android edge-to-edge displays
if (/<meta\s+name="viewport"[^>]*>/i.test(appIndex)) {
  appIndex = appIndex.replace(
    /<meta\s+name="viewport"[^>]*>/i,
    '<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />'
  );
} else {
  appIndex = appIndex.replace('</head>', '<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />\n</head>');
}

if (!appIndex.includes('apple-mobile-web-app-capable')) {
  appIndex = appIndex.replace('</head>', `${pwaMeta}\n</head>`);
}
if (!appIndex.includes("serviceWorker.register('/sw.js')")) {
  appIndex = appIndex.replace('</body>', `${swScript}\n</body>`);
}
fs.writeFileSync(appIndexPath, appIndex, 'utf8');

console.log('[build-web-site] Copying web-landing/ assets and icons to dist-site/...');
for (const file of [
  'index.html',
  'manifest.json',
  'sw.js',
  'robots.txt',
  'sitemap.xml',
  'og-card.png',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
]) {
  fs.copyFileSync(path.join(landingDir, file), path.join(outDir, file));
}
fs.copyFileSync(path.join(root, 'assets', 'icon.png'), path.join(outDir, 'icon.png'));
fs.copyFileSync(path.join(root, 'assets', 'favicon.png'), path.join(outDir, 'favicon.png'));
const appFaviconIco = path.join(appOutDir, 'favicon.ico');
if (fs.existsSync(appFaviconIco)) {
  fs.copyFileSync(appFaviconIco, path.join(outDir, 'favicon.ico'));
}

const landingHtml = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
if (/u[\s._-]*disc/i.test(landingHtml)) {
  throw new Error('Blocked: competitor reference detected in dist-site/index.html');
}
const brBad = [];
const brRe = /border-radius\s*:\s*([^;}"']+)/gi;
let m;
while ((m = brRe.exec(landingHtml)) !== null) {
  const val = m[1].trim();
  if (!/^0(px|%|rem|em)?$/i.test(val)) {
    brBad.push(val);
  }
}
if (brBad.length > 0) {
  throw new Error(`Blocked: non-zero border-radius found in landing HTML: ${brBad.join(', ')}`);
}

console.log('[build-web-site] Unified site ready at dist-site/ (/ landing + /app Expo web PWA).');
