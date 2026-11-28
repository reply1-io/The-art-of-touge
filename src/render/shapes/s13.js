// Low-poly Nissan Silvia K's coupe (S13, 1991-93, SR20DET), built the same way as the E30 and the
// Civic: cross-sections along the car, a separate glasshouse, flat detail panels and photo decals.
// Body space: +x left, +y up from the ground, +z forward. Real K's dimensions: 4,470 mm long,
// 1,690 wide, 1,290 tall, 2,475 wheelbase, 1,465 / 1,460 track.
// The S13's look: a long, low, flat bonnet and a thin wedge nose with slim projector headlamps,
// a deep body-colour bumper with a wide intake and the indicators in its corners; a steep screen,
// a short roof and a long sloping rear window down to a short, high boot with a lip spoiler; and
// broad tail lamps either side of a dark garnish panel.
import { WHITE, BLACK, TRIM, GLASS, CHROME, UNDER, AMBER, mirror, both, lerpTable } from './poly.js';

export const FRONT_AXLE = 1.22;
export const REAR_AXLE = -1.255;
const WHEEL_R = 0.3;
const ARCH_R = 0.36;
export const NOSE = 2.08; // bottom of the front face (the bumper)
const FACE_BASE_Y = 0.5;
const RAKE = Math.tan((30 * Math.PI) / 180); // the thin lamp band above the bumper leans back a little
export const faceZ = (y) => NOSE - Math.max(0, y - FACE_BASE_Y) * RAKE;
export const TAIL = -2.37;
const RED = [0.85, 0.08, 0.08];
const DARK_RED = [0.3, 0.04, 0.05];
const LENS = [0.86, 0.88, 0.9];
const INK = [0.012, 0.012, 0.014];
const SMOKE = [0.1, 0.1, 0.11];

// Rounded corners in plan: the bumper and lamps wrap round on to the wings.
const HALF_WIDTH = [
  [2.08, 0.7],
  [2.06, 0.76],
  [2.02, 0.8],
  [1.95, 0.83],
  [1.8, 0.842],
  [1.5, 0.845],
  [-1.8, 0.845],
  [-2.2, 0.835],
  [-2.33, 0.82],
  [-2.37, 0.79],
];
const BOTTOM = [
  [2.08, 0.24],
  [1.95, 0.2],
  [1.85, 0.19],
  [-2.1, 0.2],
  [-2.37, 0.26],
];
// Shoulder: low and level along the bonnet, a gentle rise to the high boot.
const BELT = [
  [2.08, 0.6],
  [1.95, 0.63],
  [1.2, 0.74],
  [0.62, 0.82],
  [0.0, 0.85],
  [-1.0, 0.87],
  [-1.6, 0.89],
  [-2.3, 0.9],
  [-2.37, 0.87],
];
// Centreline: the low, flat bonnet; under the glass; the boot lid.
const TOP = [
  [2.08, 0.61],
  [1.95, 0.65],
  [1.2, 0.765],
  [0.62, 0.835],
  [0.0, 0.86],
  [-1.62, 0.92],
  [-2.3, 0.935],
  [-2.37, 0.9],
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

// One cross-section, left side, from the sill up and over to the centreline: smooth slab sides,
// a soft rounded shoulder, and a nearly flat bonnet.
function ring(z) {
  const s = section(z);
  return [
    [s.hw * 0.95, s.bottom, z],
    [s.hw, Math.min(s.rub, s.belt - 0.1), z],
    [s.hw, s.belt - 0.07, z],
    [s.hw * 0.988, s.belt - 0.025, z],
    [s.hw * 0.95, s.belt, z],
    [s.hw * 0.55, s.top - 0.003, z],
    [0, s.top, z],
  ];
}
const RING_N = 7;

// How far forward the body reaches at a given x (the plan view's rounded corners) and height.
function zAtX(ax) {
  if (ax <= lerpTable(HALF_WIDTH, NOSE) * 0.99) return NOSE;
  let lo = 1.2;
  let hi = NOSE;
  for (let k = 0; k < 30; k++) {
    const m = (lo + hi) / 2;
    if (lerpTable(HALF_WIDTH, m) * 0.99 >= ax) lo = m;
    else hi = m;
  }
  return lo;
}
export const frontZ = (x, y) => Math.min(faceZ(y), zAtX(Math.abs(x)));

function shellPolys() {
  const paint = [];
  const trim = [];
  const cabinTop = [];
  const zs = new Set([NOSE, TAIL]);
  for (const t of [HALF_WIDTH, BOTTOM, BELT, TOP]) for (const [z] of t) zs.add(z);
  for (let z = NOSE; z > TAIL; z -= 0.12) zs.add(+z.toFixed(3));
  for (let z = NOSE; z > NOSE - 0.32; z -= 0.02) zs.add(+z.toFixed(3));
  for (const zc of [FRONT_AXLE, REAR_AXLE]) for (let k = 0; k <= 12; k++) zs.add(+(zc - ARCH_R + (2 * ARCH_R * k) / 12).toFixed(3));
  const stations = [...zs].filter((z) => z <= NOSE && z >= TAIL).sort((a, b) => b - a);
  // (Every point is held behind the raked front face.)
  const rings = stations.map((z) => {
    const l = ring(z).map(([x, y, zz]) => [x, y, Math.min(zz, faceZ(y))]);
    return [...l, ...l.slice(0, RING_N - 1).reverse().map(mirror)];
  });
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    // The shell's top under the glasshouse is hidden in the in-car view.
    const inCabin = stations[i] <= SCREEN_BASE_Z && stations[i + 1] >= REAR_BASE_Z;
    for (let k = 0; k < a.length - 1; k++) (inCabin && k >= 4 && k <= 7 ? cabinTop : paint).push({ pts: [a[k], a[k + 1], b[k + 1], b[k]] });
    trim.push({ pts: [a[0], a[a.length - 1], b[b.length - 1], b[0]], color: UNDER, out: [0, -1, 0] });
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
  }
  return { paint, trim, cabinTop };
}

// ---------- Greenhouse: low, long and airy, a steep raked screen, a short roof, a long sloping
// rear window down to the boot, and a body-colour C-pillar sail beside it ----------
const SCREEN_BASE_Z = 0.62;
const SCREEN_TOP_Z = -0.32;
const ROOF_REAR_Z = -0.98;
const REAR_BASE_Z = -1.62; // the rear window meets the boot lid here
const ROOF_Y = 1.29;
const ROOF_HW = 0.6;
const B_PILLAR = [-0.5, -0.56]; // a thin black B-pillar (frameless door glass ahead of it)
const FRAME = 0.03;

function cabinTop(z) {
  if (z >= SCREEN_TOP_Z) {
    const t = (SCREEN_BASE_Z - z) / (SCREEN_BASE_Z - SCREEN_TOP_Z);
    const base = section(SCREEN_BASE_Z).belt;
    return { y: base + (ROOF_Y - base) * (1 - (1 - t) ** 1.35), hw: 0.74 + (ROOF_HW - 0.74) * t };
  }
  if (z >= ROOF_REAR_Z) return { y: ROOF_Y - 0.012 * ((z - (SCREEN_TOP_Z + ROOF_REAR_Z) / 2) / ((SCREEN_TOP_Z - ROOF_REAR_Z) / 2)) ** 2, hw: ROOF_HW };
  const t = (ROOF_REAR_Z - z) / (ROOF_REAR_Z - REAR_BASE_Z);
  const base = section(REAR_BASE_Z).top + 0.005;
  return { y: ROOF_Y - 0.012 - (ROOF_Y - 0.012 - base) * t ** 1.3, hw: ROOF_HW + (0.68 - ROOF_HW) * t };
}

function greenhousePolys() {
  const paint = [];
  const glass = [];
  const trim = [];
  const zs = [0.62, 0.4, 0.15, -0.1, -0.32, -0.5, -0.56, -0.8, -0.98, -1.2, -1.42, -1.62];
  const rings = zs.map((z) => {
    const s = section(z);
    const t = cabinTop(z);
    return { z, lb: [s.hw * 0.945, s.belt, z], lt: [t.hw, t.y, z] };
  });
  const off = (p, dx, dy = 0) => [p[0] + dx, p[1] + dy, p[2]];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    const mid = (a.z + b.z) / 2;
    const screen = mid > SCREEN_TOP_Z;
    const hatch = mid < ROOF_REAR_Z; // the rear window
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
    if (!sail) for (const p of both({ pts: [down(a, band(a)), down(b, band(b)), down(b, band(b) + FRAME), down(a, band(a) + FRAME)], out: [1, 0.2, 0] })) paint.push(p);
    if (screen) for (const p of both({ pts: [off(a.lt, 0, 0.004), off(b.lt, 0, 0.004), off(b.lt, -0.055, 0.004), off(a.lt, -0.055, 0.004)], out: [0, 1, 0.8] })) paint.push(p);
    if (hatch) for (const p of both({ pts: [off(a.lt, 0, 0.004), off(b.lt, 0, 0.004), off(b.lt, -0.05, 0.004), off(a.lt, -0.05, 0.004)], color: BLACK, out: [0, 1, -1.2] })) trim.push(p);
    // Black window seal along the shoulder.
    const up = (g, d) => {
      const L = Math.hypot(g.lb[0] - g.lt[0], g.lb[1] - g.lt[1]);
      const t = Math.min(1, d / L);
      return [g.lb[0] + (g.lt[0] - g.lb[0]) * t + 0.006, g.lb[1] + (g.lt[1] - g.lb[1]) * t, g.z];
    };
    if (!sail) for (const p of both({ pts: [off(a.lb, 0.006), up(a, FRAME), up(b, FRAME), off(b.lb, 0.006)], out: [1, 0.2, 0] })) paint.push(p);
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
  return { paint, glass, trim };
}

// ---------- Details: nose, tail, bumpers, lamps, mirrors ----------
function detailPolys() {
  const trim = [];
  const chrome = [];
  const tail = [];
  const head = [];
  const decals = [];
  const dam = [];
  // A panel on the nose that follows its rounded corners round on to the wings: split into thin
  // strips across x, each laid on the body surface and standing `lift` proud of it.
  const front = (x0, x1, y0, y1, color, list = trim, lift = 0.006) => {
    const n = Math.max(1, Math.ceil(Math.abs(x1 - x0) / 0.025));
    const at = (x, y) => {
      const z = frontZ(x, y);
      // On the wrap the panel stands out sideways, on the face it stands forward.
      const wrap = zAtX(Math.abs(x)) < faceZ(y);
      return wrap ? [x + Math.sign(x) * lift, y, z] : [x, y, z + lift];
    };
    for (let k = 0; k < n; k++) {
      const xa = x0 + ((x1 - x0) * k) / n;
      const xb = x0 + ((x1 - x0) * (k + 1)) / n;
      const xm = Math.abs((xa + xb) / 2);
      const side = Math.sign(xa + xb) || 1;
      const dz = zAtX(xm + 0.01) - zAtX(Math.max(0, xm - 0.01));
      const out = zAtX(xm) < faceZ((y0 + y1) / 2) ? [side * 0.02, 0, -dz] : [0, RAKE * 0.5, 1];
      list.push({ pts: [at(xa, y0), at(xb, y0), at(xb, y1), at(xa, y1)], color, out });
    }
  };
  // Lamp band across the top of the nose, under the bonnet's edge: a smoked housing either side,
  // each with a clear outer lamp and two round projectors toward the middle, and the amber
  // indicators wrapping round the corners. Black grille between the lamps.
  const LY = [0.5, 0.602];
  front(0.27, -0.27, LY[0], LY[1] - 0.006, INK, trim, 0.006);
  for (const side of [1, -1]) {
    front(side * 0.27, side * 0.79, LY[0], LY[1] - 0.004, SMOKE, trim, 0.006);
    front(side * 0.6, side * 0.77, LY[0] + 0.01, LY[1] - 0.014, LENS, head, 0.009);
    front(side * 0.79, side * 0.836, LY[0], LY[1] - 0.004, AMBER, trim, 0.006);
    for (const cx of [0.37, 0.49]) {
      const r = 0.026;
      const cy = (LY[0] + LY[1]) / 2 - 0.003;
      const pts = [];
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const y = cy + Math.sin(a) * r;
        const x = side * (cx + Math.cos(a) * r);
        pts.push([x, y, frontZ(x, y) + 0.01]);
      }
      head.push({ pts, color: LENS, out: [0, RAKE * 0.5, 1] });
    }
  }
  // The body-colour bumper below: a wide low intake, square vents in the corners, small amber
  // reflectors at the top corners and a thin black lip.
  front(0.43, -0.43, 0.27, 0.355, INK);
  for (const y of [0.3, 0.325]) front(0.42, -0.42, y, y + 0.007, TRIM, trim, 0.009);
  for (const side of [1, -1]) {
    front(side * 0.55, side * 0.75, 0.28, 0.37, INK);
    front(side * 0.69, side * 0.79, 0.445, 0.47, AMBER);
  }
  front(0.82, -0.82, 0.235, 0.25, BLACK);
  // Deep body-colour rear bumper.
  const bumper = (z0, z1, y0, y1, hw) => {
    const d = Math.sign(z1);
    const face = (pts, out) => dam.push({ pts, out });
    face([[hw, y0, z1], [hw, y1, z1], [-hw, y1, z1], [-hw, y0, z1]], [0, 0, d]);
    face([[hw, y1, z0], [hw, y1, z1], [-hw, y1, z1], [-hw, y1, z0]], [0, 1, 0]);
    face([[hw, y0, z0], [hw, y0, z1], [-hw, y0, z1], [-hw, y0, z0]], [0, -1, 0]);
    face([[hw, y0, z0], [hw, y1, z0], [hw, y1, z1], [hw, y0, z1]], [1, 0, 0]);
    face([[-hw, y0, z0], [-hw, y1, z0], [-hw, y1, z1], [-hw, y0, z1]], [-1, 0, 0]);
  };
  bumper(TAIL + 0.25, TAIL - 0.04, 0.22, 0.52, 0.835);
  // Tail: broad red lamps either side of a dark ribbed garnish panel across the boot.
  const zt = TAIL - 0.006;
  const rear = (x0, x1, y0, y1, color, list = trim, z = zt) => list.push({ pts: [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], color, out: [0, 0, -1] });
  rear(0.8, -0.8, 0.66, 0.82, BLACK, trim, zt + 0.001);
  for (const side of [1, -1]) {
    rear(side * 0.79, side * 0.36, 0.67, 0.81, RED, tail);
    rear(side * 0.5, side * 0.37, 0.68, 0.72, LENS, trim, zt - 0.001); // reversing lamp
    rear(side * 0.78, side * 0.66, 0.68, 0.72, AMBER, trim, zt - 0.001);
    // The lamps wrap round on to the rear quarters.
    const xq = (z) => side * (lerpTable(HALF_WIDTH, z) + 0.006);
    tail.push({ pts: [[xq(TAIL + 0.04), 0.67, TAIL + 0.04], [xq(TAIL + 0.04), 0.81, TAIL + 0.04], [xq(TAIL + 0.18), 0.81, TAIL + 0.18], [xq(TAIL + 0.18), 0.67, TAIL + 0.18]], color: RED, out: [side, 0, -0.2] });
  }
  rear(0.35, -0.35, 0.67, 0.81, DARK_RED, trim, zt - 0.001);
  for (let y = 0.685; y < 0.8; y += 0.025) rear(0.35, -0.35, y, y + 0.006, [0.12, 0.02, 0.03], trim, zt - 0.002);
  // Boot lip spoiler (the K's S-pack).
  {
    const y = section(TAIL + 0.05).top;
    const z0 = TAIL + 0.12;
    const z1 = TAIL - 0.01;
    for (const pts of [
      [[0.72, y, z0], [-0.72, y, z0], [-0.72, y + 0.045, z1], [0.72, y + 0.045, z1]],
      [[0.72, y + 0.045, z1], [-0.72, y + 0.045, z1], [-0.72, y - 0.01, z1], [0.72, y - 0.01, z1]],
    ])
      dam.push({ pts, out: [0, 0.6, -0.4] });
  }
  // Side indicators, door handles, mirrors.
  for (const side of [1, -1]) {
    trim.push({ pts: [[side * 0.848, 0.74, -0.2], [side * 0.848, 0.76, -0.2], [side * 0.848, 0.76, -0.34], [side * 0.848, 0.74, -0.34]], color: BLACK, out: [side, 0, 0] });
    const x0 = side * 0.78;
    const x1 = side * 0.91;
    const box = [
      [[x0, 0.835, 0.5], [x1, 0.845, 0.48], [x1, 0.905, 0.48], [x0, 0.905, 0.5]],
      [[x0, 0.835, 0.42], [x1, 0.845, 0.42], [x1, 0.905, 0.42], [x0, 0.905, 0.42]],
      [[x1, 0.845, 0.48], [x1, 0.845, 0.42], [x1, 0.905, 0.42], [x1, 0.905, 0.48]],
      [[x0, 0.905, 0.5], [x1, 0.905, 0.48], [x1, 0.905, 0.42], [x0, 0.905, 0.42]],
    ];
    for (const pts of box) trim.push({ pts, color: BLACK });
  }
  return { trim, chrome, tail, head, decals, paint: dam };
}

export function build() {
  return { shell: shellPolys(), cabin: greenhousePolys(), detail: detailPolys() };
}

export const S13_SHAPE = {
  id: 's13',
  build,
  section,
  nose: NOSE,
  tail: TAIL,
  plate: { y: 0.4, z: TAIL - 0.052 }, // in the middle of the rear bumper
  pipe: [-0.5, 0.22, TAIL + 0.12],
  door: -0.15,
};
