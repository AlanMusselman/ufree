import { Award, Shield, Swords } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  computeFieldcraftStamps,
  computePersonalRecords,
  computeRivalries,
  StampAccentKey,
} from '../engine/rivalryEngine';
import { Colors, formatRelativeScore } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { OpenFlightState } from '../types/models';
import { detectGooglePixelAsync } from '../utils/pixelDevice';

const ACCENT_HEX: Record<StampAccentKey, string> = {
  pine: Colors.pine,
  accent: Colors.accent,
  gold: Colors.gold,
  sky: Colors.sky,
  ink: Colors.ink,
};

interface Props {
  state: OpenFlightState;
}

export const RivalryAndStampsSection: React.FC<Props> = ({ state }) => {
  const records = useMemo(() => computePersonalRecords(state), [state]);
  const rivalries = useMemo(
    () => computeRivalries(state.rounds, state.settings.primaryPlayerName),
    [state.rounds, state.settings.primaryPlayerName]
  );
  const [pixelFounder, setPixelFounder] = useState(false);

  useEffect(() => {
    let alive = true;
    detectGooglePixelAsync()
      .then((info) => {
        if (alive && info.isPixel && info.claimed) setPixelFounder(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const stamps = useMemo(
    () => computeFieldcraftStamps(state, { pixelFounder }),
    [state, pixelFounder]
  );
  const unlockedCount = stamps.filter((s) => s.unlocked).length;

  return (
    <View style={styles.wrap}>
      {/* Personal Record Vault */}
      <View style={styles.section}>
        <View style={styles.headRow}>
          <Award size={14} color={Colors.gold} />
          <Text style={styles.sectionTitle}>PERSONAL RECORD VAULT</Text>
        </View>
        <View style={styles.vaultGrid}>
          <View style={styles.vaultCell}>
            <Text style={styles.vaultLabel}>BEST ROUND</Text>
            <Text style={[styles.vaultValue, { color: Colors.pine }]}>
              {records.bestRoundRelative !== null
                ? formatRelativeScore(records.bestRoundRelative)
                : '--'}
            </Text>
            <Text style={styles.vaultSub} numberOfLines={1}>
              {records.bestRoundCourse ?? 'No rounds yet'}
            </Text>
          </View>
          <View style={styles.vaultCell}>
            <Text style={styles.vaultLabel}>TOP RATING</Text>
            <Text style={[styles.vaultValue, { color: Colors.sky }]}>
              {records.highestRating ?? '--'}
            </Text>
            <Text style={styles.vaultSub}>EST. PEAK</Text>
          </View>
          <View style={styles.vaultCell}>
            <Text style={styles.vaultLabel}>LONGEST GPS</Text>
            <Text style={[styles.vaultValue, { color: Colors.accent }]}>
              {records.longestThrowFt ? `${records.longestThrowFt}′` : '--'}
            </Text>
            <Text style={styles.vaultSub} numberOfLines={1}>
              {records.longestThrowDisc ?? 'Log in GPS Lab'}
            </Text>
          </View>
          <View style={styles.vaultCell}>
            <Text style={styles.vaultLabel}>BIRDIE STREAK</Text>
            <Text style={styles.vaultValue}>{records.longestBirdieStreak}</Text>
            <Text style={styles.vaultSub}>IN A ROW</Text>
          </View>
          <View style={styles.vaultCell}>
            <Text style={styles.vaultLabel}>BOGEY-FREE</Text>
            <Text style={styles.vaultValue}>{records.longestBogeyFreeStreak}H</Text>
            <Text style={styles.vaultSub}>BEST RUN</Text>
          </View>
          <View style={styles.vaultCell}>
            <Text style={styles.vaultLabel}>HOME COURSE</Text>
            <Text style={[styles.vaultValue, { fontSize: 17 }]}>
              {records.mostPlayedCourseCount > 0 ? `${records.mostPlayedCourseCount}R` : '--'}
            </Text>
            <Text style={styles.vaultSub} numberOfLines={1}>
              {records.mostPlayedCourse ?? 'Not set'}
            </Text>
          </View>
        </View>
      </View>

      {/* Head-to-Head Rivalries */}
      <View style={styles.section}>
        <View style={styles.headRow}>
          <Swords size={14} color={Colors.accent} />
          <Text style={styles.sectionTitle}>
            HEAD-TO-HEAD RIVALRIES ({rivalries.length})
          </Text>
        </View>
        {rivalries.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              Complete a round with cardmates (or import a uFree CSV) to unlock head-to-head records, margins, and nemesis tags.
            </Text>
          </View>
        ) : (
          <View style={styles.table}>
            {rivalries.slice(0, 8).map((rv, idx) => {
              const ahead = rv.totalStrokeDiff < 0;
              const tagColor =
                rv.tag === 'NEMESIS'
                  ? Colors.danger
                  : rv.tag === 'DOMINATED'
                  ? Colors.pine
                  : rv.tag === 'FAVORITE RIVAL'
                  ? Colors.sky
                  : Colors.gold;
              return (
                <View
                  key={rv.opponentName}
                  style={[
                    styles.rvRow,
                    idx === Math.min(7, rivalries.length - 1) && { borderBottomWidth: 0 },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.rvTop}>
                      <Text style={styles.rvName} numberOfLines={1}>
                        {rv.opponentName}
                      </Text>
                      <View style={[styles.tagPill, { borderColor: tagColor }]}>
                        <Text style={[styles.tagText, { color: tagColor }]}>{rv.tag}</Text>
                      </View>
                    </View>
                    <Text style={styles.rvMeta}>
                      {rv.wins}W–{rv.losses}L{rv.ties > 0 ? `–${rv.ties}T` : ''} ({rv.winPct}%) ·
                      STREAK {rv.currentStreak}
                    </Text>
                  </View>
                  <View style={styles.rvMargin}>
                    <Text
                      style={[
                        styles.rvMarginVal,
                        { color: ahead ? Colors.pine : rv.totalStrokeDiff > 0 ? Colors.danger : Colors.ink },
                      ]}
                    >
                      {rv.totalStrokeDiff === 0
                        ? 'E'
                        : rv.totalStrokeDiff < 0
                        ? `${rv.totalStrokeDiff}`
                        : `+${rv.totalStrokeDiff}`}
                    </Text>
                    <Text style={styles.rvMarginLbl}>STROKE</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Fieldcraft Passport Stamps */}
      <View style={styles.section}>
        <View style={styles.headRowBetween}>
          <View style={styles.headRow}>
            <Shield size={14} color={Colors.pine} />
            <Text style={styles.sectionTitle}>FIELDCRAFT PASSPORT STAMPS</Text>
          </View>
          <Text style={styles.stampCount}>
            {unlockedCount}/{stamps.length} EARNED
          </Text>
        </View>
        <View style={styles.stampGrid}>
          {stamps.map((st) => {
            const accent = ACCENT_HEX[st.accentKey];
            return (
              <View
                key={st.id}
                style={[
                  styles.stampCard,
                  st.unlocked
                    ? { borderColor: accent, backgroundColor: Colors.surface }
                    : styles.stampLocked,
                ]}
              >
                <View style={styles.stampTop}>
                  <Text
                    style={[
                      styles.stampCode,
                      { color: st.unlocked ? accent : Colors.textMuted },
                    ]}
                  >
                    NO. {st.code}
                  </Text>
                  <View
                    style={[
                      styles.stampDot,
                      { backgroundColor: st.unlocked ? accent : Colors.border },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.stampTitle,
                    !st.unlocked && { color: Colors.textSecondary },
                  ]}
                  numberOfLines={1}
                >
                  {st.title}
                </Text>
                <Text style={styles.stampDesc} numberOfLines={2}>
                  {st.description}
                </Text>
                <Text
                  style={[
                    styles.stampProgress,
                    st.unlocked && { color: accent },
                  ]}
                >
                  {st.unlocked ? 'STAMPED' : st.progressText}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    gap: 16,
  },
  section: {
    gap: 8,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10.5,
    letterSpacing: 0.8,
  },
  stampCount: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  vaultGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  vaultCell: {
    width: '31.5%',
    flexGrow: 1,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderRightWidth: 2,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 9,
    paddingVertical: 10,
    gap: 1,
  },
  vaultLabel: {
    fontFamily: Fonts.monoBold,
    fontSize: 8.5,
    color: Colors.textMuted,
    letterSpacing: 0.4,
  },
  vaultValue: {
    fontFamily: Fonts.displayBlack,
    fontSize: 24,
    color: Colors.ink,
    fontVariant: ['tabular-nums'],
  },
  vaultSub: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  emptyBox: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    padding: 12,
  },
  emptyText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  table: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  rvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 10,
  },
  rvTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  rvName: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: Colors.ink,
    maxWidth: '58%',
  },
  tagPill: {
    borderWidth: 1,
    borderRadius: 0,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  tagText: {
    fontFamily: Fonts.monoBold,
    fontSize: 8.5,
    letterSpacing: 0.4,
  },
  rvMeta: {
    fontFamily: Fonts.mono,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  rvMargin: {
    alignItems: 'flex-end',
    minWidth: 46,
  },
  rvMarginVal: {
    fontFamily: Fonts.displayBlack,
    fontSize: 22,
    fontVariant: ['tabular-nums'],
  },
  rvMarginLbl: {
    fontFamily: Fonts.monoBold,
    fontSize: 8,
    color: Colors.textMuted,
  },
  stampGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  stampCard: {
    width: '31.5%',
    flexGrow: 1,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderRightWidth: 2,
    borderRadius: 0,
    padding: 9,
    gap: 3,
  },
  stampLocked: {
    backgroundColor: Colors.surfaceElevated,
    borderColor: Colors.border,
    borderStyle: 'dashed',
  },
  stampTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stampCode: {
    fontFamily: Fonts.monoBold,
    fontSize: 8.5,
    letterSpacing: 0.5,
  },
  stampDot: {
    width: 7,
    height: 7,
    borderRadius: 0,
  },
  stampTitle: {
    fontFamily: Fonts.displayBold,
    fontSize: 15,
    color: Colors.ink,
    lineHeight: 16,
  },
  stampDesc: {
    fontFamily: Fonts.sans,
    fontSize: 9.5,
    color: Colors.textMuted,
    lineHeight: 13,
  },
  stampProgress: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textSecondary,
    marginTop: 2,
    letterSpacing: 0.4,
  },
});
