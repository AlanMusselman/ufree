import { HoleCaddyNote } from '../engine/coursePackEngine';

/**
 * Curated 18-hole Golden Gate Park DGC (Main 18) Pro Caddy Book
 * included free as part of Google Pixel Bay Perks.
 */
export function buildPixelGgpCaddyNotes(): Record<number, HoleCaddyNote> {
  const updatedAt = new Date().toISOString();
  return {
    1: {
      preferredDisc: 'Teebird3 / Stable Fairway',
      shotShape: 'hyzer',
      mandoOrOb: 'Path right plays casual relief; stay left of cypress trunk.',
      strategy: 'Gentle RHBH hyzer down the left lane lets the fade park inside C1 past the slope.',
      updatedAt,
    },
    2: {
      preferredDisc: 'Roc3 / Neutral Mid',
      shotShape: 'flat',
      mandoOrOb: 'Mando tree off tee protects walking path.',
      strategy: 'Flat dead-straight mid past the first window; avoid fading early into the eucalyptus rough.',
      updatedAt,
    },
    3: {
      preferredDisc: 'Buzzz / Straight Mid',
      shotShape: 'hyzer',
      mandoOrOb: 'Steep drop-off behind long pin.',
      strategy: 'Control speed downhill so you land flat on the flat shelf rather than flaring long.',
      updatedAt,
    },
    4: {
      preferredDisc: 'Zone / OS Approach',
      shotShape: 'forehand',
      mandoOrOb: 'Stay left of the tall cypress hedge.',
      strategy: 'Chop a smooth FH or hyzer flip right at the right edge of the gap and let it stall short.',
      updatedAt,
    },
    5: {
      preferredDisc: 'Envy / Driving Putter',
      shotShape: 'flat',
      mandoOrOb: 'Fence line far right.',
      strategy: 'Smooth putter straight through the low tunnel; par is easy if you keep the nose down.',
      updatedAt,
    },
    6: {
      preferredDisc: 'Thunderbird / Control Driver',
      shotShape: 'hyzer',
      mandoOrOb: 'Walking path left plays OB in league rounds.',
      strategy: 'Aim wide left on hyzer only when onshore Pacific wind pushes right; skip up the hill.',
      updatedAt,
    },
    7: {
      preferredDisc: 'Mako3 / Understable Mid',
      shotShape: 'anhyzer',
      mandoOrOb: 'Tight left-to-right tree corridor.',
      strategy: 'Easy height turnover off the tee that flattens out and glides straight down the fairway.',
      updatedAt,
    },
    8: {
      preferredDisc: 'Wraith / Glide Driver',
      shotShape: 'flat',
      mandoOrOb: 'Thick cypress rough left.',
      strategy: 'Classic SF wind hole — trust a slightly more overstable driver if WNW gusts exceed 12 mph.',
      updatedAt,
    },
    9: {
      preferredDisc: 'AviarX3 / OS Putter',
      shotShape: 'hyzer',
      mandoOrOb: 'Keep tee shot low under canopy.',
      strategy: 'Swing out right around the guarding trunk and spike smoothly toward the elevated mound.',
      updatedAt,
    },
    10: {
      preferredDisc: 'Leopard3 / US Fairway',
      shotShape: 'anhyzer',
      mandoOrOb: 'Early kicks right kick deep.',
      strategy: 'Clean release flat-to-drift right; do not overpower or it turns into the far bushes.',
      updatedAt,
    },
    11: {
      preferredDisc: 'Pig / Torque Approach',
      shotShape: 'forehand',
      mandoOrOb: 'Slope behind green kicks rollers.',
      strategy: 'Wide controlled sidearm landing softly on the high side to leave an uphill comeback putt.',
      updatedAt,
    },
    12: {
      preferredDisc: 'Destroyer / OS Distance',
      shotShape: 'hyzer',
      mandoOrOb: 'Road OB long right; keep pedestrians clear.',
      strategy: 'Longest pull on Main 18 — aim for the center ridge plateau and play cleanly for the birdie look.',
      updatedAt,
    },
    13: {
      preferredDisc: 'Hex / Straight Mid',
      shotShape: 'flat',
      mandoOrOb: 'Thick brush left off the tee.',
      strategy: 'Commit to the right-center line and let natural late fade drift left toward the basket.',
      updatedAt,
    },
    14: {
      preferredDisc: 'Harp / OS Approach',
      shotShape: 'hyzer',
      mandoOrOb: 'Watch low overhanging limbs at 120 ft.',
      strategy: 'Punch a controlled mid/approach low through the middle window and play the flat skip.',
      updatedAt,
    },
    15: {
      preferredDisc: 'Valkyrie / Hyzer-Flip Fairway',
      shotShape: 'flat',
      mandoOrOb: 'Guard tree splits tee gap.',
      strategy: 'Flip gently to flat right down the gut; prioritize dead-center fairway placement over power.',
      updatedAt,
    },
    16: {
      preferredDisc: 'Zone / Stable Approach',
      shotShape: 'forehand',
      mandoOrOb: 'Check pedestrians crossing behind the mound.',
      strategy: 'Play the safe inside corner with a predictable fade — stay short rather than blowing long.',
      updatedAt,
    },
    17: {
      preferredDisc: 'Firebird / OS Fairway',
      shotShape: 'hyzer',
      mandoOrOb: 'Crosswind exposure above the treeline.',
      strategy: 'High trust hyzer into Pacific onshore breeze; let stability fight the drift back to center.',
      updatedAt,
    },
    18: {
      preferredDisc: 'Wraith / Finishing Driver',
      shotShape: 'flat',
      mandoOrOb: 'Park path and fence behind pin play long.',
      strategy: 'Smooth tempo drive straight down the final chute — finish clean in the circle to close red.',
      updatedAt,
    },
  };
}
