import { Plus, Trash2, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Colors, padHole } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { Course, CourseLayout, HoleSpec } from '../types/models';

interface CourseEditorModalProps {
  visible: boolean;
  existingCourse?: Course | null;
  onClose: () => void;
  onSave: (course: Course) => void;
  onDelete?: (courseId: string) => void;
}

const HOLE_COUNTS = [9, 18, 24, 27];

function resizeHoles(current: HoleSpec[], count: number): HoleSpec[] {
  return Array.from({ length: count }, (_, idx) => {
    const existing = current[idx];
    if (existing) return { ...existing, number: idx + 1 };
    return { number: idx + 1, par: 3, distanceFt: 300 };
  });
}

export const CourseEditorModal: React.FC<CourseEditorModalProps> = ({
  visible,
  existingCourse,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [layouts, setLayouts] = useState<CourseLayout[]>([]);
  const [activeLayoutIdx, setActiveLayoutIdx] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setError('');
    setActiveLayoutIdx(0);
    if (existingCourse) {
      setName(existingCourse.name);
      setLocation(existingCourse.location);
      setLayouts(
        existingCourse.layouts.length > 0
          ? existingCourse.layouts.map((l) => ({
              ...l,
              holes: l.holes.map((h) => ({ ...h })),
            }))
          : [{ id: `layout-main-${Date.now()}`, name: 'Main', holes: resizeHoles([], 18) }]
      );
    } else {
      setName('');
      setLocation('');
      setLayouts([
        { id: `layout-main-${Date.now()}`, name: 'Main', holes: resizeHoles([], 18) },
      ]);
    }
  }, [visible, existingCourse]);

  const currentLayout = layouts[activeLayoutIdx] ?? layouts[0];

  const updateCurrentLayout = (updater: (layout: CourseLayout) => CourseLayout) => {
    setLayouts((prev) =>
      prev.map((l, idx) => (idx === activeLayoutIdx ? updater(l) : l))
    );
  };

  const handleAddLayout = () => {
    const nextIdx = layouts.length;
    const baseHoles = currentLayout?.holes ?? resizeHoles([], 18);
    setLayouts((prev) => [
      ...prev,
      {
        id: `layout-${Date.now()}`,
        name: `Layout ${nextIdx + 1}`,
        holes: baseHoles.map((h) => ({ ...h })),
      },
    ]);
    setActiveLayoutIdx(nextIdx);
  };

  const handleRemoveLayout = (idx: number) => {
    if (layouts.length <= 1) return;
    setLayouts((prev) => prev.filter((_, i) => i !== idx));
    setActiveLayoutIdx(0);
  };

  const handleDeleteCourse = () => {
    if (!existingCourse || !onDelete) return;
    const execute = () => {
      onDelete(existingCourse.id);
      onClose();
    };
    if (Platform.OS === 'web') {
      execute();
      return;
    }
    Alert.alert('Delete Course', `Remove ${existingCourse.name} from saved courses?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: execute },
    ]);
  };

  const handleSave = () => {
    if (!name.trim()) {
      setError('Enter a course name.');
      return;
    }
    const courseId =
      existingCourse?.id ??
      `course-${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;

    const sanitizedLayouts = layouts.map((l, i) => ({
      ...l,
      name: l.name.trim() || `Layout ${i + 1}`,
    }));

    onSave({
      id: courseId,
      name: name.trim(),
      location: location.trim() || 'Custom Course',
      createdAt: existingCourse?.createdAt ?? new Date().toISOString(),
      layouts: sanitizedLayouts,
    });
    onClose();
  };

  if (!currentLayout) return null;

  const holes = currentLayout.holes;
  const totalPar = holes.reduce((s, h) => s + h.par, 0);
  const totalDist = holes.reduce((s, h) => s + h.distanceFt, 0);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {existingCourse ? 'EDIT COURSE' : 'NEW COURSE'}
            </Text>
            <Pressable onPress={onClose} style={styles.iconBtn} accessibilityLabel="Close">
              <X size={20} color={Colors.ink} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <Text style={styles.label}>COURSE NAME</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Oak Grove DGC"
              placeholderTextColor={Colors.textMuted}
              value={name}
              onChangeText={(t) => {
                setName(t);
                setError('');
              }}
            />

            <Text style={styles.label}>LOCATION</Text>
            <TextInput
              style={styles.input}
              placeholder="City, State"
              placeholderTextColor={Colors.textMuted}
              value={location}
              onChangeText={setLocation}
            />

            {/* Multi-layout selector */}
            <View style={styles.layoutHdrRow}>
              <Text style={styles.label}>LAYOUTS ({layouts.length})</Text>
              <Pressable onPress={handleAddLayout} style={styles.addLayoutBtn}>
                <Plus size={12} color={Colors.ink} strokeWidth={2.5} />
                <Text style={styles.addLayoutText}>ADD LAYOUT</Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.layoutTabRow}>
              {layouts.map((l, idx) => {
                const active = idx === activeLayoutIdx;
                return (
                  <View key={l.id} style={[styles.layoutTabWrap, active && styles.layoutTabWrapActive]}>
                    <Pressable onPress={() => setActiveLayoutIdx(idx)} style={styles.layoutTabTap}>
                      <Text style={[styles.layoutTabText, active && styles.layoutTabTextActive]}>
                        {l.name.toUpperCase()}
                      </Text>
                    </Pressable>
                    {layouts.length > 1 && active && (
                      <Pressable onPress={() => handleRemoveLayout(idx)} style={styles.removeLayoutX}>
                        <X size={12} color={Colors.surface} />
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </ScrollView>

            <Text style={styles.label}>LAYOUT NAME</Text>
            <TextInput
              style={styles.input}
              placeholder="Main / Golds / Shorts"
              placeholderTextColor={Colors.textMuted}
              value={currentLayout.name}
              onChangeText={(txt) => updateCurrentLayout((l) => ({ ...l, name: txt }))}
            />

            <Text style={styles.label}>HOLE COUNT</Text>
            <View style={styles.pillRow}>
              {HOLE_COUNTS.map((count) => {
                const active = holes.length === count;
                return (
                  <Pressable
                    key={count}
                    onPress={() =>
                      updateCurrentLayout((l) => ({ ...l, holes: resizeHoles(l.holes, count) }))
                    }
                    style={[styles.pill, active && styles.pillActive]}
                  >
                    <Text style={[styles.pillText, active && styles.pillTextActive]}>
                      {count}H
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.summaryBar}>
              <Text style={styles.summaryText}>PAR {totalPar}</Text>
              <Text style={styles.summaryText}>{totalDist.toLocaleString()} FT TOTAL</Text>
            </View>

            <View style={styles.holeTable}>
              {holes.map((hole, idx) => (
                <View
                  key={hole.number}
                  style={[
                    styles.holeRow,
                    idx === holes.length - 1 && { borderBottomWidth: 0 },
                  ]}
                >
                  <Text style={styles.holeNum}>H{padHole(hole.number)}</Text>
                  <View style={styles.parStepper}>
                    {[3, 4, 5].map((p) => {
                      const active = hole.par === p;
                      return (
                        <Pressable
                          key={p}
                          onPress={() =>
                            updateCurrentLayout((l) => ({
                              ...l,
                              holes: l.holes.map((h, i) => (i === idx ? { ...h, par: p } : h)),
                            }))
                          }
                          style={[styles.parChip, active && styles.parChipActive]}
                        >
                          <Text style={[styles.parChipText, active && styles.parChipTextActive]}>
                            P{p}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <TextInput
                    style={styles.distInput}
                    keyboardType="number-pad"
                    value={String(hole.distanceFt)}
                    onChangeText={(txt) => {
                      const parsed = Number.parseInt(txt.replace(/[^0-9]/g, ''), 10);
                      updateCurrentLayout((l) => ({
                        ...l,
                        holes: l.holes.map((h, i) =>
                          i === idx ? { ...h, distanceFt: Number.isFinite(parsed) ? parsed : 0 } : h
                        ),
                      }));
                    }}
                  />
                  <Text style={styles.unitLabel}>FT</Text>
                </View>
              ))}
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.footer}>
            {existingCourse && onDelete ? (
              <Pressable onPress={handleDeleteCourse} style={styles.deleteBtn}>
                <Trash2 size={16} color={Colors.danger} />
              </Pressable>
            ) : null}
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>CANCEL</Text>
            </Pressable>
            <Pressable onPress={handleSave} style={styles.saveBtn}>
              <Text style={styles.saveText}>SAVE COURSE</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(23,28,23,0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderTopWidth: 2,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: Colors.ink,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: Colors.bg,
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.ink,
  },
  title: {
    fontFamily: Fonts.displayBlack,
    color: Colors.textPrimary,
    fontSize: 24,
    letterSpacing: 0.6,
  },
  iconBtn: {
    padding: 4,
  },
  body: {
    padding: 18,
    gap: 11,
  },
  label: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.8,
    marginBottom: -5,
  },
  layoutHdrRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  addLayoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: Colors.ink,
    backgroundColor: Colors.surfaceElevated,
  },
  addLayoutText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 9,
  },
  layoutTabRow: {
    gap: 6,
  },
  layoutTabWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 0,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
  },
  layoutTabWrapActive: {
    backgroundColor: Colors.pine,
    borderColor: Colors.ink,
  },
  layoutTabTap: {
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  layoutTabText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
  },
  layoutTabTextActive: {
    color: Colors.surface,
  },
  removeLayoutX: {
    paddingRight: 8,
  },
  input: {
    fontFamily: Fonts.sansMed,
    backgroundColor: Colors.bg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.textPrimary,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  pillActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  pillText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 12,
  },
  pillTextActive: {
    color: Colors.surface,
  },
  summaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: Colors.ink,
  },
  summaryText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textPrimary,
    fontSize: 11,
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'],
  },
  holeTable: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    overflow: 'hidden',
  },
  holeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  holeNum: {
    fontFamily: Fonts.monoBold,
    color: Colors.textPrimary,
    fontSize: 12,
    width: 34,
    fontVariant: ['tabular-nums'],
  },
  parStepper: {
    flexDirection: 'row',
    gap: 5,
    flex: 1,
  },
  parChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  parChipActive: {
    backgroundColor: Colors.pine,
    borderColor: Colors.pine,
  },
  parChipText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 11,
  },
  parChipTextActive: {
    color: Colors.surface,
  },
  distInput: {
    fontFamily: Fonts.monoBold,
    width: 62,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.textPrimary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 12,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  unitLabel: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 10,
    width: 16,
  },
  errorText: {
    fontFamily: Fonts.sansBold,
    color: Colors.danger,
    fontSize: 13,
  },
  footer: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: Colors.bg,
    borderTopWidth: 1.5,
    borderTopColor: Colors.ink,
  },
  deleteBtn: {
    width: 46,
    borderRadius: 0,
    backgroundColor: Colors.doubleDim,
    borderWidth: 1.5,
    borderColor: Colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    alignItems: 'center',
  },
  cancelText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 12,
    letterSpacing: 0.6,
  },
  saveBtn: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 0,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    alignItems: 'center',
  },
  saveText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
    letterSpacing: 0.8,
  },
});
