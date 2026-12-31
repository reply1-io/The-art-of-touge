// Low-poly BMW E30 coupe, built in code from simple shapes with flat colours.
// Body space matches the physics body: +x left, +y up, +z forward; the origin is the physics body
// origin, which rides about 0.62 m above the ground.
import { sagPositions, breakAero, brokenOverlays } from './damageFx.js';
import * as THREE from 'three';
import { Decals, hasLivery } from './decals.js';
import { buildAero, archOf } from './aero.js';
import { MY_RX7 } from '../builder/myRx7.js';
import { MY_F355 } from '../builder/myF355.js';
// Where the flames come out with a track rear that has its own exhaust.
const TRACK_TIPS = { [MY_RX7.id]: [0.553, 0.238, -1.9], [MY_F355.id]: [0.004, 0.473, -1.72] };
import { softTexture } from './softTexture.js';
import { Cockpit } from './cockpit.js';
import { RX7_SHAPE } from './shapes/rx7.js';
import { CIVIC_SHAPE } from './shapes/civic.js';
import { S13_SHAPE } from './shapes/s13.js';
import { customShape, registerStockShapes } from './shapes/custom.js';
import { loadDesigns } from '../builder/customStore.js';
import { paintTexture, addPaintLayer } from './shapes/paintLayer.js';
import { addSoft } from './shapes/soft.js';
import { PLATES, WHEELS, wheelColorOf, EXHAUSTS, HEADLIGHTS, TAILLIGHTS, wheelSetup, TUNABLE_DEFAULTS } from '../config.js';

const GROUND = -0.62; // ground level in body space at static ride height

import { WHITE, BLACK, TRIM, GLASS, CHROME, UNDER, AMBER, polyGeometry, mirror, both, lerpTable } from './shapes/poly.js';

// ---------- Body profile (heights above the ground) ----------
const FRONT_AXLE = 1.28;
const REAR_AXLE = -1.29;
const WHEEL_R = 0.305;
const ARCH_R0 = 0.37;
// The E30 body comes in two versions: the 325i, and the M3 built on it with boxy flared wings,
// low flared sills, a higher boot lid, a bench spoiler and a deeper nose. V is the one being
// built or measured (set around each call by the shape that owns it).
const E30_V = { flare: 0, archR: ARCH_R0, trunk: 0, skirt: 0, m3: false };
let V = E30_V;
const inV = (v, f) => (...a) => {
  const prev = V;
  V = v;
  try {
    return f(...a);
  } finally {
    V = prev;
  }
};
// How far out the M3's box flares stand at z: full over and past each wheel, out to the bumpers,
// with a short, sharp step in to the door.
function flareAt(z) {
  if (!V.flare) return 0;
  const ramp = (x) => Math.max(0, Math.min(1, x / 0.14));
  return V.flare * Math.max(ramp(z - (FRONT_AXLE - V.archR - 0.2)), ramp(REAR_AXLE + V.archR + 0.2 - z));
}
// The boot lid's extra height at z (the M3's raised deck), easing in behind the rear window.
const trunkAt = (z) => V.trunk * Math.max(0, Math.min(1, (-1.45 - z) / 0.3));
const NOSE = 1.83; // short front overhang: the bumper ends about 0.63 m ahead of the front axle
const TAIL = -2.17;

const HALF_WIDTH = [
  [1.83, 0.79],
  [1.81, 0.81],
  [1.72, 0.82],
  [-1.95, 0.82],
  [-2.12, 0.81],
  [-2.17, 0.79],
];
const BOTTOM = [
  [1.83, 0.5],
  [1.818, 0.3],
  [1.72, 0.22],
  [-1.9, 0.21],
  [-2.1, 0.3],
  [-2.17, 0.5],
];
// Top of the sides / shoulder line: wings along the bonnet, window line, boot.
const BELT = [
  [1.83, 0.788],
  [0.78, 0.85],
  [0.0, 0.855],
  [-1.5, 0.86],
  [-2.12, 0.86],
  [-2.17, 0.82],
];
// Centreline: bonnet, (cabin floor under the glass), boot lid. The bonnet is one straight,
// angled line from the windscreen down to the nose, with a square front edge (no roll-over).
const TOP = [
  [1.83, 0.8],
  [0.78, 0.885],
  [0.0, 0.905],
  [-1.55, 0.9],
  [-2.12, 0.9],
  [-2.17, 0.86],
];

function section(z) {
  let bottom = lerpTable(BOTTOM, z);
  // M3 sills: dropped and flared out between the wheels.
  const sill = V.skirt && z < FRONT_AXLE - V.archR - 0.02 && z > REAR_AXLE + V.archR + 0.02;
  if (sill) bottom -= V.skirt;
  for (const zc of [FRONT_AXLE, REAR_AXLE]) {
    const dz = z - zc;
    if (Math.abs(dz) < V.archR) bottom = Math.max(bottom, WHEEL_R + Math.sqrt(V.archR * V.archR - dz * dz));
  }
  const tr = trunkAt(z);
  const belt = lerpTable(BELT, z) + tr;
  const hwBelt = lerpTable(HALF_WIDTH, z);
  const flare = flareAt(z);
  return { hw: hwBelt + flare, hwBelt, flare, sill, bottom, belt, top: lerpTable(TOP, z) + tr, rub: Math.max(bottom + 0.02, 0.47) };
}

function ring(z) {
  const s = section(z);
  // With M3 flares the wall stands out below a shelf under the shoulder line.
  const wallTop = s.flare ? s.belt - 0.085 : s.belt - 0.05;
  return [
    [s.sill ? s.hw + 0.012 : s.hw * 0.95 + s.flare * 0.05, s.bottom, z],
    [s.hw, Math.min(s.rub, s.belt - 0.06, wallTop - 0.01), z],
    [s.hw, wallTop, z],
    [s.hwBelt * 0.97, s.belt, z],
    [s.hwBelt * 0.55, s.top - 0.004, z],
    [0, s.top, z],
  ];
}

function bodyPolys() {
  const paint = [];
  const trim = [];
  const zs = new Set([NOSE, TAIL]);
  for (const t of [HALF_WIDTH, BOTTOM, BELT]) for (const [z] of t) zs.add(z);
  for (let z = NOSE; z > TAIL; z -= 0.12) zs.add(+z.toFixed(3));
  for (const zc of [FRONT_AXLE, REAR_AXLE]) for (let k = 0; k <= 12; k++) zs.add(+(zc - V.archR + (2 * V.archR * k) / 12).toFixed(3));
  // The ends of each flare's step, so the box flares get a crisp edge.
  if (V.flare) for (const z of [FRONT_AXLE - V.archR - 0.2, FRONT_AXLE - V.archR - 0.06, REAR_AXLE + V.archR + 0.2, REAR_AXLE + V.archR + 0.06]) zs.add(+z.toFixed(3));
  const stations = [...zs].filter((z) => z <= NOSE && z >= TAIL).sort((a, b) => b - a);
  const rings = stations.map((z) => {
    const l = ring(z);
    return [...l, ...l.slice(0, 5).reverse().map(mirror)];
  });
  const cabinTop = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    // The shell's top surface under the glasshouse is hidden in the in-car view.
    const inCabin = stations[i] <= 0.8 && stations[i + 1] >= -1.44;
    for (let k = 0; k < a.length - 1; k++) (inCabin && k >= 3 && k <= 6 ? cabinTop : paint).push({ pts: [a[k], a[k + 1], b[k + 1], b[k]] });
    trim.push({ pts: [a[0], a[a.length - 1], b[b.length - 1], b[0]], color: UNDER, out: [0, -1, 0] });
    // Black rub strip along the doors (skipped over the wheel arches).
    const s0 = section(stations[i]);
    const s1 = section(stations[i + 1]);
    if (s0.bottom < 0.4 && s1.bottom < 0.4) {
      for (const p of both({
        pts: [
          [s0.hw + 0.006, 0.46, stations[i]],
          [s0.hw + 0.006, 0.5, stations[i]],
          [s1.hw + 0.006, 0.5, stations[i + 1]],
          [s1.hw + 0.006, 0.46, stations[i + 1]],
        ],
        color: TRIM,
        molding: true,
        out: [1, 0, 0],
      })) {
        trim.push(p);
      }
    }
  }
  for (const [r, dir] of [
    [rings[0], 1],
    [rings[rings.length - 1], -1],
  ]) {
    const c = [0, r.reduce((s, p) => s + p[1] / r.length, 0), r[0][2]];
    const closed = [...r, r[0]];
    for (let k = 0; k < closed.length - 1; k++) paint.push({ pts: [c, closed[k], closed[k + 1]], out: [0, 0, dir] });
  }
  // Wheel-well liners.
  for (const zc of [FRONT_AXLE, REAR_AXLE]) {
    const pts = [];
    for (let k = 0; k <= 12; k++) {
      const a = (Math.PI * k) / 12;
      pts.push([0, WHEEL_R + Math.sin(a) * V.archR, zc + Math.cos(a) * V.archR]);
    }
    pts.push([0, 0.15, zc - V.archR], [0, 0.15, zc + V.archR]);
    for (const side of [1, -1]) trim.push({ pts: pts.map((p) => [side * 0.6, p[1], p[2]]), color: UNDER, out: [side, 0, 0] });
  }
  return { paint, trim, cabinTop };
}

// Back faces of a body material draw as dark interior trim.
function darkInside(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.05, 0.05, 0.055);',
    );
  };
  m.customProgramCacheKey = () => 'darkInside';
}

// ---------- Greenhouse: upright E30 glasshouse with thin pillars ----------
const ROOF_Y = 1.37;
const ROOF_HW = 0.6;
const SCREEN_BASE_Z = 0.78;
const SCREEN_TOP_Z = 0.02;
const ROOF_REAR_Z = -1.02;

function cabinTop(z) {
  if (z >= SCREEN_TOP_Z) {
    const t = (SCREEN_BASE_Z - z) / (SCREEN_BASE_Z - SCREEN_TOP_Z);
    const base = section(SCREEN_BASE_Z).belt;
    return { y: base + t * (ROOF_Y - base), hw: 0.7 + (ROOF_HW - 0.7) * t };
  }
  return { y: ROOF_Y, hw: ROOF_HW };
}

function greenhousePolys() {
  const paint = [];
  const glass = [];
  const trim = [];
  const zs = [0.78, 0.55, 0.3, 0.02, -0.46, -0.52, -0.78, -1.02];
  const rings = zs.map((z) => {
    const s = section(z);
    const t = cabinTop(z);
    return { z, lb: [s.hwBelt * 0.96, s.belt, z], lt: [t.hw, t.y, z] };
  });
  const off = (p, dx, dy = 0) => [p[0] + dx, p[1] + dy, p[2]];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    const mid = (a.z + b.z) / 2;
    const screen = mid > SCREEN_TOP_Z;
    const pillar = mid < -0.46 && mid > -0.52; // B-pillar
    for (const p of both({ pts: [a.lb, a.lt, b.lt, b.lb], color: pillar ? BLACK : GLASS })) (pillar ? trim : glass).push(p);
    const top = { pts: [a.lt, mirror(a.lt), mirror(b.lt), b.lt], color: screen ? GLASS : WHITE, out: [0, 1, screen ? 0.8 : 0] };
    (screen ? glass : paint).push(top);
    // Body-colour frame along the roof edge, and body-colour A-pillars.
    for (const p of both({ pts: [a.lt, b.lt, off(b.lt, 0.005, -0.035), off(a.lt, 0.005, -0.035)], out: [1, 0.3, 0] })) paint.push(p);
    if (screen) for (const p of both({ pts: [off(a.lt, 0, 0.004), off(b.lt, 0, 0.004), off(b.lt, -0.06, 0.004), off(a.lt, -0.06, 0.004)], out: [0, 1, 0.8] })) paint.push(p);
    for (const p of both({ pts: [a.lb, off(a.lb, -0.01, 0.022), off(b.lb, -0.01, 0.022), b.lb], color: BLACK, out: [1, 0.2, 0] })) trim.push(p);
  }
  // C-pillar and rear window.
  const r = rings[rings.length - 1];
  const sC = section(-1.42);
  const cBase = [sC.hwBelt * 0.96, sC.belt, -1.42];
  const rwBottom = [0.66, section(-1.58).top, -1.58];
  for (const p of both({ pts: [r.lb, r.lt, cBase], out: [1, 0.2, 0] })) paint.push(p);
  for (const p of both({ pts: [r.lt, rwBottom, cBase], out: [0.4, 1, -0.4] })) paint.push(p);
  glass.push({ pts: [[r.lt[0] - 0.02, ROOF_Y - 0.01, ROOF_REAR_Z], [-(r.lt[0] - 0.02), ROOF_Y - 0.01, ROOF_REAR_Z], mirror(rwBottom), rwBottom], color: GLASS, out: [0, 0.6, -1] });
  return { paint, glass, trim };
}

// ---------- Details: nose, tail, bumpers, mirrors, shoulder line ----------
const RED = [0.85, 0.08, 0.08];
const LENS_WHITE = [0.85, 0.85, 0.82];

// Round lamps for the nose: [x, y, radius]. The E30 has two per side in a black surround, the outer
// (dipped) lamp slightly larger than the inner (main beam).
export const HEADLAMPS = [
  [0.6, 0.652, 0.087],
  [0.405, 0.652, 0.081],
  [-0.405, 0.652, 0.081],
  [-0.6, 0.652, 0.087],
];

function detailPolys() {
  const trim = [];
  const chrome = [];
  const tail = [];
  const grille = []; // textured with horizontal slats
  const kidney = []; // textured with the kidney grille photo
  const tailLens = []; // textured with the tail lamp photo
  const zn = NOSE + 0.006;
  const front = (x0, x1, y0, y1, z, color) => trim.push({ pts: [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], color, out: [0, 0, 1] });
  // One black band across the whole nose: both pairs of headlamps and the grille sit in it.
  grille.push({ pts: [[0.785, 0.565, zn], [-0.785, 0.565, zn], [-0.785, 0.74, zn], [0.785, 0.74, zn]], color: BLACK, out: [0, 0, 1] });
  // Twin kidneys: one face carrying the photo of both, standing slightly proud, chrome sides.
  {
    const z = zn + 0.02;
    kidney.push({ pts: [[0.145, 0.572, z], [-0.145, 0.572, z], [-0.145, 0.738, z], [0.145, 0.738, z]], color: BLACK, out: [0, 0, 1] });
    for (const sgn of [1, -1]) chrome.push({ pts: [[sgn * 0.145, 0.572, zn], [sgn * 0.145, 0.572, z], [sgn * 0.145, 0.738, z], [sgn * 0.145, 0.738, zn]], color: CHROME, out: [sgn, 0, 0] });
    chrome.push({ pts: [[0.145, 0.738, zn], [0.145, 0.738, z], [-0.145, 0.738, z], [-0.145, 0.738, zn]], color: CHROME, out: [0, 1, 0] });
  }
  // Chrome-style bumpers with a black rubber strip, standing proud of the body.
  // Bumpers are body colour (painted with the car), with a black rubber strip along the face.
  const dam = [];
  const bumper = (z0, z1, y0, y1, hw) => {
    const b = [];
    const d = Math.sign(z1);
    const face = (pts, out) => dam.push({ pts, out });
    face([[hw, y0, z1], [hw, y1, z1], [-hw, y1, z1], [-hw, y0, z1]], [0, 0, d]);
    face([[hw, y1, z0], [hw, y1, z1], [-hw, y1, z1], [-hw, y1, z0]], [0, 1, 0]);
    face([[hw, y0, z0], [hw, y0, z1], [-hw, y0, z1], [-hw, y0, z0]], [0, -1, 0]);
    face([[hw, y0, z0], [hw, y1, z0], [hw, y1, z1], [hw, y0, z1]], [1, 0, 0]);
    face([[-hw, y0, z0], [-hw, y1, z0], [-hw, y1, z1], [-hw, y0, z1]], [-1, 0, 0]);
    const m = (y0 + y1) / 2;
    const half = Math.min(0.03, (y1 - y0) * 0.22);
    b.push({ pts: [[hw, m - half, z1 + d * 0.004], [hw, m + half, z1 + d * 0.004], [-hw, m + half, z1 + d * 0.004], [-hw, m - half, z1 + d * 0.004]], color: TRIM, out: [0, 0, d], molding: true });
    return b;
  };
  const bw = 0.835 + V.flare;
  chrome.push(...bumper(NOSE - 0.04, NOSE + 0.08, 0.445, 0.525, bw));
  chrome.push(...bumper(TAIL + 0.06, TAIL - 0.09, 0.37, 0.55, bw));
  // Amber indicators set into the front bumper corners.
  for (const side of [1, -1]) {
    trim.push({ pts: [[side * 0.6, 0.462, NOSE + 0.086], [side * 0.78, 0.462, NOSE + 0.086], [side * 0.78, 0.508, NOSE + 0.086], [side * 0.6, 0.508, NOSE + 0.086]], color: AMBER, out: [0, 0, 1] });
  }
  // Body-coloured air dam under the bumper, with dark vents and a black lip along the bottom.
  const zd = NOSE + 0.05;
  const dw = 0.81 + V.flare;
  // The M3's dam runs deeper, down to an angled body-colour splitter.
  const yd = V.m3 ? 0.2 : 0.25;
  dam.push({ pts: [[dw, yd, zd], [dw, 0.445, NOSE + 0.03], [-dw, 0.445, NOSE + 0.03], [-dw, yd, zd]], out: [0, -0.15, 1] });
  for (const side of [1, -1]) dam.push({ pts: [[side * dw, yd, zd], [side * dw, 0.445, NOSE + 0.03], [side * dw, 0.445, NOSE - 0.08], [side * dw, yd, NOSE - 0.08]], out: [side, 0, 0] });
  if (V.m3) {
    // Lower grille: a wide slatted opening across the middle, and a brake-cooling vent either side.
    grille.push({ pts: [[0.34, 0.255, zd + 0.004], [0.34, 0.39, zd + 0.002], [-0.34, 0.39, zd + 0.002], [-0.34, 0.255, zd + 0.004]], color: BLACK, out: [0, -0.1, 1] });
    for (const side of [1, -1]) {
      const [x0, x1] = [side * 0.72, side * 0.46];
      grille.push({ pts: [[x0, 0.27, zd + 0.004], [x0, 0.37, zd + 0.002], [x1, 0.37, zd + 0.002], [x1, 0.27, zd + 0.004]], color: BLACK, out: [0, -0.1, 1] });
      // Slim vents in the bumper face, outboard of the indicators.
      trim.push({ pts: [[side * 0.82, 0.468, NOSE + 0.086], [side * 0.79, 0.468, NOSE + 0.086], [side * 0.79, 0.502, NOSE + 0.086], [side * 0.82, 0.502, NOSE + 0.086]], color: BLACK, out: [0, 0, 1] });
    }
    // The splitter: a body-colour blade angled down and forward under the dam.
    const zs = zd + 0.11;
    const ys = 0.165;
    dam.push({ pts: [[dw, yd, zd], [-dw, yd, zd], [-dw + 0.04, ys, zs], [dw - 0.04, ys, zs]], out: [0, 1, 0.6] });
    dam.push({ pts: [[dw - 0.04, ys, zs], [-dw + 0.04, ys, zs], [-dw + 0.04, ys - 0.02, zs], [dw - 0.04, ys - 0.02, zs]], out: [0, 0, 1] });
    dam.push({ pts: [[dw, yd - 0.02, zd - 0.02], [dw - 0.04, ys - 0.02, zs], [-dw + 0.04, ys - 0.02, zs], [-dw, yd - 0.02, zd - 0.02]], out: [0, -1, 0] });
    for (const side of [1, -1]) dam.push({ pts: [[side * dw, yd, zd], [side * (dw - 0.04), ys, zs], [side * (dw - 0.04), ys - 0.02, zs], [side * dw, yd - 0.02, zd - 0.02]], out: [side, 0, 0] });
    // Bonnet-edge cooling vents on top of the front wings, just behind the lamps.
    for (const side of [1, -1]) {
      for (let k = 0; k < 3; k++) {
        const z0 = 1.5 - k * 0.07;
        const se = section(z0);
        const y = se.belt + 0.002;
        const xi = side * (se.hwBelt * 0.72);
        const xo = side * (se.hwBelt * 0.88);
        trim.push({ pts: [[xo, y, z0], [xi, y + 0.01, z0], [xi, y + 0.01, z0 - 0.035], [xo, y, z0 - 0.035]], color: BLACK, out: [0, 1, 0] });
      }
    }
  } else {
    for (const [x0, x1] of [[0.62, 0.36], [0.2, -0.2], [-0.36, -0.62]]) {
      grille.push({ pts: [[x0, 0.3, zd + 0.004], [x0, 0.36, zd - 0.0], [x1, 0.36, zd - 0.0], [x1, 0.3, zd + 0.004]], color: BLACK, out: [0, -0.15, 1] });
    }
    trim.push({ pts: [[0.8, 0.235, zd + 0.01], [0.8, 0.258, zd + 0.005], [-0.8, 0.258, zd + 0.005], [-0.8, 0.235, zd + 0.01]], color: BLACK, out: [0, -0.3, 1] });
  }

  // Facelift tail lamps: wide banded units, red over amber and white, with dark ribs.
  const zt = TAIL - 0.006;
  const rear = (x0, x1, y0, y1, color, list = trim) => list.push({ pts: [[x0, y0, zt - 0.004], [x1, y0, zt - 0.004], [x1, y1, zt - 0.004], [x0, y1, zt - 0.004]], color, out: [0, 0, -1] });
  // A black surround behind each lamp only; the panel between them is body colour.
  for (const side of [1, -1]) {
    // Set just behind the lamp lenses so the two never fight over the same depth.
    const [x0, x1] = [side * 0.79, side * 0.28];
    trim.push({ pts: [[x0, 0.59, zt - 0.001], [x1, 0.59, zt - 0.001], [x1, 0.81, zt - 0.001], [x0, 0.81, zt - 0.001]], color: BLACK, out: [0, 0, -1] });
  }
  for (const side of [1, -1]) {
    // Big wraparound-style lamps: an amber block at the outer end, then a red field split by a
    // dark grid of ribs.
    const o = side * 0.775;
    const a = side * 0.69;
    const i = side * 0.29;
    // One lens per side carrying the photo of a real facelift lamp (amber outside, red, white
    // reverse light inside).
    void a;
    rear(o, i, 0.6, 0.8, RED, tailLens);
  }

  // The "Sicke": the sharp shoulder crease that runs nose to tail just below the window line.
  for (let z = NOSE - 0.05; z > TAIL + 0.05; z -= 0.12) {
    const z1 = Math.max(TAIL + 0.05, z - 0.12);
    const s0 = section(z);
    const s1 = section(z1);
    const y0 = s0.belt - 0.085;
    const y1 = s1.belt - 0.085;
    if (s0.flare || s1.flare) continue; // the M3's flares carry no crease
    for (const p of both({ pts: [[s0.hw + 0.004, y0, z], [s0.hw + 0.004, y0 + 0.012, z], [s1.hw + 0.004, y1 + 0.012, z1], [s1.hw + 0.004, y1, z1]], color: [0.62, 0.62, 0.6], out: [1, 0, 0] })) trim.push(p);
  }
  // Door handles and front wing side repeaters.
  for (const side of [1, -1]) {
    trim.push({ pts: [[side * 0.825, 0.79, -0.25], [side * 0.825, 0.81, -0.25], [side * 0.825, 0.81, -0.38], [side * 0.825, 0.79, -0.38]], color: BLACK, out: [side, 0, 0] });
    const xr = side * (0.824 + flareAt(1.71));
    trim.push({ pts: [[xr, 0.66, 1.75], [xr, 0.69, 1.75], [xr, 0.69, 1.67], [xr, 0.66, 1.67]], color: AMBER, out: [side, 0, 0] });
  }
  // Door mirrors at the front corner of the door glass.
  for (const side of [1, -1]) {
    const x0 = side * 0.79;
    const x1 = side * 0.95;
    const box = [
      [[x0, 0.9, 0.7], [x1, 0.91, 0.68], [x1, 1.0, 0.68], [x0, 1.0, 0.7]],
      [[x0, 0.9, 0.6], [x1, 0.91, 0.6], [x1, 1.0, 0.6], [x0, 1.0, 0.6]],
      [[x1, 0.91, 0.68], [x1, 0.91, 0.6], [x1, 1.0, 0.6], [x1, 1.0, 0.68]],
      [[x0, 1.0, 0.7], [x1, 1.0, 0.68], [x1, 1.0, 0.6], [x0, 1.0, 0.6]],
    ];
    for (const pts of box) trim.push({ pts, color: BLACK });
  }
  return { trim, chrome, tail, paint: dam, grille, kidney, tailLens };
}

// ---------- Wheels: rim face textures per style ----------
// Drawn on a 256px canvas in 128-unit coordinates (64 = rim edge). Every style gets the polished
// lip, a shaded dish (darker towards the middle, so the face reads as concave), its spokes, and a
// hub with four lug nuts on the E30's 4x100 circle.
const faceCache = new Map();
export function rimTexture(styleId, color) {
  const st = WHEELS[styleId] || WHEELS.bbs;
  const col = wheelColorOf(styleId in WHEELS ? styleId : 'bbs', color);
  const ck = `${styleId}|${col}`;
  if (faceCache.has(ck)) return faceCache.get(ck);
  const pic = st.colors?.[col];
  if (pic) {
    const t = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL ?? './'}${pic}`, (tex) => {
      // A finer picture (the E36's slim twin spokes) is drawn smooth, so its spokes don't break up.
      if (tex.image.width < 96) return;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    });
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    faceCache.set(ck, t);
    return t;
  }
  if (faceCache.has(styleId)) return faceCache.get(styleId);
  // A style with its own picture (a low-res photo of the real wheel): show it crisp and pixelated.
  if (st.image) {
    const t = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL ?? './'}${st.image}`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    faceCache.set(styleId, t);
    return t;
  }
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.translate(64, 64);
  const disc = (r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
  };
  const ring = (r, w, col) => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
  };
  const shadedDish = (r, col) => {
    const gr = g.createRadialGradient(0, 0, 4, 0, 0, r);
    gr.addColorStop(0, '#050506');
    gr.addColorStop(0.75, col);
    gr.addColorStop(1, col);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
  };
  // A spoke: a straight tapered bar from radius r0 (width w0) to r1 (width w1), at angle a.
  const spoke = (a, r0, r1, w0, w1, col) => {
    g.save();
    g.rotate(a);
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(r0, -w0 / 2);
    g.lineTo(r1, -w1 / 2);
    g.lineTo(r1, w1 / 2);
    g.lineTo(r0, w0 / 2);
    g.closePath();
    g.fill();
    g.restore();
  };
  // Hub: a cap, four lug nuts round it.
  const hub = (r, col, nuts = true) => {
    disc(r, col);
    ring(r - 0.8, 1.2, 'rgba(0,0,0,0.35)');
    if (nuts) {
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const x = Math.cos(a) * (r - 4);
        const y = Math.sin(a) * (r - 4);
        g.fillStyle = '#1a1b1e';
        g.beginPath();
        g.arc(x, y, 2.6, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#9a9ca2';
        g.beginPath();
        g.arc(x, y, 1.5, 0, Math.PI * 2);
        g.fill();
      }
    }
  };
  disc(64, st.lip); // polished lip
  ring(63, 1.5, 'rgba(255,255,255,0.35)');
  ring(57, 1.5, 'rgba(0,0,0,0.4)');

  if (st.spokes === 'mesh') {
    // Basket weave (BBS cross-spoke): two sets of curved spokes crossing into a lattice of
    // diamonds, between a riveted outer ring and the hub.
    shadedDish(56, st.dish);
    g.strokeStyle = st.face;
    g.lineCap = 'round';
    // Straight spokes from the hub ring to the outer ring, each leaning one way or the other, so
    // the two sets cross into a grid of diamonds. A dark line beside each gives it depth.
    const n = 15;
    const lean = 0.5;
    for (const pass of ['shadow', 'face']) {
      for (const dir of [1, -1]) {
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * Math.PI * 2;
          const a1 = a0 + dir * lean;
          g.strokeStyle = pass === 'shadow' ? 'rgba(0,0,0,0.55)' : st.face;
          g.lineWidth = pass === 'shadow' ? 4.6 : 3;
          g.beginPath();
          g.moveTo(Math.cos(a0) * 17, Math.sin(a0) * 17 + (pass === 'shadow' ? 0.8 : 0));
          g.lineTo(Math.cos(a1) * 55, Math.sin(a1) * 55 + (pass === 'shadow' ? 0.8 : 0));
          g.stroke();
        }
      }
    }
    // A shadow line along each spoke so the weave reads as raised.
    ring(55, 3, st.face);
    ring(18, 3, st.face);
    // Rivets round the lip (three-piece wheel).
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      g.fillStyle = '#b8babf';
      g.beginPath();
      g.arc(Math.cos(a) * 59.5, Math.sin(a) * 59.5, 0.9, 0, Math.PI * 2);
      g.fill();
    }
    hub(15, st.face);
    disc(6, st.cap || '#2b2c30');
  } else if (st.spokes === 'bottlecap') {
    // Factory "bottle cap": a flat silver face with a ring of short round-ended slots near the
    // rim (the crimped bottle-cap edge), a stepped centre and a flat metal cap.
    disc(57, st.face);
    const gr = g.createRadialGradient(0, 0, 10, 0, 0, 57);
    gr.addColorStop(0, 'rgba(0,0,0,0.25)');
    gr.addColorStop(0.6, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(255,255,255,0.12)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, 57, 0, Math.PI * 2);
    g.fill();
    const n = 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      g.save();
      g.rotate(a);
      g.fillStyle = '#0b0b0d';
      g.beginPath();
      g.moveTo(33, -2.6);
      g.lineTo(51, -3.3);
      g.arc(51, 0, 3.3, -Math.PI / 2, Math.PI / 2);
      g.lineTo(33, 2.6);
      g.arc(33, 0, 2.6, Math.PI / 2, -Math.PI / 2);
      g.fill();
      // Bright edge on one side of each slot: the pressed lip.
      g.fillStyle = 'rgba(255,255,255,0.3)';
      g.fillRect(34, 2.4, 17, 1);
      g.restore();
    }
    ring(30, 2, 'rgba(0,0,0,0.3)');
    ring(27, 1.2, 'rgba(255,255,255,0.25)');
    hub(22, st.face);
    // The flat metal centre cap over the lugs.
    disc(13, st.cap || '#c9cbd0');
    ring(12.5, 1, 'rgba(0,0,0,0.4)');
    disc(7, '#1f2a44');
    g.fillStyle = '#e8eaee';
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 7, 0, Math.PI / 2);
    g.fill();
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 7, Math.PI, Math.PI * 1.5);
    g.fill();
    ring(7, 1.2, '#cfd1d6');
  } else if (st.spokes === 'watanabe') {
    // Watanabe: eight slender spokes that flare out where they meet the rim, a deep dish, a
    // domed centre with exposed lug nuts.
    shadedDish(57, st.dish);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      spoke(a, 15, 48, 6, 5.5, st.face);
      spoke(a, 46, 57, 5.5, 12, st.face); // flare into the rim
      // Highlight down one edge.
      g.save();
      g.rotate(a);
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(16, -3, 32, 1);
      g.restore();
    }
    ring(56, 2.5, st.face);
    hub(18, st.face);
    disc(8, st.cap || st.face);
    ring(8, 1, 'rgba(0,0,0,0.35)');
  } else if (st.spokes === 'te37') {
    // TE37-style: wide, flat, straight spokes running right out to the lip, with a step along
    // their length, and a big flat centre.
    shadedDish(57, st.dish);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      spoke(a, 14, 57, 15, 19, st.face);
      // The machined step down each spoke.
      g.save();
      g.rotate(a);
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(22, -1.2, 33, 2.4);
      g.fillStyle = 'rgba(255,255,255,0.2)';
      g.fillRect(22, 1.2, 33, 0.8);
      g.restore();
    }
    ring(56, 3, st.face);
    hub(21, st.face);
    disc(9, st.cap || '#1d1e21');
  } else if (st.spokes === 'six') {
    // Six straight, wide spokes.
    shadedDish(57, st.dish);
    for (let i = 0; i < 6; i++) spoke((i / 6) * Math.PI * 2, 12, 56, 12, 18, st.face);
    hub(19, st.face);
    disc(7, '#2b2c30');
  } else {
    // Steel wheel: plain dish with a ring of vent holes and a small cap.
    disc(57, st.face);
    g.fillStyle = '#060607';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.ellipse(Math.cos(a) * 36, Math.sin(a) * 36, 7, 5, a, 0, Math.PI * 2);
      g.fill();
    }
    ring(24, 3, '#2e2f33');
    hub(16, '#3a3b40');
    disc(6, '#2b2c30');
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  faceCache.set(styleId, t);
  return t;
}

// One wheel: tyre tread, sidewalls between the rim and the tread, the rim face and the inner side.
// Built facing +x (outward for a left wheel).
function makeWheel(ws, styleId, tyreMat, wallMat, color) {
  const group = new THREE.Group();
  const R = ws.radius;
  const r = ws.rimRadius + 0.012;
  const half = ws.width / 2000; // tread
  const rimHalf = ws.rimWidth / 2000; // rim lip (wider than the tread when stretched)
  const tread = new THREE.CylinderGeometry(R, R, half * 2, 20, 1, true);
  tread.rotateZ(Math.PI / 2);
  group.add(new THREE.Mesh(tread, tyreMat));
  // Sidewalls: from the rim lip out to the tread edge. Flat on a normal tyre; on a stretched one
  // they angle inward, so the rim lip stands proud of the tyre.
  for (const sgn of [1, -1]) {
    const wall = new THREE.LatheGeometry([new THREE.Vector2(r, sgn * rimHalf), new THREE.Vector2(R, sgn * half)], 20);
    wall.rotateZ(-Math.PI / 2);
    group.add(new THREE.Mesh(wall, wallMat));
  }
  const face = new THREE.CircleGeometry(r, 20);
  face.rotateY(Math.PI / 2);
  const rim = new THREE.Mesh(face, new THREE.MeshLambertMaterial({ map: rimTexture(styleId, color) }));
  rim.position.x = ws.stretched ? rimHalf + 0.004 : half - 0.02; // inside the sidewall, or proud when stretched
  group.add(rim);
  const back = new THREE.Mesh(new THREE.CircleGeometry(R, 20).rotateY(-Math.PI / 2), tyreMat);
  back.position.x = -Math.max(half, rimHalf);
  group.add(back);
  return group;
}

// The E30's body as a shape descriptor; other cars (shapes/rx7.js) provide the same fields.
const E30_SHAPE = {
  id: 'e30',
  build: () => ({ shell: bodyPolys(), cabin: greenhousePolys(), detail: detailPolys() }),
  section,
  nose: NOSE,
  tail: TAIL,
  plate: { y: 0.7, z: TAIL - 0.014 },
  pipe: [-0.52, 0.27, TAIL + 0.1],
  door: -0.3,
  lamps: HEADLAMPS,
};
export const SHAPES = { e30: E30_SHAPE, rx7: RX7_SHAPE, civic: CIVIC_SHAPE, s13: S13_SHAPE };
registerStockShapes(SHAPES); // so a Car Builder design can start from either body

// Real reflections: each car keeps a tiny cube map of what is around it (the garage, the road, the
// trees, other cars' lights), re-captured every few frames, and its paint reflects that.
const REFLECTORS = new Set();
let reflectTick = 0;
const _rp = new THREE.Vector3();
function inScene(o, scene) {
  while (o) {
    if (o === scene) return true;
    o = o.parent;
  }
  return false;
}
// Called once per frame before the scene is drawn. Each car redraws ONE face of its cube map
// at a time (a sixth of the work), round the six faces, so there's never a frame that has to draw
// the whole world six more times (that was a stutter every third of a second). Only the cars in
// the scene, and at most two a frame.
export function updateReflections(renderer, scene) {
  reflectTick++;
  let done = 0;
  for (const m of REFLECTORS) {
    if (done >= 2) break;
    if ((reflectTick + m.reflectPhase) % reflections.every !== 0 || !inScene(m.root, scene)) continue;
    done++;
    const cam = m.cubeCam;
    if (cam.coordinateSystem !== renderer.coordinateSystem) {
      cam.coordinateSystem = renderer.coordinateSystem;
      cam.updateCoordinateSystem();
    }
    m.root.visible = false; // the car mustn't reflect its own inside
    m.root.getWorldPosition(_rp);
    cam.position.set(_rp.x, _rp.y + 0.7, _rp.z);
    cam.updateMatrixWorld(true);
    const face = (m.cubeFace = ((m.cubeFace ?? -1) + 1) % 6);
    const prev = renderer.getRenderTarget();
    const prevFace = renderer.getActiveCubeFace();
    const prevMip = renderer.getActiveMipmapLevel();
    renderer.setRenderTarget(m.cubeRT, face);
    // (64 pixels across: the simple stand-in trees will do)
    scene.userData.plainTrees?.(true);
    renderer.render(scene, cam.children[face]);
    scene.userData.plainTrees?.(false);
    renderer.setRenderTarget(prev, prevFace, prevMip);
    m.root.visible = true;
  }
}
// (One face every 3 frames: the whole cube about 3 times a second. Less often on a slow phone.)
export const reflections = { every: 3 };

const frontTex = {};
function frontTexture(name, repeat) {
  if (frontTex[name] || typeof document === 'undefined') return frontTex[name] || null;
  const t = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL ?? './'}textures/${name}.png`, (tex) => {
    // A big photo (the S13's lamps and grille) is drawn smooth, so it reads sharp, not blocky.
    if (tex.image.width >= 256) {
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    }
  });
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  frontTex[name] = t;
  return t;
}

let lensTex = null;
function lensTexture() {
  if (lensTex || typeof document === 'undefined') return lensTex;
  lensTex = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL ?? './'}textures/headlamp.png`);
  lensTex.colorSpace = THREE.SRGBColorSpace;
  lensTex.magFilter = THREE.NearestFilter;
  lensTex.minFilter = THREE.NearestFilter;
  lensTex.generateMipmaps = false;
  return lensTex;
}

let glowTex = null;
function glowSpriteTexture() {
  glowTex ??= softTexture([255, 255, 255], [[0, 1], [0.25, 0.45], [1, 0]]);
  return glowTex;
}

export class CarModel {
  // spec: the car's physics spec; its `shape` picks the body ('e30' or 'rx7').
  constructor(spec, shapeId = spec.shape) {
    this.spec = spec;
    // A car from the Car Builder: its shapes, or the E30 if the design has gone.
    const design = !SHAPES[shapeId] && String(shapeId).startsWith('custom') ? (spec.design || loadDesigns().find((d) => d.id === shapeId)) : null;
    const shape = SHAPES[shapeId] || (design ? customShape(design) : E30_SHAPE);
    this.shape = shape;
    this.fromDesign = !!design;
    this.root = new THREE.Group();
    this.root.userData.carModel = this; // (so the replay can find every car on the road)
    const body = new THREE.Group();
    // bodyLift: how much higher a car's body sits over its wheels at stock ride height (the
    // S13's built body is drawn from the ground up, so it is lifted to its factory stance).
    body.position.y = GROUND + (spec.bodyLift || 0);
    this.root.add(body);

    const flat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const glassMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x05070a });
    this.headMat = new THREE.MeshLambertMaterial({ color: 0xe8ecf0, emissive: 0x000000, flatShading: true });
    // Round headlamp lenses: a pixelated photo of a real E30 lamp (fluted glass, inner reflector),
    // lit through the same pattern when the lights are on.
    this.lensMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x000000, map: lensTexture(), emissiveMap: lensTexture() });
    this.tailMat = new THREE.MeshLambertMaterial({ color: 0xd0141c, emissive: 0x000000, flatShading: true });

    const { shell, cabin, detail } = shape.build();
    this.clay = !!shape.clay; // shape-checking mode: the whole car one flat mid grey, bar the wheels
    // Painted panels get their own material so the paint colour can change.
    const white = (polys) => polys.map((p) => ({ ...p, color: [1, 1, 1] }));
    // Glossy paint: a sharp specular highlight where the light catches each panel.
    // Glossy paint: a tight, bright highlight (clear coat) and a soft reflection of sky and ground.
    this.cubeRT = new THREE.WebGLCubeRenderTarget(64, { generateMipmaps: false });
    this.cubeCam = new THREE.CubeCamera(0.3, 45, this.cubeRT); // (what's within 45 m)
    this.reflectPhase = REFLECTORS.size * 7;
    REFLECTORS.add(this);
    // Real car paint: a coloured base coat (a little rough) under a hard, glossy clear coat. Both
    // reflect what is round the car (the cube map above): sharp in the clear coat, soft below.
    const gloss = { roughness: 0.42, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.04, envMap: this.cubeRT.texture, envMapIntensity: 1.0 };
    this.paintMat = new THREE.MeshPhysicalMaterial({ color: 0xefeee6, vertexColors: true, flatShading: true, ...gloss });
    // A car built from shapes: the insides of the shapes draw too, so a hairline crack where two
    // shapes don't quite meet shows the paint behind it instead of the dark sky.
    if (design) for (const m of [this.paintMat, flat]) m.side = THREE.DoubleSide;
    if (design?.parts?.some((p) => p.soft)) for (const m of [this.paintMat, flat, glassMat]) addSoft(m);
    this.paintMesh = new THREE.Mesh(polyGeometry(white([...shell.paint, ...cabin.paint, ...(detail.paint || [])])), this.paintMat);
    body.add(this.paintMesh);
    // Panels with a widebody twin (the E36 M3's): which set each corner of the mesh belongs to.
    const altOf = (polys) => (polys.some((p) => p.alt) ? polys.flatMap((p) => Array(p.pts.length - 2).fill(p.alt || '')) : null);
    this.paintAlt = altOf([...shell.paint, ...cabin.paint, ...(detail.paint || [])]);
    this.cabinTop = new THREE.Mesh(polyGeometry(white(shell.cabinTop)), this.paintMat);
    body.add(this.cabinTop);
    // Rubber side and bumper strips carry a photo of real E30 moulding; the rest of the trim is flat.
    const allTrim = [...shell.trim, ...cabin.trim, ...detail.trim, ...(detail.chrome || [])];
    this.trimMesh = new THREE.Mesh(polyGeometry(allTrim.filter((p) => !p.molding)), flat);
    body.add(this.trimMesh);
    this.trimAlt = altOf(allTrim.filter((p) => !p.molding));
    const moldings = allTrim.filter((p) => p.molding);
    // The rear bumper's lowest rubber strip: a diffuser takes the panel below it, never the bumper.
    let lowStrip = Infinity;
    for (const p of moldings) for (const q of p.pts) if (q[2] < shape.tail + 0.15) lowStrip = Math.min(lowStrip, q[1]);
    this.bumperBottom = Number.isFinite(lowStrip) ? lowStrip - 0.01 : Infinity;
    if (moldings.length) {
      const pos = [];
      const uv = [];
      for (const p of moldings) {
        const g1 = polyGeometry([p]);
        const a = g1.attributes.position;
        const ys = p.pts.map((q) => q[1]);
        const y0 = Math.min(...ys);
        const y1 = Math.max(...ys);
        const along = Math.abs(p.pts[0][2] - p.pts[2][2]) > Math.abs(p.pts[0][0] - p.pts[2][0]) ? 2 : 0; // sides run along z, bumpers along x
        for (let i = 0; i < a.count; i++) {
          pos.push(a.getX(i), a.getY(i), a.getZ(i));
          uv.push([a.getX(i), 0, a.getZ(i)][along] / 0.6, (a.getY(i) - y0) / (y1 - y0 || 1));
        }
        g1.dispose();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      body.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: frontTexture('trim', true), flatShading: true })));
    }
    this.body = body;
    this.numberBoards = new THREE.Group();
    body.add(this.numberBoards);
    // Licence plate between the tail lamps (texture drawn from the shop settings).
    this.plateCanvas = document.createElement('canvas');
    this.plateCanvas.width = 256;
    this.plateCanvas.height = 128;
    this.plateTex = new THREE.CanvasTexture(this.plateCanvas);
    this.plateTex.colorSpace = THREE.SRGBColorSpace;
    this.plateTex.anisotropy = 4;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(shape.plate.w || 0.44, (shape.plate.w || 0.44) / 2), new THREE.MeshLambertMaterial({ map: this.plateTex }));
    plate.position.set(0, shape.plate.y, shape.plate.z);
    plate.rotation.y = Math.PI;
    body.add(plate);
    this.plateMesh = plate;
    this.glass = new THREE.Mesh(polyGeometry(cabin.glass), glassMat);
    this.glassMat = glassMat;
    this.designStrokes = design?.paintLayer?.length ? design.paintLayer : null;
    body.add(this.glass);
    this.shellMats = [this.paintMat, flat];
    // From inside, the backs of the body panels are the cabin's dark trim (pillars, door tops,
    // roof frame), not paint.
    for (const m of this.shellMats) darkInside(m);
    this.cockpit = new Cockpit();
    body.add(this.cockpit.root);
    body.add(new THREE.Mesh(polyGeometry(detail.tail), this.tailMat));
    // Textured front parts: slatted grille panel and vents, and the kidney grille, mapped flat
    // onto the nose (u across, v up).
    const flatUV = (polys, u0, u1, v0, v1) => {
      const g = polyGeometry(polys);
      const p = g.attributes.position;
      const uv = [];
      for (let i = 0; i < p.count; i++) uv.push((p.getX(i) - u0) / (u1 - u0), (p.getY(i) - v0) / (v1 - v0));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      return g;
    };
    if (detail.grille?.length) body.add(new THREE.Mesh(flatUV(detail.grille, 0, 0.5, 0.565, 0.74), new THREE.MeshLambertMaterial({ map: frontTexture('grille', true), flatShading: true })));
    if (detail.tailLens?.length) {
      // u runs from the outer end of each lamp (0) to the inner end (1), so both sides read
      // amber outside, white inside.
      const g = polyGeometry(detail.tailLens);
      const p = g.attributes.position;
      const uv = [];
      for (let i = 0; i < p.count; i++) uv.push((Math.abs(p.getX(i)) - 0.775) / (0.29 - 0.775), (p.getY(i) - 0.6) / 0.2);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      this.tailLensMat = new THREE.MeshLambertMaterial({ map: frontTexture('taillamp', false), emissiveMap: frontTexture('taillamp_glow', false), emissive: 0x000000 });
      body.add(new THREE.Mesh(g, this.tailLensMat));
    }
    // Photo-textured panels (decals): each a flat four-cornered panel with its own picture, and
    // lamp: 'head' | 'tail' if it lights up (its picture glows, through an optional glow map).
    this.lampDecals = [];
    // (all the panels with the same picture go in one mesh: one draw each, not one per triangle)
    const byTex = new Map();
    for (const d of detail.decals || []) {
      const k = `${d.tex}|${d.glow || ''}|${d.lamp || ''}`;
      if (!byTex.has(k)) byTex.set(k, { d, pos: [], uv: [] });
      const B = byTex.get(k);
      const [a, b, c, e] = d.pts;
      const [ua, ub, uc, ue] = d.uv;
      B.pos.push(...a, ...b, ...c, ...a, ...c, ...e);
      B.uv.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ue);
    }
    for (const { d, pos, uv } of byTex.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const mat = new THREE.MeshLambertMaterial({ map: frontTexture(d.tex, false), side: THREE.DoubleSide, ...(d.lamp ? { emissiveMap: frontTexture(d.glow || d.tex, false), emissive: 0x000000 } : {}) });
      const mesh = new THREE.Mesh(g, mat);
      if (d.lamp) {
        mesh.userData.lamp = d.lamp;
        this.lampDecals.push([mat, d.lamp]);
      }
      body.add(mesh);
    }
    if (detail.kidney?.length) body.add(new THREE.Mesh(flatUV(detail.kidney, 0.145, -0.145, 0.572, 0.738), new THREE.MeshLambertMaterial({ map: frontTexture('kidney', false), flatShading: true })));
    if (detail.head?.length) body.add(new THREE.Mesh(polyGeometry(detail.head), this.headMat));
    // A body's own factory wing (the E30 M3's bench spoiler): taken off when a wing is fitted.
    this.factoryWing = null;
    if (detail.factoryWing?.length) {
      this.factoryWing = new THREE.Mesh(polyGeometry(white(detail.factoryWing)), this.paintMat);
      body.add(this.factoryWing);
    }
    // Body-colour parts that are not part of the shell mesh (pop-up lids).
    this.lidMat = new THREE.MeshPhysicalMaterial({ color: 0xefeee6, flatShading: true, ...gloss });
    // Round headlamps with chrome rings (E30), or pop-up headlamps (RX-7).
    for (const [x, y, r] of shape.lamps || []) {
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(r, 20), this.lensMat);
      lamp.position.set(x, y, shape.lampZ ?? shape.nose + 0.014);
      body.add(lamp);
    }
    // Pop-up headlamps: closed, the pod sits flush in the bonnet; open, it rises a short way, a low
    // black box with the lamp in its front face.
    this.popups = (shape.popups || []).map(([x0, x1, z0, z1]) => {
      const L = z0 - z1;
      const w = Math.abs(x1 - x0);
      const yFront = shape.section(z0).belt;
      const yBack = shape.section(z1).belt;
      const tilt = Math.atan2(yBack - yFront, L); // the bonnet slope
      const pivot = new THREE.Group();
      pivot.position.set((x0 + x1) / 2, (yFront + yBack) / 2, (z0 + z1) / 2);
      pivot.rotation.x = tilt;
      const H = 0.14;
      const black = new THREE.MeshLambertMaterial({ color: 0x0b0b0d });
      const pod = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, H, L * 0.86), black);
      pod.position.y = -H / 2;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, L), this.lidMat);
      lid.position.y = 0.003;
      const lamp = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, H * 0.68), this.headMat);
      lamp.position.set(0, -H / 2, (L * 0.86) / 2 + 0.002);
      const box = new THREE.Group();
      box.add(pod, lid, lamp);
      pivot.add(box);
      body.add(pivot);
      return { box, H, pivot, tilt, side: Math.sign(x0 + x1) };
    });
    this.pop = 0;
    this.popTarget = 0;
    this.popUp = false; // hinged pop-ups (the F355's): up, or folded into the bonnet
    this.popLift = 0;
    // A built car's drawing (from the Car Builder's DRAW), over its paint, trim, glass and lamps.
    if (design?.paintLayer?.length && typeof document !== 'undefined') {
      const { tex } = paintTexture(design.paintLayer);
      for (const m of [this.paintMat, flat, glassMat, this.tailMat, this.headMat]) addPaintLayer(m, tex);
    }

    this.tyreMat = new THREE.MeshLambertMaterial({ color: 0x151517 });
    this.wallMat = new THREE.MeshLambertMaterial({ color: 0x1f1f22, side: THREE.DoubleSide });
    this.wheels = [];
    for (let i = 0; i < 4; i++) {
      const steer = new THREE.Group();
      const camber = new THREE.Group();
      steer.add(camber);
      this.root.add(steer);
      this.wheels.push({ steer, camber, spin: null, side: i % 2 === 0 ? 1 : -1, front: i < 2 });
    }
    // Exhaust tailpipe under the right of the rear bumper, and the flame that can shoot from it.
    this.pipeMat = new THREE.MeshLambertMaterial({ color: 0x9a9da3 });
    this.pipe = new THREE.Group();
    this.pipe.position.set(...shape.pipe); // body group coordinates: height above the ground
    body.add(this.pipe);
    this.flameGroup = new THREE.Group();
    const outer = new THREE.ConeGeometry(1, 1, 10, 1, true);
    outer.rotateX(-Math.PI / 2);
    outer.translate(0, 0, -0.5);
    this.flameOuter = new THREE.Mesh(outer, new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.flameInner = new THREE.Mesh(outer, new THREE.MeshBasicMaterial({ color: 0x7ab8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.flameGroup.add(this.flameOuter, this.flameInner);
    this.flameGroup.visible = false;
    body.add(this.flameGroup);
    // Its twin on the other side, for cars with tips both sides (the F355, the RX-7's kit).
    this.flameMirror = new THREE.Group();
    this.flameMirrorOuter = new THREE.Mesh(outer, this.flameOuter.material);
    this.flameMirrorInner = new THREE.Mesh(outer, this.flameInner.material);
    this.flameMirror.add(this.flameMirrorOuter, this.flameMirrorInner);
    this.flameMirror.visible = false;
    this.flameMirrored = false;
    body.add(this.flameMirror);
    this.flameLife = 0;
    this.flameMax = 0;
    this.applySetup(TUNABLE_DEFAULTS);
  }

  // A short burst of flame from the tailpipe (race exhaust).
  flame(strength = 1) {
    this.flameLife = Math.max(this.flameLife, 0.09 + 0.08 * strength);
    this.flameMax = Math.max(this.flameMax * (this.flameLife > 0 ? 1 : 0), strength);
  }

  // Animate the flame: flickers, then shrinks away. (Also swings the pop-up headlamps.)
  updateFx(dt) {
    if (this.popHinge && this.popMeshes?.length) {
      const target = this.popUp ? 1 : 0;
      if (this.popLift !== target) {
        this.popLift += Math.max(-dt * 1.6, Math.min(dt * 1.6, target - this.popLift));
        this.#swingPopups();
      }
    }
    if (this.popups.length) {
      this.pop += Math.max(-dt * 2.2, Math.min(dt * 2.2, this.popTarget - this.pop));
      const e = this.pop * this.pop * (3 - 2 * this.pop);
      for (const p of this.popups) {
        // Rising, the pod also comes upright, so the lamps face straight ahead.
        // Raised, the pod leans back about 20 degrees and slants down toward the outside,
        // following the curve of the wing.
        p.box.position.y = (p.H - 0.01) * e;
        p.pivot.rotation.x = p.tilt + (-0.35 - p.tilt) * e;
        p.pivot.rotation.z = 0; // level from the front
      }
    }
    if (this.flameLife <= 0) {
      this.flameGroup.visible = false;
      this.flameMirror.visible = false;
      this.flameMax = 0;
      return;
    }
    this.flameLife -= dt;
    const k = Math.max(0, Math.min(1, this.flameLife / 0.12)) * this.flameMax;
    const r = this.tipRadius * (1.1 + Math.random() * 0.5);
    const len = (0.18 + Math.random() * 0.22) * (0.5 + k);
    this.flameGroup.visible = k > 0.02;
    this.flameOuter.scale.set(r * 1.5, r * 1.5, len);
    this.flameInner.scale.set(r * 0.8, r * 0.8, len * 0.45);
    this.flameOuter.material.opacity = 0.5 + 0.4 * k;
    this.flameMirror.visible = this.flameGroup.visible && this.flameMirrored;
    if (this.flameMirror.visible) {
      const f = this.flameGroup;
      this.flameMirror.position.set(-f.position.x, f.position.y, f.position.z);
      this.flameMirror.rotation.set(f.rotation.x, -f.rotation.y, 0);
      this.flameMirrorOuter.scale.copy(this.flameOuter.scale);
      this.flameMirrorInner.scale.copy(this.flameInner.scale);
    }
  }

  // sideX: out of the side skirts at this far from the middle, instead of under the tail.
  #buildPipe(type, sideX = 0) {
    const ex = EXHAUSTS[type] || EXHAUSTS.stock;
    this.tipRadius = ex.tip;
    this.pipe.clear();
    const len = type === 'stock' ? 0.16 : 0.22;
    const tube = new THREE.CylinderGeometry(ex.tip, ex.tip, len, 12, 1, true);
    tube.rotateX(Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({ color: type === 'race' ? 0x8a6a4a : 0x9a9da3, side: THREE.DoubleSide });
    const hole = new THREE.MeshBasicMaterial({ color: 0x0a0a0a });
    // One tip, or two side by side (a twin-tip design).
    const twin = sideX ? 0 : this.shape.pipeTwin || 0;
    if (twin) {
      // Twin tips are slimmed, if need be, to sit side by side.
      const r = Math.min(ex.tip, twin / 2 - 0.004);
      tube.scale(r / ex.tip, r / ex.tip, 1);
      this.tipRadius = r;
    }
    for (const dx of twin ? [-twin / 2, twin / 2] : [0]) {
      const m = new THREE.Mesh(tube, mat);
      m.position.set(dx, 0, -len / 2 + 0.06);
      const inside = new THREE.Mesh(new THREE.CircleGeometry(this.tipRadius * 0.92, 12), hole);
      inside.rotation.y = Math.PI;
      inside.position.set(dx, 0, -len + 0.07);
      this.pipe.add(m, inside);
    }
    // The pipe running forward under the car to the front wheels: back along the side, then
    // across to the middle by the rear axle and on up the tunnel.
    if (this.shape.pipeRun) {
      const r = this.tipRadius * 0.9;
      const [px, , pz] = this.shape.pipe;
      const zRear = this.spec.rearAxleZ + 0.35 - pz; // (pipe-local: forward is +z)
      const zMid = this.spec.rearAxleZ + 0.9 - pz;
      const zEnd = this.spec.frontAxleZ - 0.38 - pz;
      const xMid = -px * 0.85; // to just off the middle of the car
      const run = (a, b) => {
        const d = new THREE.Vector3().subVectors(b, a);
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10, 1, true), mat);
        seg.position.copy(a).addScaledVector(d, 0.5);
        seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        this.pipe.add(seg);
      };
      const pts = [[0, 0, 0.06], [0, 0.005, zRear], [xMid, 0.01, zMid], [xMid, 0.01, zEnd]].map((q) => new THREE.Vector3(...q));
      for (let k = 0; k < pts.length - 1; k++) run(pts[k], pts[k + 1]);
      // A muffler box on the way.
      const muff = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.4), mat);
      muff.position.set(0, 0.01, (0.06 + zRear) / 2);
      this.pipe.add(muff);
    }
    this.flameGroup.position.set(this.shape.pipe[0], this.shape.pipe[1], this.shape.pipe[2] - len + 0.06);
    this.flameGroup.rotation.set(0, 0, 0);
    this.pipe.position.set(...this.shape.pipe);
    if (this.pipeR) this.pipeR.visible = false;
    if (sideX) {
      // Turned to point out of the side and a little back.
      const a = 0.45;
      const tip = [sideX + 0.02, 0.215, -0.56];
      const end = len - 0.06; // (from the pipe's own middle to its tip)
      this.pipe.rotation.set(0, -Math.PI / 2 + a, 0);
      this.pipe.position.set(tip[0] - end * Math.cos(a), tip[1], tip[2] + end * Math.sin(a));
      this.pipeR ??= new THREE.Group();
      this.pipeR.clear();
      this.pipeR.add(...this.pipe.children.map((c) => c.clone()));
      this.pipeR.position.set(-this.pipe.position.x, tip[1], this.pipe.position.z);
      this.pipeR.rotation.set(0, Math.PI / 2 - a, 0);
      this.pipeR.visible = true;
      this.pipe.parent.add(this.pipeR);
      this.flameGroup.position.set(...tip);
      this.flameGroup.rotation.copy(this.pipe.rotation);
    } else this.pipe.rotation.set(0, 0, 0);
    this.exhaustType = type;
  }

  // Rebuild the wheels for a tuning setup: rim style and size, tyre sidewall and camber.
  // The roof: its height, back edge and half width (from the cabin's painted top).
  #roof() {
    if (this.roofInfo) return this.roofInfo;
    const a = this.paintMesh.geometry.attributes.position;
    let y = -1;
    for (let i = 0; i < a.count; i++) y = Math.max(y, a.getY(i));
    let zRear = 9;
    let hw = 0;
    for (let i = 0; i < a.count; i++)
      if (a.getY(i) > y - 0.04) {
        zRear = Math.min(zRear, a.getZ(i));
        hw = Math.max(hw, Math.abs(a.getX(i)));
      }
    this.roofInfo = { y, zRear, hw: hw || 0.55 };
    return this.roofInfo;
  }

  // The materials the livery and damage are drawn on.
  get decalMats() {
    return [this.paintMat, this.glassMat];
  }

  // The windscreen's top edge and the roof (for a screen banner, a two-tone roof or bonnet).
  glassEdge() {
    const a = this.glass.geometry.attributes.position;
    let y = -1;
    let z1 = -9;
    for (let i = 0; i < a.count; i++) if (a.getZ(i) > 0) y = Math.max(y, a.getY(i));
    let z0 = 9;
    let roofRear = 9;
    for (let i = 0; i < a.count; i++) {
      const vy = a.getY(i);
      const vz = a.getZ(i);
      if (vz > 0) z1 = Math.max(z1, vz);
      if (vy > y - 0.05) {
        roofRear = Math.min(roofRear, vz);
        if (vz > -0.4) z0 = Math.min(z0, vz);
      }
    }
    // A car built from shapes: its roof is the top of the paint (glass pieces round the cabin can
    // reach roof height anywhere along it, so they don't say where the roof starts).
    if (this.fromDesign) {
      const r = this.#roof();
      const p = this.paintMesh.geometry.attributes.position;
      let front = -9;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > r.y - 0.04 && Math.abs(p.getX(i)) < r.hw + 0.01) front = Math.max(front, p.getZ(i));
      if (front > r.zRear) return { y, z0: front + 0.05, z1: z1 === -9 ? 0.8 : z1, roofRear: r.zRear };
    }
    return { y, z0: z0 === 9 ? 0 : z0, z1: z1 === -9 ? 0.8 : z1, roofRear: roofRear === 9 ? -1 : roofRear };
  }

  // Livery and damage (the player's car, and the rival): drawn on the paint layer when there's
  // any (cars without stay as they were, no extra texture).
  #decals() {
    if (!this.decals && typeof document !== 'undefined') this.decals = new Decals(this);
    return this.decals;
  }

  // Damage: { strokes (scrapes and scuffs), dents: [{ p, n, s }] } in car space.
  setDamage(damage) {
    const broken = damage && (Object.keys(damage.lamps || {}).length || Object.keys(damage.sag || {}).length || Object.keys(damage.parts || {}).length || damage.glass?.length);
    if (!this.decals && !damage?.strokes?.length && !damage?.dents?.length && !broken && !this.damageNow) return;
    if (this.decals || damage?.strokes?.length || damage?.dents?.length) this.#decals()?.draw(this.decals?.look ?? this.lastLook, damage);
    this.damageNow = damage;
    this.#refreshBody();
    // Broken lamps and cracked glass.
    if (this.damageFx) this.body.remove(this.damageFx);
    this.damageFx = brokenOverlays(this, damage);
    this.body.add(this.damageFx);
    // Kit and aero pieces: bent, or with bits knocked off (which fall to the road).
    const fresh = new Set((damage?.events || []).filter((e) => e.kind === 'off').map((e) => e.piece));
    const fallen = breakAero(this.aeroGroup, damage, this.shape, fresh);
    if (damage) damage.events = [];
    if (fallen.length) this.onDebris?.(fallen, this.body);
  }

  // The lamp glows (made on first use), so damage can find the lamps.
  ensureGlows() {
    this.glows ??= this.#makeGlows();
    return this.glows;
  }

  // The body panels' shape: dents pushed in, and the rear valance taken off under a diffuser.
  #refreshBody() {
    const damage = this.damageNow;
    // Dents: push the paint in, deepest at the middle (a few centimetres at most).
    const g = this.paintMesh.geometry;
    const pos = g.attributes.position;
    this.basePos ??= pos.array.slice();
    pos.array.set(this.basePos);
    for (const d of damage?.dents || []) {
      const R = 0.18 + d.s * 0.22;
      const depth = 0.012 + d.s * 0.03;
      for (let i = 0; i < pos.count; i++) {
        const dx = this.basePos[i * 3] - d.p[0];
        const dy = this.basePos[i * 3 + 1] - d.p[1];
        const dz = this.basePos[i * 3 + 2] - d.p[2];
        const r = Math.hypot(dx, dy, dz);
        if (r >= R) continue;
        const k = depth * (1 - r / R) ** 2;
        pos.array[i * 3] -= d.n[0] * k;
        pos.array[i * 3 + 1] -= d.n[1] * k;
        pos.array[i * 3 + 2] -= d.n[2] * k;
      }
    }
    // Bumper corners hanging off their clips.
    sagPositions(pos.array, this.basePos, damage?.sag, this.shape);
    this.#foldPanels(pos.array, this.paintAlt);
    this.#cutValance(this.paintMesh, pos.array, null);
    pos.needsUpdate = true;
    const tp = this.trimMesh.geometry.attributes.position;
    this.trimBase ??= tp.array.slice();
    tp.array.set(this.trimBase);
    sagPositions(tp.array, this.trimBase, damage?.sag, this.shape);
    this.#foldPanels(tp.array, this.trimAlt);
    this.#cutValance(this.trimMesh, tp.array);
    tp.needsUpdate = true;
  }

  // Of the panels that come in two sets (stock, and cut for the widebody), only the fitted set shows:
  // the other one's triangles are folded away to nothing.
  #foldPanels(arr, alt) {
    if (!alt) return;
    const on = this.panels || 'stock';
    alt.forEach((a, k) => {
      if (!a || a === on) return;
      for (let i = 3; i < 9; i++) arr[k * 9 + i] = arr[k * 9 + (i % 3)];
    });
  }

  // With a diffuser fitted, the panel under the rear bumper (the valance) comes off: those
  // triangles are folded away to nothing.
  #cutValance(mesh, arr) {
    // Widebody: the arches are cut up to the flares' (higher) line.
    if (this.archCut) {
      // Clip, rather than drop, the body at the flare's opening: every point inside the opening
      // (the arch, and straight down both sides to the sill) is pushed out to its edge, so no
      // part of the body is left showing inside the well.
      for (const az of [this.spec.frontAxleZ, this.spec.rearAxleZ]) {
        const { cy, R, hw } = archOf(this.shape, az);
        const Rc = R + 0.004;
        for (let i = 0; i < arr.length; i += 3) {
          if (Math.abs(arr[i]) < hw - 0.35) continue;
          const dy = arr[i + 1] - cy;
          const dz = arr[i + 2] - az;
          if (dy >= 0) {
            const r = Math.hypot(dz, dy);
            if (r >= Rc) continue;
            if (r < 1e-6) { arr[i + 1] = cy + Rc; continue; }
            arr[i + 1] = cy + (dy * Rc) / r;
            arr[i + 2] = az + (dz * Rc) / r;
          } else if (Math.abs(dz) < Rc) arr[i + 2] = az + (dz < 0 ? -Rc : Rc);
        }
      }
    }
    if (!this.valanceOff) return;
    // The valance is the underside sweeping up to the tail: the faces lying along the body's
    // bottom line in the last 30 cm.
    const tail = this.shape.tail;
    const zCut = tail + 0.3;
    for (let t = 0; t < arr.length; t += 9) {
      const cy = (arr[t + 1] + arr[t + 4] + arr[t + 7]) / 3;
      const cz = (arr[t + 2] + arr[t + 5] + arr[t + 8]) / 3;
      if (cz < zCut && cy < this.shape.section(cz).bottom + 0.035 && cy < (this.bumperBottom ?? Infinity)) for (let k = 3; k < 9; k++) arr[t + k] = arr[t + (k % 3)];
    }
  }

  applySetup(tune) {
    this.#applyLooks(tune);
    this.lastLook = tune;
    // Aero and bolt-ons (rebuilt only when they change).
    if (this.factoryWing) this.factoryWing.visible = !tune.wing || tune.wing === 'none';
    const aeroKey = [tune.roofRack, tune.lowSpoiler, tune.lowSpoilerColor, tune.frontLip, tune.chinLip, tune.sideSkirts, tune.diffuser, tune.wing, tune.towHook, tune.towColor, tune.hoodPins, tune.hood, tune.mirrors, tune.widebody, tune.flareColor, tune.frontColor, tune.sideColor, tune.rearColor, tune.hoodColor, tune.wingColor, tune.mirrorColor, tune.roofWing, tune.popups, tune.roofColor].join('|');
    if (aeroKey !== this.aeroKey) {
      this.aeroKey = aeroKey;
      if (this.aeroGroup) {
        this.body.remove(this.aeroGroup);
        this.aeroGroup.traverse((o) => o.geometry?.dispose());
      }
      const panels = tune.widebody === 'gtr' ? 'gtr' : 'stock'; // (the BM Sports arches sit over the stock panels)
      if (this.valanceOff !== (tune.diffuser === true) || this.archCut !== (tune.widebody === true) || (this.paintAlt && this.panels !== panels)) {
        this.panels = panels;
        this.valanceOff = tune.diffuser === true;
        this.archCut = tune.widebody === true; // (custom fenders are the kit's own)
        this.#refreshBody();
      }
      this.aeroGroup = buildAero(this.shape, tune, this.paintMat, [this.spec.frontAxleZ, this.spec.rearAxleZ], this.#roof(), this.headMat);
      // (kit lamps are new meshes: make the lamp glows again)
      if (this.glows) {
        for (const g of [...this.glows.head, ...this.glows.tail]) g.parent?.remove(g);
        this.glows = null;
      }
      this.body.add(this.aeroGroup);
      this.aeroLamps = [];
      this.aeroGroup.traverse((o) => o.userData.lampMat && this.aeroLamps.push(o.userData.lampMat));
      breakAero(this.aeroGroup, this.damageNow, this.shape, null);
      this.setPopupsHidden(this.popupsHidden);
    }
    if (this.decals || hasLivery(tune)) this.#decals()?.draw(tune, this.decals?.damage);
    if (this.clay) {
      this.clayMat ??= new THREE.MeshLambertMaterial({ color: 0x808080, flatShading: true, side: THREE.DoubleSide });
      this.body.traverse((o) => {
        if (o.isMesh || o.isSprite) o.material = o.isSprite ? o.material : this.clayMat;
      });
      this.pipeMat?.color.setHex(0x808080);
    }
    // An exhaust hood (the EF Civic's) takes the place of the tailpipe: the flames come out of
    // its pipe, pointing up.
    // The RX-7's custom rear bumper has its own chrome tips: the flames come out of those.
    const hoodPipe = tune.hood === 'custom' && this.shape.hoodPipe;
    // A track rear with its own exhaust: the RX-7's twin chrome tips, the F355's centre pipe
    // (where the plate was: the plate comes off).
    const trackTips = !hoodPipe && tune.diffuser === 'track' && TRACK_TIPS[this.shape.id];
    const ownTips = trackTips || (!hoodPipe && this.shape.ownTips);
    const kitTips = !!ownTips;
    this.plateMesh.visible = !(trackTips && this.shape.id === MY_F355.id);
    // The M3 GTR rear bumper leaves no room for tailpipes: the exhaust comes out of the side skirts,
    // both sides, just ahead of the rear wheels.
    const sidePipe = tune.diffuser === 'gtr' ? (tune.sideSkirts === 'gtr' ? 0.955 : 0.865) : 0;
    const pipeKey = `${tune.exhaust || 'stock'}|${hoodPipe ? 'hood' : kitTips ? 'kit' + ownTips : 'tail' + sidePipe}`;
    if (this.pipeKey !== pipeKey) {
      this.pipeKey = pipeKey;
      this.#buildPipe(tune.exhaust || 'stock', sidePipe);
      this.flameMirrored = !!sidePipe;
      this.pipe.visible = !hoodPipe && !kitTips;
      if (kitTips) {
        this.flameGroup.position.set(...ownTips);
        this.flameMirrored = Math.abs(ownTips[0]) > 0.05; // tips both sides: flames both sides
        this.tipRadius = 0.06;
      }
      if (hoodPipe) {
        this.flameGroup.position.set(...hoodPipe);
        this.flameGroup.rotation.set(Math.PI / 2, 0, 0);
        this.tipRadius = 0.038;
      }
    }
    const ws = wheelSetup(tune);
    const key = `${tune.wheel}|${wheelColorOf(tune.wheel, tune.wheelColor)}|${ws.rim}|${ws.profile}|${ws.stretched}|${ws.widthFront}|${ws.widthRear}`;
    for (const w of this.wheels) {
      if (this.wheelKey !== key) {
        if (w.spin) {
          w.camber.remove(w.spin);
          w.spin.traverse((o) => o.geometry?.dispose());
        }
        w.spin = makeWheel({ ...ws, width: w.front ? ws.widthFront : ws.widthRear }, tune.wheel, this.tyreMat, this.wallMat, tune.wheelColor);
        if (w.side < 0) w.spin.scale.x = -1; // right-hand wheels: rim faces outward
        w.camber.add(w.spin);
      }
      // Wider tyres stick out a little; negative camber tilts the tops in.
      w.spin.position.x = w.side * ((ws.rimWidth - 195) / 2000);
      const deg = w.front ? tune.camberFront ?? 1 : tune.camberRear ?? 0.5;
      w.camber.rotation.z = (w.side * deg * Math.PI) / 180;
    }
    this.wheelKey = key;
  }

  // The pop-up headlights (the RX-7's), taken off with the pop-up button until it's hit again.
  setPopupsHidden(hidden) {
    // (pop-ups on a hinge (the F355's) fold down instead: see setPopupsUp)
    this.popHinge = this.aeroGroup?.userData.popHinge || null;
    this.popupsHidden = !!hidden && !this.popHinge;
    this.hasPopups = false;
    this.popMeshes = [];
    this.aeroGroup?.traverse((o) => {
      if (!o.userData.popup) return;
      this.hasPopups = true;
      o.visible = !this.popupsHidden;
      if (this.popHinge) this.popMeshes.push(o);
    });
    if (this.popHinge) this.#swingPopups();
  }

  // Pop-ups on a hinge: up or down. They come up with the headlights and go down when they go
  // off, and the pop-up button puts them up or down in between.
  setPopupsUp(up) {
    this.popUp = !!up;
  }

  // Lowered, each pod turns about the hinge at its back and sinks into the bonnet.
  #swingPopups() {
    const h = this.popHinge;
    const e = this.popLift * this.popLift * (3 - 2 * this.popLift); // eased 0 (down) .. 1 (up)
    const a = (h.angle ?? 0) * (1 - e);
    const c = Math.cos(a);
    const sn = Math.sin(a);
    for (const m of this.popMeshes) {
      m.rotation.x = a;
      m.position.set(0, h.y - (h.y * c - h.z * sn) - h.drop * (1 - e), h.z - (h.y * sn + h.z * c));
    }
  }

  setLights(on, braking) {
    this.popTarget = on ? 1 : 0;
    // Hinged pop-ups follow the headlights when they come on or go off.
    // (The E30 wagon's sunroof is on the same button, but has nothing to do with the lights.)
    if (on !== this.lightsWereOn && !this.popHinge?.sunroof) this.popUp = on;
    this.lightsWereOn = on;
    const head = (HEADLIGHTS[this.headColor] || HEADLIGHTS.white)[1];
    this.headMat.emissive.setHex(on ? head : 0x000000);
    this.lensMat.emissive.setHex(on ? head : 0x000000);
    this.tailMat.emissive.setHex(braking ? 0xff1a1a : on ? 0x550000 : 0x000000);
    this.tailLensMat?.emissive.setHex(braking ? 0xff1a1a : on ? 0x550000 : 0x000000);
    for (const [m, kind] of [...(this.lampDecals || []), ...(this.aeroLamps || [])]) m.emissive.setHex(kind === 'head' ? (on ? 0xbfbcb0 : 0x000000) : braking ? 0xff3a2a : on ? 0x6a1010 : 0x000000);
    // A soft glow round each lamp.
    this.glows ??= this.#makeGlows();
    for (const g of this.glows.head) {
      g.visible = on && !g.userData.broken;
      g.material.color.setHex(head);
    }
    for (const g of this.glows.tail) {
      g.visible = (on || braking) && !g.userData.broken;
      g.material.opacity = braking ? 0.75 : 0.4;
      g.scale.setScalar(braking ? 0.55 : 0.42);
    }
  }

  // Glow sprites on the lamp meshes (so they follow pop-up headlights), one at each end of a lamp
  // that spans the car and one in the middle of a small one.
  #makeGlows() {
    const tex = glowSpriteTexture();
    const out = { head: [], tail: [] };
    const box = new THREE.Box3();
    this.root.updateMatrixWorld(true);
    this.root.traverse((o) => {
      if (!o.isMesh || (o.material !== this.headMat && o.material !== this.lensMat && o.material !== this.tailMat && o.material !== this.tailLensMat && !o.userData.lamp)) return;
      const tail = o.material === this.tailMat || o.material === this.tailLensMat || o.userData.lamp === 'tail';
      o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox);
      const c = box.getCenter(new THREE.Vector3());
      const w = box.max.x - box.min.x;
      const xs = w > 0.6 ? [box.min.x + 0.18, box.max.x - 0.18] : [c.x];
      for (const x of xs) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: tail ? 0xff2a1a : 0xfff2d8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: tail ? 0.45 : 0.3 }));
        s.position.set(x, c.y, tail ? box.min.z - 0.05 : box.max.z + 0.05);
        // A small glow, close round the lamp.
        s.scale.setScalar(tail ? 0.42 : 0.38);
        s.visible = false;
        o.add(s);
        (tail ? out.tail : out.head).push(s);
      }
    });
    return out;
  }

  // In-car view: show the cockpit, take the glass out so you can see through it, and draw the
  // inside faces of the shell (pillars, roof edges).
  setInterior(on) {
    this.cockpit.root.visible = on;
    this.glass.visible = !on;
    this.cabinTop.visible = !on;
    for (const m of this.shellMats) {
      const side = on ? THREE.DoubleSide : THREE.FrontSide;
      if (m.side !== side) {
        m.side = side;
        m.needsUpdate = true;
      }
    }
  }

  // ---------- Looks from the tuning shop: paint, body kit, light colours, number boards ----------
  #applyLooks(t) {
    this.cockpit.setSeats('stock');
    this.paintMat.color.set(t.paint || '#efeee6');
    this.lidMat.color.set(t.paint || '#efeee6');
    this.headColor = 'white'; // (lamp colours are not customisable)
    const head = (HEADLIGHTS[this.headColor] || HEADLIGHTS.white)[1];
    this.headMat.color.setHex(head).lerp(new THREE.Color(0xe8ecf0), 0.35);
    this.lensMat.color.setHex(head).lerp(new THREE.Color(0xffffff), 0.6);
    this.tailMat.color.setHex(TAILLIGHTS.red[1]);
    if (!this.plateDrawn) {
      this.plateDrawn = true;
      this.#drawPlate();
    }
    const numKey = `${t.numbers}|${t.number}|${t.numberW}|${t.numberH}`;
    if (this.numKey !== numKey) {
      this.numKey = numKey;
      this.#buildNumbers(t);
    }
  }

  // Every car wears the same plate: a photo of a real Okinawa plate, drawn crisp and pixelated.
  #drawPlate() {
    const st = PLATES.okinawa;
    const c = this.plateCanvas;
    const g = c.getContext('2d');
    g.fillStyle = st.bg;
    g.fillRect(0, 0, c.width, c.height);
    this.plateTex.needsUpdate = true;
    const img = new Image();
    img.onload = () => {
      g.imageSmoothingEnabled = false;
      g.drawImage(img, 0, 0, c.width, c.height);
      this.plateTex.needsUpdate = true;
    };
    img.src = `${import.meta.env?.BASE_URL ?? './'}${st.image}`;
  }

  // Race number boards on both doors: a white square with a black number, size set in the shop.
  #buildNumbers(t) {
    this.numberBoards.traverse((o) => {
      o.geometry?.dispose();
      o.material?.map?.dispose();
    });
    this.numberBoards.clear();
    if (!t.numbers) return;
    const w = Math.max(0.15, Math.min(0.8, t.numberW ?? 0.42));
    const h = Math.max(0.15, Math.min(0.36, t.numberH ?? 0.3));
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = Math.round((128 * h) / w);
    const g = c.getContext('2d');
    g.fillStyle = '#f4f4ef';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#111';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const label = String(Math.max(0, Math.min(999, Math.round(t.number ?? 18))));
    const size = Math.min(c.height * 0.82, (c.width * 1.5) / Math.max(1, label.length));
    g.font = `900 ${size}px Impact, 'Arial Black', sans-serif`;
    g.fillText(label, c.width / 2, c.height / 2 + size * 0.04);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2 });
    // Centre of the door, between the rub strip and the shoulder crease.
    const y = 0.47 + h / 2;
    for (const side of [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(side * (this.shape.section(this.shape.door).hw + 0.012), y, this.shape.door);
      m.rotation.y = side * (Math.PI / 2);
      this.numberBoards.add(m);
    }
  }

  // Place the wheels from the simulation: suspension travel, steering and spin.
  // Body roll: the body leans out of corners, squats under power and dives under braking, on
  // springs (a little overshoot as it settles). Coilovers hold it flatter. Looks only: the
  // physics chassis underneath is unchanged.
  updateRoll(dt, vel, coilovers = false) {
    if (!(dt > 0)) return;
    const r = (this.rollState ||= { prev: null, ax: 0, az: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0 });
    const v = new THREE.Vector3(vel.x, vel.y, vel.z);
    if (r.prev) {
      // Acceleration in the car's frame (x left, z forward), in g, smoothed a little.
      const a = v.clone().sub(r.prev).divideScalar(dt).applyQuaternion(this.root.quaternion.clone().invert());
      const k = 1 - Math.exp(-dt * 12);
      r.ax += (Math.max(-2, Math.min(2, a.x / 9.81)) - r.ax) * k;
      r.az += (Math.max(-2, Math.min(2, a.z / 9.81)) - r.az) * k;
    }
    r.prev = v;
    const stiff = coilovers ? 0.55 : 1;
    const rollTo = r.ax * 0.06 * stiff; // about 3.4 degrees at 1 g on road springs
    const pitchTo = -r.az * 0.03 * stiff; // nose down under braking, up under power
    const w = 2 * Math.PI * (coilovers ? 2.6 : 2.0); // body frequency
    const z = coilovers ? 0.7 : 0.45; // damping (road springs float a little)
    const h = Math.min(dt, 1 / 30);
    r.rollV += (w * w * (rollTo - r.roll) - 2 * z * w * r.rollV) * h;
    r.roll += r.rollV * h;
    r.pitchV += (w * w * (pitchTo - r.pitch) - 2 * z * w * r.pitchV) * h;
    r.pitch += r.pitchV * h;
    r.roll = Math.max(-0.12, Math.min(0.12, r.roll));
    r.pitch = Math.max(-0.06, Math.min(0.06, r.pitch));
    this.body.rotation.z = r.roll;
    this.body.rotation.x = r.pitch;
  }

  syncWheels(vehicle) {
    const s = this.spec;
    for (let i = 0; i < 4; i++) {
      const w = vehicle.wheels[i];
      const m = this.wheels[i];
      m.steer.position.set(w.x, (w.mountY ?? vehicle.mountY ?? s.wheelMountY) - s.suspensionRest + w.compression, w.z);
      m.steer.rotation.set(0, w.steer, 0);
      m.spin.rotation.x = w.angle;
    }
  }
}
