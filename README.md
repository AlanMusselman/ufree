# uFree

A 100% free, offline-first disc golf app built with **React Native**, **Expo (SDK 58)**, **Expo Router**, and **TypeScript** — designed in a razor-sharp **Daylight Fieldcraft Scorecard** aesthetic (`0px` corners) for crisp readability on the course.

**Live Web App:** https://ufreediscgolf.com (app at `/app`)

No subscriptions, no paywalls, no account required, no locked round history, and zero data lock-in.

## Feature Suite (Free Forever)
- **1-Tap Onboarding & Walking Ergonomics**: Start scoring in 1 tap from the Play screen (no account needed), large `58x58` score steppers, collapsed-by-default tool drawer, `PAR ALL`, green all-scored hole cue, and `PLAY AGAIN` rematch.
- **Live Scorecard & Honest Mid-Round Tracking**: Unplayed-hole `TAP = PAR` steppers, `THRU X/18` readout, traditional printed scorecard glyphs (circles for birdies/eagles, squares for bogeys/doubles), multi-player Shot Log, and live **Caddie Disc Suggestions**.
- **Live Wind & Plays-Like Smart Caddie**: Free Open-Meteo wind lookup (`8s` timeout) plus offline manual speed (`0/8/14/22 MPH`) and direction presets (`HEAD / TAIL / L->R / R->L`), SVG wind-vs-hole compass dial, plays-like distance delta, stability cue, and 1-tap wind-adjusted disc tagging.
- **Digital Caddy Book & `OFCOURSE1:` Course Packs**: Save persistent hole-by-hole preferred disc, shot shape, Mando/OB warnings, and strategy notes offline — then export or import complete courses with GPS pins & Caddy Book notes via compact QR/text course packs.
- **Built-In Game Modes**: Stroke Play, **Skins** (automatic carryover pot & payout standings), **Match Play** (Up/Down, Dormie, Clinched `3 & 2`), and Doubles — plus 1-tap **Copy Share Recap** for group chats.
- **In-The-Bag, Arm-Speed Lab & Flight Chart**: 75+ searchable real disc molds, wear-stage physics (`New / Seasoned / Beat-In`), mirrored SVG **Flight Chart** (`RHBH / LHBH / RHFH / LHFH`), **Stability Matrix**, automatic **Bag Gap & Overlap Audit**, and empirical **Arm-Speed Diagnostics**.
- **GPS Throw Distance Measurer & Fieldwork Log**: Haversine live GPS rangefinder, compass bearing, accuracy readout, per-disc PB tracking, and desktop Walk Simulator.
- **Pro Putting Games Suite**: Rapid 5-putt rack tap buttons (`0/5`..`5/5`), **JYLY (0–1000)**, **Circle Ladder (15'–40')**, and distance mastery breakdowns.
- **Free OpenStreetMap Course Finder**: Search nearby disc golf courses via GPS or city name (Overpass + Nominatim) and save them offline with 1 tap, plus full multi-layout course editing.
- **Live Hole-by-Hole GPS Map Pins & Pin Rangefinder**: Switch any live hole to `MAP` view for stitched Satellite / Street / Offline Topo Grid tiles, tap-to-drop Tee & Basket pins, and live `FT TO PIN` distance & compass bearing.
- **Local Clubs, Bag Tag Ladder & QR Scorecard Handoff**: Create tag clubs & weekly leagues with automatic **Bag Tag swaps**, 80% **Handicaps**, **Points**, and **Strokes** standings, plus compact offline **QR Code** phone-to-phone scorecard sharing.
- **Pro Analytics & Tour Strokes Gained**: 4-column career stat strip, **Strokes Gained vs. Division** (`850 REC / 900 INT / 950 ADV / 1000 MPO`), streaks & milestones, telemetry gauges (`Fairway`, `C1X`, `C2`, `C1 in Reg`, `Parked`, `Scramble`, `OB/18`), **Head-to-Head Rivalries**, and **12 Fieldcraft Passport Stamps**.
- **Live Multi-Phone Scorecard Rooms**: Broadcast any round with a 6-character code or QR, real-time leaderboard, optional open co-scoring, spectator mode, and 1-tap save to history.
- **Community Course Conditions Board**: Crowdsourced traffic, ground, pin positions, tee-1 wait times, and quick notes synced per course.
- **Optional Free Player Profiles & Cloud Backup**: 1-tap Google Sign-In or quick 3-field Email + Password signup (no Google required), auto-assigned `@handle` lookup (email always private), client-side compressed profile photo upload, and single-snapshot cloud backup/restore on Firebase Spark free tier.
- **CSV Import & Full JSON Backup**: RFC-4180 CSV parser, compatible CSV export, and full JSON backup/restore directly on device.

## Run Locally
```powershell
npm.cmd install
npm.cmd run start     # Expo Go on iOS/Android
npm.cmd run web       # Desktop/mobile browser preview
```

## Verify
```powershell
npm.cmd run test
npm.cmd run typecheck
npm.cmd run build:site   # Builds unified / landing + /app Expo web app into dist-site/
```

## Optional Firebase Setup
Copy `.env.example` to `.env` and fill in your Firebase Web App config (`EXPO_PUBLIC_FIREBASE_*`) to enable optional cloud profiles, live rooms, and course conditions. Without `.env`, uFree runs 100% offline as a guest.

## Build for App Store / Google Play (EAS)
```powershell
npx.cmd eas-cli build --platform android --profile preview
npx.cmd eas-cli build --platform ios --profile production
npx.cmd eas-cli build --platform android --profile production
```
