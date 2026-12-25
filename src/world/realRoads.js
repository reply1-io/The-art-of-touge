// Real roads: Tunitas Creek Rd and US-276, set as quiet Japanese mountain roads. Each is laid
// out from a list of pieces (straights, corners, hairpins and runs of random bends), carrying its
// own climb, how much the corners are banked, and what grows and stands beside it. Built the same
// every time (fixed seeds). Pure JavaScript, testable in Node.
//
// A piece:
//   { S: metres }                   straight
//   { T: degrees, r: radius }       a corner (+ one way, - the other)
//   { H: +1 | -1, r }               a hairpin (180 degrees)
//   { W: metres, r: [min, max], a: [min, max] degrees, gap: max straight between }  random bends
//   { E: radius }                   swing back round to due east
//   { mark: 'name' }                remember where this is (metres along the road)
// Any piece can also set g (grade, + climbing in the direction it is built), b (banking: share of
// the usual amount, 0 = flat) and sc (scenery name); they carry on until changed.

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RAD = Math.PI / 180;

export function layRoute(pieces, seed = 1) {
  const rand = mulberry(seed);
  const base = Math.PI / 2; // due east
  const pts = [[0, 0]];
  const per = []; // per metre: [grade, bank, scene]
  const marks = {};
  let x = 0;
  let z = 0;
  let h = base;
  let g = 0;
  let b = 0.5;
  let sc = 'pine';
  const step = (len, k) => {
    for (let d = 0; d < len; d++) {
      h += k;
      x += Math.sin(h);
      z += Math.cos(h);
      pts.push([x, z]);
      per.push([g, b, sc]);
    }
  };
  for (const p of pieces) {
    if (p.g != null) g = p.g;
    if (p.b != null) b = p.b;
    if (p.sc != null) sc = p.sc;
    if (p.mark) marks[p.mark] = per.length;
    if (p.S) step(Math.round(p.S), 0);
    if (p.T) step(Math.round(Math.abs(p.T) * RAD * p.r), (Math.sign(p.T) * 1) / p.r);
    if (p.H) step(Math.round(Math.PI * p.r), p.H / p.r);
    // Swing back round to due east (before a stack of switchbacks, so the legs that double back
    // run alongside a straight rather than across the bends before it).
    if (p.E) {
      const d = base - h;
      if (Math.abs(d) > 0.02) step(Math.round(Math.abs(d) * p.E), Math.sign(d) / p.E);
    }
    if (p.W) {
      // Random bends that keep the road heading east overall (within 70 degrees), like the
      // Dragon's Tail, so they can never fold back across themselves.
      const limit = 70 * RAD;
      const end = per.length + p.W;
      let side = rand() < 0.5 ? 1 : -1;
      while (per.length < end) {
        if (rand() < 0.75) side = -side;
        const radius = p.r[0] + Math.pow(rand(), 1.3) * (p.r[1] - p.r[0]);
        let angle = (p.a[0] + rand() * (p.a[1] - p.a[0])) * RAD;
        const dev = h - base;
        if (Math.abs(dev + side * angle) > limit) {
          if (Math.abs(dev - side * angle) <= limit) side = -side;
          else angle = Math.max(0.2, limit - Math.abs(dev));
          if (Math.abs(dev + side * angle) > limit) side = -Math.sign(dev) || 1;
        }
        step(Math.round(angle * radius), side / radius);
        step(Math.round(rand() * (p.gap ?? 20)), 0);
      }
    }
  }
  per.push(per[per.length - 1]);
  // Height along the road from the grades.
  const y = [0];
  for (let i = 0; i < per.length - 1; i++) y.push(y[i] + per[i][0]);
  return { pts, per, y, length: per.length - 1, marks };
}

// What grows and stands beside the road. forest: the kind of trees; trees: how thick (1 normal);
// ground: the colour of the land; rock: how often the uphill side is a bare rock cut; bush: how
// thick the undergrowth is; snow: patches of old snow; maple: patches of autumn colour.
export const SCENES = {
  cedar: { forest: 'cedar', trees: 1.15, ground: 'forest', rock: 0.6, bush: 1, maple: 0.12 },
  cedarMix: { forest: 'hardwood', trees: 1.2, ground: 'hardwood', rock: 0.75, bush: 1.3, maple: 0.3 },
  lakeside: { forest: 'hardwood', trees: 0.9, ground: 'hardwood', rock: 1, bush: 1, maple: 0.25 },
  pine: { forest: 'pine', trees: 1, ground: 'forest', rock: 0.55, bush: 1, maple: 0 },
  pineRock: { forest: 'pine', trees: 0.65, ground: 'forest', rock: 1, bush: 0.6, maple: 0 },
  treeline: { forest: 'krummholz', trees: 0.35, ground: 'tundra', rock: 1, bush: 0.3, snow: 0.35, maple: 0 },
  alpine: { forest: 'krummholz', trees: 0.08, ground: 'tundra', rock: 1, bush: 0.15, snow: 0.6, maple: 0 },
  aspen: { forest: 'pine', trees: 0.85, ground: 'forest', rock: 0.4, bush: 1, maple: 0.25, aspen: true },
  // Dense, dark groves of tall Japanese cedar (sugi), ferns underneath.
  redwood: { forest: 'cedar', trees: 1.45, ground: 'forest', rock: 0.25, bush: 1.4, maple: 0, ferns: true },
  oakGrass: { forest: 'oak', trees: 0.45, ground: 'grass', rock: 0.1, bush: 0.4, maple: 0 },
  coast: { forest: 'oak', trees: 0.05, ground: 'grass', rock: 0.05, bush: 0.3, maple: 0 },
  hardwood: { forest: 'hardwood', trees: 1.25, ground: 'hardwood', rock: 0.85, bush: 1.6, maple: 0.35, rhodo: true },
  ridge: { forest: 'hardwood', trees: 0.8, ground: 'hardwood', rock: 0.9, bush: 1.2, maple: 0.45, rhodo: true },
  sage: { forest: 'juniper', trees: 0.2, ground: 'sage', rock: 0.7, bush: 1, maple: 0, sagebrush: true },
  sageRock: { forest: 'juniper', trees: 0.3, ground: 'sage', rock: 1, bush: 0.8, maple: 0, sagebrush: true },
  basin: { forest: 'pine', trees: 0.6, ground: 'sage', rock: 0.6, bush: 0.9, maple: 0, sagebrush: true },
  // Dragon's Tail: the cliff road (rock walls, thin trees), the open skyway ridge (few trees, so
  // the views stay open) and the creek valley (thick, ferny, rhododendron).
  cliff: { forest: 'hardwood', trees: 0.55, ground: 'hardwood', rock: 1, bush: 0.6, maple: 0.25 },
  skyway: { forest: 'hardwood', trees: 0.3, ground: 'hardwood', rock: 0.5, bush: 0.7, maple: 0.35 },
  // Mt. Haruna: the lake shore and the open marsh on top, the birch and maple woods under them, and
  // the darker, mixed forest further down.
  caldera: { forest: 'hardwood', trees: 0.5, ground: 'hardwood', rock: 0.1, bush: 1, maple: 0.35 },
  marsh: { forest: 'oak', trees: 0.05, ground: 'grass', rock: 0, bush: 0.5, maple: 0 },
  beech: { forest: 'hardwood', trees: 1.3, ground: 'hardwood', rock: 0.45, bush: 1.7, maple: 0.4, ferns: true },
  ikaho: { forest: 'cedar', trees: 1.2, ground: 'forest', rock: 0.4, bush: 1.4, maple: 0.2, ferns: true },
  creek: { forest: 'hardwood', trees: 1.25, ground: 'hardwood', rock: 0.55, bush: 1.6, maple: 0.25, rhodo: true, ferns: true },
};

// A TRACKS entry for a real road, one way or the other.
// def: { name, blurb, pieces, seed, width, peaks, relief, waterfalls, lots, stages, town, lakes, ... }
// lots: [{ at: 'mark' or metres, len, side: 'out' | 'both' | +1 | -1, width, label, cars, surface }]
function realTrack(def, reverse = false) {
  let route = null;
  const get = () => (route ??= layRoute(def.pieces, def.seed));
  // Fraction along the road as driven -> fraction along the road as built.
  const fb = (f) => (reverse ? 1 - f : f);
  const at = (a) => (typeof a === 'string' ? get().marks[a] : a);
  const per = (f) => {
    const r = get();
    return r.per[Math.max(0, Math.min(r.per.length - 1, Math.round(fb(f) * r.length)))];
  };
  const t = {
    name: def.name,
    blurb: def.blurb,
    real: true,
    road() {
      const r = get();
      const pts = reverse ? [...r.pts].reverse() : r.pts;
      const yAt = def.elev
        ? (f) => elevAt(def.elev, fb(f))
        : (f) => {
            const s = fb(f) * r.length;
            const i = Math.max(0, Math.min(r.length - 1, Math.floor(s)));
            return r.y[i] + (r.y[i + 1] - r.y[i]) * (s - i);
          };
      const bank = def.superelevation != null ? { superAt: def.bankByPiece ? (f) => def.superelevation * per(f)[1] : () => def.superelevation } : { bankAt: (f) => per(f)[1] };
      const mk = (k) => r.marks[k] / r.length;
      const extras = { gutterSpans: def.gutters?.map(([a, b]) => [fb(mk(a)), fb(mk(b))]), bumps: def.bumps?.flatMap(([k, back]) => [0, 12, 24].map((d) => fb(mk(k) - (back - d) / r.length))) };
      return new Road(pts, 0, { world: true, width: def.width || 'wide', profile: yAt, ...bank, ...extras });
    },
    sceneAt: (f) => SCENES[per(f)[2]] || SCENES.pine,
    cornerLights: false,
    shrines: true, // curve mirrors, Japanese road signs, jizo shrines and lanterns
    rails: def.rails ?? true,
    relief: def.relief ?? 160,
    peaks: def.peaks ?? 900,
    waterfalls: def.waterfalls ?? 0,
    rockCuts: true,
    town: def.town ?? false,
    blend: def.blend,
    lakes: def.lakes ? (road) => def.lakes(road, reverse) : () => [],
    // Fractions along the road as driven.
    landmarks: () =>
      (def.landmarks || []).map((l) => ({ ...l, f: fb(at(l.at) / get().length), side: typeof l.side === 'number' ? (reverse ? -l.side : l.side) : l.side })),
    stopsOpts: {
      noStation: !def.station,
      noShow: !def.show,
      homeAt: def.homeAt,
      lots: () =>
        (def.lots || []).map((l) => ({ ...l, f: fb(at(l.at) / get().length), side: typeof l.side === 'number' ? (reverse ? -l.side : l.side) : l.side })),
    },
  };
  // A tunnel between two marks, a creek beside the road, a valley falling away on one side:
  // all as fractions along the road as driven.
  const span = (a, b) => {
    const r = get();
    const f0 = r.marks[a] / r.length;
    const f1 = r.marks[b] / r.length;
    return reverse ? [1 - f1, 1 - f0] : [f0, f1];
  };
  t.markAt = (k) => get().marks[k]; // (metres along the road as built)
  if (def.tunnel) t.tunnelsAt = () => [span(...def.tunnel)];
  if (def.creek) t.creek = () => ({ ...def.creek, f: span(def.creek.from, def.creek.to), side: reverse ? -def.creek.side : def.creek.side });
  if (def.valley) t.valley = () => ({ f: span(def.valley.from, def.valley.to), side: reverse ? -def.valley.side : def.valley.side });
  // Bridges, between two marks: [{ f0, f1 }] as driven.
  if (def.bridge) {
    t.bridges = () => {
      const r = get();
      const a = r.marks[def.bridge[0]] / r.length;
      const b = r.marks[def.bridge[1]] / r.length;
      return [{ f0: reverse ? 1 - b : a, f1: reverse ? 1 - a : b, depth: def.bridgeDepth ?? 14, name: def.bridgeName }];
    };
  }
  if (def.stages) {
    // A road made of runs (a climb and a descent): each with its own start and
    // finish, in metres along the road.
    let list = null;
    Object.defineProperty(t, 'stages', {
      get: () => (list ??= def.stages(get).list.map((st) => ({ ...st, s0: st.f0 * get().length, s1: st.f1 * get().length }))),
    });
    t.stageAt = (s) => {
      const L = t.stages;
      let k = 0;
      while (k + 1 < L.length && L[k + 1].s0 <= s) k++;
      return k;
    };
  }
  return t;
}

import { Road } from './road.js';
import { PIECES as HARUNA_PIECES, HEIGHTS as HARUNA_HEIGHTS } from './haruna.js';

// Height (m above sea level) at fraction f along a real road, from its surveyed profile:
// [[km along the real road, metres], ...] in the direction the road is built. The game road is
// stretched to the real length, so each point lands where it does on the real road.
export function elevAt(elev, f) {
  const total = elev[elev.length - 1][0];
  const km = Math.max(0, Math.min(1, f)) * total;
  let k = 0;
  while (k < elev.length - 2 && elev[k + 1][0] < km) k++;
  const [a, ya] = elev[k];
  const [b, yb] = elev[k + 1];
  const t = Math.max(0, Math.min(1, (km - a) / (b - a)));
  // Eased between survey points so the grade changes smoothly.
  return ya + (yb - ya) * (t * t * (3 - 2 * t) * 0.35 + t * 0.65);
}

const SW = (dir, leg, r, extra = {}) => [{ H: dir, r, g: 0.035, b: 0.12, ...extra }, { S: leg, g: 0.075, b: 0.3 }];

const TUNITAS = {
  name: 'Tunitas Creek',
  seed: 650,
  width: 'narrow',
  rails: false,
  peaks: 420,
  relief: 120,
  // The real road, Skyline Blvd (Kings Mountain) down to Highway 1: 14.35 km, 625 m down to
  // 38 m. Gentle off the ridge, then the steep two miles (8-9%) through the redwoods, easing to
  // the Lobitos Creek junction (151 m, 9.3 km), then a gentle run out through the hills.
  elev: [[0, 625], [1.5, 592], [3.3, 520], [6.3, 255], [9.28, 151], [12, 78], [14.35, 38]],
  // A narrow county road: crowned, barely banked.
  superelevation: 0.015,
  pieces: [
    { S: 120, g: 0, b: 0.05, sc: 'redwood' },
    { W: 9050, r: [14, 40], a: [35, 120], gap: 14, g: -0.072 },
    { S: 60, g: -0.05, sc: 'oakGrass' },
    { W: 3500, r: [40, 110], a: [25, 70], gap: 50, g: -0.035, b: 0.1 },
    { W: 1500, r: [70, 160], a: [15, 40], gap: 60, g: -0.015, sc: 'coast' },
    { S: 130, g: 0 },
  ],
  lots: [
    { at: 60, len: 46, side: 'both', width: 11, label: ['峠 駐車場', 'SUMMIT PARKING'], surface: 'asphalt', culdesac: true },
    { at: 1e9, len: 46, side: 'both', width: 11, label: ['海岸線', 'COAST ROAD · SEA'], surface: 'asphalt', culdesac: true },
  ],
  // The Pacific, past the coast end.
  lakes: (road, reverse) => {
    const i = reverse ? 0 : road.count - 1;
    const j = reverse ? 20 : road.count - 21;
    const dx = road.x[i] - road.x[j];
    const dz = road.z[i] - road.z[j];
    const d = Math.hypot(dx, dz);
    return [{ x: road.x[i] + (dx / d) * 900, z: road.z[i] + (dz / d) * 900, r: 760, level: road.y[i] - 12, ocean: true }];
  },
};

// ---------------------------------------------------------------------------------------------
// US-276, Pisgah National Forest, North Carolina: built from the forest entrance near Brevard,
// along the creek past Looking Glass Falls, then up the switchbacks to the Blue Ridge Parkway.

const US276 = {
  name: 'US-276 Pisgah',
  seed: 276,
  peaks: 650,
  relief: 170,
  waterfalls: 2,
  // The real road, built uphill: the forest entrance by Brevard (651 m) along the Davidson River
  // and Looking Glass Creek, past Looking Glass Falls (km 8.9) and Sliding Rock, to the Pink Beds
  // (about 990 m, km 17.7), then the switchbacks up the Pisgah Ridge to Wagon Road Gap (1,380 m)
  // at the Blue Ridge Parkway: about 24 km.
  elev: [[0, 651], [4, 680], [8.9, 720], [12.2, 800], [15, 900], [17.7, 990], [21, 1200], [24.1, 1380]],
  // A US highway: corners superelevated to about 6%.
  superelevation: 0.06,
  pieces: [
    { S: 140, g: 0.004, b: 0.3, sc: 'hardwood' },
    { W: 8600, r: [40, 95], a: [30, 80], gap: 35, g: 0.025, b: 2 },
    { S: 60, mark: 'falls' },
    { S: 120, b: 0.3 },
    { W: 8300, r: [35, 85], a: [30, 85], gap: 35, g: 0.035, b: 1.8 },
    { E: 70, g: 0.05, b: 0.35 },
    { S: 300 },
    ...SW(1, 320, 18),
    ...SW(-1, 340, 19),
    { W: 2300, r: [35, 70], a: [30, 70], gap: 30, g: 0.06, b: 0.4, sc: 'ridge' },
    { E: 60 },
    { S: 300 },
    ...SW(1, 300, 17),
    ...SW(-1, 280, 18),
    { S: 400, g: 0.03, b: 0.3 },
    { S: 150, g: 0 },
  ],
  lots: [
    { at: 40, len: 60, side: 'out', width: 18, label: ['国有林', 'NATIONAL FOREST'], surface: 'gravel', wood: true },
    { at: 'falls', len: 50, side: 'out', width: 12, label: ['滝', 'WATERFALL'], surface: 'gravel', falls: true, stone: true },
    { at: 1e9, len: 70, side: 'out', width: 16, label: ['展望台', 'OVERLOOK'], surface: 'asphalt', stone: true, cars: 2 },
  ],
};

// ---------------------------------------------------------------------------------------------
// The Dragon's Tail, after the real one (US 129, Deals Gap): from the store at the foot of the
// gap, a short climb to the gap itself, then down: a long, dense run of tight corners off the top
// (the "upper Dragon"), longer bends lower down, and finally the sweepers along the lake shore,
// past the overlook, to the bridge over the creek at the far end. About 18 km and 300 corners,
// no side roads and no driveways. Kept in the style of a quiet Japanese mountain road.

const DRAGON = {
  name: "Dragon's Tail",
  seed: 318,
  width: 'narrow',
  peaks: 1000,
  relief: 170,
  waterfalls: 3,
  station: true, // the store at the start
  show: false,
  homeAt: 2200, // your cabin and workshop, in the forest past the gap
  town: false,
  // From the store (506 m) up to the gap (606 m), down the upper Dragon and the cliff road, the
  // hairpins and the tunnel, along the skyway ridge (about 450 m, the valley far below), down the
  // creek and along the lake (280 m) to the bridge. Heights in km along the road as built.
  elev: [[0, 506], [1.2, 606], [2.72, 560], [3.81, 522], [4.75, 466], [5.22, 458], [6.84, 446], [8.7, 432], [11.59, 365], [12.9, 318], [14.5, 296], [16.62, 280]],
  // Banked hard like the real Tail of the Dragon: 9% superelevation, times each section's b.
  superelevation: 0.09,
  bankByPiece: true,
  pieces: [
    { S: 110, b: 1, sc: 'cedar' },
    // 1. The Gap: up through tight corners to the gap, then the upper Dragon's tech section.
    { W: 1050, r: [18, 60], a: [30, 110], gap: 10, b: 1.2 },
    { S: 20, mark: 'gap' },
    { W: 700, r: [16, 46], a: [40, 130], gap: 6, b: 1.35 },
    { S: 90 },
    { W: 700, r: [16, 46], a: [40, 130], gap: 6, b: 1.35 },
    // 2. The cliff road: rock wall on one side, the drop on the other, short straights between
    // the corners; then a stack of hairpins down the face.
    { S: 70, sc: 'cliff', mark: 'cliff', b: 1.1 },
    { T: 55, r: 60 }, { S: 140 }, { T: -80, r: 38 }, { S: 90 }, { T: 100, r: 30 }, { S: 160 }, { T: -70, r: 45 }, { S: 110 },
    { T: 115, r: 22 }, { S: 70 }, { T: -120, r: 24 }, { S: 120 },
    { E: 50 }, { S: 180, mark: 'pins' },
    { T: 160, r: 12, b: 1.25 }, { S: 140 }, { T: -150, r: 13 }, { S: 130 }, { T: 165, r: 11 }, { S: 120 }, { T: -140, r: 14 }, { S: 110 }, { T: 110, r: 16 }, { S: 60 },
    { E: 70, b: 1 }, { T: -60, r: 40 }, { S: 30 },
    // 3. The tunnel through the ridge (curving gently, so you can't see the far end at first).
    { T: 50, r: 240, mark: 'tunnel0', b: 0.6 }, { S: 10, mark: 'tunnel1' },
    // 4. The skyway: along the ridge, fast sweepers, the land falling away on the right to the
    // ranges beyond (after the Cherohala Skyway), with an overlook.
    { T: -35, r: 90, sc: 'skyway', mark: 'ridge', b: 1 },
    { W: 1500, r: [65, 165], a: [20, 65], gap: 45 },
    { S: 40, mark: 'look1' },
    { W: 1700, r: [60, 160], a: [20, 70], gap: 45 },
    { T: 75, r: 34, mark: 'ridge1' },
    // 5. Down the creek valley: the creek just past the bushes on the right the whole way, and a
    // rest stop halfway.
    { S: 30, sc: 'creek', mark: 'creek', b: 1.15 },
    { W: 1300, r: [35, 95], a: [25, 85], gap: 25 },
    { S: 100 },
    { W: 1300, r: [30, 85], a: [30, 95], gap: 20 },
    { S: 40, mark: 'rest' },
    { W: 1200, r: [35, 95], a: [25, 85], gap: 25 },
    { S: 20, mark: 'creek1' },
    // 6. Along the lake shore: fast, open sweepers above the water, to the bridge.
    { E: 60, sc: 'lakeside', mark: 'lake0', b: 0.9 },
    { W: 1500, r: [28, 72], a: [26, 80], gap: 10 },
    { S: 30, mark: 'overlook' },
    { W: 2000, r: [28, 72], a: [26, 80], gap: 10, mark: 'lake1' },
    { S: 20, mark: 'bridge0' },
    { S: 40, mark: 'bridge1' },
    { S: 30 },
  ],
  bridge: ['bridge0', 'bridge1'],
  bridgeDepth: 16,
  bridgeName: 'TABCAT CREEK',
  // The tunnel, between these marks.
  tunnel: ['tunnel0', 'tunnel1'],
  // The creek beside the road (right side, about 12 m out).
  creek: { from: 'creek', to: 'creek1', side: -1, off: 12 },
  // The valley under the skyway (right side).
  valley: { from: 'ridge', to: 'ridge1', side: -1 },
  lots: [
    { at: 'look1', len: 60, side: -1, width: 14, label: ['展望台', 'SKYWAY OVERLOOK'], surface: 'asphalt', stone: true, cars: 1 },
    { at: 'rest', len: 56, side: 1, width: 13, label: ['休憩所', 'REST STOP'], surface: 'asphalt', cars: 2, vending: true },
    { at: 'overlook', len: 60, side: 'out', width: 14, label: ['展望台', 'LAKE OVERLOOK'], surface: 'asphalt', stone: true, cars: 1 },
    { at: 1e9, len: 50, side: 'out', width: 12, label: ['終点', 'END OF THE DRAGON'], surface: 'gravel' },
  ],
  // Its sections: start at any of them from the map.
  stages: (get) => {
    const r = get();
    const m = (k) => r.marks[k] / r.length;
    return {
      list: [
        { name: 'The Gap', f0: 0, f1: m('cliff'), blurb: 'Up to the gap and down the upper Dragon: tight corner after corner' },
        { name: 'Cliff Road', f0: m('cliff'), f1: m('tunnel1'), blurb: 'Rock wall and drop, short straights, then the hairpins and the tunnel' },
        { name: 'Skyway', f0: m('tunnel1'), f1: m('ridge1'), blurb: 'Fast sweepers along the ridge, the valley falling away below' },
        { name: 'Creek Valley', f0: m('ridge1'), f1: m('creek1'), blurb: 'Down through the forest, the creek beside you all the way' },
        { name: 'Lakeside', f0: m('creek1'), f1: 1, blurb: 'Sweepers along the lake shore to the bridge' },
      ],
    };
  },
  // The lake: a chain of water down the outside of the last stretch.
  lakes: (road) => {
    const r = layRoute(DRAGON.pieces, DRAGON.seed);
    const i0 = Math.round(r.marks.lake0 / 2);
    const i1 = Math.round(r.marks.bridge0 / 2);
    const out = [];
    const near = (x, z, R) => {
      for (let j = Math.max(0, i0 - 400); j < road.count; j += 2) if (Math.hypot(road.x[j] - x, road.z[j] - z) < R) return true;
      return false;
    };
    for (let i = i0; i <= i1; i += 60) {
      const h = road.heading[i];
      // The lake lies on the right going down (north-west, in the real valley).
      const lx = -Math.cos(h);
      const lz = Math.sin(h);
      let R = 110;
      let d = R + 24;
      while (R > 40 && near(road.x[i] + lx * d, road.z[i] + lz * d, R + 16)) {
        R -= 10;
        d = R + 24;
      }
      if (R > 40) out.push({ x: road.x[i] + lx * d, z: road.z[i] + lz * d, r: R, level: road.y[i] - 9 });
    }
    // One level for the whole lake: the lowest of them.
    const level = Math.min(...out.map((l) => l.level));
    return out.map((l) => ({ ...l, level }));
  },
};

// ---------------------------------------------------------------------------------------------
// Mt. Haruna, Gunma (see haruna.js): the lake, the marsh straight, the pass and 30 corners down.

const HARUNA = {
  name: 'Mt. Haruna',
  seed: 33,
  width: 'narrow',
  peaks: 620,
  relief: 130,
  superelevation: 0.07,
  bankByPiece: true,
  pieces: HARUNA_PIECES,
  get elev() {
    const r = (this.route ??= layRoute(HARUNA_PIECES, 33));
    return HARUNA_HEIGHTS.map(([m, y]) => [(m === 'end' ? r.length : m === 'lake' ? 0 : r.marks[m]) / 1000, y]);
  },
  town: { r: 130 }, // Ikaho
  // The deep gutters on the inside of 13 and 12.
  gutters: [['c13', 'e13'], ['c12', 'e12']],
  // Speed bumps after the hairpins, on the way into the next corners.
  bumps: [['c13', 62], ['c12', 60], ['c11', 60], ['c9', 60]],
  blend: true,
  lots: [
    { at: 60, len: 60, side: -1, width: 13, label: ['榛名湖', 'LAKE HARUNA'], surface: 'asphalt', cars: 1 },
    { at: 'pass', len: 54, side: -1, width: 13, label: ['ヤセオネ峠', 'YASEONE PASS'], surface: 'asphalt', cars: 2 },
    { at: 'e23', len: 50, side: -1, width: 13, view: true, label: ['高根展望台', 'TAKANE OVERLOOK 1029m'], surface: 'asphalt', stone: true, cars: 1 },
    { at: 1e9, len: 60, side: -1, width: 15, label: ['市営駐車場', 'IKAHO PARKING'], surface: 'asphalt', cars: 3, vending: true },
  ],
  stages: (get) => {
    const r = get();
    const m = (k) => r.marks[k] / r.length;
    return {
      list: [
        { name: 'Lakeside', f0: 0, f1: m('pass'), blurb: 'Round the lake, flat out across the marsh, and up to the pass' },
        { name: 'Upper Pass', f0: m('pass'), f1: m('pins'), blurb: 'Corners 30 to 18: off the top and past the overlook' },
        { name: 'The Hairpins', f0: m('pins'), f1: m('e12'), blurb: 'Four hairpins in a row, the speed bumps, then the gutter corners' },
        { name: 'Down to Ikaho', f0: m('e12'), f1: 1, blurb: 'Corners 11 to 1: quicker bends down to the hot spring town' },
      ],
    };
  },
  // The crater lake, on the left as you set off.
  lakes: (road) => {
    const i = 45;
    const h = road.heading[i];
    const d = 330;
    return [{ x: road.x[i] + Math.cos(h) * d - Math.sin(h) * 120, z: road.z[i] - Math.sin(h) * d - Math.cos(h) * 120, r: 300, level: road.y[i] - 3 }];
  },
};

// Each road is offered in its best direction only (downhill, the touge way). The other direction
// is still built here (and tested) but marked hidden: it never appears in the game, and an old
// save that names it is moved to the road's best direction (see `best`).
export const REAL_TRACKS = {
  haruna: Object.assign(realTrack(HARUNA), {
    haruna: true,
    name: 'Mt. Haruna',
    blurb: 'Gunma, Japan · the lake, the pass and 30 corners down to Ikaho',
    region: 'Gunma, Japan',
    desc: 'The real mountain behind Akina. Round the crater lake, flat out over the marsh on the road that plays a tune, up to the pass, then 30 numbered corners down: the night-view overlook, the hairpins, the speed bumps and the gutters, to the hot spring town.',
  }),
  dragon: Object.assign(realTrack(DRAGON), {
    name: "Dragon's Tail",
    blurb: '17 km · five roads: the gap, the cliffs, the skyway, the creek, the lake',
    region: 'Mountain pass',
    desc: 'Up to the gap and down the banked corners of the upper Dragon, along the cliff road and down its hairpins, through the tunnel onto the skyway with the valley falling away below, down the creek valley past the rest stop, and along the lake to the bridge. Start at any of the five.',
  }),
  'tunitas-down': Object.assign(realTrack(TUNITAS), {
    name: 'Tunitas Creek',
    blurb: 'California · Skyline ridge down through the redwoods to the coast',
    region: 'California, USA',
    desc: 'Narrow, rail-free and dark under the redwoods, a creek beside you the whole way, then out into golden grass hills and down to the Pacific.',
  }),
  'tunitas-up': Object.assign(realTrack(TUNITAS, true), { name: 'Tunitas Creek (uphill)', hidden: true, best: 'tunitas-down' }),
  'us276-down': Object.assign(realTrack(US276, true), {
    name: 'US-276 Pisgah',
    blurb: 'North Carolina · from the Parkway down past the falls to Brevard',
    region: 'North Carolina, USA',
    desc: 'From the Blue Ridge Parkway overlook down the switchbacks, then along the creek through hardwoods, rhododendron and rock walls, past Looking Glass Falls.',
  }),
  'us276-up': Object.assign(realTrack(US276), { name: 'US-276 Pisgah (uphill)', hidden: true, best: 'us276-down' }),
};
