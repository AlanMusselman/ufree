import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createInitialState } from '../data/seedData';
import { haversineDistanceFt } from '../engine/geoEngine';
import { recalcPlayerScore } from '../engine/statsEngine';
import { commitUFreeImport, parseUFreeCsv } from '../engine/ufreeCsv';
import { mergeBackupIntoLocalState } from '../engine/profileValidation';
import {
  clearOpenFlightState,
  loadOpenFlightState,
  saveOpenFlightState,
} from '../storage/repository';
import {
  AppSettings,
  BagDisc,
  Course,
  GameMode,
  GeoPoint,
  HoleTelemetry,
  League,
  OpenFlightState,
  PlayerRoundScore,
  PuttingSession,
  Round,
  ThrowMeasurement,
  UFreeImportPreview,
  WeatherTag,
} from '../types/models';

export interface StartRoundInput {
  courseId: string;
  layoutId: string;
  playerNames: string[];
  trackTelemetry: boolean;
  gameMode?: GameMode;
  skinValue?: number;
  leagueId?: string;
}

export const PENDING_CSV_IMPORT_KEY = 'ufree:v1:pending_csv_import';

interface OpenFlightContextValue {
  state: OpenFlightState;
  isLoaded: boolean;
  activeRound: Round | null;
  importNotice: string | null;
  dismissImportNotice: () => void;
  startRound: (input: StartRoundInput) => string | null;
  updateHoleScore: (roundId: string, playerName: string, holeNumber: number, strokes: number) => void;
  updateHolePar: (roundId: string, holeNumber: number, par: number) => void;
  updateHoleCoords: (
    roundId: string,
    holeNumber: number,
    patch: { teeCoord?: GeoPoint; basketCoord?: GeoPoint }
  ) => void;
  updateHoleTelemetry: (
    roundId: string,
    playerName: string,
    holeNumber: number,
    patch: Partial<HoleTelemetry>
  ) => void;
  fillUnplayedHolesWithPar: (roundId: string) => void;
  toggleRoundTelemetry: (roundId: string) => void;
  reopenRound: (roundId: string) => void;
  finishRound: (roundId: string, meta?: { weather?: WeatherTag; notes?: string; fillRemainingPar?: boolean }) => void;
  deleteRound: (roundId: string) => void;
  saveCourse: (course: Course) => void;
  deleteCourse: (courseId: string) => void;
  saveLeague: (league: League) => void;
  deleteLeague: (leagueId: string) => void;
  assignRoundToLeague: (roundId: string, leagueId: string | undefined) => void;
  importSingleRound: (round: Round, leagueId?: string) => void;
  addBagDisc: (disc: BagDisc) => void;
  updateBagDisc: (disc: BagDisc) => void;
  deleteBagDisc: (discId: string) => void;
  toggleDiscInBag: (discId: string) => void;
  addThrowMeasurement: (entry: ThrowMeasurement) => void;
  deleteThrowMeasurement: (id: string) => void;
  addPuttingSession: (entry: PuttingSession) => void;
  deletePuttingSession: (id: string) => void;
  importUFreeRounds: (
    preview: UFreeImportPreview,
    selectedPrimaryPlayer?: string
  ) => { addedRounds: number; addedCourses: number };
  importJsonBackup: (rawJson: string) => { ok: boolean; message: string };
  mergeCloudState: (incoming: OpenFlightState) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetAllData: () => Promise<void>;
}

const OpenFlightContext = createContext<OpenFlightContextValue | null>(null);

export const OpenFlightProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<OpenFlightState>(createInitialState);
  const [isLoaded, setIsLoaded] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissImportNotice = useCallback(() => {
    setImportNotice(null);
  }, []);

  useEffect(() => {
    let mounted = true;
    loadOpenFlightState().then(async (loaded) => {
      if (!mounted) return;
      let nextState = loaded;
      try {
        const pendingRaw = await AsyncStorage.getItem(PENDING_CSV_IMPORT_KEY);
        if (pendingRaw) {
          await AsyncStorage.removeItem(PENDING_CSV_IMPORT_KEY);
          const pending = JSON.parse(pendingRaw) as {
            csv?: string;
            playerName?: string;
          };
          if (pending && typeof pending.csv === 'string' && pending.csv.trim()) {
            const preview = parseUFreeCsv(pending.csv, loaded.rounds);
            if (preview.rounds.length > 0) {
              const result = commitUFreeImport(preview, loaded.courses, loaded.rounds);
              const nextPrimary =
                pending.playerName?.trim() || loaded.settings.primaryPlayerName;
              const nextPrimaryLower = nextPrimary.toLowerCase();
              const mergedSaved = Array.from(
                new Set([
                  ...loaded.settings.savedPlayers,
                  ...preview.discoveredPlayers.filter(
                    (n) => n.toLowerCase() !== nextPrimaryLower
                  ),
                ])
              ).slice(0, 32);
              nextState = {
                ...loaded,
                settings: {
                  ...loaded.settings,
                  primaryPlayerName: nextPrimary,
                  savedPlayers: mergedSaved,
                },
                courses: result.courses,
                rounds: result.rounds,
              };
              await saveOpenFlightState(nextState);
              if (mounted) {
                setImportNotice(
                  `Imported ${result.addedRounds} round(s) and ${result.addedCourses} course(s) from your CSV.`
                );
              }
            } else if (preview.skippedDuplicates > 0 && mounted) {
              setImportNotice(
                `All ${preview.skippedDuplicates} round(s) from your CSV are already in uFree.`
              );
            }
          }
        }
      } catch {
        // Ignore malformed pending handoff payload
      }
      if (!mounted) return;
      setState(nextState);
      setIsLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveOpenFlightState(state);
    }, 180);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [state, isLoaded]);

  const activeRound = useMemo(
    () => state.rounds.find((r) => r.status === 'in_progress') ?? null,
    [state.rounds]
  );

  const startRound = useCallback(
    (input: StartRoundInput): string | null => {
      const course = state.courses.find((c) => c.id === input.courseId);
      const layout = course?.layouts.find((l) => l.id === input.layoutId) ?? course?.layouts[0];
      if (!course || !layout) return null;

      const uniqueNames = Array.from(
        new Set(input.playerNames.map((n) => n.trim()).filter(Boolean))
      );
      if (uniqueNames.length === 0) return null;

      const roundId = `rnd-${Date.now()}`;
      const league = input.leagueId
        ? state.leagues.find((l) => l.id === input.leagueId)
        : undefined;
      // Start holes unplayed (strokes: 0) so THRU X and live +/- are honest
      const players: PlayerRoundScore[] = uniqueNames.map((playerName) => ({
        playerName,
        holes: layout.holes.map((h) => ({
          holeNumber: h.number,
          par: h.par,
          distanceFt: h.distanceFt,
          teeCoord: h.teeCoord,
          basketCoord: h.basketCoord,
          strokes: 0,
        })),
        totalStrokes: 0,
        totalPar: 0,
        relativeScore: 0,
      }));

      const newRound: Round = {
        id: roundId,
        courseId: course.id,
        courseName: course.name,
        layoutId: layout.id,
        layoutName: layout.name,
        startedAt: new Date().toISOString(),
        status: 'in_progress',
        gameMode: input.gameMode ?? 'stroke',
        skinValue: input.skinValue ?? state.settings.defaultSkinValue,
        leagueId: league?.id,
        leagueName: league?.name,
        trackTelemetry: input.trackTelemetry,
        source: 'openflight',
        players,
      };

      setState((prev) => {
        const primaryLower = prev.settings.primaryPlayerName.trim().toLowerCase();
        const mergedSaved = Array.from(
          new Set([
            ...prev.settings.savedPlayers,
            ...uniqueNames.filter((n) => n.toLowerCase() !== primaryLower),
          ])
        ).slice(0, 24);

        return {
          ...prev,
          settings: {
            ...prev.settings,
            savedPlayers: mergedSaved,
          },
          rounds: [newRound, ...prev.rounds],
        };
      });

      return roundId;
    },
    [state.courses, state.leagues, state.settings.defaultSkinValue]
  );

  const updateHoleCoords = useCallback(
    (
      roundId: string,
      holeNumber: number,
      patch: { teeCoord?: GeoPoint; basketCoord?: GeoPoint }
    ) => {
      setState((prev) => {
        const targetRound = prev.rounds.find((r) => r.id === roundId);
        if (!targetRound) return prev;

        const baseHole = targetRound.players[0]?.holes.find(
          (h) => h.holeNumber === holeNumber
        );
        const nextTee = patch.teeCoord !== undefined ? patch.teeCoord : baseHole?.teeCoord;
        const nextBasket =
          patch.basketCoord !== undefined ? patch.basketCoord : baseHole?.basketCoord;
        const nextDistFt =
          nextTee && nextBasket
            ? Math.round(
                haversineDistanceFt(nextTee.lat, nextTee.lon, nextBasket.lat, nextBasket.lon)
              )
            : baseHole?.distanceFt;

        const rounds = prev.rounds.map((r) => {
          if (r.id !== roundId) return r;
          return {
            ...r,
            players: r.players.map((p) => ({
              ...p,
              holes: p.holes.map((h) =>
                h.holeNumber === holeNumber
                  ? {
                      ...h,
                      teeCoord: nextTee,
                      basketCoord: nextBasket,
                      distanceFt: nextDistFt ?? h.distanceFt,
                    }
                  : h
              ),
            })),
          };
        });

        // Persist mapped pins back to the course layout permanently
        const courses = prev.courses.map((c) => {
          if (c.id !== targetRound.courseId) return c;
          return {
            ...c,
            centerCoord: c.centerCoord ?? nextTee ?? nextBasket,
            layouts: c.layouts.map((l) => {
              if (l.id !== targetRound.layoutId) return l;
              return {
                ...l,
                holes: l.holes.map((h) =>
                  h.number === holeNumber
                    ? {
                        ...h,
                        teeCoord: nextTee,
                        basketCoord: nextBasket,
                        distanceFt: nextDistFt ?? h.distanceFt,
                      }
                    : h
                ),
              };
            }),
          };
        });

        return { ...prev, rounds, courses };
      });
    },
    []
  );

  const updateHoleScore = useCallback(
    (roundId: string, playerName: string, holeNumber: number, strokes: number) => {
      const clamped = Math.max(0, Math.min(20, Math.round(strokes)));
      setState((prev) => ({
        ...prev,
        rounds: prev.rounds.map((r) => {
          if (r.id !== roundId) return r;
          return {
            ...r,
            players: r.players.map((p) => {
              if (p.playerName !== playerName) return p;
              const holes = p.holes.map((h) =>
                h.holeNumber === holeNumber ? { ...h, strokes: clamped } : h
              );
              return recalcPlayerScore({ ...p, holes });
            }),
          };
        }),
      }));
    },
    []
  );

  const updateHolePar = useCallback((roundId: string, holeNumber: number, par: number) => {
    const safePar = Math.max(2, Math.min(6, Math.round(par)));
    setState((prev) => ({
      ...prev,
      rounds: prev.rounds.map((r) => {
        if (r.id !== roundId) return r;
        return {
          ...r,
          players: r.players.map((p) => {
            const holes = p.holes.map((h) =>
              h.holeNumber === holeNumber ? { ...h, par: safePar } : h
            );
            return recalcPlayerScore({ ...p, holes });
          }),
        };
      }),
    }));
  }, []);

  const updateHoleTelemetry = useCallback(
    (
      roundId: string,
      playerName: string,
      holeNumber: number,
      patch: Partial<HoleTelemetry>
    ) => {
      setState((prev) => ({
        ...prev,
        rounds: prev.rounds.map((r) => {
          if (r.id !== roundId) return r;
          return {
            ...r,
            players: r.players.map((p) => {
              if (p.playerName !== playerName) return p;
              const holes = p.holes.map((h) => {
                if (h.holeNumber !== holeNumber) return h;
                const current: HoleTelemetry = h.telemetry ?? { obStrokes: 0 };
                return {
                  ...h,
                  telemetry: {
                    ...current,
                    ...patch,
                    obStrokes: Math.max(0, patch.obStrokes ?? current.obStrokes ?? 0),
                  },
                };
              });
              return { ...p, holes };
            }),
          };
        }),
      }));
    },
    []
  );

  const fillUnplayedHolesWithPar = useCallback((roundId: string) => {
    setState((prev) => ({
      ...prev,
      rounds: prev.rounds.map((r) => {
        if (r.id !== roundId) return r;
        return {
          ...r,
          players: r.players.map((p) => {
            const holes = p.holes.map((h) => (h.strokes <= 0 ? { ...h, strokes: h.par } : h));
            return recalcPlayerScore({ ...p, holes });
          }),
        };
      }),
    }));
  }, []);

  const toggleRoundTelemetry = useCallback((roundId: string) => {
    setState((prev) => ({
      ...prev,
      rounds: prev.rounds.map((r) =>
        r.id === roundId ? { ...r, trackTelemetry: !r.trackTelemetry } : r
      ),
    }));
  }, []);

  const reopenRound = useCallback((roundId: string) => {
    setState((prev) => ({
      ...prev,
      rounds: prev.rounds.map((r) =>
        r.id === roundId ? { ...r, status: 'in_progress' } : r
      ),
    }));
  }, []);

  const finishRound = useCallback(
    (
      roundId: string,
      meta?: { weather?: WeatherTag; notes?: string; fillRemainingPar?: boolean }
    ) => {
      setState((prev) => ({
        ...prev,
        rounds: prev.rounds.map((r) => {
          if (r.id !== roundId) return r;
          return {
            ...r,
            status: 'completed',
            completedAt: r.completedAt ?? new Date().toISOString(),
            weather: meta?.weather ?? r.weather,
            notes: meta?.notes !== undefined ? meta.notes.trim() || undefined : r.notes,
            players: r.players.map((p) => {
              const holes = meta?.fillRemainingPar
                ? p.holes.map((h) => (h.strokes <= 0 ? { ...h, strokes: h.par } : h))
                : p.holes;
              return recalcPlayerScore({ ...p, holes });
            }),
          };
        }),
      }));
    },
    []
  );

  const deleteRound = useCallback((roundId: string) => {
    setState((prev) => ({
      ...prev,
      rounds: prev.rounds.filter((r) => r.id !== roundId),
    }));
  }, []);

  const saveCourse = useCallback((course: Course) => {
    setState((prev) => {
      const exists = prev.courses.some((c) => c.id === course.id);
      const courses = exists
        ? prev.courses.map((c) => (c.id === course.id ? course : c))
        : [course, ...prev.courses];
      return { ...prev, courses };
    });
  }, []);

  const deleteCourse = useCallback((courseId: string) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== courseId),
    }));
  }, []);

  const saveLeague = useCallback((league: League) => {
    setState((prev) => {
      const exists = prev.leagues.some((l) => l.id === league.id);
      const leagues = exists
        ? prev.leagues.map((l) => (l.id === league.id ? league : l))
        : [league, ...prev.leagues];
      return { ...prev, leagues };
    });
  }, []);

  const deleteLeague = useCallback((leagueId: string) => {
    setState((prev) => ({
      ...prev,
      leagues: prev.leagues.filter((l) => l.id !== leagueId),
      rounds: prev.rounds.map((r) =>
        r.leagueId === leagueId ? { ...r, leagueId: undefined, leagueName: undefined } : r
      ),
    }));
  }, []);

  const assignRoundToLeague = useCallback((roundId: string, leagueId: string | undefined) => {
    setState((prev) => {
      const league = leagueId ? prev.leagues.find((l) => l.id === leagueId) : undefined;
      return {
        ...prev,
        rounds: prev.rounds.map((r) =>
          r.id === roundId
            ? { ...r, leagueId: league?.id, leagueName: league?.name }
            : r
        ),
      };
    });
  }, []);

  const importSingleRound = useCallback((round: Round, leagueId?: string) => {
    setState((prev) => {
      const league = leagueId ? prev.leagues.find((l) => l.id === leagueId) : undefined;
      const attached: Round = {
        ...round,
        leagueId: league?.id ?? round.leagueId,
        leagueName: league?.name ?? round.leagueName,
      };
      const rounds = [
        attached,
        ...prev.rounds.filter((r) => r.id !== attached.id),
      ].sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );
      let courses = prev.courses;
      const hasCourse = courses.some(
        (c) => c.name.trim().toLowerCase() === attached.courseName.trim().toLowerCase()
      );
      if (!hasCourse && attached.players[0]?.holes.length) {
        courses = [
          ...courses,
          {
            id: attached.courseId,
            name: attached.courseName,
            location: 'Imported via QR',
            createdAt: new Date().toISOString(),
            layouts: [
              {
                id: attached.layoutId,
                name: attached.layoutName,
                holes: attached.players[0].holes.map((h) => ({
                  number: h.holeNumber,
                  par: h.par,
                  distanceFt: h.distanceFt ?? 300,
                })),
              },
            ],
          },
        ];
      }
      return { ...prev, courses, rounds };
    });
  }, []);

  const addBagDisc = useCallback((disc: BagDisc) => {
    setState((prev) => ({ ...prev, bag: [disc, ...prev.bag] }));
  }, []);

  const updateBagDisc = useCallback((disc: BagDisc) => {
    setState((prev) => ({
      ...prev,
      bag: prev.bag.map((d) => (d.id === disc.id ? disc : d)),
    }));
  }, []);

  const deleteBagDisc = useCallback((discId: string) => {
    setState((prev) => ({
      ...prev,
      bag: prev.bag.filter((d) => d.id !== discId),
    }));
  }, []);

  const toggleDiscInBag = useCallback((discId: string) => {
    setState((prev) => ({
      ...prev,
      bag: prev.bag.map((d) => (d.id === discId ? { ...d, inBag: !d.inBag } : d)),
    }));
  }, []);

  const addThrowMeasurement = useCallback((entry: ThrowMeasurement) => {
    setState((prev) => ({ ...prev, throwLogs: [entry, ...prev.throwLogs] }));
  }, []);

  const deleteThrowMeasurement = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      throwLogs: prev.throwLogs.filter((t) => t.id !== id),
    }));
  }, []);

  const addPuttingSession = useCallback((entry: PuttingSession) => {
    setState((prev) => ({
      ...prev,
      practiceSessions: [entry, ...prev.practiceSessions],
    }));
  }, []);

  const deletePuttingSession = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      practiceSessions: prev.practiceSessions.filter((s) => s.id !== id),
    }));
  }, []);

  const importUFreeRounds = useCallback(
    (preview: UFreeImportPreview, selectedPrimaryPlayer?: string) => {
      let summary = { addedRounds: 0, addedCourses: 0 };
      setState((prev) => {
        const result = commitUFreeImport(preview, prev.courses, prev.rounds);
        summary = { addedRounds: result.addedRounds, addedCourses: result.addedCourses };
        const nextPrimary = selectedPrimaryPlayer?.trim() || prev.settings.primaryPlayerName;
        const nextPrimaryLower = nextPrimary.toLowerCase();
        const mergedSaved = Array.from(
          new Set([
            ...prev.settings.savedPlayers,
            ...preview.discoveredPlayers.filter((n) => n.toLowerCase() !== nextPrimaryLower),
          ])
        ).slice(0, 32);

        return {
          ...prev,
          settings: {
            ...prev.settings,
            primaryPlayerName: nextPrimary,
            savedPlayers: mergedSaved,
          },
          courses: result.courses,
          rounds: result.rounds,
        };
      });
      return summary;
    },
    []
  );

  const importJsonBackup = useCallback((rawJson: string): { ok: boolean; message: string } => {
    try {
      const parsed = JSON.parse(rawJson) as Partial<OpenFlightState>;
      if (!parsed || !Array.isArray(parsed.courses) || !Array.isArray(parsed.rounds)) {
        return { ok: false, message: 'Invalid backup file: missing courses or rounds arrays.' };
      }
      setState((prev) => {
        const existingIds = new Set(prev.rounds.map((r) => r.id));
        const mergedRounds = [
          ...parsed.rounds!.filter((r) => !existingIds.has(r.id)),
          ...prev.rounds,
        ].sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

        const courseMap = new Map(prev.courses.map((c) => [c.id, c]));
        parsed.courses!.forEach((c) => {
          if (!courseMap.has(c.id)) courseMap.set(c.id, c);
        });

        const bagMap = new Map(prev.bag.map((d) => [d.id, d]));
        (parsed.bag ?? []).forEach((d) => {
          if (!bagMap.has(d.id)) bagMap.set(d.id, d);
        });

        const throwMap = new Map(prev.throwLogs.map((t) => [t.id, t]));
        (parsed.throwLogs ?? []).forEach((t) => {
          if (!throwMap.has(t.id)) throwMap.set(t.id, t);
        });

        const puttMap = new Map(prev.practiceSessions.map((p) => [p.id, p]));
        (parsed.practiceSessions ?? []).forEach((p) => {
          if (!puttMap.has(p.id)) puttMap.set(p.id, p);
        });

        const leagueMap = new Map(prev.leagues.map((l) => [l.id, l]));
        (parsed.leagues ?? []).forEach((l) => {
          if (!leagueMap.has(l.id)) leagueMap.set(l.id, l);
        });

        return {
          version: 3,
          settings: { ...prev.settings, ...(parsed.settings ?? {}) },
          courses: Array.from(courseMap.values()),
          rounds: mergedRounds,
          bag: Array.from(bagMap.values()),
          throwLogs: Array.from(throwMap.values()),
          practiceSessions: Array.from(puttMap.values()),
          leagues: Array.from(leagueMap.values()),
        };
      });
      return {
        ok: true,
        message: `Backup merged (${parsed.rounds.length} rounds, ${parsed.courses.length} courses checked).`,
      };
    } catch {
      return { ok: false, message: 'Could not parse JSON backup file.' };
    }
  }, []);

  const mergeCloudState = useCallback((incoming: OpenFlightState) => {
    setState((prev) => mergeBackupIntoLocalState(prev, incoming));
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const resetAllData = useCallback(async () => {
    const fresh = await clearOpenFlightState();
    setState(fresh);
  }, []);

  const value = useMemo<OpenFlightContextValue>(
    () => ({
      state,
      isLoaded,
      activeRound,
      importNotice,
      dismissImportNotice,
      startRound,
      updateHoleScore,
      updateHolePar,
      updateHoleCoords,
      updateHoleTelemetry,
      fillUnplayedHolesWithPar,
      toggleRoundTelemetry,
      reopenRound,
      finishRound,
      deleteRound,
      saveCourse,
      deleteCourse,
      saveLeague,
      deleteLeague,
      assignRoundToLeague,
      importSingleRound,
      addBagDisc,
      updateBagDisc,
      deleteBagDisc,
      toggleDiscInBag,
      addThrowMeasurement,
      deleteThrowMeasurement,
      addPuttingSession,
      deletePuttingSession,
      importUFreeRounds,
      importJsonBackup,
      mergeCloudState,
      updateSettings,
      resetAllData,
    }),
    [
      state,
      isLoaded,
      activeRound,
      importNotice,
      dismissImportNotice,
      startRound,
      updateHoleScore,
      updateHolePar,
      updateHoleCoords,
      updateHoleTelemetry,
      fillUnplayedHolesWithPar,
      toggleRoundTelemetry,
      reopenRound,
      finishRound,
      deleteRound,
      saveCourse,
      deleteCourse,
      saveLeague,
      deleteLeague,
      assignRoundToLeague,
      importSingleRound,
      addBagDisc,
      updateBagDisc,
      deleteBagDisc,
      toggleDiscInBag,
      addThrowMeasurement,
      deleteThrowMeasurement,
      addPuttingSession,
      deletePuttingSession,
      importUFreeRounds,
      importJsonBackup,
      mergeCloudState,
      updateSettings,
      resetAllData,
    ]
  );

  return <OpenFlightContext.Provider value={value}>{children}</OpenFlightContext.Provider>;
};

export function useOpenFlight(): OpenFlightContextValue {
  const ctx = useContext(OpenFlightContext);
  if (!ctx) throw new Error('useOpenFlight must be used inside OpenFlightProvider');
  return ctx;
}
