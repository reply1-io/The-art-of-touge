// Low-poly Nissan Silvia K's coupe (S13, 1991-93, SR20DET), built the same way as the E30 and the
// Civic: cross-sections along the car, a separate glasshouse, flat detail panels and photo decals.
// Body space: +x left, +y up from the ground, +z forward. Real K's dimensions: 4,470 mm long,
// 1,690 wide, 1,290 tall, 2,475 wheelbase, 1,465 / 1,460 track.
// The S13's look: a long, low, flat bonnet and a thin wedge nose with slim projector headlamps,
// a deep body-colour bumper with a wide intake and the indicators in its corners; a steep screen,
// a short roof and a long sloping rear window down to a short, high boot with a lip spoiler; and
// broad tail lamps either side of a dark garnish panel.
import { WHITE, BLACK, TRIM, CHROME, UNDER, AMBER, mirror, both, lerpTable } from './poly.js';

export const FRONT_AXLE = 1.22;
export const REAR_AXLE = -1.255;
const WHEEL_R = 0.3;
const ARCH_R = 0.36;
// The side silhouette is traced from Brennon's drawing of the car (wheel centres lined up, so
// 1 m = 469 px): the nose juts forward at bumper height, leans back up to the lamps under the
// bonnet's edge and tucks under below.
export const NOSE = 2.063; // the nose's furthest point, at bumper height
const FACE_BASE_Y = 0.366;
const RAKE = 0.49; // the face above leans back up to the lamps
const TUCK = 0.27; // and the bumper tucks under below
export const faceZ = (y) => NOSE - Math.max(0, y - FACE_BASE_Y) * RAKE - Math.max(0, FACE_BASE_Y - y) * TUCK;
export const TAIL = -2.29;
const RED = [0.85, 0.08, 0.08];
const DARK_RED = [0.3, 0.04, 0.05];
const LENS = [0.86, 0.88, 0.9];
const INK = [0.012, 0.012, 0.014];
const SMOKE = [0.1, 0.1, 0.11];
const GLASS = [0.06, 0.07, 0.09]; // dark tinted glass
const SCREEN = [0.42, 0.42, 0.41]; // the windscreen catches the light
const HOUSING = [0.5, 0.52, 0.55]; // light grey headlamp housings

// Rounded corners in plan: the bumper and lamps wrap round on to the wings.
const HALF_WIDTH = [
  [2.063, 0.77],
  [2.043, 0.815],
  [2.0, 0.835],
  [1.95, 0.843],
  [1.5, 0.845],
  [-1.8, 0.845],
  [-2.1, 0.835],
  [-2.25, 0.82],
  [-2.29, 0.79],
];
// Deep sills, and the body's underside rising behind the rear wheels to a high rear bumper.
const BOTTOM = [
  [2.063, 0.17],
  [1.95, 0.135],
  [1.6, 0.135],
  [-1.6, 0.135],
  [-1.9, 0.22],
  [-2.29, 0.28],
];
// Shoulder: the bonnet slopes down to the nose, then a gentle rise to the boot.
const BELT = [
  [2.063, 0.575],
  [1.956, 0.58],
  [1.828, 0.62],
  [1.593, 0.68],
  [1.273, 0.745],
  [0.76, 0.815],
  [0.0, 0.84],
  [-1.0, 0.865],
  [-1.6, 0.88],
  [-2.24, 0.885],
  [-2.29, 0.86],
];
// Centreline, as traced: bonnet down to the nose, under the glass, the boot lid.
const TOP = [
  [2.063, 0.588],
  [1.956, 0.59],
  [1.828, 0.632],
  [1.593, 0.696],
  [1.273, 0.76],
  [0.76, 0.83],
  [0.0, 0.86],
  [-1.6, 0.9],
  [-2.24, 0.905],
  [-2.29, 0.88],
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
const SCREEN_BASE_Z = 0.76;
const SCREEN_TOP_Z = 0.06;
const ROOF_REAR_Z = -0.95;
const REAR_BASE_Z = -1.6; // the rear window meets the boot lid here
const ROOF_Y = 1.235;
const ROOF_HW = 0.68;
const B_PILLAR = [-0.5, -0.56]; // a thin black B-pillar (frameless door glass ahead of it)
const FRAME = 0.03;

// Roof line traced from the drawing: a straight raked screen, a smooth arc over the top, and the
// C-pillar sloping down to the boot.
const ROOF_LINE = [
  [0.76, 0.83],
  [0.057, 1.21],
  [-0.05, 1.23],
  [-0.2, 1.238],
  [-0.75, 1.235],
  [-0.9, 1.222],
  [-1.0, 1.2],
  [-1.07, 1.18],
  [-1.29, 1.08],
  [-1.5, 0.96],
  [-1.6, 0.905],
];
const GLASS_REAR_Z = -1.12; // the side glass runs back into the C-pillar to here

function cabinTop(z) {
  const y = lerpTable(ROOF_LINE, z);
  if (z >= SCREEN_TOP_Z) return { y, hw: 0.76 + (ROOF_HW - 0.76) * ((SCREEN_BASE_Z - z) / (SCREEN_BASE_Z - SCREEN_TOP_Z)) };
  if (z >= ROOF_REAR_Z) return { y, hw: ROOF_HW };
  return { y, hw: ROOF_HW + (0.74 - ROOF_HW) * ((ROOF_REAR_Z - z) / (ROOF_REAR_Z - REAR_BASE_Z)) };
}

function greenhousePolys() {
  const paint = [];
  const glass = [];
  const trim = [];
  const zs = [0.76, 0.55, 0.35, 0.2, 0.057, -0.05, -0.2, -0.5, -0.56, -0.75, -0.9, -0.95, -1.0, -1.07, -1.12, -1.29, -1.45, -1.6];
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
    const sail = mid < GLASS_REAR_Z;
    const pillar = bPillar;
    for (const p of both({ pts: [a.lb, a.lt, b.lt, b.lb], color: pillar ? BLACK : sail ? WHITE : GLASS })) (pillar ? trim : sail ? paint : glass).push(p);
    const top = { pts: [a.lt, mirror(a.lt), mirror(b.lt), b.lt], color: screen ? SCREEN : hatch ? GLASS : WHITE, out: [0, 1, screen ? 0.8 : hatch ? -1.2 : 0] };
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
    const g = rings.find((q) => q.z === GLASS_REAR_Z);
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
  const LY = [0.485, 0.58];
  front(0.33, -0.33, LY[0], LY[1] - 0.006, INK, trim, 0.006);
  for (const side of [1, -1]) {
    front(side * 0.33, side * 0.79, LY[0], LY[1] - 0.004, HOUSING, trim, 0.006);
    front(side * 0.66, side * 0.78, LY[0] + 0.012, LY[1] - 0.016, LENS, head, 0.009);
    front(side * 0.79, side * 0.836, LY[0], LY[1] - 0.004, AMBER, trim, 0.006);
    for (const cx of [0.47, 0.58]) {
      const r = 0.03;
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
  front(0.5, -0.5, 0.26, 0.35, INK);
  for (const y of [0.29, 0.315]) front(0.49, -0.49, y, y + 0.007, TRIM, trim, 0.009);
  for (const side of [1, -1]) {
    front(side * 0.58, side * 0.77, 0.27, 0.37, INK);
    front(side * 0.66, side * 0.76, 0.395, 0.415, AMBER);
  }
  front(0.8, -0.8, 0.16, 0.175, BLACK);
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
    tail.push({ pts: [[xq(TAIL + 0.04), 0.67, TAIL + 0.04], [xq(TAIL + 0.04), 0.81, TAIL + 0.04], [xq(TAIL + 0.12), 0.81, TAIL + 0.12], [xq(TAIL + 0.12), 0.67, TAIL + 0.12]], color: RED, out: [side, 0, -0.2] });
    // Red-orange side marker on the rear quarter.
    trim.push({ pts: [[xq(TAIL + 0.13), 0.675, TAIL + 0.13], [xq(TAIL + 0.13), 0.79, TAIL + 0.13], [xq(TAIL + 0.26), 0.79, TAIL + 0.26], [xq(TAIL + 0.26), 0.675, TAIL + 0.26]], color: [0.7, 0.2, 0.06], out: [side, 0, 0] });
    // Body lines: the crease along the rear quarter into the bumper, and the two lines along
    // the front bumper's side.
    const line = (z0, z1, y, list = trim) => {
      const xs = (z) => side * (lerpTable(HALF_WIDTH, z) + 0.005);
      const n = Math.ceil(Math.abs(z1 - z0) / 0.08);
      for (let k = 0; k < n; k++) {
        const za = z0 + ((z1 - z0) * k) / n;
        const zb = z0 + ((z1 - z0) * (k + 1)) / n;
        list.push({ pts: [[xs(za), y, za], [xs(zb), y, zb], [xs(zb), y + 0.012, zb], [xs(za), y + 0.012, za]], color: INK, out: [side, 0, 0] });
      }
    };
    line(REAR_AXLE - 0.37, TAIL + 0.02, 0.465);
    line(FRONT_AXLE + 0.37, 2.0, FACE_BASE_Y - 0.006);
    line(FRONT_AXLE + 0.37, 1.97, 0.175);
    // The headlamp wraps round the corner on to the wing: grey housing, amber at its back end.
    const xs = (z) => side * (lerpTable(HALF_WIDTH, z) + 0.008);
    const lamp = (z0, z1, color) => trim.push({ pts: [[xs(z0), LY[0], z0], [xs(z1), LY[0], z1], [xs(z1), LY[1], z1], [xs(z0), LY[1], z0]], color, out: [side, 0, 0.1] });
    lamp(1.72, 1.83, AMBER);
    lamp(1.83, 1.96, HOUSING);
  }
  rear(0.35, -0.35, 0.67, 0.81, DARK_RED, trim, zt - 0.001);
  for (let y = 0.685; y < 0.8; y += 0.025) rear(0.35, -0.35, y, y + 0.006, [0.12, 0.02, 0.03], trim, zt - 0.002);
  // Side indicators, door handles, mirrors.
  for (const side of [1, -1]) {
    trim.push({ pts: [[side * 0.848, 0.7, -0.2], [side * 0.848, 0.715, -0.2], [side * 0.848, 0.715, -0.34], [side * 0.848, 0.7, -0.34]], color: BLACK, out: [side, 0, 0] });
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
