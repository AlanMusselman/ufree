import { Edit3, Plus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BagFlightChart } from '../../src/components/BagFlightChart';
import { DiscEditorModal } from '../../src/components/DiscEditorModal';
import { useOpenFlight } from '../../src/context/OpenFlightContext';
import {
  analyzeBagGaps,
  getDiscMeasuredStats,
  getEffectiveFlightNumbers,
} from '../../src/engine/bagEngine';
import { Colors, formatDistance } from '../../src/theme/colors';
import { Fonts } from '../../src/theme/typography';
import { BagDisc, DiscCategory } from '../../src/types/models';
import { selectHaptic } from '../../src/utils/haptics';

const CAT_FILTERS: Array<{ key: 'all' | DiscCategory; label: string }> = [
  { key: 'all', label: 'ALL' },
  { key: 'putter', label: 'PUTT' },
  { key: 'approach', label: 'APPR' },
  { key: 'midrange', label: 'MID' },
  { key: 'fairway', label: 'FWY' },
  { key: 'distance', label: 'DIST' },
];

export default function BagScreen() {
  const {
    state,
    addBagDisc,
    updateBagDisc,
    deleteBagDisc,
    toggleDiscInBag,
    updateSettings,
  } = useOpenFlight();

  const [categoryFilter, setCategoryFilter] = useState<'all' | DiscCategory>('all');
  const [selectedDiscId, setSelectedDiscId] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingDisc, setEditingDisc] = useState<BagDisc | null>(null);

  const gapReport = useMemo(() => analyzeBagGaps(state.bag), [state.bag]);
  const measuredMap = useMemo(() => getDiscMeasuredStats(state.throwLogs), [state.throwLogs]);

  const filteredDiscs = useMemo(() => {
    const list =
      categoryFilter === 'all'
        ? state.bag
        : state.bag.filter((d) => d.category === categoryFilter);
    return [...list].sort((a, b) => Number(b.inBag) - Number(a.inBag) || a.speed - b.speed);
  }, [state.bag, categoryFilter]);

  const handleSaveDisc = (disc: BagDisc) => {
    if (editingDisc) updateBagDisc(disc);
    else addBagDisc(disc);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.masthead}>
          <View>
            <Text style={styles.title}>BAG</Text>
            <Text style={styles.subtitle}>
              {gapReport.activeCount} IN BAG · {state.bag.length} OWNED
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setEditingDisc(null);
              setModalVisible(true);
            }}
            style={styles.addBtn}
          >
            <Plus size={14} color={Colors.surface} strokeWidth={2.8} />
            <Text style={styles.addBtnText}>DISC</Text>
          </Pressable>
        </View>

        {/* Flight Chart / Stability Matrix */}
        <BagFlightChart
          discs={state.bag}
          hand={state.settings.throwHand}
          selectedDiscId={selectedDiscId}
          onChangeHand={(hand) => updateSettings({ throwHand: hand })}
          onSelectDisc={setSelectedDiscId}
        />

        {/* Gap & Overlap Report */}
        <View style={styles.gapBox}>
          <View style={styles.gapHeader}>
            <Text style={styles.gapTitle}>BAG COVERAGE AUDIT</Text>
            <Text style={styles.gapPct}>{gapReport.coverageScorePct}%</Text>
          </View>
          {gapReport.missingSlots.length === 0 ? (
            <Text style={styles.gapGood}>
              All 7 core flight slots covered (putter through distance driver).
            </Text>
          ) : (
            <Text style={styles.gapWarn}>
              Gaps: {gapReport.missingSlots.join(' · ')}
            </Text>
          )}
          {gapReport.overlaps.length > 0 && (
            <Text style={styles.gapOverlap}>
              Overlap: {gapReport.overlaps.map((o) => `${o.label} (${o.discs.join(', ')})`).join(' | ')}
            </Text>
          )}
        </View>

        {/* Category Filter Strip */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
          {CAT_FILTERS.map((cat) => {
            const active = categoryFilter === cat.key;
            return (
              <Pressable
                key={cat.key}
                onPress={() => {
                  selectHaptic();
                  setCategoryFilter(cat.key);
                }}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text style={[styles.catText, active && styles.catTextActive]}>
                  {cat.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Disc Inventory Ledger */}
        <View style={styles.ledger}>
          {filteredDiscs.map((disc, idx) => {
            const eff = getEffectiveFlightNumbers(disc);
            const isSelected = selectedDiscId === disc.id;
            const measured = measuredMap.get(disc.id);
            const isLast = idx === filteredDiscs.length - 1;
            return (
              <Pressable
                key={disc.id}
                onPress={() => {
                  selectHaptic();
                  setSelectedDiscId(isSelected ? null : disc.id);
                }}
                style={[
                  styles.discRow,
                  isLast && { borderBottomWidth: 0 },
                  isSelected && styles.discRowSelected,
                  !disc.inBag && { opacity: 0.62 },
                ]}
              >
                <View style={[styles.colorBar, { backgroundColor: disc.color }]} />
                <View style={styles.discMain}>
                  <View style={styles.nameLine}>
                    <Text style={styles.discName}>{disc.name}</Text>
                    <Text style={styles.discBrand}>{disc.brand.toUpperCase()}</Text>
                  </View>
                  <Text style={styles.discMeta}>
                    {disc.plastic} · {disc.weightGrams}G · {disc.wear.replace('_', '-').toUpperCase()}
                    {measured ? ` · PB ${formatDistance(measured.maxFt, state.settings.distanceUnit).toUpperCase()}` : ''}
                  </Text>
                </View>

                <View style={styles.numsCol}>
                  <Text style={styles.flightNums}>
                    {eff.speed}/{eff.glide}/{eff.turn}/{eff.fade}
                  </Text>
                  <Text style={styles.estDist}>
                    ~{formatDistance(eff.estimatedDistanceFt, state.settings.distanceUnit).toUpperCase()}
                  </Text>
                </View>

                <View style={styles.discActions}>
                  <Pressable
                    onPress={() => toggleDiscInBag(disc.id)}
                    style={[styles.bagToggle, disc.inBag && styles.bagToggleOn]}
                  >
                    <Text style={[styles.bagToggleText, disc.inBag && styles.bagToggleTextOn]}>
                      {disc.inBag ? 'BAG' : 'OFF'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setEditingDisc(disc);
                      setModalVisible(true);
                    }}
                    style={styles.editIcon}
                  >
                    <Edit3 size={14} color={Colors.ink} />
                  </Pressable>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <DiscEditorModal
        visible={modalVisible}
        existingDisc={editingDisc}
        onClose={() => setModalVisible(false)}
        onSave={handleSaveDisc}
        onDelete={deleteBagDisc}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  container: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 14,
  },
  masthead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.ink,
  },
  title: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 30,
    letterSpacing: 0.6,
  },
  subtitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 0,
  },
  addBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  gapBox: {
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderLeftWidth: 5,
    borderBottomWidth: 4,
    borderRightWidth: 2.5,
    borderRadius: 0,
    padding: 12,
    gap: 4,
  },
  gapHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gapTitle: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.7,
  },
  gapPct: {
    fontFamily: Fonts.displayBlack,
    color: Colors.pine,
    fontSize: 22,
    lineHeight: 24,
  },
  gapGood: {
    fontFamily: Fonts.sansMed,
    color: Colors.pine,
    fontSize: 12,
  },
  gapWarn: {
    fontFamily: Fonts.sansMed,
    color: Colors.accent,
    fontSize: 12,
  },
  gapOverlap: {
    fontFamily: Fonts.mono,
    color: Colors.gold,
    fontSize: 10,
    marginTop: 2,
  },
  catRow: {
    gap: 6,
  },
  catChip: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  catChipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  catText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  catTextActive: {
    color: Colors.surface,
  },
  ledger: {
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRightWidth: 2.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  discRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingRight: 10,
    minHeight: 58,
    gap: 8,
  },
  discRowSelected: {
    backgroundColor: Colors.surfaceElevated,
  },
  colorBar: {
    width: 5,
    alignSelf: 'stretch',
  },
  discMain: {
    flex: 1,
    paddingVertical: 9,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  discName: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 14,
  },
  discBrand: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 9,
  },
  discMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 9,
    marginTop: 2,
  },
  numsCol: {
    alignItems: 'flex-end',
  },
  flightNums: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  estDist: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 9,
  },
  discActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  bagToggle: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
  },
  bagToggleOn: {
    backgroundColor: Colors.pineDim,
    borderColor: Colors.pine,
  },
  bagToggleText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textMuted,
  },
  bagToggleTextOn: {
    color: Colors.pine,
  },
  editIcon: {
    padding: 4,
  },
});
