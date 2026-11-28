// Low-poly Honda Civic Si hatchback (EF, 1988-91), built the same way as the E30: cross-sections
// along the car for the body, a separate glasshouse, and flat detail panels. Body space as the
// E30's: +x left, +y up from the ground, +z forward. Wheelbase 2.50 m, 3.97 m long, 1.68 m wide,
// 1.33 m tall.
// The EF's look: a low, flat bonnet that runs straight out to a thin nose, slim flush headlamps
// either side of a slot grille, a shoulder line that climbs gently towards the back, a big airy
// glasshouse with thin pillars and a long flat roof, and the chopped Kammback tail with its
// near-upright glass hatch and full-width band of tail lamps.
import { WHITE, BLACK, TRIM, GLASS, CHROME, UNDER, AMBER, mirror, both, lerpTable } from './poly.js';

export const FRONT_AXLE = 1.25;
export const REAR_AXLE = -1.25;
const WHEEL_R = 0.29;
const ARCH_R = 0.355;
export const NOSE = 1.93; // the bottom of the body's front face, just behind the bumper
// Above the bumper the front face leans back at 35 degrees (from upright) up to the bonnet edge:
// the headlamps and grille are set into the slope.
const FACE_BASE_Y = 0.52;
const RAKE = Math.tan((35 * Math.PI) / 180);
export const faceZ = (y) => NOSE - Math.max(0, y - FACE_BASE_Y) * RAKE;
export const TAIL = -1.82; // a short, chopped tail
const RED = [0.85, 0.08, 0.08];
const DARK_RED = [0.42, 0.04, 0.05];
const LENS = [0.86, 0.88, 0.9];
const INK = [0.012, 0.012, 0.014];

// Half width: square, slab sides, rounded off only at the very corners.
const HALF_WIDTH = [
  [1.93, 0.79],
  [1.85, 0.815],
  [1.75, 0.83],
  [1.6, 0.835],
  [-1.55, 0.835],
  [-1.76, 0.83],
  [-1.82, 0.8],
];
// A low, straight sill from end to end: the bumpers come right down at both ends.
const BOTTOM = [
  [1.93, 0.25],
  [1.8, 0.22],
  [-1.7, 0.22],
  [-1.82, 0.27],
];
// Shoulder: a high, straight window line, climbing a little towards the back; the wings run
// almost level out to the nose.
const BELT = [
  [1.93, 0.69],
  [1.8, 0.71],
  [1.3, 0.765],
  [0.86, 0.795],
  [0.0, 0.83],
  [-1.0, 0.845],
  [-1.7, 0.855],
  [-1.78, 0.85],
  [-1.82, 0.82],
];
const TOP = [
  [1.93, 0.7],
  [1.8, 0.722],
  [1.3, 0.78],
  [0.86, 0.81],
  [0.0, 0.835],
  [-1.7, 0.865],
  [-1.78, 0.86],
  [-1.82, 0.83],
];

export function section(z) {
  let bottom = lerpTable(BOTTOM, z);
  for (const zc of [FRONT_AXLE, REAR_AXLE]) {
    const dz = z - zc;
    if (Math.abs(dz) < ARCH_R) bottom = Math.max(bottom, WHEEL_R + Math.sqrt(ARCH_R * ARCH_R - dz * dz));
  }
  const belt = lerpTable(BELT, z);
  return { hw: lerpTable(HALF_WIDTH, z), bottom, belt, top: lerpTable(TOP, z), rub: Math.max(bottom + 0.02, 0.44) };
}

// One cross-section, left side, from the sill up and over to the centreline: straight slab sides
// like the E30's, a crisp shoulder, and a nearly flat bonnet.
function ring(z) {
  const s = section(z);
  return [
    [s.hw * 0.95, s.bottom, z],
    [s.hw, Math.min(s.rub, s.belt - 0.06), z],
    [s.hw, s.belt - 0.04, z],
    [s.hw * 0.975, s.belt, z],
    [s.hw * 0.55, s.top - 0.003, z],
    [0, s.top, z],
  ];
}

function shellPolys() {
  const paint = [];
  const trim = [];
  const cabinTop = [];
  const zs = new Set([NOSE, TAIL]);
  for (const t of [HALF_WIDTH, BOTTOM, BELT, TOP]) for (const [z] of t) zs.add(z);
  for (let z = NOSE; z > TAIL; z -= 0.12) zs.add(+z.toFixed(3));
  for (const zc of [FRONT_AXLE, REAR_AXLE]) for (let k = 0; k <= 12; k++) zs.add(+(zc - ARCH_R + (2 * ARCH_R * k) / 12).toFixed(3));
  const stations = [...zs].filter((z) => z <= NOSE && z >= TAIL).sort((a, b) => b - a);
  // (Every point is held behind the raked front face.)
  const rings = stations.map((z) => {
    const l = ring(z).map(([x, y, zz]) => [x, y, Math.min(zz, faceZ(y))]);
    return [...l, ...l.slice(0, 5).reverse().map(mirror)];
  });
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    // The shell's top under the glasshouse is hidden in the in-car view.
    const inCabin = stations[i] <= SCREEN_BASE_Z && stations[i + 1] >= HATCH_BASE_Z;
    for (let k = 0; k < a.length - 1; k++) (inCabin && k >= 3 && k <= 6 ? cabinTop : paint).push({ pts: [a[k], a[k + 1], b[k + 1], b[k]] });
    trim.push({ pts: [a[0], a[a.length - 1], b[b.length - 1], b[0]], color: UNDER, out: [0, -1, 0] });
    // Wide black rubbing strip along the doors and wings (the EF's is broad and low).
    const s0 = section(stations[i]);
    const s1 = section(stations[i + 1]);
    if (s0.bottom < 0.44 && s1.bottom < 0.44) {
      for (const p of both({
        pts: [
          [s0.hw + 0.006, 0.45, stations[i]],
          [s0.hw + 0.006, 0.52, stations[i]],
          [s1.hw + 0.006, 0.52, stations[i + 1]],
          [s1.hw + 0.006, 0.45, stations[i + 1]],
        ],
        color: TRIM,
        molding: true,
        out: [1, 0, 0],
      }))
        trim.push(p);
    }
  }
  for (const [r, dir] of [
    [rings[0], 1],
    [rings[rings.length - 1], -1],
  ]) {
    const cy = r.reduce((sum, p) => sum + p[1] / r.length, 0);
    const c = [0, cy, dir > 0 ? faceZ(cy) : r[0][2]]; // (the nose cap lies on the raked face)
    const closed = [...r, r[0]];
    for (let k = 0; k < closed.length - 1; k++) paint.push({ pts: [c, closed[k], closed[k + 1]], out: [0, 0, dir] });
  }
  // Wheel-well liners.
  for (const zc of [FRONT_AXLE, REAR_AXLE]) {
    const pts = [];
    for (let k = 0; k <= 12; k++) {
      const an = (Math.PI * k) / 12;
      pts.push([0, WHEEL_R + Math.sin(an) * ARCH_R, zc + Math.cos(an) * ARCH_R]);
    }
    pts.push([0, 0.15, zc - ARCH_R], [0, 0.15, zc + ARCH_R]);
    for (const side of [1, -1]) trim.push({ pts: pts.map((p) => [side * 0.6, p[1], p[2]]), color: UNDER, out: [side, 0, 0] });
    // Body-colour lip round each arch, standing a little proud of the side.
    const lipW = 0.05;
    for (let k = 0; k < 12; k++) {
      const a0 = (Math.PI * k) / 12;
      const a1 = (Math.PI * (k + 1)) / 12;
      const at = (an, r) => [WHEEL_R + Math.sin(an) * r, zc + Math.cos(an) * r];
      const [y0i, z0i] = at(a0, ARCH_R);
      const [y1i, z1i] = at(a1, ARCH_R);
      const [y0o, z0o] = at(a0, ARCH_R + lipW);
      const [y1o, z1o] = at(a1, ARCH_R + lipW);
      const x0 = section(z0o).hw + 0.014;
      const x1 = section(z1o).hw + 0.014;
      for (const side of [1, -1]) {
        paint.push({ pts: [[side * x0, y0i, z0i], [side * x0, y0o, z0o], [side * x1, y1o, z1o], [side * x1, y1i, z1i]], out: [side, 0, 0] });
        // the lip's edge, facing the tyre
        paint.push({ pts: [[side * (x0 - 0.02), y0i, z0i], [side * x0, y0i, z0i], [side * x1, y1i, z1i], [side * (x1 - 0.02), y1i, z1i]], out: [0, -Math.sin((a0 + a1) / 2), -Math.cos((a0 + a1) / 2)] });
      }
    }
  }
  return { paint, trim, cabinTop };
}

// ---------- Greenhouse: big glass, thin pillars, long flat roof, upright glass hatch ----------
const SCREEN_BASE_Z = 0.86;
const SCREEN_TOP_Z = 0.0;
const ROOF_REAR_Z = -1.42; // a long roof, then the near-upright hatch
const HATCH_BASE_Z = -1.76;
const ROOF_Y = 1.33;
const ROOF_HW = 0.61;
const B_PILLAR = [-0.43, -0.57]; // a broad black B-pillar
const FRAME = 0.035; // black frame round the side glass

function cabinTop(z) {
  if (z >= SCREEN_TOP_Z) {
    const t = (SCREEN_BASE_Z - z) / (SCREEN_BASE_Z - SCREEN_TOP_Z);
    const base = section(SCREEN_BASE_Z).belt;
    return { y: base + (ROOF_Y - base) * t, hw: 0.72 + (ROOF_HW - 0.72) * t };
  }
  if (z >= ROOF_REAR_Z) return { y: ROOF_Y, hw: ROOF_HW };
  // The hatch: a short, steep fall to the deck.
  const t = (ROOF_REAR_Z - z) / (ROOF_REAR_Z - HATCH_BASE_Z);
  const base = section(HATCH_BASE_Z).belt + 0.02;
  return { y: ROOF_Y - (ROOF_Y - base) * t, hw: ROOF_HW + (0.7 - ROOF_HW) * t };
}

function greenhousePolys() {
  const paint = [];
  const glass = [];
  const trim = [];
  const zs = [0.86, 0.6, 0.3, 0.0, -0.43, -0.57, -0.8, -1.1, -1.42, -1.6, -1.76];
  const rings = zs.map((z) => {
    const s = section(z);
    const t = cabinTop(z);
    return { z, lb: [s.hw * 0.96, s.belt, z], lt: [t.hw, t.y, z] };
  });
  const off = (p, dx, dy = 0) => [p[0] + dx, p[1] + dy, p[2]];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    const mid = (a.z + b.z) / 2;
    const screen = mid > SCREEN_TOP_Z;
    const hatch = mid < ROOF_REAR_Z;
    const bPillar = mid < B_PILLAR[0] && mid > B_PILLAR[1];
    // Behind the C-pillar the sides close in body colour round the top of the hatch.
    const sail = hatch;
    const pillar = bPillar;
    for (const p of both({ pts: [a.lb, a.lt, b.lt, b.lb], color: pillar ? BLACK : sail ? WHITE : GLASS })) (pillar ? trim : sail ? paint : glass).push(p);
    const top = { pts: [a.lt, mirror(a.lt), mirror(b.lt), b.lt], color: screen || hatch ? GLASS : WHITE, out: [0, 1, screen ? 0.8 : hatch ? -1.2 : 0] };
    (screen || hatch ? glass : paint).push(top);
    // A broad body-colour band along the roof edge and down the A-pillars, then a black frame
    // round the side glass inside it.
    // (Points on the side glass, d metres down from its top edge, standing just proud of it.)
    const down = (g, d) => {
      const L = Math.hypot(g.lb[0] - g.lt[0], g.lb[1] - g.lt[1]);
      const t = Math.min(1, d / L);
      return [g.lt[0] + (g.lb[0] - g.lt[0]) * t + 0.006, g.lt[1] + (g.lb[1] - g.lt[1]) * t, g.z];
    };
    // (twice as broad down the A-pillars)
    const band = () => 0.065;
    for (const p of both({ pts: [off(a.lt, 0.006), off(b.lt, 0.006), down(b, band(b)), down(a, band(a))], out: [1, 0.3, 0] })) paint.push(p);
    if (!sail) for (const p of both({ pts: [down(a, band(a)), down(b, band(b)), down(b, band(b) + FRAME), down(a, band(a) + FRAME)], color: BLACK, out: [1, 0.2, 0] })) trim.push(p);
    if (screen) for (const p of both({ pts: [off(a.lt, 0, 0.004), off(b.lt, 0, 0.004), off(b.lt, -0.055, 0.004), off(a.lt, -0.055, 0.004)], out: [0, 1, 0.8] })) paint.push(p);
    if (hatch) for (const p of both({ pts: [off(a.lt, 0, 0.004), off(b.lt, 0, 0.004), off(b.lt, -0.05, 0.004), off(a.lt, -0.05, 0.004)], color: BLACK, out: [0, 1, -1.2] })) trim.push(p);
    // Black window seal along the shoulder.
    const up = (g, d) => {
      const L = Math.hypot(g.lb[0] - g.lt[0], g.lb[1] - g.lt[1]);
      const t = Math.min(1, d / L);
      return [g.lb[0] + (g.lt[0] - g.lb[0]) * t + 0.006, g.lb[1] + (g.lt[1] - g.lb[1]) * t, g.z];
    };
    if (!sail) for (const p of both({ pts: [off(a.lb, 0.006), up(a, FRAME), up(b, FRAME), off(b.lb, 0.006)], color: BLACK, out: [1, 0.2, 0] })) trim.push(p);
  }
  // Black frame up the back edge of the rear side window, and the thick body-colour pillar
  // behind it running down to the tail.
  {
    const g = rings.find((q) => q.z === ROOF_REAR_Z);
    const h = rings[rings.indexOf(g) - 1];
    const k = (FRAME + 0.01) / (h.z - g.z);
    const at = (q, t) => [q[0] + 0.008, q[1], q[2] + t];
    const mixTop = [g.lt[0] + (h.lt[0] - g.lt[0]) * k + 0.008, g.lt[1] + (h.lt[1] - g.lt[1]) * k, g.z + FRAME + 0.01];
    const mixBot = [g.lb[0] + (h.lb[0] - g.lb[0]) * k + 0.008, g.lb[1] + (h.lb[1] - g.lb[1]) * k, g.z + FRAME + 0.01];
    for (const p of both({ pts: [at(g.lt, 0), at(g.lb, 0), mixBot, mixTop], color: BLACK, out: [1, 0, 0] })) trim.push(p);
  }
  // A small roof spoiler lip over the top of the hatch glass (the Si's).
  const r = rings.find((g) => g.z === ROOF_REAR_Z);
  const lz = ROOF_REAR_Z - 0.13;
  const tip = [r.lt[0] - 0.01, ROOF_Y + 0.015, lz];
  paint.push({ pts: [r.lt, mirror(r.lt), mirror(tip), tip], out: [0, 1, -0.2] });
  const under = [r.lt[0] - 0.01, ROOF_Y - 0.06, ROOF_REAR_Z - 0.05];
  paint.push({ pts: [tip, mirror(tip), mirror(under), under], out: [0, -0.3, -1] });
  for (const sd of [1, -1]) paint.push({ pts: [[sd * r.lt[0], r.lt[1], r.lt[2]], [sd * tip[0], tip[1], tip[2]], [sd * under[0], under[1], under[2]]], out: [sd, 0, 0] });
  return { paint, glass, trim };
}

// ---------- Details: nose, tail, bumpers, lamps, mirrors ----------
// Flush headlamps: [x outer, x inner, y bottom, y top] each side of the grille.
// Headlamps: [x outer, x inner (top), y bottom, y top]; the inner end leans out towards the top
// (the lamp is a little wider along its bottom edge), by LAMP_LEAN.
const LAMP = [0.8, 0.4, 0.555, 0.685];
const LAMP_LEAN = 0.05;

function detailPolys() {
  const trim = [];
  const chrome = [];
  const tail = [];
  const head = [];
  const grille = []; // textured with slats
  const decals = []; // photo-textured panels (lamps, vents)
  const zn = NOSE + 0.006;
  // A panel on the nose: on the raked face (z is how far it stands proud, as an offset from NOSE).
  const front = (x0, x1, y0, y1, color, list = trim, z = zn) => {
    const d = z - NOSE;
    list.push({ pts: [[x0, y0, faceZ(y0) + d], [x1, y0, faceZ(y0) + d], [x1, y1, faceZ(y1) + d], [x0, y1, faceZ(y1) + d]], color, out: [0, RAKE, 1] });
  };
  // Any four-cornered panel on the raked face: [[x, y], ...].
  const quad = (xy, color, list = trim, z = zn) => {
    const d = z - NOSE;
    list.push({ pts: xy.map(([x, y]) => [x, y, faceZ(y) + d]), color, out: [0, RAKE, 1] });
  };
  // The nose between the lamps is plain body colour (no grille), with the Honda badge in the
  // middle; the big clear lamps sit either side, each with a thin divider near its outer end.
  for (const side of [1, -1]) {
    const [xo, xi, y0, y1] = LAMP;
    // The photo of the real lamp: its slanted inner end on the left of the picture.
    const pz = (y) => faceZ(y) + 0.008;
    const inB = xi - LAMP_LEAN;
    const u = (x) => (Math.abs(x) - inB) / (xo - inB);
    const P = [[side * xo, y0], [side * inB, y0], [side * xi, y1], [side * xo, y1]];
    decals.push({ tex: 'civic_head', lamp: 'head', pts: P.map(([x, y]) => [x, y, pz(y)]), uv: P.map(([x, y]) => [u(x), (y - y0) / (y1 - y0)]) });
  }
  // The "H" badge: an outlined box with the H inside.
  const bx = 0.042;
  const by0 = 0.6;
  const by1 = 0.655;
  const t = 0.006;
  front(bx, -bx, by0, by0 + t, CHROME, chrome, zn + 0.004);
  front(bx, -bx, by1 - t, by1, CHROME, chrome, zn + 0.004);
  front(bx, bx - t, by0, by1, CHROME, chrome, zn + 0.004);
  front(-bx + t, -bx, by0, by1, CHROME, chrome, zn + 0.004);
  front(0.022, 0.014, by0 + 0.012, by1 - 0.012, CHROME, chrome, zn + 0.005);
  front(-0.014, -0.022, by0 + 0.012, by1 - 0.012, CHROME, chrome, zn + 0.005);
  front(0.022, -0.022, (by0 + by1) / 2 - 0.003, (by0 + by1) / 2 + 0.003, CHROME, chrome, zn + 0.005);
  // Body-colour bumpers with a broad black strip, wrapping round the corners.
  const dam = [];
  const bumper = (z0, z1, y0, y1, hw, gap = 0) => {
    const d = Math.sign(z1);
    const face = (pts, out) => dam.push({ pts, out });
    face([[hw, y0, z1], [hw, y1, z1], [-hw, y1, z1], [-hw, y0, z1]], [0, 0, d]);
    face([[hw, y1, z0], [hw, y1, z1], [-hw, y1, z1], [-hw, y1, z0]], [0, 1, 0]);
    face([[hw, y0, z0], [hw, y0, z1], [-hw, y0, z1], [-hw, y0, z0]], [0, -1, 0]);
    face([[hw, y0, z0], [hw, y1, z0], [hw, y1, z1], [hw, y0, z1]], [1, 0, 0]);
    face([[-hw, y0, z0], [-hw, y1, z0], [-hw, y1, z1], [-hw, y0, z1]], [-1, 0, 0]);
    // (gap: the strip stops either side of a plate recess in the middle)
    for (const [xa, xb] of gap ? [[hw, gap], [-gap, -hw]] : [[hw, -hw]])
      trim.push({ pts: [[xa, y1 - 0.075, z1 + d * 0.004], [xa, y1 - 0.025, z1 + d * 0.004], [xb, y1 - 0.025, z1 + d * 0.004], [xb, y1 - 0.075, z1 + d * 0.004]], color: TRIM, out: [0, 0, d], molding: true });
    // ...and round the corners on to the sides, lined up with the strip down the doors.
    for (const sd of [1, -1]) trim.push({ pts: [[sd * (hw + 0.004), 0.45, z0], [sd * (hw + 0.004), 0.52, z0], [sd * (hw + 0.004), 0.52, z1], [sd * (hw + 0.004), 0.45, z1]], color: TRIM, out: [sd, 0, 0], molding: true });
  };
  bumper(NOSE - 0.2, NOSE + 0.025, 0.19, 0.52, 0.83); // deep, down to a low chin
  bumper(TAIL + 0.22, TAIL - 0.04, 0.27, 0.53, 0.83, 0.235);
  {
    const zb = TAIL - 0.044;
    const back = (x0, x1, y0, y1, color) => trim.push({ pts: [[x0, y0, zb], [x1, y0, zb], [x1, y1, zb], [x0, y1, zb]], color, out: [0, 0, -1] });
    // The plate recess in the middle of the bumper's top, in shadow, and a fine groove lower
    // down either side of the plate.
    back(0.235, -0.235, 0.45, 0.53, [0.16, 0.04, 0.035]);
    for (const side of [1, -1]) back(side * 0.83, side * 0.25, 0.35, 0.37, [0.3, 0.05, 0.04]);
  }
  // Under the front bumper: a wide black intake and a lip.
  // In the bumper under the strip: a wide black intake, narrowing a little at the bottom, with a
  // grey-lensed lamp either side of it.
  {
    const zb = NOSE + 0.029;
    const V = [[0.55, 0.4], [-0.55, 0.4], [-0.52, 0.27], [0.52, 0.27]];
    decals.push({ tex: 'civic_vent', pts: V.map(([x, y]) => [x, y, zb]), uv: V.map(([x, y]) => [(0.55 - x) / 1.1, (y - 0.27) / 0.13]) });
    // Amber-and-clear bumper lamps, the amber end outermost.
    for (const side of [1, -1]) {
      const C = [[side * 0.79, 0.34], [side * 0.56, 0.34], [side * 0.56, 0.395], [side * 0.79, 0.395]];
      decals.push({ tex: 'civic_corner', pts: C.map(([x, y]) => [x, y, zb + 0.001]), uv: C.map(([x, y]) => [(0.79 - Math.abs(x)) / 0.23, (y - 0.34) / 0.055]) });
    }
  }
  // Tail: a band of lamps across the bottom of the hatch in a thin black surround. Each outer
  // lamp is red with a darker block in it and a clear reversing lamp at its inner end; between
  // them a bright red reflector panel with CIVIC across it.
  const zt = TAIL - 0.006;
  const rear = (x0, x1, y0, y1, color, list = trim, z = zt) => list.push({ pts: [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], color, out: [0, 0, -1] });
  // The whole band is one photo of the real lamps and centre panel (CIVIC across the middle):
  // from behind, the car's left (+x) is on the left of the picture.
  {
    const z = zt - 0.002;
    const B = [[0.8, 0.638], [-0.8, 0.638], [-0.8, 0.782], [0.8, 0.782]];
    decals.push({ tex: 'civic_tail', glow: 'civic_tail_glow', lamp: 'tail', pts: B.map(([x, y]) => [x, y, z]), uv: B.map(([x, y]) => [(0.8 - x) / 1.6, (y - 0.638) / 0.144]) });
  }
  for (const side of [1, -1]) {
    // The lamps wrap round on to the rear quarters.
    const xq = (z) => side * (lerpTable(HALF_WIDTH, z) + 0.006);
    tail.push({ pts: [[xq(TAIL + 0.03), 0.648, TAIL + 0.03], [xq(TAIL + 0.03), 0.772, TAIL + 0.03], [xq(TAIL + 0.21), 0.772, TAIL + 0.21], [xq(TAIL + 0.21), 0.648, TAIL + 0.21]], color: RED, out: [side, 0, -0.2] });
  }
  // Side markers, door handles, mirrors.
  for (const side of [1, -1]) {
    // The headlamp wraps round from the nose on to the front wing: a clear lens on the side.
    const xf = (z) => side * (lerpTable(HALF_WIDTH, z) + 0.004);
    const [, , ly0, ly1] = LAMP;
    const lo = ly0 + 0.006;
    const hi = ly1 - 0.006;
    const back = faceZ(hi) - 0.2;
    // The same lens picture as the headlamp, in amber, in short pieces each following the
    // wing's own curve and standing clear of it (the front piece cut on the slope of the nose).
    const wx = (z) => side * (lerpTable(HALF_WIDTH, z) + 0.01);
    const zFront = faceZ(hi);
    const span = zFront - back;
    const uOf = (z) => (zFront - z) / span; // 0 at the nose, 1 at the back end
    const vOf = (y) => (y - lo) / (hi - lo);
    const steps = 6;
    for (let k = 0; k < steps; k++) {
      const za = back + (span * k) / steps;
      const zb = back + (span * (k + 1)) / steps;
      const P = [[wx(za), lo, za], [wx(za), hi, za], [wx(zb), hi, zb], [wx(zb), lo, zb]];
      decals.push({ tex: 'civic_head_amber', lamp: 'head', pts: P, uv: P.map(([, y, z]) => [uOf(z), vOf(y)]) });
    }
    const zl = faceZ(lo) + 0.004;
    const T = [[wx(zFront), lo, zFront], [wx(zFront), hi, zFront], [wx(zl), lo, zl], [wx(zl), lo, zl]];
    decals.push({ tex: 'civic_head_amber', lamp: 'head', pts: T, uv: T.map(([, y, z]) => [Math.max(0, uOf(z)), vOf(y)]) });
    trim.push({ pts: [[side * 0.834, 0.69, -0.05], [side * 0.834, 0.71, -0.05], [side * 0.834, 0.71, -0.2], [side * 0.834, 0.69, -0.2]], color: BLACK, out: [side, 0, 0] });
    // Black door mirrors at the front corner of the door glass.
    const x0 = side * 0.76;
    const x1 = side * 0.93;
    const box = [
      [[x0, 0.79, 0.74], [x1, 0.8, 0.71], [x1, 0.89, 0.71], [x0, 0.89, 0.74]],
      [[x0, 0.79, 0.63], [x1, 0.8, 0.63], [x1, 0.89, 0.63], [x0, 0.89, 0.63]],
      [[x1, 0.8, 0.71], [x1, 0.8, 0.63], [x1, 0.89, 0.63], [x1, 0.89, 0.71]],
      [[x0, 0.89, 0.74], [x1, 0.89, 0.71], [x1, 0.89, 0.63], [x0, 0.89, 0.63]],
    ];
    for (const pts of box) trim.push({ pts, color: BLACK });
  }
  return { trim, chrome, tail, head, grille, decals, paint: dam };
}

export function build() {
  return { shell: shellPolys(), cabin: greenhousePolys(), detail: detailPolys() };
}

export const CIVIC_SHAPE = {
  id: 'civic',
  build,
  section,
  nose: NOSE,
  tail: TAIL,
  plate: { y: 0.37, z: TAIL - 0.05 }, // low in the middle of the rear bumper
  pipe: [0.56, 0.24, TAIL + 0.1], // under the left-hand corner
  door: -0.1,
};
