import { Course, League, OpenFlightState } from '../types/models';
import { STARTER_BAG } from './discCatalog';

export const STARTER_LEAGUES: League[] = [
  {
    id: 'league-sunday-tags',
    name: 'SFGDC Sunday Tags',
    homeCourse: 'Golden Gate Park DGC',
    scoringMode: 'tags',
    members: [
      { name: 'Alex', startingTag: 1 },
      { name: 'Jordan', startingTag: 2 },
      { name: 'Sam', startingTag: 3 },
      { name: 'Maya', startingTag: 4 },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const DEFAULT_SETTINGS = {
  primaryPlayerName: 'Alex',
  distanceUnit: 'ft' as const,
  savedPlayers: ['Jordan', 'Sam', 'Maya'],
  defaultTrackTelemetry: true,
  throwHand: 'RHBH' as const,
  defaultSkinValue: 1,
};

function makeHoles(specs: Array<[number, number]>) {
  return specs.map(([par, distanceFt], i) => ({
    number: i + 1,
    par,
    distanceFt,
  }));
}

export const SEED_COURSES: Course[] = [
  {
    id: 'course-golden-gate-park',
    name: 'Golden Gate Park DGC',
    location: 'San Francisco, CA',
    centerCoord: { lat: 37.7712, lon: -122.4902 },
    createdAt: '2026-01-01T00:00:00.000Z',
    layouts: [
      {
        id: 'layout-ggp-main',
        name: 'Main 18',
        holes: makeHoles([
          [3, 285],
          [3, 310],
          [3, 265],
          [3, 295],
          [3, 250],
          [3, 330],
          [3, 275],
          [3, 315],
          [3, 290],
          [3, 345],
          [3, 260],
          [3, 375],
          [3, 305],
          [3, 270],
          [3, 325],
          [3, 280],
          [3, 340],
          [3, 360],
        ]).map((h) => {
          if (h.number === 1) {
            return {
              ...h,
              teeCoord: { lat: 37.7709, lon: -122.4905 },
              basketCoord: { lat: 37.77155, lon: -122.48995 },
            };
          }
          if (h.number === 2) {
            return {
              ...h,
              teeCoord: { lat: 37.77162, lon: -122.48988 },
              basketCoord: { lat: 37.77225, lon: -122.48925 },
            };
          }
          if (h.number === 3) {
            return {
              ...h,
              teeCoord: { lat: 37.77228, lon: -122.48912 },
              basketCoord: { lat: 37.77185, lon: -122.48842 },
            };
          }
          return h;
        }),
      },
      {
        id: 'layout-ggp-longs',
        name: 'B/C Long Pins',
        holes: makeHoles([
          [3, 320],
          [3, 355],
          [3, 305],
          [3, 340],
          [3, 285],
          [3, 390],
          [3, 325],
          [3, 365],
          [3, 330],
          [3, 405],
          [3, 295],
          [4, 445],
          [3, 350],
          [3, 315],
          [3, 370],
          [3, 315],
          [3, 385],
          [3, 410],
        ]),
      },
    ],
  },
  {
    id: 'course-gleneagles-sf',
    name: 'Gleneagles DGC',
    location: 'McLaren Park, SF',
    centerCoord: { lat: 37.7166, lon: -122.4237 },
    createdAt: '2026-01-01T00:00:00.000Z',
    layouts: [
      {
        id: 'layout-gleneagles-18',
        name: '18-Hole Ball Golf',
        holes: makeHoles([
          [3, 330],
          [4, 520],
          [3, 290],
          [4, 485],
          [3, 340],
          [4, 610],
          [3, 310],
          [3, 355],
          [4, 540],
          [3, 325],
          [4, 565],
          [3, 280],
          [3, 360],
          [4, 595],
          [3, 315],
          [3, 345],
          [4, 510],
          [3, 380],
        ]),
      },
    ],
  },
  {
    id: 'course-aquatic-park-berkeley',
    name: 'Aquatic Park DGC',
    location: 'Berkeley, CA',
    centerCoord: { lat: 37.8614, lon: -122.2994 },
    createdAt: '2026-01-01T00:00:00.000Z',
    layouts: [
      {
        id: 'layout-aquatic-18',
        name: '18-Hole Lagoon',
        holes: makeHoles([
          [3, 275],
          [3, 310],
          [3, 240],
          [3, 335],
          [3, 295],
          [3, 260],
          [3, 320],
          [3, 285],
          [3, 365],
          [3, 250],
          [3, 305],
          [3, 290],
          [3, 345],
          [3, 265],
          [3, 315],
          [3, 280],
          [3, 330],
          [3, 355],
        ]),
      },
    ],
  },
  {
    id: 'course-oyster-bay-sl',
    name: 'Oyster Bay DGC',
    location: 'San Leandro, CA',
    centerCoord: { lat: 37.7024, lon: -122.1924 },
    createdAt: '2026-01-01T00:00:00.000Z',
    layouts: [
      {
        id: 'layout-oyster-bay-18',
        name: '18-Hole Bayfront',
        holes: makeHoles([
          [3, 305],
          [3, 345],
          [4, 495],
          [3, 270],
          [3, 330],
          [4, 540],
          [3, 290],
          [3, 360],
          [3, 315],
          [4, 520],
          [3, 285],
          [3, 340],
          [3, 375],
          [4, 575],
          [3, 295],
          [3, 325],
          [4, 505],
          [3, 355],
        ]),
      },
    ],
  },
  {
    id: 'course-stafford-lake-marin',
    name: 'Stafford Lake DGC',
    location: 'Novato, CA',
    centerCoord: { lat: 38.1173, lon: -122.6331 },
    createdAt: '2026-01-01T00:00:00.000Z',
    layouts: [
      {
        id: 'layout-stafford-18',
        name: '18-Hole Marin Hills',
        holes: makeHoles([
          [3, 325],
          [3, 350],
          [3, 285],
          [4, 515],
          [3, 310],
          [3, 295],
          [3, 360],
          [4, 545],
          [3, 275],
          [3, 340],
          [3, 320],
          [3, 290],
          [3, 370],
          [4, 560],
          [3, 305],
          [3, 335],
          [3, 280],
          [3, 390],
        ]),
      },
    ],
  },
  {
    id: 'course-delaveaga-dgc',
    name: 'DeLaveaga DGC',
    location: 'Santa Cruz, CA',
    centerCoord: { lat: 36.9964, lon: -122.0012 },
    createdAt: '2026-01-01T00:00:00.000Z',
    layouts: [
      {
        id: 'layout-delaveaga-18',
        name: '18-Hole Classic',
        holes: makeHoles([
          [3, 300],
          [3, 275],
          [3, 290],
          [3, 315],
          [3, 260],
          [3, 280],
          [4, 465],
          [3, 340],
          [3, 245],
          [3, 320],
          [3, 270],
          [3, 385],
          [3, 305],
          [3, 255],
          [3, 330],
          [3, 290],
          [4, 495],
          [3, 375],
        ]).map((h) => {
          if (h.number === 1) {
            return {
              ...h,
              teeCoord: { lat: 36.99605, lon: -122.00155 },
              basketCoord: { lat: 36.99675, lon: -122.00099 },
            };
          }
          if (h.number === 2) {
            return {
              ...h,
              teeCoord: { lat: 36.99682, lon: -122.00088 },
              basketCoord: { lat: 36.99742, lon: -122.00032 },
            };
          }
          if (h.number === 3) {
            return {
              ...h,
              teeCoord: { lat: 36.99748, lon: -122.00018 },
              basketCoord: { lat: 36.99685, lon: -121.99962 },
            };
          }
          return h;
        }),
      },
    ],
  },
  {
    id: 'course-maple-hill',
    name: 'Maple Hill',
    location: 'Leicester, MA',
    centerCoord: { lat: 42.2662, lon: -71.9301 },
    createdAt: '2026-01-01T00:00:00.000Z',
    layouts: [
      {
        id: 'layout-maple-hill-golds',
        name: 'Golds',
        holes: makeHoles([
          [4, 625],
          [3, 395],
          [3, 345],
          [3, 360],
          [4, 580],
          [3, 415],
          [4, 610],
          [3, 335],
          [3, 380],
          [4, 640],
          [4, 575],
          [3, 365],
          [3, 405],
          [3, 355],
          [4, 595],
          [3, 375],
          [4, 665],
          [4, 615],
        ]),
      },
    ],
  },
  {
    id: 'course-morley-field',
    name: 'Morley Field',
    location: 'San Diego, CA',
    centerCoord: { lat: 32.7351, lon: -117.1391 },
    createdAt: '2026-01-01T00:00:00.000Z',
    layouts: [
      {
        id: 'layout-morley-main',
        name: 'Main',
        holes: makeHoles([
          [3, 265],
          [3, 290],
          [3, 240],
          [3, 305],
          [3, 275],
          [3, 250],
          [3, 315],
          [3, 260],
          [3, 285],
          [3, 295],
          [3, 330],
          [3, 270],
          [3, 310],
          [3, 245],
          [3, 300],
          [3, 280],
          [3, 320],
          [3, 290],
        ]),
      },
    ],
  },
  {
    id: 'course-idlewild',
    name: 'Idlewild',
    location: 'Burlington, KY',
    centerCoord: { lat: 39.0209, lon: -84.7495 },
    createdAt: '2026-01-01T00:00:00.000Z',
    layouts: [
      {
        id: 'layout-idlewild-longs',
        name: 'Longs',
        holes: makeHoles([
          [4, 595],
          [4, 610],
          [3, 365],
          [4, 550],
          [4, 645],
          [3, 355],
          [4, 580],
          [5, 815],
          [3, 390],
          [4, 630],
          [3, 345],
          [4, 590],
          [4, 560],
          [5, 890],
          [3, 375],
          [4, 615],
          [4, 570],
          [4, 640],
        ]),
      },
    ],
  },
];

export function createInitialState(): OpenFlightState {
  return {
    version: 4,
    settings: { ...DEFAULT_SETTINGS },
    courses: SEED_COURSES,
    rounds: [],
    bag: STARTER_BAG.map((d) => ({ ...d })),
    throwLogs: [],
    practiceSessions: [],
    leagues: STARTER_LEAGUES.map((l) => ({
      ...l,
      members: l.members.map((m) => ({ ...m })),
    })),
  };
}

/**
 * Realistic 12-round uFree CSV sample (quoted course name, 9-hole and 18-hole
 * rounds, multiple players, RoundRating) for instant 1-tap importer testing.
 */
export const SAMPLE_UFREE_CSV = [
  'PlayerName,CourseName,LayoutName,StartDate,EndDate,Total,+/-,RoundRating,Hole1,Hole2,Hole3,Hole4,Hole5,Hole6,Hole7,Hole8,Hole9,Hole10,Hole11,Hole12,Hole13,Hole14,Hole15,Hole16,Hole17,Hole18',
  'Par,"DeLaveaga, Santa Cruz",18-Hole Classic,2026-09-02 0830,2026-09-02 1055,56,,,3,3,3,3,3,3,4,3,3,3,3,3,3,3,3,3,4,3',
  'Alex,"DeLaveaga, Santa Cruz",18-Hole Classic,2026-09-02 0830,2026-09-02 1055,61,+5,863,3,4,3,3,4,3,5,3,3,4,3,4,3,3,3,3,4,3',
  'Jordan,"DeLaveaga, Santa Cruz",18-Hole Classic,2026-09-02 0830,2026-09-02 1055,63,+7,844,4,3,4,3,3,4,4,4,3,4,3,3,4,3,4,3,4,3',
  'Par,Golden Gate Park DGC,Main,2026-09-08 1645,2026-09-08 1840,54,,,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3',
  'Alex,Golden Gate Park DGC,Main,2026-09-08 1645,2026-09-08 1840,57,+3,882,3,3,3,4,2,3,3,4,3,3,3,4,3,3,3,3,3,4',
  'Sam,Golden Gate Park DGC,Main,2026-09-08 1645,2026-09-08 1840,59,+5,863,4,3,3,3,3,3,4,3,3,3,4,3,3,3,4,3,3,4',
  'Par,Morley Field,Quick 9,2026-09-14 0730,2026-09-14 0820,27,,,3,3,3,3,3,3,3,3,3,,,,,,,,,',
  'Alex,Morley Field,Quick 9,2026-09-14 0730,2026-09-14 0820,28,+1,891,3,3,3,3,4,2,3,4,3,,,,,,,,,',
  'Par,Golden Gate Park DGC,Main,2026-09-20 0910,2026-09-20 1110,54,,,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3',
  'Alex,Golden Gate Park DGC,Main,2026-09-20 0910,2026-09-20 1110,55,+1,901,3,3,2,3,3,3,4,3,3,3,3,4,2,3,3,3,3,4',
  'Jordan,Golden Gate Park DGC,Main,2026-09-20 0910,2026-09-20 1110,56,+2,891,3,4,3,3,3,3,3,3,3,4,3,3,3,3,3,3,3,3',
  'Par,Morley Field,Main,2026-09-27 1000,2026-09-27 1215,54,,,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3',
  'Alex,Morley Field,Main,2026-09-27 1000,2026-09-27 1215,56,+2,891,3,3,3,4,3,2,4,3,3,3,4,3,3,2,3,3,4,3',
  'Par,"DeLaveaga, Santa Cruz",18-Hole Classic,2026-10-04 0815,2026-10-04 1045,56,,,3,3,3,3,3,3,4,3,3,3,3,3,3,3,3,3,4,3',
  'Alex,"DeLaveaga, Santa Cruz",18-Hole Classic,2026-10-04 0815,2026-10-04 1045,58,+2,891,3,3,3,3,3,3,4,4,2,3,3,4,3,3,4,3,4,3',
  'Par,Golden Gate Park DGC,Main,2026-10-11 0900,2026-10-11 1105,54,,,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3',
  'Alex,Golden Gate Park DGC,Main,2026-10-11 0900,2026-10-11 1105,53,-1,920,3,3,2,3,2,3,3,3,3,4,3,3,3,3,3,2,3,4',
  'Jordan,Golden Gate Park DGC,Main,2026-10-11 0900,2026-10-11 1105,55,+1,901,3,3,3,3,3,3,3,3,3,3,3,4,3,3,3,3,3,3',
  'Par,Morley Field,Quick 9,2026-10-18 1530,2026-10-18 1620,27,,,3,3,3,3,3,3,3,3,3,,,,,,,,,',
  'Alex,Morley Field,Quick 9,2026-10-18 1530,2026-10-18 1620,26,-1,929,3,3,2,3,3,2,3,4,3,,,,,,,,,',
  'Par,Golden Gate Park DGC,Main,2026-10-26 0845,2026-10-26 1050,54,,,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3',
  'Alex,Golden Gate Park DGC,Main,2026-10-26 0845,2026-10-26 1050,52,-2,929,2,3,3,3,2,3,3,3,3,3,2,3,3,3,4,3,3,3',
  'Sam,Golden Gate Park DGC,Main,2026-10-26 0845,2026-10-26 1050,54,0,910,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3',
  'Par,Morley Field,Main,2026-11-03 0930,2026-11-03 1140,54,,,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3',
  'Alex,Morley Field,Main,2026-11-03 0930,2026-11-03 1140,53,-1,920,3,3,2,3,3,2,3,3,3,3,4,3,3,2,3,3,3,4',
  'Par,"DeLaveaga, Santa Cruz",18-Hole Classic,2026-11-12 0830,2026-11-12 1055,56,,,3,3,3,3,3,3,4,3,3,3,3,3,3,3,3,3,4,3',
  'Alex,"DeLaveaga, Santa Cruz",18-Hole Classic,2026-11-12 0830,2026-11-12 1055,55,-1,920,3,3,2,3,3,3,4,3,3,3,2,4,3,3,3,3,4,3',
  'Par,Golden Gate Park DGC,Main,2026-11-22 0900,2026-11-22 1100,54,,,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3',
  'Alex,Golden Gate Park DGC,Main,2026-11-22 0900,2026-11-22 1100,51,-3,939,2,3,2,3,2,3,3,3,3,3,3,3,3,3,3,3,3,3',
  'Jordan,Golden Gate Park DGC,Main,2026-11-22 0900,2026-11-22 1100,54,0,910,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3',
].join('\n');
