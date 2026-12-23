import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { Check, CloudRain, Edit3, Navigation, Package, Play, Plus, Search, Share2 } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CourseConditionsModal } from '../../src/components/CourseConditionsModal';
import { CourseEditorModal } from '../../src/components/CourseEditorModal';
import { CoursePackModal } from '../../src/components/CaddyBookSheet';
import {
  buildCourseConditionKey,
  CourseConditionDoc,
  fetchConditionsForCourseKeys,
  formatConditionAge,
} from '../../src/services/courseConditionsService';
import { useOpenFlight } from '../../src/context/OpenFlightContext';
import {
  buildCourseFromOsm,
  DiscoveredOsmCourse,
  fetchNearbyOsmCourses,
  geocodeCityToCoords,
} from '../../src/engine/osmCourses';
import { findMatchingPlayer } from '../../src/engine/statsEngine';
import { Colors, formatDistance, formatRelativeScore } from '../../src/theme/colors';
import { Fonts } from '../../src/theme/typography';
import { Course } from '../../src/types/models';
import { successHaptic } from '../../src/utils/haptics';

export default function CoursesScreen() {
  const router = useRouter();
  const { state, saveCourse, deleteCourse, startRound } = useOpenFlight();
  const [tab, setTab] = useState<'saved' | 'nearby'>('saved');
  const [query, setQuery] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [packModal, setPackModal] = useState<{
    visible: boolean;
    mode: 'export' | 'import';
    course?: Course;
  }>({ visible: false, mode: 'import' });
  const [conditionsMap, setConditionsMap] = useState<Record<string, CourseConditionDoc>>({});
  const [condCourse, setCondCourse] = useState<Course | null>(null);

  useEffect(() => {
    let cancelled = false;
    const keys = state.courses.map((c) => buildCourseConditionKey(c.name, c.location));
    fetchConditionsForCourseKeys(keys).then((res) => {
      if (!cancelled) setConditionsMap(res);
    });
    return () => {
      cancelled = true;
    };
  }, [state.courses]);

  // OpenStreetMap Course Finder state
  const [cityQuery, setCityQuery] = useState('');
  const [searchingOsm, setSearchingOsm] = useState(false);
  const [osmResults, setOsmResults] = useState<DiscoveredOsmCourse[]>([]);
  const [osmStatus, setOsmStatus] = useState('Search any city or use GPS to find free OpenStreetMap courses.');
  const [osmError, setOsmError] = useState('');

  const filteredCourses = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return state.courses;
    return state.courses.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q)
    );
  }, [state.courses, query]);

  const savedNames = useMemo(
    () => new Set(state.courses.map((c) => c.name.trim().toLowerCase())),
    [state.courses]
  );

  const personalBestByCourse = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of state.rounds) {
      if (r.status !== 'completed') continue;
      const p = findMatchingPlayer(r, state.settings.primaryPlayerName);
      if (!p) continue;
      const key = r.courseName.trim().toLowerCase();
      const prev = map.get(key);
      if (prev === undefined || p.relativeScore < prev) {
        map.set(key, p.relativeScore);
      }
    }
    return map;
  }, [state.rounds, state.settings.primaryPlayerName]);

  const handleQuickPlay = (course: Course) => {
    const layout = course.layouts[0];
    if (!layout) return;
    const roundId = startRound({
      courseId: course.id,
      layoutId: layout.id,
      playerNames: [state.settings.primaryPlayerName],
      trackTelemetry: state.settings.defaultTrackTelemetry,
    });
    if (roundId) {
      successHaptic();
      router.push(`/round/${roundId}`);
    }
  };

  const handleSearchGps = async () => {
    setSearchingOsm(true);
    setOsmError('');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setOsmError('Location permission denied. Search by city name instead.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const results = await fetchNearbyOsmCourses(
        pos.coords.latitude,
        pos.coords.longitude,
        30
      );
      setOsmResults(results);
      setOsmStatus(`Found ${results.length} course(s) within 30 miles.`);
    } catch (err) {
      setOsmError(err instanceof Error ? err.message : 'Unable to reach OpenStreetMap right now.');
    } finally {
      setSearchingOsm(false);
    }
  };

  const handleSearchCity = async () => {
    if (!cityQuery.trim()) return;
    setSearchingOsm(true);
    setOsmError('');
    try {
      const geo = await geocodeCityToCoords(cityQuery);
      const results = await fetchNearbyOsmCourses(geo.latitude, geo.longitude, 30);
      setOsmResults(results);
      setOsmStatus(`${results.length} course(s) near ${geo.label}.`);
    } catch (err) {
      setOsmError(err instanceof Error ? err.message : 'Unable to search OpenStreetMap right now.');
    } finally {
      setSearchingOsm(false);
    }
  };

  const handleSearchSfBay = async () => {
    setSearchingOsm(true);
    setOsmError('');
    try {
      const results = await fetchNearbyOsmCourses(37.7712, -122.4902, 35);
      setOsmResults(results);
      setOsmStatus(`Found ${results.length} SF Bay Area course(s) within 35 miles.`);
    } catch (err) {
      setOsmError(err instanceof Error ? err.message : 'Unable to reach OpenStreetMap right now.');
    } finally {
      setSearchingOsm(false);
    }
  };

  const handleSaveOsmCourse = (item: DiscoveredOsmCourse) => {
    const built = buildCourseFromOsm(item);
    saveCourse(built);
    successHaptic();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.masthead}>
        <View>
          <Text style={styles.title}>COURSES</Text>
          <Text style={styles.subtitle}>{state.courses.length} SAVED OFFLINE</Text>
        </View>
        <View style={styles.mastheadActions}>
          <Pressable
            onPress={() => setPackModal({ visible: true, mode: 'import' })}
            style={styles.packBtn}
          >
            <Package size={13} color={Colors.ink} strokeWidth={2.4} />
            <Text style={styles.packBtnText}>PACK</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setEditingCourse(null);
              setModalVisible(true);
            }}
            style={styles.newBtn}
          >
            <Plus size={14} color={Colors.surface} strokeWidth={2.8} />
            <Text style={styles.newBtnText}>NEW</Text>
          </Pressable>
        </View>
      </View>

      {/* Segmented Switch */}
      <View style={styles.segBar}>
        <Pressable
          onPress={() => setTab('saved')}
          style={[styles.segBtn, tab === 'saved' && styles.segBtnActive]}
        >
          <Text style={[styles.segText, tab === 'saved' && styles.segTextActive]}>
            SAVED ({state.courses.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('nearby')}
          style={[styles.segBtn, tab === 'nearby' && styles.segBtnActive]}
        >
          <Text style={[styles.segText, tab === 'nearby' && styles.segTextActive]}>
            FIND NEARBY (OSM)
          </Text>
        </Pressable>
      </View>

      {tab === 'saved' ? (
        <>
          <View style={styles.searchWrap}>
            <Search size={15} color={Colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search saved courses..."
              placeholderTextColor={Colors.textMuted}
              value={query}
              onChangeText={setQuery}
            />
          </View>

          <FlatList
            data={filteredCourses}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item, index }) => {
              const layout = item.layouts[0];
              const holeCount = layout?.holes.length ?? 0;
              const totalPar = layout?.holes.reduce((s, h) => s + h.par, 0) ?? 0;
              const totalDist = layout?.holes.reduce((s, h) => s + h.distanceFt, 0) ?? 0;
              const pb = personalBestByCourse.get(item.name.trim().toLowerCase());
              const condKey = buildCourseConditionKey(item.name, item.location);
              const cond = conditionsMap[condKey] ?? null;
              const stripeColor = index % 2 === 0 ? Colors.pine : Colors.accent;

              return (
                <View style={[styles.courseCard, { borderLeftColor: stripeColor }]}>
                  <View style={styles.cardTop}>
                    <View style={styles.info}>
                      <Text style={styles.name}>{item.name}</Text>
                      <Text style={styles.location}>{item.location.toUpperCase()}</Text>
                    </View>
                    {pb !== undefined && (
                      <View style={styles.pbBadge}>
                        <Text style={styles.pbLabel}>PB</Text>
                        <Text style={styles.pbVal}>{formatRelativeScore(pb)}</Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.metaLine}>
                    {holeCount}H · PAR {totalPar} ·{' '}
                    {formatDistance(totalDist, state.settings.distanceUnit).toUpperCase()} ·{' '}
                    {item.layouts.length} LAYOUT{item.layouts.length === 1 ? '' : 'S'}
                  </Text>

                  {cond && (
                    <View style={styles.condStrip}>
                      <View style={styles.condRow}>
                        <Text style={styles.condText} numberOfLines={1}>
                          {cond.traffic.toUpperCase()} · {cond.ground.toUpperCase()} · PINS{' '}
                          {cond.pins.toUpperCase()}
                          {cond.waitMinutes > 0 ? ` · ${cond.waitMinutes}M WAIT` : ''}
                        </Text>
                        <Text style={styles.condAge}>{formatConditionAge(cond.reportedAt)}</Text>
                      </View>
                      {cond.note ? (
                        <Text style={styles.condNote} numberOfLines={2}>
                          {cond.note}
                        </Text>
                      ) : null}
                    </View>
                  )}

                  <View style={styles.actions}>
                    <Pressable
                      onPress={() => handleQuickPlay(item)}
                      style={styles.playBtnWide}
                    >
                      <Play size={14} color={Colors.surface} fill={Colors.surface} />
                      <Text style={styles.playBtnText}>PLAY</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setCondCourse(item)}
                      style={styles.reportBtnWide}
                    >
                      <CloudRain size={14} color={Colors.sky} />
                      <Text style={styles.reportBtnText}>REPORT</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setEditingCourse(item);
                        setModalVisible(true);
                      }}
                      style={styles.iconActionBtn}
                      accessibilityLabel={`Edit ${item.name}`}
                    >
                      <Edit3 size={16} color={Colors.ink} />
                    </Pressable>
                    <Pressable
                      onPress={() => setPackModal({ visible: true, mode: 'export', course: item })}
                      style={styles.iconActionBtn}
                      accessibilityLabel={`Share ${item.name}`}
                    >
                      <Share2 size={16} color={Colors.pine} />
                    </Pressable>
                  </View>
                </View>
              );
            }}
          />
        </>
      ) : (
        <View style={styles.nearbyWrap}>
          <View style={styles.osmSearchRow}>
            <TextInput
              style={styles.osmInput}
              placeholder="City or ZIP (e.g. San Francisco, CA)"
              placeholderTextColor={Colors.textMuted}
              value={cityQuery}
              onChangeText={setCityQuery}
              onSubmitEditing={handleSearchCity}
              returnKeyType="search"
            />
            <Pressable
              onPress={handleSearchCity}
              disabled={searchingOsm}
              style={styles.osmGoBtn}
            >
              <Text style={styles.osmGoText}>FIND</Text>
            </Pressable>
          </View>

          <View style={styles.quickSearchRow}>
            <Pressable
              onPress={handleSearchGps}
              disabled={searchingOsm}
              style={[styles.gpsBtn, { flex: 1 }]}
            >
              {searchingOsm ? (
                <ActivityIndicator size="small" color={Colors.surface} />
              ) : (
                <Navigation size={14} color={Colors.surface} />
              )}
              <Text style={styles.gpsBtnText}>
                {searchingOsm ? 'SEARCHING...' : 'USE GPS'}
              </Text>
            </Pressable>
            <Pressable
              onPress={handleSearchSfBay}
              disabled={searchingOsm}
              style={[styles.gpsBtn, { flex: 1, backgroundColor: Colors.accent }]}
            >
              <Text style={styles.gpsBtnText}>SF BAY AREA</Text>
            </Pressable>
          </View>

          <Text style={styles.osmStatus}>{osmStatus}</Text>
          {osmError ? <Text style={styles.osmError}>{osmError}</Text> : null}

          <FlatList
            data={osmResults}
            keyExtractor={(item) => item.osmId}
            contentContainerStyle={styles.osmList}
            renderItem={({ item }) => {
              const isSaved = savedNames.has(item.name.trim().toLowerCase());
              return (
                <View style={styles.osmCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.location}>
                      {item.location.toUpperCase()} · {item.distanceMiles} MI · {item.holeCount}H
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleSaveOsmCourse(item)}
                    disabled={isSaved}
                    style={[styles.saveOsmBtn, isSaved && styles.saveOsmBtnDone]}
                  >
                    {isSaved ? (
                      <Check size={13} color={Colors.pine} />
                    ) : (
                      <Plus size={13} color={Colors.surface} />
                    )}
                    <Text style={[styles.saveOsmText, isSaved && { color: Colors.pine }]}>
                      {isSaved ? 'SAVED' : 'SAVE'}
                    </Text>
                  </Pressable>
                </View>
              );
            }}
          />
        </View>
      )}

      <CourseEditorModal
        visible={modalVisible}
        existingCourse={editingCourse}
        onClose={() => setModalVisible(false)}
        onSave={saveCourse}
        onDelete={deleteCourse}
      />
      <CoursePackModal
        visible={packModal.visible}
        mode={packModal.mode}
        course={packModal.course}
        onClose={() => setPackModal((prev) => ({ ...prev, visible: false }))}
        onImportCourse={(course) => {
          saveCourse(course);
          successHaptic();
        }}
      />
      <CourseConditionsModal
        visible={condCourse !== null}
        course={condCourse}
        existing={
          condCourse
            ? conditionsMap[buildCourseConditionKey(condCourse.name, condCourse.location)] ?? null
            : null
        }
        onClose={() => setCondCourse(null)}
        onSaved={(updated) => {
          setConditionsMap((prev) => ({ ...prev, [updated.courseKey]: updated }));
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  masthead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 18,
    paddingTop: 10,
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
  mastheadActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  packBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 0,
  },
  packBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 0,
  },
  newBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  segBar: {
    flexDirection: 'row',
    marginHorizontal: 18,
    marginTop: 12,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: Colors.surface,
  },
  segBtnActive: {
    backgroundColor: Colors.ink,
  },
  segText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  segTextActive: {
    color: Colors.surface,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.border,
    marginHorizontal: 18,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sansMed,
    color: Colors.ink,
    fontSize: 14,
    padding: 0,
  },
  list: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 10,
  },
  courseCard: {
    backgroundColor: Colors.surface,
    borderRadius: 0,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderLeftWidth: 5,
    borderBottomWidth: 4,
    borderRightWidth: 2.5,
    padding: 13,
    gap: 9,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  info: {
    flex: 1,
  },
  name: {
    fontFamily: Fonts.displayBold,
    color: Colors.ink,
    fontSize: 21,
    lineHeight: 23,
  },
  location: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
    marginTop: 2,
    letterSpacing: 0.4,
  },
  pbBadge: {
    backgroundColor: Colors.pineDim,
    borderWidth: 1.25,
    borderColor: Colors.pine,
    borderRadius: 0,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignItems: 'center',
  },
  pbLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 8,
    letterSpacing: 0.6,
  },
  pbVal: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  metaLine: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 10,
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    paddingVertical: 8,
    borderRadius: 0,
  },
  editBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.pineDim,
    borderWidth: 1.25,
    borderColor: Colors.pine,
    paddingVertical: 8,
    borderRadius: 0,
  },
  shareBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  playBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.ink,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    paddingVertical: 8,
    borderRadius: 0,
  },
  playBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  nearbyWrap: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 12,
    gap: 9,
  },
  osmSearchRow: {
    flexDirection: 'row',
    gap: 7,
  },
  osmInput: {
    flex: 1,
    fontFamily: Fonts.sansMed,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  osmGoBtn: {
    backgroundColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  osmGoText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
  },
  quickSearchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.pine,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    paddingVertical: 11,
    borderRadius: 0,
  },
  gpsBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  osmStatus: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
  },
  osmError: {
    fontFamily: Fonts.sansBold,
    color: Colors.danger,
    fontSize: 12,
  },
  osmList: {
    gap: 8,
    paddingBottom: 32,
  },
  osmCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    padding: 12,
  },
  saveOsmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.accent,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 0,
  },
  saveOsmBtnDone: {
    backgroundColor: Colors.pineDim,
    borderColor: Colors.pine,
  },
  saveOsmText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 10,
  },
  condStrip: {
    backgroundColor: Colors.skyDim,
    borderWidth: 1,
    borderColor: Colors.sky,
    borderRadius: 0,
    paddingHorizontal: 9,
    paddingVertical: 6,
    gap: 2,
  },
  condRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  condText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.ink,
    flex: 1,
    letterSpacing: 0.3,
  },
  condAge: {
    fontFamily: Fonts.mono,
    fontSize: 9,
    color: Colors.sky,
  },
  condNote: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Colors.textPrimary,
  },
  reportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.sky,
    backgroundColor: Colors.skyDim,
  },
  reportBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.sky,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  playBtnWide: {
    flex: 1.4,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.accent,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderBottomWidth: 4,
    borderRightWidth: 2.5,
    borderRadius: 0,
  },
  reportBtnWide: {
    flex: 1.1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.sky,
    backgroundColor: Colors.skyDim,
  },
  iconActionBtn: {
    width: 44,
    height: 44,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    backgroundColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
