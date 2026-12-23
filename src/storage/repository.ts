import AsyncStorage from '@react-native-async-storage/async-storage';
import { createInitialState } from '../data/seedData';
import { OpenFlightState } from '../types/models';

const STORAGE_KEY = 'openflight:v1:state';

export async function loadOpenFlightState(): Promise<OpenFlightState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialState();
      await saveOpenFlightState(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<OpenFlightState>;
    if (!parsed || !Array.isArray(parsed.courses) || !Array.isArray(parsed.rounds)) {
      return createInitialState();
    }
    const initial = createInitialState();
    const seedCourseMap = new Map(initial.courses.map((c) => [c.id, c]));
    const bayAreaSeedIds = [
      'course-golden-gate-park',
      'course-gleneagles-sf',
      'course-aquatic-park-berkeley',
      'course-oyster-bay-sl',
      'course-stafford-lake-marin',
    ];

    // Backfill starter GPS pins/centers and missing GGP long-pin layout onto saved starter courses
    let hydratedCourses = (parsed.courses.length > 0 ? parsed.courses : initial.courses).map(
      (course) => {
        const seedCourse = seedCourseMap.get(course.id);
        if (!seedCourse) return course;
        const hydratedLayouts = course.layouts.map((layout) => {
          const seedLayout = seedCourse.layouts.find((sl) => sl.id === layout.id);
          if (!seedLayout) return layout;
          return {
            ...layout,
            holes: layout.holes.map((hole) => {
              const seedHole = seedLayout.holes.find((sh) => sh.number === hole.number);
              if (!seedHole) return hole;
              const cleanTee =
                hole.teeCoord && Number.isFinite(hole.teeCoord.lat) && Number.isFinite(hole.teeCoord.lon)
                  ? hole.teeCoord
                  : seedHole.teeCoord;
              const cleanBasket =
                hole.basketCoord && Number.isFinite(hole.basketCoord.lat) && Number.isFinite(hole.basketCoord.lon)
                  ? hole.basketCoord
                  : seedHole.basketCoord;
              return {
                ...hole,
                teeCoord: cleanTee,
                basketCoord: cleanBasket,
              };
            }),
          };
        });
        // Non-destructively add newly introduced seed layouts (e.g. GGP B/C Long Pins)
        const existingLayoutIds = new Set(hydratedLayouts.map((l) => l.id));
        const extraLayouts = seedCourse.layouts.filter((sl) => !existingLayoutIds.has(sl.id));
        return {
          ...course,
          centerCoord: course.centerCoord ?? seedCourse.centerCoord,
          layouts: [...hydratedLayouts, ...extraLayouts],
        };
      }
    );

    // Non-destructively prepend missing SF Bay Area starter courses on upgrade to v4
    const existingIds = new Set(hydratedCourses.map((c) => c.id));
    const missingBayCourses = bayAreaSeedIds
      .filter((id) => !existingIds.has(id))
      .map((id) => seedCourseMap.get(id)!)
      .filter(Boolean);
    if (missingBayCourses.length > 0) {
      hydratedCourses = [...missingBayCourses, ...hydratedCourses];
    }

    // For fresh zero-round users migrating from v3, surface Golden Gate Park DGC first
    if ((parsed.version ?? 0) < 4 && parsed.rounds.length === 0) {
      const ggpIdx = hydratedCourses.findIndex((c) => c.id === 'course-golden-gate-park');
      if (ggpIdx > 0) {
        const [ggp] = hydratedCourses.splice(ggpIdx, 1);
        hydratedCourses = [ggp, ...hydratedCourses];
      }
    }

    return {
      version: 4,
      settings: {
        ...initial.settings,
        ...(parsed.settings ?? {}),
      },
      courses: hydratedCourses,
      rounds: parsed.rounds.map((r) => ({
        ...r,
        source: r.source === 'openflight' ? 'openflight' : 'ufree-csv',
      })),
      bag: Array.isArray(parsed.bag) && parsed.bag.length > 0 ? parsed.bag : initial.bag,
      throwLogs: Array.isArray(parsed.throwLogs) ? parsed.throwLogs : [],
      practiceSessions: Array.isArray(parsed.practiceSessions) ? parsed.practiceSessions : [],
      leagues: Array.isArray(parsed.leagues) && parsed.leagues.length > 0 ? parsed.leagues : initial.leagues,
    };
  } catch {
    return createInitialState();
  }
}

export async function saveOpenFlightState(state: OpenFlightState): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Non-fatal in case storage quota is temporarily hit
  }
}

export async function clearOpenFlightState(): Promise<OpenFlightState> {
  const initial = createInitialState();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}
