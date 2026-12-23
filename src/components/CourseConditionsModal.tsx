import { useRouter } from 'expo-router';
import { CheckCircle2, CloudRain, Flag, Users, X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import {
  CourseConditionDoc,
  CourseGround,
  CoursePins,
  CourseTraffic,
  formatConditionAge,
  submitCourseConditionReport,
} from '../services/courseConditionsService';
import { Colors } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { Course } from '../types/models';
import { selectHaptic, successHaptic } from '../utils/haptics';

const TRAFFIC_OPTS: Array<{ key: CourseTraffic; label: string }> = [
  { key: 'empty', label: 'EMPTY' },
  { key: 'moderate', label: 'MODERATE' },
  { key: 'busy', label: 'BUSY' },
  { key: 'packed', label: 'PACKED' },
];

const GROUND_OPTS: Array<{ key: CourseGround; label: string }> = [
  { key: 'dry', label: 'DRY' },
  { key: 'damp', label: 'DAMP' },
  { key: 'muddy', label: 'MUDDY' },
  { key: 'snow', label: 'SNOW' },
];

const PIN_OPTS: Array<{ key: CoursePins; label: string }> = [
  { key: 'short', label: 'SHORT' },
  { key: 'standard', label: 'STANDARD' },
  { key: 'long', label: 'LONG' },
  { key: 'mixed', label: 'MIXED' },
];

const WAIT_OPTS = [0, 5, 10, 20, 30];

interface CourseConditionsModalProps {
  visible: boolean;
  course: Course | null;
  existing: CourseConditionDoc | null;
  onClose: () => void;
  onSaved: (updated: CourseConditionDoc) => void;
}

export const CourseConditionsModal: React.FC<CourseConditionsModalProps> = ({
  visible,
  course,
  existing,
  onClose,
  onSaved,
}) => {
  const router = useRouter();
  const { user, profile, configured } = useAuth();

  const [traffic, setTraffic] = useState<CourseTraffic>(existing?.traffic ?? 'moderate');
  const [ground, setGround] = useState<CourseGround>(existing?.ground ?? 'dry');
  const [pins, setPins] = useState<CoursePins>(existing?.pins ?? 'standard');
  const [waitMinutes, setWaitMinutes] = useState<number>(existing?.waitMinutes ?? 0);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  if (!course) return null;

  const handleSubmit = async () => {
    if (!user) {
      setStatus({ kind: 'err', text: 'Sign in on Player Profile to post a live report.' });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const updated = await submitCourseConditionReport({
        courseName: course.name,
        location: course.location,
        traffic,
        ground,
        pins,
        waitMinutes,
        note,
        reporterUid: user.uid,
        reporterHandle: profile?.handle ? `@${profile.handle}` : profile?.displayName ?? 'player',
        existingRecent: existing?.recentReports,
      });
      successHaptic();
      setNote('');
      onSaved(updated);
      setStatus({ kind: 'ok', text: 'Live course report posted for the community.' });
    } catch (err) {
      setStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not save condition report.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>COMMUNITY CONDITIONS</Text>
              <Text style={styles.title} numberOfLines={1}>
                {course.name}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={Colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {status && (
              <View
                style={[
                  styles.banner,
                  status.kind === 'ok' ? styles.bannerOk : styles.bannerErr,
                ]}
              >
                <CheckCircle2
                  size={14}
                  color={status.kind === 'ok' ? Colors.pine : Colors.danger}
                />
                <Text
                  style={[
                    styles.bannerText,
                    { color: status.kind === 'ok' ? Colors.pine : Colors.danger },
                  ]}
                >
                  {status.text}
                </Text>
              </View>
            )}

            {!user && (
              <View style={styles.guestNotice}>
                <Text style={styles.guestText}>
                  {configured
                    ? 'Sign in (Google or Email/Password) to publish live condition updates for other players.'
                    : 'Configure Firebase in .env to post community reports.'}
                </Text>
                <Pressable
                  onPress={() => {
                    onClose();
                    router.push('/profile');
                  }}
                  style={styles.signInJump}
                >
                  <Text style={styles.signInJumpText}>OPEN PROFILE</Text>
                </Pressable>
              </View>
            )}

            <View style={styles.group}>
              <View style={styles.groupHead}>
                <Users size={13} color={Colors.accent} />
                <Text style={styles.groupLabel}>COURSE TRAFFIC</Text>
              </View>
              <View style={styles.chipRow}>
                {TRAFFIC_OPTS.map((o) => {
                  const active = traffic === o.key;
                  return (
                    <Pressable
                      key={o.key}
                      onPress={() => {
                        selectHaptic();
                        setTraffic(o.key);
                      }}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {o.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.group}>
              <View style={styles.groupHead}>
                <CloudRain size={13} color={Colors.sky} />
                <Text style={styles.groupLabel}>GROUND / TURF</Text>
              </View>
              <View style={styles.chipRow}>
                {GROUND_OPTS.map((o) => {
                  const active = ground === o.key;
                  return (
                    <Pressable
                      key={o.key}
                      onPress={() => {
                        selectHaptic();
                        setGround(o.key);
                      }}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {o.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.group}>
              <View style={styles.groupHead}>
                <Flag size={13} color={Colors.pine} />
                <Text style={styles.groupLabel}>PIN POSITIONS</Text>
              </View>
              <View style={styles.chipRow}>
                {PIN_OPTS.map((o) => {
                  const active = pins === o.key;
                  return (
                    <Pressable
                      key={o.key}
                      onPress={() => {
                        selectHaptic();
                        setPins(o.key);
                      }}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {o.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.group}>
              <Text style={styles.groupLabel}>TEE 1 WAIT (MINUTES)</Text>
              <View style={styles.chipRow}>
                {WAIT_OPTS.map((m) => {
                  const active = waitMinutes === m;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => {
                        selectHaptic();
                        setWaitMinutes(m);
                      }}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {m === 0 ? 'NONE' : `${m}M`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.group}>
              <Text style={styles.groupLabel}>QUICK NOTE ({note.length}/160)</Text>
              <TextInput
                style={styles.input}
                value={note}
                onChangeText={setNote}
                placeholder="e.g. Hole 7 moved to long pin, dry fairways"
                placeholderTextColor={Colors.textMuted}
                maxLength={160}
              />
            </View>

            <Pressable
              onPress={handleSubmit}
              disabled={busy || !user}
              style={[styles.submitBtn, (busy || !user) && { opacity: 0.45 }]}
            >
              <Text style={styles.submitText}>
                {busy ? 'POSTING...' : 'POST LIVE REPORT'}
              </Text>
            </Pressable>

            {existing && existing.recentReports.length > 0 && (
              <View style={styles.feedWrap}>
                <Text style={styles.groupLabel}>RECENT COMMUNITY REPORTS</Text>
                <View style={styles.feedBox}>
                  {existing.recentReports.slice(0, 5).map((r, idx) => (
                    <View
                      key={`${r.reportedAt}-${idx}`}
                      style={[
                        styles.feedRow,
                        idx === Math.min(4, existing.recentReports.length - 1) && {
                          borderBottomWidth: 0,
                        },
                      ]}
                    >
                      <View style={styles.feedTop}>
                        <Text style={styles.feedTags}>
                          {r.traffic.toUpperCase()} · {r.ground.toUpperCase()} ·{' '}
                          {r.pins.toUpperCase()}
                          {r.waitMinutes > 0 ? ` · ${r.waitMinutes}M WAIT` : ''}
                        </Text>
                        <Text style={styles.feedAge}>{formatConditionAge(r.reportedAt)}</Text>
                      </View>
                      {r.note ? <Text style={styles.feedNote}>{r.note}</Text> : null}
                      <Text style={styles.feedAuthor}>{r.handle}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(23,28,23,0.52)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.bg,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderTopWidth: 2,
    borderColor: Colors.ink,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.ink,
    backgroundColor: Colors.tabBar,
  },
  eyebrow: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.accent,
    letterSpacing: 0.8,
  },
  title: {
    fontFamily: Fonts.displayBlack,
    fontSize: 22,
    color: Colors.ink,
  },
  closeBtn: {
    padding: 6,
  },
  body: {
    padding: 16,
    gap: 13,
    paddingBottom: 28,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    padding: 10,
    borderRadius: 0,
    borderWidth: 1.25,
  },
  bannerOk: {
    backgroundColor: Colors.pineDim,
    borderColor: Colors.pine,
  },
  bannerErr: {
    backgroundColor: Colors.doubleDim,
    borderColor: Colors.danger,
  },
  bannerText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    flex: 1,
  },
  guestNotice: {
    backgroundColor: Colors.goldDim,
    borderWidth: 1.25,
    borderColor: Colors.gold,
    borderRadius: 0,
    padding: 11,
    gap: 8,
  },
  guestText: {
    fontFamily: Fonts.sansMed,
    color: Colors.ink,
    fontSize: 12,
    lineHeight: 16,
  },
  signInJump: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.ink,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 0,
  },
  signInJumpText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  group: {
    gap: 6,
  },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  groupLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  chip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  chipText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.4,
  },
  chipTextActive: {
    color: Colors.surface,
  },
  input: {
    fontFamily: Fonts.sansMed,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: Colors.ink,
  },
  submitBtn: {
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    paddingVertical: 13,
    borderRadius: 0,
    alignItems: 'center',
  },
  submitText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
    letterSpacing: 0.7,
  },
  feedWrap: {
    gap: 6,
    marginTop: 4,
  },
  feedBox: {
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  feedRow: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 2,
  },
  feedTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  feedTags: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.ink,
    flex: 1,
  },
  feedAge: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.textMuted,
  },
  feedNote: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  feedAuthor: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    color: Colors.textMuted,
  },
});
