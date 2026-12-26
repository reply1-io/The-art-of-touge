// The real circuits: Tsukuba (Course 2000), Meihan Sportsland (C course) and Ebisu (south course).
// Their shapes are measured (see circuitData.js); what stands round them is laid out from maps,
// photographs and descriptions, simplified, with no sponsors' names. Pure JavaScript.
import { CircuitRoad } from './circuitRoad.js';
import { TSUKUBA, MEIHAN, EBISU } from './circuitData.js';

const ease = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const undelta = (s, k) => {
  let v = 0;
  return s.split(' ').map((d) => (v += +d) / k);
};

function tsukuba() {
  const T = Object.fromEntries([['x', 10], ['z', 10], ['y', 100], ['l', 10], ['r', 10], ['b', 1000]].map(([k, q]) => [k, undelta(TSUKUBA[k], q)]));
  // (Narrower than the survey's 9 to 17 m, about 7.6 to 11: at the real width it looked too wide.)
  const slim = (h) => 3.8 + (h - 4.6) * 0.5;
  return new CircuitRoad(T.x.map((x, i) => ({ x, z: T.z[i], y: T.y[i], l: slim(T.l[i]), r: slim(T.r[i]), bank: T.b[i] })), { laps: 3 });
}

// A smooth closed curve through points.
function curve(pts, per = 6) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]);
    for (let q = 0; q < per; q++) {
      const t = q / per;
      const f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      out.push([f(0), f(1)]);
    }
  }
  return out;
}

function meihan() {
  const c = curve(MEIHAN);
  // Its heights aren't published: a gentle fall from the far end down to the near one.
  // (8 to 12 m wide: widest round the outside of the hairpin.)
  const wide = (i) => 2.8 * Math.exp(-(((i / c.length) * 654 - 246) ** 2) / 400);
  return new CircuitRoad(c.map(([x, z], i) => ({ x, z, y: 3.2 - z * 0.02 + 0.5 * Math.sin(x / 26), l: 4.6 + wide(i), r: 4.6, bank: 0 })), { laps: 3 });
}

function ebisu() {
  // Lay the bends one after another, turn the lot so it closes, then share out what is left over.
  const turn = EBISU.bends.reduce((a, b) => a + b[1], 0);
  const lap = EBISU.bends.reduce((a, b) => a + b[0], 0);
  let [x, z, h] = EBISU.start;
  h = (h * Math.PI) / 180;
  const p = [];
  for (const [len, deg] of EBISU.bends) {
    const a = ((deg + ((360 - turn) * len) / lap) * Math.PI) / 180;
    for (let q = 0; q < len; q++) {
      p.push([x, z]);
      const mid = h + (a * (q + 0.5)) / len;
      x += Math.sin(mid);
      z += Math.cos(mid);
    }
    h += a;
  }
  const ex = x - p[0][0];
  const ez = z - p[0][1];
  const n = p.length;
  const along = (list, f) => {
    const u = f * list.length;
    const i = Math.floor(u) % list.length;
    return list[i] + (list[(i + 1) % list.length] - list[i]) * (u - Math.floor(u));
  };
  return new CircuitRoad(
    p.map(([px, pz], i) => {
      const w = along(EBISU.widths, i / n) / 2;
      return { x: px - (ex * i) / n, z: pz - (ez * i) / n, y: along(EBISU.heights, i / n), l: w, r: w, bank: 0 };
    }),
    { line: EBISU.line, laps: 3 },
  );
}

// One entry a circuit. Distances round the lap are metres from the start line; `off` is metres past the
// edge of the track; side is +1 left, -1 right.
//   outer: which side is the outside of the lap; runoff: how far past the edge its barrier stands
//   walls: stretches where something else stands: { side, from, to, off, kind, h, fence }
//   aprons: tarmac beside the track: { side, from, to, a, b } (a, b: metres past the edge)
//   stands, pits, towers, cars, tents: what is built there
export const CIRCUITS = {
  tsukuba: {
    make: tsukuba,
    outer: 1,
    runoff: 9.5,
    verge: 'grass',
    kerbL: TSUKUBA.kerbL,
    kerbR: TSUKUBA.kerbR,
    margin: 150,
    walls: [
      { side: 1, from: -170, to: 150, off: 7, kind: 'concrete', h: 0.9, fence: true },
      { side: -1, from: -125, to: 95, off: 1.6, kind: 'concrete', h: 0.9 },
      // Round the infield, set back a little.
      { side: -1, from: 345, to: 600, off: 7.5, kind: 'armco', h: 0.8 },
      { side: -1, from: 730, to: 780, off: 7.5, kind: 'armco', h: 0.8 },
      { side: -1, from: 850, to: 985, off: 8, kind: 'armco', h: 0.8 },
      { side: -1, from: 1045, to: 1170, off: 6, kind: 'tyres', h: 0.95 },
      { side: -1, from: 1590, to: 1790, off: 7.5, kind: 'armco', h: 0.8 },
    ],
    aprons: [{ side: -1, from: -170, to: 140, a: 0.2, b: 43 }],
    stands: [{ side: 1, from: -120, to: 90, off: 12, rows: 8, roof: true }, { side: 1, from: 225, to: 298, off: 12.5, rows: 6, roof: true }, { side: 1, from: 632, to: 700, off: 12.5, rows: 6 }, { side: 1, from: 1236, to: 1300, off: 12.5, rows: 6, roof: true }, { side: 1, from: 1994, to: 1920, off: 12.5, rows: 6, roof: true }],
    raceDay: true,
    pits: [{ side: -1, from: -112, to: 48, off: 14, deep: 9, floors: 2 }],
    towers: [{ side: -1, at: 78, off: 17 }],
    cars: [],
    tents: [],
    lights: [],
    trees: { from: 21, density: 0.14, infield: 14, kinds: ['broad'] },
    // The Kanto plain: flat, fields all round, the two tops of Mt. Tsukuba in the distance.
    fields: true,
    hills: (x, z) => {
      const p = (cx, cz, r, h) => h * Math.max(0, 1 - Math.hypot(x - cx, z - cz) / r) ** 1.5;
      return p(3900, -1500, 1500, 330) + p(4050, -1130, 1300, 300) + p(4300, -2300, 1500, 170);
    },
  },
  meihan: {
    make: meihan,
    outer: 1,
    runoff: 5,
    verge: 'dirt',
    drift: true,
    margin: 120,
    walls: [
      // THE wall: down the left of the straight, right up to turn one.
      { side: 1, from: -48, to: 92, off: 0.9, kind: 'concrete', h: 1.0, plain: true },
      { side: 1, from: 92, to: 210, off: 3.6, kind: 'tyres', h: 1.0 },
    ],
    aprons: [],
    stands: [{ side: 1, from: 0, to: 62, off: 4.5, rows: 3 }],
    pits: [],
    towers: [{ side: 1, at: -22, off: 6 }],
    cars: [{ side: 1, from: 430, to: 500, off: 9, n: 9 }],
    tents: [{ side: 1, from: 440, to: 480, off: 15, n: 4 }],
    lights: [],
    trees: { from: 11, density: 0.62, kinds: ['spruce', 'broad'] },
    hills: (x, z, d, n) => (22 + 70 * n) * ease(26, 260, d) + 110 * n * ease(300, 1500, d),
  },
  ebisu: {
    make: ebisu,
    outer: -1,
    runoff: 5,
    verge: 'apron',
    drift: true,
    margin: 120,
    walls: [
      // Off the hilltop, over the drop, and flat out along the wall under the stands.
      { side: -1, from: 0, to: 92, off: 1.5, kind: 'concrete', h: 1.05, fence: true },
      { side: -1, from: 92, to: 205, off: 4.2, kind: 'concrete', h: 1.05 },
      { side: 1, from: 6, to: 50, off: 1.6, kind: 'concrete', h: 0.55, inner: true },
    ],
    aprons: [],
    stands: [{ side: -1, from: 6, to: 78, off: 4.5, rows: 6, roof: true }, { side: -1, from: 96, to: 160, off: 7.5, rows: 5 }],
    pits: [],
    towers: [{ side: -1, at: -16, off: 7 }],
    cars: [{ side: -1, from: 455, to: 500, off: 10, n: 9 }],
    tents: [{ side: -1, from: 460, to: 500, off: 16, n: 4 }],
    lights: [],
    trees: { from: 15, density: 0.6, kinds: ['spruce', 'broad'] },
    // A shelf cut into the hills: the land drops away beside the climb, and rises again beyond.
    hills: (x, z, d, n) => {
      const u = (x - 5) * 0.64 - (z + 16) * 0.77;
      return (16 + 80 * n) * ease(40, 300, d) + 150 * n * ease(300, 1600, d) - 17 * ease(13, 60, u) * ease(95, 55, x) * ease(400, 120, d);
    },
  },
};
