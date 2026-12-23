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

    // Backfill starter GPS pins/centers onto previously saved starter courses (never overwriting user pins)
    const hydratedCourses = (parsed.courses.length > 0 ? parsed.courses : initial.courses).map(
      (course) => {
        const seedCourse = seedCourseMap.get(course.id);
        if (!seedCourse) return course;
        return {
          ...course,
          centerCoord: course.centerCoord ?? seedCourse.centerCoord,
          layouts: course.layouts.map((layout) => {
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
          }),
        };
      }
    );

    return {
      version: 3,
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
