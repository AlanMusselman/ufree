import * as Clipboard from 'expo-clipboard';
import { BookOpen, Check, Copy, Download, QrCode, Trash2, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  COURSE_PACK_QR_MAX_CHARS,
  HoleCaddyNote,
  SHOT_SHAPE_OPTIONS,
  ShotShape,
  countCourseGpsPins,
  decodeCoursePack,
  encodeCoursePack,
} from '../engine/coursePackEngine';
import {
  getCourseHoleNotes,
  loadCaddyBook,
  mergeCourseHoleNotes,
  saveHoleCaddyNote,
} from '../storage/caddyBookStorage';
import { Colors, padHole } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { BagDisc, Course } from '../types/models';
import { selectHaptic, successHaptic } from '../utils/haptics';
import { QrCodeSvg } from './QrCodeSvg';

export interface HoleCaddyNoteModalProps {
  visible: boolean;
  courseId: string;
  layoutId: string;
  courseName: string;
  holeNumber: number;
  par: number;
  bag: BagDisc[];
  onClose: () => void;
  onSaved?: (note: HoleCaddyNote) => void;
}

export const HoleCaddyNoteModal: React.FC<HoleCaddyNoteModalProps> = ({
  visible,
  courseId,
  layoutId,
  courseName,
  holeNumber,
  par,
  bag,
  onClose,
  onSaved,
}) => {
  const [preferredDisc, setPreferredDisc] = useState<string | undefined>(undefined);
  const [shotShape, setShotShape] = useState<ShotShape | undefined>(undefined);
  const [mandoOrOb, setMandoOrOb] = useState('');
  const [strategy, setStrategy] = useState('');
  const [hasExisting, setHasExisting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const availableDiscs = useMemo(() => {
    const active = bag.filter((d) => d.inBag);
    return active.length > 0 ? active : bag;
  }, [bag]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setError('');
    setSaving(false);

    loadCaddyBook()
      .then((book) => {
        if (cancelled) return;
        const notes = getCourseHoleNotes(book, courseId, layoutId);
        const existing = notes[holeNumber];
        if (existing) {
          setPreferredDisc(existing.preferredDisc);
          setShotShape(existing.shotShape);
          setMandoOrOb(existing.mandoOrOb ?? '');
          setStrategy(existing.strategy ?? '');
          setHasExisting(true);
        } else {
          setPreferredDisc(undefined);
          setShotShape(undefined);
          setMandoOrOb('');
          setStrategy('');
          setHasExisting(false);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Could not load saved Caddy Book note.');
      });

    return () => {
      cancelled = true;
    };
  }, [visible, courseId, layoutId, holeNumber]);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    const note: HoleCaddyNote = {
      preferredDisc: preferredDisc?.trim() || undefined,
      shotShape,
      mandoOrOb: mandoOrOb.trim() || undefined,
      strategy: strategy.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };
    try {
      await saveHoleCaddyNote(courseId, layoutId, holeNumber, note);
      successHaptic();
      onSaved?.(note);
      onClose();
    } catch {
      setError('Failed to save Caddy Book note locally.');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    setError('');
    const emptyNote: HoleCaddyNote = { updatedAt: new Date().toISOString() };
    try {
      await saveHoleCaddyNote(courseId, layoutId, holeNumber, emptyNote);
      selectHaptic();
      onSaved?.(emptyNote);
      onClose();
    } catch {
      setError('Failed to clear Caddy Book note.');
    } finally {
      setSaving(false);
    }
  };

  const hasCustomSavedDisc =
    Boolean(preferredDisc) && !availableDiscs.some((d) => d.name === preferredDisc);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <BookOpen size={18} color={Colors.pine} />
              <View>
                <Text style={styles.title}>
                  HOLE {padHole(holeNumber)} CADDY BOOK
                </Text>
                <Text style={styles.subtitle}>
                  {courseName.toUpperCase()} · PAR {par}
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close caddy book">
              <X size={20} color={Colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>PREFERRED DISC</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                <Pressable
                  onPress={() => {
                    selectHaptic();
                    setPreferredDisc(undefined);
                  }}
                  style={[styles.chip, !preferredDisc && styles.chipActiveInk]}
                >
                  <Text style={[styles.chipText, !preferredDisc && styles.chipTextLight]}>
                    NONE
                  </Text>
                </Pressable>
                {hasCustomSavedDisc && preferredDisc && (
                  <Pressable
                    onPress={() => setPreferredDisc(preferredDisc)}
                    style={[styles.chip, styles.chipActivePine]}
                  >
                    <Text style={[styles.chipText, styles.chipTextLight]}>
                      {preferredDisc.toUpperCase()}
                    </Text>
                  </Pressable>
                )}
                {availableDiscs.map((disc) => {
                  const active = preferredDisc === disc.name;
                  return (
                    <Pressable
                      key={disc.id}
                      onPress={() => {
                        selectHaptic();
                        setPreferredDisc(active ? undefined : disc.name);
                      }}
                      style={[styles.chip, active && styles.chipActivePine]}
                    >
                      <View style={[styles.discDot, { backgroundColor: disc.color }]} />
                      <Text style={[styles.chipText, active && styles.chipTextLight]}>
                        {disc.name.toUpperCase()}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>SHOT SHAPE</Text>
              <View style={styles.shapeRow}>
                {SHOT_SHAPE_OPTIONS.map((opt) => {
                  const active = shotShape === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => {
                        selectHaptic();
                        setShotShape(active ? undefined : opt.value);
                      }}
                      style={[styles.shapeBtn, active && styles.shapeBtnActive]}
                    >
                      <Text style={[styles.shapeText, active && styles.chipTextLight]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>MANDO / OB WARNING</Text>
              <TextInput
                style={styles.singleInput}
                placeholder="e.g. Miss left mando pine, OB road long"
                placeholderTextColor={Colors.textMuted}
                value={mandoOrOb}
                onChangeText={setMandoOrOb}
                maxLength={140}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>HOLE STRATEGY NOTE</Text>
              <TextInput
                style={styles.multiInput}
                multiline
                placeholder="Landing zone, wind adjustment, or smart layup play..."
                placeholderTextColor={Colors.textMuted}
                value={strategy}
                onChangeText={setStrategy}
                maxLength={260}
              />
            </View>

            {error ? <Text style={styles.errMsg}>{error}</Text> : null}

            <View style={styles.actionRow}>
              {hasExisting && (
                <Pressable
                  onPress={handleClear}
                  disabled={saving}
                  style={styles.clearBtn}
                  accessibilityLabel="Clear caddy note"
                >
                  <Trash2 size={14} color={Colors.danger} />
                  <Text style={styles.clearBtnText}>CLEAR</Text>
                </Pressable>
              )}
              <Pressable
                onPress={handleSave}
                disabled={saving}
                style={[styles.confirmBtn, { flex: 1 }]}
              >
                <Check size={15} color={Colors.surface} />
                <Text style={styles.primaryBtnText}>
                  {saving ? 'SAVING...' : 'SAVE NOTE'}
                </Text>
              </Pressable>
            </View>

            <Text style={styles.offlineHint}>
              Stored offline on this device. Exported inside OFCOURSE1: course packs.
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

export interface CoursePackModalProps {
  visible: boolean;
  mode: 'export' | 'import';
  course?: Course;
  onClose: () => void;
  onImportCourse?: (course: Course) => void;
}

export const CoursePackModal: React.FC<CoursePackModalProps> = ({
  visible,
  mode,
  course,
  onClose,
  onImportCourse,
}) => {
  const [courseNotes, setCourseNotes] = useState<Record<number, HoleCaddyNote>>({});
  const [pasteInput, setPasteInput] = useState('');
  const [decoded, setDecoded] = useState<{
    course: Course;
    notes: Record<number, HoleCaddyNote>;
  } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setError('');
    setMessage('');
    setDecoded(null);
    setPasteInput('');

    if (mode === 'export' && course) {
      let cancelled = false;
      const primaryLayoutId = course.layouts[0]?.id ?? '';
      loadCaddyBook()
        .then((book) => {
          if (cancelled) return;
          setCourseNotes(getCourseHoleNotes(book, course.id, primaryLayoutId));
        })
        .catch(() => {
          if (!cancelled) setCourseNotes({});
        });
      return () => {
        cancelled = true;
      };
    }
    setCourseNotes({});
  }, [visible, mode, course]);

  const packCode = useMemo(() => {
    if (mode !== 'export' || !course) return '';
    return encodeCoursePack(course, courseNotes);
  }, [mode, course, courseNotes]);

  const fitsInQr = packCode.length > 0 && packCode.length <= COURSE_PACK_QR_MAX_CHARS;
  const exportPinCount = course ? countCourseGpsPins(course) : 0;
  const exportHoleCount = course?.layouts[0]?.holes.length ?? 0;
  const exportNoteCount = Object.keys(courseNotes).length;

  const handleCopyPack = async () => {
    try {
      await Clipboard.setStringAsync(packCode);
      successHaptic();
      setError('');
      setMessage('Copied OFCOURSE1 course pack to clipboard.');
    } catch {
      setMessage('');
      setError('Clipboard copy unavailable.');
    }
  };

  const handleDecode = () => {
    setError('');
    setMessage('');
    const result = decodeCoursePack(pasteInput);
    if (!result.ok) {
      setDecoded(null);
      setError(result.error);
      return;
    }
    setDecoded({ course: result.course, notes: result.notes });
    successHaptic();
  };

  const handleConfirmImport = async () => {
    if (!decoded) return;
    setError('');
    const primaryLayoutId = decoded.course.layouts[0]?.id ?? '';
    try {
      if (primaryLayoutId && Object.keys(decoded.notes).length > 0) {
        await mergeCourseHoleNotes(decoded.course.id, primaryLayoutId, decoded.notes);
      }
      onImportCourse?.(decoded.course);
      successHaptic();
      setDecoded(null);
      setPasteInput('');
      onClose();
    } catch {
      setError('Failed to save imported course pack notes.');
    }
  };

  const decodedPinCount = decoded ? countCourseGpsPins(decoded.course) : 0;
  const decodedNoteEntries = decoded
    ? Object.entries(decoded.notes).sort(([a], [b]) => Number(a) - Number(b))
    : [];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              {mode === 'export' ? (
                <QrCode size={18} color={Colors.accent} />
              ) : (
                <Download size={18} color={Colors.pine} />
              )}
              <View>
                <Text style={styles.title}>
                  {mode === 'export' ? 'SHARE COURSE PACK' : 'IMPORT COURSE PACK'}
                </Text>
                <Text style={styles.subtitle}>
                  {mode === 'export'
                    ? (course?.name ?? 'COURSE').toUpperCase()
                    : 'OFFLINE OFCOURSE1: LOADER'}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityLabel="Close course pack modal"
            >
              <X size={20} color={Colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {mode === 'export' && course ? (
              <>
                <Text style={styles.subText}>
                  Share this offline OFCOURSE1: pack to transfer layouts, tee/basket GPS pins,
                  and your hole-by-hole Caddy Book notes with zero cloud sync.
                </Text>

                {fitsInQr ? (
                  <QrCodeSvg value={packCode} size={220} />
                ) : (
                  <View style={styles.qrOverflowCard}>
                    <Text style={styles.qrOverflowTitle}>QR CAPACITY EXCEEDED</Text>
                    <Text style={styles.qrOverflowText}>
                      This pack is {packCode.length} chars (over {COURSE_PACK_QR_MAX_CHARS} QR
                      limit). Share it directly using COPY COURSE PACK below.
                    </Text>
                  </View>
                )}

                <View style={styles.metaStrip}>
                  <View style={styles.metaCell}>
                    <Text style={styles.metaVal}>{exportHoleCount}</Text>
                    <Text style={styles.metaLbl}>HOLES</Text>
                  </View>
                  <View style={styles.metaDivider} />
                  <View style={styles.metaCell}>
                    <Text style={styles.metaVal}>{exportPinCount}</Text>
                    <Text style={styles.metaLbl}>GPS PINS</Text>
                  </View>
                  <View style={styles.metaDivider} />
                  <View style={styles.metaCell}>
                    <Text style={styles.metaVal}>{exportNoteCount}</Text>
                    <Text style={styles.metaLbl}>NOTES</Text>
                  </View>
                  <View style={styles.metaDivider} />
                  <View style={styles.metaCell}>
                    <Text style={styles.metaVal}>{packCode.length}</Text>
                    <Text style={styles.metaLbl}>CHARS</Text>
                  </View>
                </View>

                <TextInput
                  style={styles.codePreview}
                  value={packCode}
                  multiline
                  editable={false}
                  selectTextOnFocus
                />

                <Pressable onPress={handleCopyPack} style={styles.primaryBtn}>
                  <Copy size={15} color={Colors.surface} />
                  <Text style={styles.primaryBtnText}>COPY COURSE PACK</Text>
                </Pressable>

                {message ? <Text style={styles.okMsg}>{message}</Text> : null}
                {error ? <Text style={styles.errMsg}>{error}</Text> : null}
              </>
            ) : mode === 'export' ? (
              <Text style={styles.errMsg}>No course selected for export.</Text>
            ) : (
              <>
                <Text style={styles.subText}>
                  Paste an OFCOURSE1: code from another player to save the course, GPS pins,
                  and Caddy Book notes offline.
                </Text>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>PASTE OFCOURSE1: CODE</Text>
                  <TextInput
                    style={styles.pasteInput}
                    multiline
                    placeholder='OFCOURSE1:{"v":1,"n":"...","ly":[...]}'
                    placeholderTextColor={Colors.textMuted}
                    value={pasteInput}
                    onChangeText={setPasteInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <Pressable onPress={handleDecode} style={styles.primaryBtn}>
                    <Text style={styles.primaryBtnText}>DECODE COURSE PACK</Text>
                  </Pressable>
                </View>

                {error ? <Text style={styles.errMsg}>{error}</Text> : null}

                {decoded && (
                  <View style={styles.previewCard}>
                    <Text style={styles.previewEyebrow}>READY TO IMPORT</Text>
                    <Text style={styles.previewCourse}>{decoded.course.name}</Text>
                    <Text style={styles.previewMeta}>
                      {(decoded.course.location || 'UNKNOWN LOCATION').toUpperCase()} ·{' '}
                      {decoded.course.layouts.length} LAYOUT
                      {decoded.course.layouts.length === 1 ? '' : 'S'} ·{' '}
                      {decoded.course.layouts[0]?.holes.length ?? 0} HOLES
                    </Text>
                    <Text style={styles.previewMeta}>
                      {decodedPinCount} GPS PIN{decodedPinCount === 1 ? '' : 'S'} ·{' '}
                      {decodedNoteEntries.length} CADDY NOTE
                      {decodedNoteEntries.length === 1 ? '' : 'S'}
                    </Text>

                    {decodedNoteEntries.slice(0, 4).map(([holeNum, note]) => (
                      <View key={holeNum} style={styles.notePreviewRow}>
                        <Text style={styles.notePreviewHole}>H{padHole(Number(holeNum))}</Text>
                        <Text style={styles.notePreviewText} numberOfLines={2}>
                          {[
                            note.preferredDisc,
                            note.shotShape?.toUpperCase(),
                            note.mandoOrOb,
                            note.strategy,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      </View>
                    ))}
                    {decodedNoteEntries.length > 4 && (
                      <Text style={styles.previewMore}>
                        +{decodedNoteEntries.length - 4} more hole note
                        {decodedNoteEntries.length - 4 === 1 ? '' : 's'} included.
                      </Text>
                    )}

                    <Pressable onPress={handleConfirmImport} style={styles.confirmBtn}>
                      <Check size={15} color={Colors.surface} />
                      <Text style={styles.primaryBtnText}>IMPORT COURSE & NOTES</Text>
                    </Pressable>
                  </View>
                )}
              </>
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
    paddingVertical: 13,
    backgroundColor: Colors.bg,
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.ink,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  title: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 21,
    letterSpacing: 0.6,
    lineHeight: 23,
  },
  subtitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 9,
    letterSpacing: 0.5,
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    padding: 18,
    gap: 13,
  },
  fieldGroup: {
    gap: 7,
  },
  label: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  chipRow: {
    gap: 6,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
  },
  chipActiveInk: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  chipActivePine: {
    backgroundColor: Colors.pine,
    borderColor: Colors.ink,
  },
  chipText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.ink,
    letterSpacing: 0.3,
  },
  chipTextLight: {
    color: Colors.surface,
  },
  discDot: {
    width: 8,
    height: 8,
    borderRadius: 0,
    borderWidth: 0.75,
    borderColor: Colors.ink,
  },
  shapeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  shapeBtn: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
  },
  shapeBtnActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.ink,
  },
  shapeText: {
    fontFamily: Fonts.monoBold,
    fontSize: 10,
    color: Colors.ink,
    letterSpacing: 0.4,
  },
  singleInput: {
    fontFamily: Fonts.sans,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
  },
  multiInput: {
    fontFamily: Fonts.sans,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    paddingHorizontal: 11,
    paddingVertical: 10,
    minHeight: 84,
    textAlignVertical: 'top',
    fontSize: 13,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: Colors.danger,
    backgroundColor: Colors.doubleDim,
  },
  clearBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 11,
    color: Colors.danger,
    letterSpacing: 0.5,
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.pine,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    paddingVertical: 12,
    borderRadius: 0,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    paddingVertical: 13,
    borderRadius: 0,
  },
  primaryBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
    letterSpacing: 0.7,
  },
  offlineHint: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 9,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  subText: {
    fontFamily: Fonts.sans,
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  qrOverflowCard: {
    backgroundColor: Colors.goldDim,
    borderWidth: 1.5,
    borderColor: Colors.gold,
    borderRadius: 0,
    padding: 13,
    gap: 4,
  },
  qrOverflowTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.gold,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  qrOverflowText: {
    fontFamily: Fonts.sans,
    color: Colors.ink,
    fontSize: 12,
    lineHeight: 17,
  },
  metaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingVertical: 8,
  },
  metaCell: {
    flex: 1,
    alignItems: 'center',
  },
  metaDivider: {
    width: 1,
    height: 24,
    backgroundColor: Colors.border,
  },
  metaVal: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 13,
  },
  metaLbl: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 8,
    letterSpacing: 0.5,
  },
  codePreview: {
    fontFamily: Fonts.mono,
    fontSize: 9.5,
    lineHeight: 13.5,
    color: Colors.textSecondary,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    padding: 10,
    minHeight: 74,
    maxHeight: 98,
    textAlignVertical: 'top',
  },
  pasteInput: {
    fontFamily: Fonts.mono,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    padding: 11,
    minHeight: 108,
    textAlignVertical: 'top',
    fontSize: 11,
  },
  previewCard: {
    backgroundColor: Colors.bg,
    borderWidth: 1.5,
    borderColor: Colors.pine,
    borderRadius: 0,
    padding: 13,
    gap: 7,
  },
  previewEyebrow: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 10,
    letterSpacing: 0.7,
  },
  previewCourse: {
    fontFamily: Fonts.displayBold,
    color: Colors.ink,
    fontSize: 22,
    lineHeight: 24,
  },
  previewMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
  },
  notePreviewRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  notePreviewHole: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 10,
    width: 32,
  },
  notePreviewText: {
    fontFamily: Fonts.sans,
    color: Colors.ink,
    fontSize: 11,
    flex: 1,
    lineHeight: 15,
  },
  previewMore: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 9,
  },
  okMsg: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 11,
    textAlign: 'center',
  },
  errMsg: {
    fontFamily: Fonts.sansBold,
    color: Colors.danger,
    fontSize: 12,
    textAlign: 'center',
  },
});
