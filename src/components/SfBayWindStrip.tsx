import { RefreshCw, Wind } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { fetchLiveWindOpenMeteo, WindReading } from '../engine/windEngine';
import { Colors } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { GeoPoint } from '../types/models';
import { selectHaptic } from '../utils/haptics';

const GGP_DEFAULT_COORD: GeoPoint = { lat: 37.7712, lon: -122.4902 };

const COMPASS_16 = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

function degToCompass(deg: number): string {
  const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS_16[idx];
}

function getSfWindCue(reading: WindReading): { label: string; isStrong: boolean } {
  const dir = degToCompass(reading.fromDegrees);
  const onshore = dir.includes('W');
  if (reading.speedMph >= 12 && onshore) {
    return { label: 'PACIFIC ONSHORE · PACK OVERSTABLE', isStrong: true };
  }
  if (reading.speedMph >= 10) {
    return { label: 'BREEZY · CHECK STABILITY', isStrong: true };
  }
  if (reading.speedMph < 8) {
    return { label: 'CALM UNDER THE CYPRESS', isStrong: false };
  }
  return { label: 'LIGHT BAY BREEZE', isStrong: false };
}

interface SfBayWindStripProps {
  courseName: string;
  coord?: GeoPoint;
}

export const SfBayWindStrip: React.FC<SfBayWindStripProps> = ({ courseName, coord }) => {
  const targetLat = coord?.lat ?? GGP_DEFAULT_COORD.lat;
  const targetLon = coord?.lon ?? GGP_DEFAULT_COORD.lon;

  const [reading, setReading] = useState<WindReading | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [offline, setOffline] = useState<boolean>(false);

  const loadWind = useCallback(async () => {
    setLoading(true);
    setOffline(false);
    try {
      const next = await fetchLiveWindOpenMeteo({ lat: targetLat, lon: targetLon });
      setReading(next);
    } catch {
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, [targetLat, targetLon]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setOffline(false);
    fetchLiveWindOpenMeteo({ lat: targetLat, lon: targetLon })
      .then((next) => {
        if (active) setReading(next);
      })
      .catch(() => {
        if (active) setOffline(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetLat, targetLon]);

  const compass = reading ? degToCompass(reading.fromDegrees) : '--';
  const gust = reading?.gustMph ? ` · GUST ${Math.round(reading.gustMph)}` : '';
  const temp = reading?.tempF !== undefined ? ` · ${reading.tempF}°F` : '';
  const cue = reading ? getSfWindCue(reading) : null;

  return (
    <View style={[styles.strip, cue?.isStrong && styles.stripStrong]}>
      <View style={[styles.iconBox, cue?.isStrong && styles.iconBoxStrong]}>
        <Wind size={15} color={Colors.surface} strokeWidth={2.5} />
      </View>

      <View style={styles.body}>
        <Text style={styles.eyebrow} numberOfLines={1}>
          SF BAY WIND · {courseName.toUpperCase()}
        </Text>
        {loading && !reading ? (
          <Text style={styles.primary}>READING PACIFIC WIND...</Text>
        ) : reading ? (
          <>
            <Text style={styles.primary} numberOfLines={1}>
              {Math.round(reading.speedMph)} MPH {compass}
              {gust}
              {temp}
            </Text>
            <Text
              style={[styles.cue, cue?.isStrong ? styles.cueStrong : styles.cueCalm]}
              numberOfLines={1}
            >
              {cue?.label}
            </Text>
          </>
        ) : offline ? (
          <Text style={styles.offline} numberOfLines={2}>
            OFFLINE MODE · OPEN-METEO READY WHEN CONNECTED
          </Text>
        ) : null}
      </View>

      <Pressable
        onPress={() => {
          selectHaptic();
          loadWind();
        }}
        disabled={loading}
        accessibilityLabel="Refresh SF Bay wind"
        style={styles.refreshBtn}
      >
        {loading ? (
          <ActivityIndicator size="small" color={Colors.ink} />
        ) : (
          <RefreshCw size={14} color={Colors.ink} strokeWidth={2.5} />
        )}
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderLeftWidth: 4,
    borderLeftColor: Colors.sky,
    borderRadius: 0,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  stripStrong: {
    borderLeftColor: Colors.accent,
  },
  iconBox: {
    width: 30,
    height: 30,
    backgroundColor: Colors.sky,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxStrong: {
    backgroundColor: Colors.accent,
  },
  body: {
    flex: 1,
    gap: 1,
  },
  eyebrow: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textMuted,
    letterSpacing: 0.6,
  },
  primary: {
    fontFamily: Fonts.monoBold,
    fontSize: 12.5,
    color: Colors.ink,
    letterSpacing: 0.2,
  },
  cue: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.2,
    letterSpacing: 0.5,
  },
  cueStrong: {
    color: Colors.accent,
  },
  cueCalm: {
    color: Colors.pine,
  },
  offline: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textMuted,
    letterSpacing: 0.4,
  },
  refreshBtn: {
    width: 32,
    height: 32,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
