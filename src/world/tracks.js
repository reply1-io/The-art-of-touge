// Every road and circuit in the game, by id.
import { REAL_TRACKS } from './realRoads.js';

// The circuits (see circuits.js): closed laps, built by circuit.js instead of mountain.js.
export const CIRCUIT_TRACKS = {
  tsukuba: {
    circuit: true,
    name: 'Tsukuba Circuit',
    blurb: 'Ibaraki, Japan · Course 2000, a 1.3-mile lap',
    region: 'Ibaraki, Japan · Circuit',
    desc: 'The time attack circuit. A long home straight, three hairpins, a back straight you can finally stretch out on, and the big last corner. Flat, wide and fast.',
  },
  meihan: {
    circuit: true,
    name: 'Meihan Sportsland',
    blurb: 'Nara, Japan · the C course, the wall and all',
    region: 'Nara, Japan · Drift track',
    desc: 'The C course. Flat out down the straight with the concrete wall on your left, throw it sideways, and hang the tail an inch off it into two rights and a left. Narrow and unforgiving.',
  },
  ebisu: {
    circuit: true,
    name: 'Ebisu South',
    blurb: 'Fukushima, Japan · the drift course with the drop',
    region: 'Fukushima, Japan · Drift track',
    desc: 'The famous one. Come sideways off the top of the hill, drop onto the straight, run the wall under the stands, then slide round the bowl and climb back up.',
  },
};

export const TRACKS = { ...REAL_TRACKS, ...CIRCUIT_TRACKS };
