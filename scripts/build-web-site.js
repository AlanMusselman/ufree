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
const appIndex = fs.readFileSync(appIndexPath, 'utf8');
if (!appIndex.includes('/app/_expo/static/js/web/')) {
  throw new Error('dist-site/app/index.html does not reference /app/_expo/static/js/web/.');
}

console.log('[build-web-site] Copying web-landing/ assets to dist-site/...');
for (const file of ['index.html', 'manifest.json', 'sw.js', 'og-card.png']) {
  fs.copyFileSync(path.join(landingDir, file), path.join(outDir, file));
}
fs.copyFileSync(path.join(root, 'assets', 'icon.png'), path.join(outDir, 'icon.png'));
fs.copyFileSync(path.join(root, 'assets', 'favicon.png'), path.join(outDir, 'favicon.png'));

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

console.log('[build-web-site] Unified site ready at dist-site/ (/ landing + /app Expo web app).');
