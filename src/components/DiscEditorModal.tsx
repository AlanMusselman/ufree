import { Search, Trash2, X } from 'lucide-react-native';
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
import { DISC_CATALOG, DISC_SWATCHES } from '../data/discCatalog';
import { Colors } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { BagDisc, DiscCategory, DiscMold, WearLevel } from '../types/models';

interface DiscEditorModalProps {
  visible: boolean;
  existingDisc?: BagDisc | null;
  onClose: () => void;
  onSave: (disc: BagDisc) => void;
  onDelete?: (discId: string) => void;
}

const CATEGORIES: DiscCategory[] = ['putter', 'approach', 'midrange', 'fairway', 'distance'];
const WEARS: Array<{ key: WearLevel; label: string }> = [
  { key: 'new', label: 'NEW' },
  { key: 'seasoned', label: 'SEASONED' },
  { key: 'beat_in', label: 'BEAT-IN' },
];

export const DiscEditorModal: React.FC<DiscEditorModalProps> = ({
  visible,
  existingDisc,
  onClose,
  onSave,
  onDelete,
}) => {
  const [catalogQuery, setCatalogQuery] = useState('');
  const [brand, setBrand] = useState('');
  const [name, setName] = useState('');
  const [plastic, setPlastic] = useState('');
  const [weight, setWeight] = useState('173');
  const [category, setCategory] = useState<DiscCategory>('midrange');
  const [speed, setSpeed] = useState('5');
  const [glide, setGlide] = useState('5');
  const [turn, setTurn] = useState('-1');
  const [fade, setFade] = useState('1');
  const [wear, setWear] = useState<WearLevel>('new');
  const [color, setColor] = useState<string>(DISC_SWATCHES[0]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setError('');
    setCatalogQuery('');
    if (existingDisc) {
      setBrand(existingDisc.brand);
      setName(existingDisc.name);
      setPlastic(existingDisc.plastic);
      setWeight(String(existingDisc.weightGrams));
      setCategory(existingDisc.category);
      setSpeed(String(existingDisc.speed));
      setGlide(String(existingDisc.glide));
      setTurn(String(existingDisc.turn));
      setFade(String(existingDisc.fade));
      setWear(existingDisc.wear);
      setColor(existingDisc.color);
      setNotes(existingDisc.notes ?? '');
    } else {
      setBrand('');
      setName('');
      setPlastic('Star');
      setWeight('173');
      setCategory('midrange');
      setSpeed('5');
      setGlide('5');
      setTurn('-1');
      setFade('1');
      setWear('new');
      setColor(DISC_SWATCHES[0]);
      setNotes('');
    }
  }, [visible, existingDisc]);

  const catalogMatches = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return DISC_CATALOG.slice(0, 8);
    return DISC_CATALOG.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.brand.toLowerCase().includes(q)
    ).slice(0, 8);
  }, [catalogQuery]);

  const applyMold = (m: DiscMold) => {
    setBrand(m.brand);
    setName(m.name);
    setCategory(m.category);
    setSpeed(String(m.speed));
    setGlide(String(m.glide));
    setTurn(String(m.turn));
    setFade(String(m.fade));
    setCatalogQuery('');
    setError('');
  };

  const handleSave = () => {
    if (!name.trim()) {
      setError('Enter or pick a disc mold name.');
      return;
    }
    const parsedNum = (s: string, fallback: number) => {
      const n = Number.parseFloat(s);
      return Number.isFinite(n) ? n : fallback;
    };

    onSave({
      id: existingDisc?.id ?? `disc-${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
      brand: brand.trim() || 'Custom',
      name: name.trim(),
      plastic: plastic.trim() || 'Base',
      weightGrams: Math.max(120, Math.min(185, Math.round(parsedNum(weight, 173)))),
      category,
      speed: Math.max(1, Math.min(15, parsedNum(speed, 5))),
      glide: Math.max(1, Math.min(7, parsedNum(glide, 5))),
      turn: Math.max(-5, Math.min(2, parsedNum(turn, 0))),
      fade: Math.max(0, Math.min(6, parsedNum(fade, 1))),
      wear,
      color,
      inBag: existingDisc?.inBag ?? true,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{existingDisc ? 'EDIT DISC' : 'ADD DISC'}</Text>
            <Pressable onPress={onClose} style={styles.iconBtn}>
              <X size={20} color={Colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {!existingDisc && (
              <View style={styles.catalogBlock}>
                <Text style={styles.label}>QUICK PICK FROM 75+ MOLDS</Text>
                <View style={styles.searchWrap}>
                  <Search size={14} color={Colors.textMuted} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search Buzzz, Destroyer, Zone, Hex..."
                    placeholderTextColor={Colors.textMuted}
                    value={catalogQuery}
                    onChangeText={setCatalogQuery}
                  />
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.moldRow}>
                  {catalogMatches.map((m) => (
                    <Pressable
                      key={`${m.brand}-${m.name}`}
                      onPress={() => applyMold(m)}
                      style={styles.moldChip}
                    >
                      <Text style={styles.moldName}>{m.name}</Text>
                      <Text style={styles.moldNums}>
                        {m.brand} · {m.speed}/{m.glide}/{m.turn}/{m.fade}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={styles.label}>BRAND</Text>
                <TextInput
                  style={styles.input}
                  value={brand}
                  onChangeText={setBrand}
                  placeholder="Innova"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>
              <View style={styles.col}>
                <Text style={styles.label}>MOLD NAME</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={(t) => {
                    setName(t);
                    setError('');
                  }}
                  placeholder="Teebird"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={styles.label}>PLASTIC</Text>
                <TextInput
                  style={styles.input}
                  value={plastic}
                  onChangeText={setPlastic}
                  placeholder="Star / ESP / Neutron"
                  placeholderTextColor={Colors.textMuted}
                />
              </View>
              <View style={styles.col}>
                <Text style={styles.label}>WEIGHT (G)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  value={weight}
                  onChangeText={setWeight}
                />
              </View>
            </View>

            <Text style={styles.label}>CATEGORY</Text>
            <View style={styles.chipRow}>
              {CATEGORIES.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setCategory(c)}
                  style={[styles.chip, category === c && styles.chipActive]}
                >
                  <Text style={[styles.chipText, category === c && styles.chipTextActive]}>
                    {c.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>FLIGHT NUMBERS (SPEED / GLIDE / TURN / FADE)</Text>
            <View style={styles.fourCol}>
              <View style={styles.numBox}>
                <Text style={styles.numLbl}>SPD</Text>
                <TextInput style={styles.numInput} keyboardType="numeric" value={speed} onChangeText={setSpeed} />
              </View>
              <View style={styles.numBox}>
                <Text style={styles.numLbl}>GLD</Text>
                <TextInput style={styles.numInput} keyboardType="numeric" value={glide} onChangeText={setGlide} />
              </View>
              <View style={styles.numBox}>
                <Text style={styles.numLbl}>TRN</Text>
                <TextInput style={styles.numInput} keyboardType="numbers-and-punctuation" value={turn} onChangeText={setTurn} />
              </View>
              <View style={styles.numBox}>
                <Text style={styles.numLbl}>FAD</Text>
                <TextInput style={styles.numInput} keyboardType="numeric" value={fade} onChangeText={setFade} />
              </View>
            </View>

            <Text style={styles.label}>WEAR STAGE (ADJUSTS FLIGHT PATH)</Text>
            <View style={styles.chipRow}>
              {WEARS.map((w) => (
                <Pressable
                  key={w.key}
                  onPress={() => setWear(w.key)}
                  style={[styles.chip, wear === w.key && styles.chipActive]}
                >
                  <Text style={[styles.chipText, wear === w.key && styles.chipTextActive]}>
                    {w.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>FLIGHT COLOR</Text>
            <View style={styles.swatchRow}>
              {DISC_SWATCHES.map((sw) => (
                <Pressable
                  key={sw}
                  onPress={() => setColor(sw)}
                  style={[
                    styles.swatchDot,
                    { backgroundColor: sw },
                    color === sw && styles.swatchDotActive,
                  ]}
                />
              ))}
            </View>

            <Text style={styles.label}>NOTES</Text>
            <TextInput
              style={styles.input}
              value={notes}
              onChangeText={setNotes}
              placeholder="Hyzer-flip woods line, windy approach..."
              placeholderTextColor={Colors.textMuted}
            />

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.footer}>
            {existingDisc && onDelete ? (
              <Pressable
                onPress={() => {
                  onDelete(existingDisc.id);
                  onClose();
                }}
                style={styles.deleteBtn}
              >
                <Trash2 size={16} color={Colors.danger} />
              </Pressable>
            ) : null}
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelText}>CANCEL</Text>
            </Pressable>
            <Pressable onPress={handleSave} style={styles.saveBtn}>
              <Text style={styles.saveText}>SAVE DISC</Text>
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
    maxHeight: '92%',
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
    color: Colors.ink,
    fontSize: 24,
    letterSpacing: 0.6,
  },
  iconBtn: {
    padding: 4,
  },
  body: {
    padding: 16,
    gap: 11,
  },
  catalogBlock: {
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sansMed,
    color: Colors.ink,
    fontSize: 13,
    padding: 0,
  },
  moldRow: {
    gap: 7,
  },
  moldChip: {
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  moldName: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 13,
  },
  moldNums: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 9,
  },
  label: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.7,
    marginBottom: -5,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  col: {
    flex: 1,
    gap: 9,
  },
  input: {
    fontFamily: Fonts.sansMed,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 14,
  },
  fourCol: {
    flexDirection: 'row',
    gap: 8,
  },
  numBox: {
    flex: 1,
    gap: 3,
  },
  numLbl: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  numInput: {
    fontFamily: Fonts.monoBold,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    paddingVertical: 8,
    textAlign: 'center',
    fontSize: 14,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 0,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  chipText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
  },
  chipTextActive: {
    color: Colors.surface,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
    paddingVertical: 2,
  },
  swatchDot: {
    width: 28,
    height: 28,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  swatchDotActive: {
    borderWidth: 3,
    borderColor: Colors.ink,
    transform: [{ scale: 1.1 }],
  },
  errorText: {
    fontFamily: Fonts.sansBold,
    color: Colors.danger,
    fontSize: 13,
  },
  footer: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 13,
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
    paddingVertical: 12,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    alignItems: 'center',
  },
  cancelText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11,
  },
  saveBtn: {
    flex: 2,
    paddingVertical: 12,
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
    letterSpacing: 0.7,
  },
});
