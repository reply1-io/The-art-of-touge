// Low-poly Nissan Silvia K's coupe (S13, 1991-93, SR20DET), built the same way as the E30 and the
// Civic: cross-sections along the car, a separate glasshouse, flat detail panels and photo decals.
// Body space: +x left, +y up from the ground, +z forward. Real K's dimensions: 4,470 mm long,
// 1,690 wide, 1,290 tall, 2,475 wheelbase, 1,465 / 1,460 track.
// The S13's look: a long, low, flat bonnet and a thin wedge nose with slim projector headlamps,
// a deep body-colour bumper with a wide intake and the indicators in its corners; a steep screen,
// a short roof and a long sloping rear window down to a short, high boot with a lip spoiler; and
// broad tail lamps either side of a dark garnish panel.
import { WHITE, BLACK, TRIM, CHROME, UNDER, AMBER, GLASS, mirror, both, lerpTable } from './poly.js';

export const FRONT_AXLE = 1.22;
export const REAR_AXLE = -1.255;
const WHEEL_R = 0.3;
const ARCH_R = 0.34; // round wheel arches: a circle about each hub, straight down to the sill below it
const RAKE = 0.4; // (how far the lamp band's normals tip up)
// The side silhouette is traced exactly from Brennon's black silhouette drawing: its two wheel-
// centre dots are put on the axles (1 m = 423 px), and every outline below is sampled from it.
export const NOSE = 1.7950; // the flat nose
export const TAIL = -1.8975; // the flat tail
// Boxed-off ends: a flat, upright nose and tail.
export const faceZ = () => NOSE;
export const rearZ = () => TAIL;
export const TAIL_FACE = rearZ(0.7); // the upper tail panel, where the lamps sit
const RED = [0.85, 0.08, 0.08];
const DARK_RED = [0.3, 0.04, 0.05];
const LENS = [0.86, 0.88, 0.9];
const INK = [0.012, 0.012, 0.014];
const SMOKE = [0.1, 0.1, 0.11];
const SCREEN = GLASS; // (the same glass all round, as on the other cars)
const HOUSING = [0.5, 0.52, 0.55]; // light grey headlamp housings

// Rounded corners in plan: the bumper and lamps wrap round on to the wings.
const HALF_WIDTH = [
  [1.7950, 0.800],
  [1.7800, 0.835],
  [1.7350, 0.845],
  [-1.6975, 0.845],
  [-1.8375, 0.845],
  [-1.8825, 0.835],
  [-1.8975, 0.800],
];
// Underside, as traced, including the wheel arches' outline.
const BOTTOM = [
  [1.7950, 0.110],
  [1.7750, 0.110],
  [1.7550, 0.110],
  [1.7350, 0.110],
  [1.7150, 0.110],
  [1.6950, 0.110],
  [1.6750, 0.110],
  [1.6550, 0.110],
  [1.6350, 0.110],
  [1.6150, 0.110],
  [1.5950, 0.110],
  [1.5750, 0.109],
  [1.5500, 0.108],
  [1.5100, 0.107],
  [1.4700, 0.105],
  [1.4300, 0.104],
  [1.3900, 0.103],
  [1.3500, 0.102],
  [1.3100, 0.100],
  [1.2700, 0.099],
  [1.2300, 0.098],
  [1.1900, 0.097],
  [1.1500, 0.095],
  [1.1100, 0.094],
  [1.0700, 0.093],
  [1.0300, 0.092],
  [0.9900, 0.090],
  [0.9500, 0.089],
  [0.9100, 0.088],
  [0.8700, 0.087],
  [0.8300, 0.085],
  [0.7900, 0.085],
  [0.7500, 0.085],
  [0.7100, 0.085],
  [0.6800, 0.085],
  [0.6700, 0.085],
  [0.6300, 0.084],
  [0.5900, 0.084],
  [0.5500, 0.084],
  [0.5100, 0.084],
  [0.4700, 0.084],
  [0.4300, 0.084],
  [0.3900, 0.084],
  [0.3500, 0.084],
  [0.3100, 0.083],
  [0.2700, 0.083],
  [0.2300, 0.083],
  [0.1900, 0.083],
  [0.1500, 0.083],
  [0.1100, 0.083],
  [0.0700, 0.083],
  [0.0300, 0.083],
  [-0.0100, 0.083],
  [-0.0500, 0.082],
  [-0.0900, 0.082],
  [-0.1300, 0.082],
  [-0.1700, 0.082],
  [-0.2100, 0.082],
  [-0.2500, 0.082],
  [-0.2900, 0.082],
  [-0.3300, 0.082],
  [-0.3700, 0.081],
  [-0.4100, 0.081],
  [-0.4500, 0.081],
  [-0.4900, 0.081],
  [-0.5300, 0.081],
  [-0.5700, 0.081],
  [-0.6100, 0.081],
  [-0.6500, 0.081],
  [-0.6900, 0.081],
  [-0.7300, 0.080],
  [-0.7700, 0.080],
  [-0.8100, 0.080],
  [-0.8500, 0.080],
  [-0.8900, 0.084],
  [-0.9300, 0.090],
  [-0.9700, 0.095],
  [-1.0100, 0.101],
  [-1.0500, 0.106],
  [-1.0900, 0.112],
  [-1.1300, 0.117],
  [-1.1700, 0.123],
  [-1.2100, 0.128],
  [-1.2500, 0.134],
  [-1.2900, 0.139],
  [-1.3300, 0.145],
  [-1.3700, 0.150],
  [-1.4100, 0.156],
  [-1.4500, 0.161],
  [-1.4900, 0.167],
  [-1.5300, 0.172],
  [-1.5700, 0.178],
  [-1.5800, 0.179],
  [-1.5810, 0.179],
  [-1.6025, 0.183],
  [-1.6225, 0.189],
  [-1.6425, 0.190],
  [-1.6625, 0.190],
  [-1.6825, 0.190],
  [-1.7025, 0.190],
  [-1.7225, 0.190],
  [-1.7425, 0.190],
  [-1.7625, 0.190],
  [-1.7825, 0.190],
  [-1.8025, 0.190],
  [-1.8225, 0.190],
  [-1.8425, 0.190],
  [-1.8625, 0.190],
  [-1.8825, 0.190],
  [-1.8975, 0.190],
];
// Shoulder: just under the top line along the bonnet and boot; the window line under the glass.
const BELT = [
  [1.7950, 0.580],
  [1.7750, 0.592],
  [1.7550, 0.604],
  [1.7350, 0.616],
  [1.7150, 0.628],
  [1.6950, 0.639],
  [1.6750, 0.650],
  [1.6550, 0.660],
  [1.6350, 0.670],
  [1.6150, 0.679],
  [1.5950, 0.689],
  [1.5750, 0.697],
  [1.5500, 0.706],
  [1.5100, 0.715],
  [1.4700, 0.723],
  [1.4300, 0.731],
  [1.3900, 0.739],
  [1.3500, 0.746],
  [1.3100, 0.755],
  [1.2700, 0.761],
  [1.2300, 0.769],
  [1.1900, 0.777],
  [1.1500, 0.783],
  [1.1100, 0.790],
  [1.0700, 0.796],
  [1.0300, 0.803],
  [0.9900, 0.809],
  [0.9500, 0.816],
  [0.9100, 0.822],
  [0.8700, 0.828],
  [0.8300, 0.834],
  [0.7900, 0.839],
  [0.7500, 0.845],
  [0.7100, 0.849],
  [0.6800, 0.853],
  [0.6700, 0.853],
  [0.6300, 0.853],
  [0.5900, 0.854],
  [0.5500, 0.854],
  [0.5100, 0.855],
  [0.4700, 0.855],
  [0.4300, 0.855],
  [0.3900, 0.856],
  [0.3500, 0.856],
  [0.3100, 0.856],
  [0.2700, 0.857],
  [0.2300, 0.857],
  [0.1900, 0.857],
  [0.1500, 0.858],
  [0.1100, 0.858],
  [0.0700, 0.858],
  [0.0300, 0.859],
  [-0.0100, 0.859],
  [-0.0500, 0.859],
  [-0.0900, 0.860],
  [-0.1300, 0.860],
  [-0.1700, 0.861],
  [-0.2100, 0.861],
  [-0.2500, 0.861],
  [-0.2900, 0.862],
  [-0.3300, 0.862],
  [-0.3700, 0.862],
  [-0.4100, 0.863],
  [-0.4500, 0.863],
  [-0.4900, 0.863],
  [-0.5300, 0.864],
  [-0.5700, 0.864],
  [-0.6100, 0.864],
  [-0.6500, 0.865],
  [-0.6900, 0.865],
  [-0.7300, 0.865],
  [-0.7700, 0.866],
  [-0.8100, 0.866],
  [-0.8500, 0.867],
  [-0.8900, 0.867],
  [-0.9300, 0.867],
  [-0.9700, 0.868],
  [-1.0100, 0.868],
  [-1.0500, 0.868],
  [-1.0900, 0.869],
  [-1.1300, 0.869],
  [-1.1700, 0.869],
  [-1.2100, 0.870],
  [-1.2500, 0.870],
  [-1.2900, 0.870],
  [-1.3300, 0.871],
  [-1.3700, 0.871],
  [-1.4100, 0.871],
  [-1.4500, 0.872],
  [-1.4900, 0.872],
  [-1.5300, 0.873],
  [-1.5700, 0.873],
  [-1.5800, 0.873],
  [-1.5810, 0.873],
  [-1.6025, 0.873],
  [-1.6225, 0.873],
  [-1.6425, 0.873],
  [-1.6625, 0.873],
  [-1.6825, 0.873],
  [-1.7025, 0.873],
  [-1.7225, 0.873],
  [-1.7425, 0.873],
  [-1.7625, 0.873],
  [-1.7825, 0.873],
  [-1.8025, 0.873],
  [-1.8225, 0.873],
  [-1.8425, 0.873],
  [-1.8625, 0.873],
  [-1.8825, 0.873],
  [-1.8975, 0.873],
];
// Centreline, as traced (straight across under the glasshouse, where it's hidden).
const TOP = [
  [1.7950, 0.592],
  [1.7750, 0.604],
  [1.7550, 0.616],
  [1.7350, 0.628],
  [1.7150, 0.640],
  [1.6950, 0.651],
  [1.6750, 0.662],
  [1.6550, 0.672],
  [1.6350, 0.682],
  [1.6150, 0.691],
  [1.5950, 0.701],
  [1.5750, 0.709],
  [1.5500, 0.718],
  [1.5100, 0.727],
  [1.4700, 0.735],
  [1.4300, 0.743],
  [1.3900, 0.751],
  [1.3500, 0.758],
  [1.3100, 0.767],
  [1.2700, 0.773],
  [1.2300, 0.781],
  [1.1900, 0.789],
  [1.1500, 0.795],
  [1.1100, 0.802],
  [1.0700, 0.808],
  [1.0300, 0.815],
  [0.9900, 0.821],
  [0.9500, 0.828],
  [0.9100, 0.834],
  [0.8700, 0.840],
  [0.8300, 0.846],
  [0.7900, 0.851],
  [0.7500, 0.857],
  [0.7100, 0.861],
  [0.6800, 0.865],
  [0.6700, 0.865],
  [0.6300, 0.865],
  [0.5900, 0.866],
  [0.5500, 0.866],
  [0.5100, 0.867],
  [0.4700, 0.867],
  [0.4300, 0.867],
  [0.3900, 0.868],
  [0.3500, 0.868],
  [0.3100, 0.868],
  [0.2700, 0.869],
  [0.2300, 0.869],
  [0.1900, 0.869],
  [0.1500, 0.870],
  [0.1100, 0.870],
  [0.0700, 0.870],
  [0.0300, 0.871],
  [-0.0100, 0.871],
  [-0.0500, 0.871],
  [-0.0900, 0.872],
  [-0.1300, 0.872],
  [-0.1700, 0.873],
  [-0.2100, 0.873],
  [-0.2500, 0.873],
  [-0.2900, 0.874],
  [-0.3300, 0.874],
  [-0.3700, 0.874],
  [-0.4100, 0.875],
  [-0.4500, 0.875],
  [-0.4900, 0.875],
  [-0.5300, 0.876],
  [-0.5700, 0.876],
  [-0.6100, 0.876],
  [-0.6500, 0.877],
  [-0.6900, 0.877],
  [-0.7300, 0.877],
  [-0.7700, 0.878],
  [-0.8100, 0.878],
  [-0.8500, 0.879],
  [-0.8900, 0.879],
  [-0.9300, 0.879],
  [-0.9700, 0.880],
  [-1.0100, 0.880],
  [-1.0500, 0.880],
  [-1.0900, 0.881],
  [-1.1300, 0.881],
  [-1.1700, 0.881],
  [-1.2100, 0.882],
  [-1.2500, 0.882],
  [-1.2900, 0.882],
  [-1.3300, 0.883],
  [-1.3700, 0.883],
  [-1.4100, 0.883],
  [-1.4500, 0.884],
  [-1.4900, 0.884],
  [-1.5300, 0.885],
  [-1.5700, 0.885],
  [-1.5800, 0.885],
  [-1.5810, 0.885],
  [-1.6025, 0.885],
  [-1.6225, 0.885],
  [-1.6425, 0.885],
  [-1.6625, 0.885],
  [-1.6825, 0.885],
  [-1.7025, 0.885],
  [-1.7225, 0.885],
  [-1.7425, 0.885],
  [-1.7625, 0.885],
  [-1.7825, 0.885],
  [-1.8025, 0.885],
  [-1.8225, 0.885],
  [-1.8425, 0.885],
  [-1.8625, 0.885],
  [-1.8825, 0.885],
  [-1.8975, 0.885],
];

export function section(z) {
  let bottom = lerpTable(BOTTOM, z);
  for (const zc of [FRONT_AXLE, REAR_AXLE]) {
    const dz = z - zc;
    const reach = ARCH_R + 0.06;
    if (Math.abs(dz) < reach) {
      // The sill runs straight across under the arch; the arch itself is a clean circle.
      const a = lerpTable(BOTTOM, zc + reach);
      const b = lerpTable(BOTTOM, zc - reach);
      bottom = b + ((a - b) * (dz + reach)) / (2 * reach);
      if (Math.abs(dz) < ARCH_R) bottom = Math.max(bottom, WHEEL_R + Math.sqrt(ARCH_R * ARCH_R - dz * dz));
    }
  }
  let belt = lerpTable(BELT, z);
  let top = lerpTable(TOP, z);
  // The bonnet: one straight slope from the base of the windscreen down to the nose.
  if (z > HOOD_BACK) {
    const t = (z - HOOD_BACK) / (NOSE - HOOD_BACK);
    const t0 = lerpTable(TOP, HOOD_BACK);
    top = t0 + (lerpTable(TOP, NOSE) - t0) * t;
    belt = top - (lerpTable(TOP, HOOD_BACK) - lerpTable(BELT, HOOD_BACK));
  }
  return { hw: lerpTable(HALF_WIDTH, z), bottom, belt, top, rub: Math.max(bottom + 0.02, 0.44) };
}
const HOOD_BACK = 0.7; // where the bonnet meets the windscreen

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
  for (const zc of [FRONT_AXLE, REAR_AXLE]) for (let k = 0; k <= 40; k++) zs.add(+(zc - ARCH_R + (2 * ARCH_R * k) / 40).toFixed(4));
  const stations = [...zs].filter((z) => z <= NOSE && z >= TAIL).sort((a, b) => b - a);
  // (Every point is held behind the raked front face.)
  const rings = stations.map((z) => {
    const l = ring(z).map(([x, y, zz]) => [x, y, Math.max(Math.min(zz, faceZ(y)), rearZ(y))]);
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
    const c = [0, cy, dir > 0 ? faceZ(cy) : rearZ(cy)]; // (the nose cap lies on the raked face)
    const closed = [...r, r[0]];
    for (let k = 0; k < closed.length - 1; k++) paint.push({ pts: [c, closed[k], closed[k + 1]], out: [0, 0, dir] });
  }
  // Wheel-well liners, following the traced arches.
  for (const zc of [FRONT_AXLE, REAR_AXLE]) {
    const pts = [];
    for (let z = zc + 0.45; z >= zc - 0.45; z -= 0.02) {
      const y = section(z).bottom;
      if (y > 0.2) pts.push([0, y, z]);
    }
    if (pts.length < 3) continue;
    pts.push([0, 0.12, pts[pts.length - 1][2]], [0, 0.12, pts[0][2]]);
    for (const side of [1, -1]) trim.push({ pts: pts.map((p) => [side * 0.6, p[1], p[2]]), color: UNDER, out: [side, 0, 0] });
  }
  return { paint, trim, cabinTop };
}

// ---------- Greenhouse: low, long and airy, a steep raked screen, a short roof, a long sloping
// rear window down to the boot, and a body-colour C-pillar sail beside it ----------
const SCREEN_BASE_Z = 0.68;
const SCREEN_TOP_Z = 0.0;
const ROOF_REAR_Z = -1.0;
const REAR_BASE_Z = -1.58; // the rear window meets the boot lid here
const ROOF_Y = 1.235;
const ROOF_HW = 0.68;
const B_PILLAR = [-0.5, -0.56]; // a thin black B-pillar (frameless door glass ahead of it)
const FRAME = 0.03;

// Roof line traced from the drawing: a straight raked screen, a smooth arc over the top, and the
// C-pillar sloping down to the boot.
const ROOF_LINE = [
  [0.680, 0.865],
  [0.640, 0.873],
  [0.600, 0.888],
  [0.560, 0.907],
  [0.520, 0.929],
  [0.480, 0.951],
  [0.440, 0.975],
  [0.400, 0.999],
  [0.360, 1.023],
  [0.320, 1.045],
  [0.280, 1.067],
  [0.240, 1.087],
  [0.200, 1.104],
  [0.160, 1.122],
  [0.120, 1.140],
  [0.080, 1.158],
  [0.040, 1.174],
  [-0.000, 1.188],
  [-0.040, 1.199],
  [-0.080, 1.206],
  [-0.120, 1.209],
  [-0.160, 1.211],
  [-0.200, 1.211],
  [-0.240, 1.211],
  [-0.280, 1.212],
  [-0.320, 1.215],
  [-0.360, 1.217],
  [-0.400, 1.217],
  [-0.440, 1.214],
  [-0.480, 1.210],
  [-0.520, 1.205],
  [-0.560, 1.202],
  [-0.600, 1.200],
  [-0.640, 1.198],
  [-0.680, 1.197],
  [-0.720, 1.197],
  [-0.760, 1.197],
  [-0.800, 1.196],
  [-0.840, 1.193],
  [-0.880, 1.187],
  [-0.920, 1.181],
  [-0.960, 1.174],
  [-1.000, 1.165],
  [-1.040, 1.154],
  [-1.080, 1.139],
  [-1.120, 1.120],
  [-1.160, 1.099],
  [-1.200, 1.077],
  [-1.280, 1.037],
  [-1.360, 0.996],
  [-1.440, 0.956],
  [-1.520, 0.915],
  [-1.580, 0.885],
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
  const zs = [0.68, 0.56, 0.44, 0.32, 0.2, 0.1, 0.0, -0.2, -0.5, -0.56, -0.75, -0.9, -1.0, -1.06, -1.12, -1.2, -1.28, -1.36, -1.44, -1.52, -1.58];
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
  // The same, as a textured panel (a picture across it from u0 at x0 to u1 at x1), in strips
  // that follow the nose round on to the wings. lamp: 'head' if it lights up.
  const frontTex = (x0, x1, y0, y1, tex, u0 = 0, u1 = 1, lamp, lift = 0.007) => {
    const n = Math.max(1, Math.ceil(Math.abs(x1 - x0) / 0.025));
    const at = (x, y) => {
      const z = frontZ(x, y);
      const wrap = zAtX(Math.abs(x)) < faceZ(y);
      return wrap ? [x + Math.sign(x) * lift, y, z] : [x, y, z + lift];
    };
    for (let k = 0; k < n; k++) {
      const xa = x0 + ((x1 - x0) * k) / n;
      const xb = x0 + ((x1 - x0) * (k + 1)) / n;
      const ua = u0 + ((u1 - u0) * k) / n;
      const ub = u0 + ((u1 - u0) * (k + 1)) / n;
      decals.push({ tex, ...(lamp ? { lamp } : {}), pts: [at(xa, y0), at(xb, y0), at(xb, y1), at(xa, y1)], uv: [[ua, 0], [ub, 0], [ub, 1], [ua, 1]] });
    }
  };
  // Lamp band across the top of the nose, under the bonnet's edge: each headlamp a light grey
  // housing with two round projectors toward the middle and a clear fluted lamp at its outer end,
  // amber indicators round the corners, and the slatted grille slot between the lamps.
  const LY = [0.46, 0.555];
  frontTex(0.33, -0.33, LY[0], LY[1] - 0.006, 's13_grille');
  for (const side of [1, -1]) {
    frontTex(side * 0.33, side * 0.79, LY[0], LY[1] - 0.004, 's13_head', 0, 1, 'head');
    frontTex(side * 0.79, side * 0.836, LY[0], LY[1] - 0.004, 's13_amber');
  }
  // The body-colour bumper below: a wide low intake, square vents in the corners, small amber
  // reflectors at the top corners and a thin black lip.
  frontTex(0.5, -0.5, 0.26, 0.35, 's13_vent');
  for (const side of [1, -1]) {
    frontTex(side * 0.58, side * 0.77, 0.27, 0.37, 's13_vent', 0, 0.4);
    frontTex(side * 0.66, side * 0.76, 0.395, 0.415, 's13_amber');
  }
  front(0.8, -0.8, 0.12, 0.135, BLACK);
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
  const zt = TAIL_FACE - 0.006;
  const rear = (x0, x1, y0, y1, color, list = trim, z = zt) => list.push({ pts: [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], color, out: [0, 0, -1] });
  rear(0.8, -0.8, 0.66, 0.82, BLACK, trim, zt + 0.001);
  // The lamps and garnish across the tail: one picture (from behind, the car's left on the left),
  // lit through its glow map.
  {
    const z = zt - 0.002;
    const B = [[0.79, 0.67], [-0.79, 0.67], [-0.79, 0.81], [0.79, 0.81]];
    decals.push({ tex: 's13_tail', glow: 's13_tail_glow', lamp: 'tail', pts: B.map(([x, y]) => [x, y, z]), uv: B.map(([x, y]) => [(0.79 - x) / 1.58, (y - 0.67) / 0.14]) });
  }
  for (const side of [1, -1]) {
    // The lamps wrap round on to the rear quarters.
    const xq = (z) => side * (lerpTable(HALF_WIDTH, z) + 0.006);
    tail.push({ pts: [[xq(TAIL_FACE + 0.04), 0.67, TAIL_FACE + 0.04], [xq(TAIL_FACE + 0.04), 0.81, TAIL_FACE + 0.04], [xq(TAIL_FACE + 0.12), 0.81, TAIL_FACE + 0.12], [xq(TAIL_FACE + 0.12), 0.67, TAIL_FACE + 0.12]], color: RED, out: [side, 0, -0.2] });
    // Red-orange side marker on the rear quarter.
    trim.push({ pts: [[xq(TAIL_FACE + 0.13), 0.675, TAIL_FACE + 0.13], [xq(TAIL_FACE + 0.13), 0.79, TAIL_FACE + 0.13], [xq(TAIL_FACE + 0.2), 0.79, TAIL_FACE + 0.2], [xq(TAIL_FACE + 0.2), 0.675, TAIL_FACE + 0.2]], color: [0.7, 0.2, 0.06], out: [side, 0, 0] });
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
    line(REAR_AXLE - 0.37, TAIL_FACE + 0.01, 0.495);
    line(FRONT_AXLE + 0.37, faceZ(0.42) - 0.03, 0.415);
    line(FRONT_AXLE + 0.37, faceZ(0.2) - 0.03, 0.2);
    // The headlamp wraps round the corner on to the wing: grey housing, amber at its back end.
    const xs = (z) => side * (lerpTable(HALF_WIDTH, z) + 0.008);
    const z0 = 1.64;
    const z1 = 1.745;
    decals.push({ tex: 's13_amber', pts: [[xs(z0), LY[0], z0], [xs(z1), LY[0], z1], [xs(z1), LY[1], z1], [xs(z0), LY[1], z0]], uv: [[1, 0], [0, 0], [0, 1], [1, 1]] });
  }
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
  plate: { y: 0.42, z: rearZ(0.42) - 0.006 }, // on the rear bumper
  pipe: [-0.5, 0.22, TAIL_FACE + 0.12],
  door: -0.15,
};
