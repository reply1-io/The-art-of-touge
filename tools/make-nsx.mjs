// Builds the Car Builder's NA1 NSX the way the hand-made cars in the garage are built: a brick.
// Square front and back, straight parallel sides, big flat slabs, one straight bevel along the
// shoulder, flat glass, and plain boxes for nearly everything else. The corner points were measured off photos of a real
// 1991 car.      node tools/make-nsx.mjs        writes src/builder/myNSX.js
// Metres: x left, y up from the ground, z forward from midway between the axles.
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';

const parts = [];
let ids = 0;
const R = (v) => +v.toFixed(4);
const sub = (a, b) => a.map((v, k) => v - b[k]);
const add = (a, b) => a.map((v, k) => v + b[k]);
const dot = (a, b) => a.reduce((s, v, k) => s + v * b[k], 0);
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));
const L = [1, 0, 0], U = [0, 1, 0], F = [0, 0, 1], B = [0, 0, -1];

// The shape below is laid out at the real car's size (wheels 2.53 m apart), then brought down to sit
// with the F355: its wheelbase, 2.28 m, and the width and overhangs down by the same share. The
// stretch round each wheel only slides, so the arches stay big enough for the tyres.
const K = 2.28 / 2.53;
const ZMAP = [[2.115, 1.28 + 0.85 * K], [1.622, 1.637], [0.905, 0.923], [-0.905, -0.643], [-1.62, -1.358], [-2.26, -1 - 0.995 * K]];
const fz = (z) => { let k = 0; while (k < ZMAP.length - 2 && z < ZMAP[k + 1][0]) k++; const [a, b] = [ZMAP[k], ZMAP[k + 1]]; return b[1] + ((z - b[0]) * (a[1] - b[1])) / (a[0] - b[0]); };
const fit = ([x, y, z]) => [x * K, y, fz(z)];

// A flat slab: a polygon (it may have notches) given thickness. `out` says which way it faces;
// it's thick the other way, by t, or along `d` when that's given.
function slab(name, pts, mat, out, { t = 0.04, d, ...extra } = {}) {
  pts = pts.map(fit);
  let n = [0, 0, 0];
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; n = add(n, [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]); });
  if (dot(n, out) < 0) { pts = [...pts].reverse(); n = n.map((v) => -v); }
  const len = Math.hypot(...n); n = n.map((v) => v / len);
  const drop = [0, 1, 2].reduce((m, k) => (Math.abs(n[k]) > Math.abs(n[m]) ? k : m), 0);
  const [a, b] = [[1, 2], [2, 0], [0, 1]][drop];
  const flat = pts.map((p) => new THREE.Vector2(p[a] * Math.sign(n[drop]), p[b]));
  const tris = THREE.ShapeUtils.triangulateShape(flat, []);
  d ??= n.map((v) => -v * t);
  const N = pts.length, verts = [...pts, ...pts.map((p) => add(p, d))], faces = [];
  for (const [i, j, k] of tris) { faces.push([i, j, k], [i + N, k + N, j + N]); }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; faces.push([i, i + N, j + N], [i, j + N, j]); }
  const lo = [0, 1, 2].map((k) => Math.min(...verts.map((v) => v[k]))), hi = [0, 1, 2].map((k) => Math.max(...verts.map((v) => v[k])));
  const p = lo.map((v, k) => R((v + hi[k]) / 2));
  parts.push({ type: 'mesh', m: { id: `nsxc${ids++}`, v: verts.flatMap((v) => v.map((c, k) => R(c - p[k]))), f: faces.flat() }, p, s: [1, 1, 1], r: [0, 0, 0], mat, name, mirror: true, ...extra });
}
const put = (name, type, p, s, r, mat, extra = {}) => parts.push({ type, p: p.map(R), s: s.map(R), r, mat, name, mirror: true, ...extra });
const box = (name, type, p, s, r, mat, extra) => {
  if (Math.abs(r[0]) > 2 || r[1] || r[2]) return put(name, type, fit(p), [s[0] * K, s[1], s[2]], r, mat, extra); // turned: just moved
  const a = fz(p[2] - s[2] / 2), b = fz(p[2] + s[2] / 2);
  put(name, type, [p[0] * K, p[1], (a + b) / 2], [s[0] * K, s[1], b - a], r, mat, extra);
};
const mid = { mirror: false };
// a straight bar from a to b, as a real turned box: w across, h thick, `up` the way it faces
function bar(name, a, b, w, h, up, mat) {
  [a, b] = [fit(a), fit(b)];
  const z = new THREE.Vector3(...sub(b, a)), len = z.length(); z.normalize();
  const y = new THREE.Vector3(...up); y.addScaledVector(z, -y.dot(z)).normalize();
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z), 'YXZ');
  put(name, 'box', mix(a, b, 0.5), [w, h, len], [e.x, e.y, e.z].map((v) => +((v * 180) / Math.PI).toFixed(2)), mat);
}

// ---------- The lines that make the car: straight ones, the same distance out all the way along ----------
const X = 0.878, XT = 0.75; // the flat side, and the edge of the flat top
const ZF = 2.1; // the flat front
const topY = [[ZF, 0.535], [1.97, 0.61], [1.36, 0.778], [0.9, 0.802], [-0.54, 0.865], [-1.27, 0.898], [-2.13, 0.915]];
const sideY = [[ZF, 0.512], [1.97, 0.555], [1.36, 0.742], [0.9, 0.745], [-0.54, 0.76], [-1.27, 0.765], [-2.13, 0.765]];
const on = (pts, z) => { let k = 0; while (k < pts.length - 2 && z < pts[k + 1][0]) k++; const [a, b] = [pts[k], pts[k + 1]]; return lerp(a[1], b[1], (a[0] - z) / (a[0] - b[0])); };
const T = (z, x = XT, k = 0) => [x, on(topY, z) + k, z], S = (z) => [X, on(sideY, z), z];
const bevel = (name, a, b) => slab(name, [S(a), T(a), T(b), S(b)], 'paint', [1, 1, 0], { t: 0.05 });
bevel('Nose, corner', ZF, 1.97);
bevel('Front fender, top front', 1.97, 1.36);
bevel('Front fender, top back', 1.36, 0.83);
bevel('Door, top', 0.83, -0.54);
bevel('Rear fender, top front', -0.54, -1.27);
bevel('Rear fender, top back', -1.27, -2.13);

// ---------- Sides: flat slabs, thick enough that the wheel arches look cut out of a block ----------
const wall = (name, zy, mat = 'paint', t = 0.2) => slab(name, zy.map(([z, y]) => [X, y, z]), mat, L, { d: [-t, 0, 0] });
const arch = (zc, hw, y0, h, a0, a1, n = 6) => Array.from({ length: n + 1 }, (_, k) => { const a = (lerp(a0, a1, k / n) * Math.PI) / 180; return [zc + hw * Math.cos(a), y0 + h * Math.sin(a)]; });
const FA = [1.262, 0.35, 0.4, 0.315], RA = [-1.262, 0.358, 0.4, 0.33], g = 0.003;
wall('Front fender', [[1.97, 0.555], [1.36, 0.742], [0.83 + g, on(sideY, 0.83)], [0.83 + g, 0.19], [0.905, 0.19], [0.913, 0.4], ...arch(...FA, 176, 4, 11), [1.612, 0.42], [1.97, 0.42]]);
wall('Door', [[0.83 - g, on(sideY, 0.83)], [0.83 - g, 0.285], [-0.42 + g, 0.285], [-0.42 + g, 0.42], [-0.54 + g, 0.68], [-0.54 + g, 0.76]]);
wall('Rear fender, front', [[-0.54, 0.76], [-1.262, 0.765], ...arch(...RA, 90, 4), [-0.905, 0.285], [-0.42 - g, 0.285], [-0.42 - g, 0.42], [-0.66, 0.42], [-0.755, 0.675], [-0.54, 0.675]]);
wall('Rear fender, back', [[-1.262, 0.765], [-2.13, 0.765], [-2.13, 0.63], [-1.95, 0.63], [-1.95, 0.25], [-1.6, 0.25], [-1.617, 0.365], ...arch(...RA, 176, 90)]);
box('Side sill', 'box', [0.79, 0.235, -0.0375], [0.19, 0.092, 1.735], [0, 0, 0], 'paint');
// the intake: a block cut out of the side
slab('Side intake, ramp', [[0.874, 0.675, -0.535], [0.79, 0.675, -0.745], [0.79, 0.42, -0.65], [0.874, 0.42, -0.415]], 'paint', L, { t: 0.03 });
slab('Side intake, hole', [[0.868, 0.675, -0.752], [0.78, 0.675, -0.7], [0.78, 0.42, -0.605], [0.868, 0.42, -0.657]], 'black', [1, 0, 1], { t: 0.02 });
for (let k = 0; k < 3; k++) box(`Side intake, slat ${k + 1}`, 'box', [0.83, 0.61 - 0.06 * k, -0.7 + 0.022 * k], [0.08, 0.014, 0.03], [0, 27, 0], 'trim');
{ const at = (z, w) => add(mix(S(z), T(z), w), [0.005, 0.005, 0]); slab('Fuel door', [at(-0.8, 0.15), at(-0.98, 0.15), at(-0.98, 0.8), at(-0.8, 0.8)], 'paint', [1, 1, 0], { t: 0.014 }); }
box('Side light', 'box', [0.879, 0.655, 0.872], [0.012, 0.028, 0.055], [0, 0, 0], 'head');
box('Door handle', 'box', [0.879, 0.72, -0.42], [0.014, 0.022, 0.1], [0, 0, 0], 'black');

// ---------- Hood: flat all the way across, with a flat raised block each side for the pop-ups ----------
const flat = (name, z0, z1, x0, x1, k = 0, t = 0.04, mat = 'paint', extra = {}) => slab(name, [T(z0, x0, k), T(z0, x1, k), T(z1, x1, k), T(z1, x0, k)], mat, U, { t, ...extra });
flat('Hood, back', 1.36, 0.9, 0, XT);
flat('Hood, front', 1.97, 1.36, 0, XT);
flat('Hood, raised side back', 1.36, 0.9, 0.41, XT - 0.004, 0.016, 0.03);
flat('Hood, raised side front', 1.955, 1.36, 0.41, XT - 0.004, 0.016, 0.03);
flat('Pop-up headlight, gap', 1.9, 1.57, 0.448, 0.708, 0.019, 0.02, 'black');
flat('Pop-up headlight', 1.888, 1.582, 0.46, 0.696, 0.028, 0.03);

// ---------- Nose and front bumper: square, straight across ----------
flat('Nose', ZF, 1.97, 0, XT);
// a front piece as a plain box: x from-to, y from-to, how far back its face sits, how thick
const front = (name, x0, x1, y0, y1, mat, k = 0, t = 0.08, extra = {}) => box(name, 'box', [(x0 + x1) / 2, (y0 + y1) / 2, ZF - k - t / 2], [x1 - x0, y1 - y0, t], [0, 0, 0], mat, extra);
box('Bumper, across the top', 'box', [0, 0.4425, ZF - 0.04], [X * 2, 0.029, 0.08], [0, 0, 0], 'paint', mid);
box('Bumper, between the lights', 'box', [0, 0.488, ZF - 0.04], [0.8, 0.064, 0.08], [0, 0, 0], 'paint', mid);
front('Bumper, beside the light', 0.775, X, 0.456, 0.512, 'paint');
box('Bumper, across the bottom', 'box', [0, 0.258, ZF - 0.04], [X * 2, 0.04, 0.08], [0, 0, 0], 'paint', mid);
front('Bumper, post', 0.36, 0.425, 0.277, 0.43, 'paint');
front('Bumper, outer end', 0.72, X, 0.277, 0.43, 'paint');
wall('Bumper, side', [[1.97, 0.42], [1.97, 0.555], [ZF, 0.512], [ZF, 0.238], [1.62, 0.238], [1.612, 0.42]], 'paint', 0.12);
front('Grille, dark back', 0, 0.37, 0.27, 0.435, 'black', 0.07, 0.02);
front('Grille, bar', 0, 0.362, 0.345, 0.36, 'trim', 0.03, 0.02);
front('Turn signal, dark back', 0.395, 0.78, 0.45, 0.515, 'black', 0.03, 0.03);
front('Turn signal, inner', 0.408, 0.478, 0.461, 0.51, 'head', 0.004, 0.03);
front('Turn signal, amber', 0.482, 0.64, 0.461, 0.51, 'color', 0.004, 0.03, { color: '#d9771f' });
front('Turn signal, outer', 0.644, 0.768, 0.461, 0.51, 'head', 0.004, 0.03);
front('Fog light, dark back', 0.42, 0.725, 0.27, 0.435, 'black', 0.05, 0.02);
front('Fog light', 0.437, 0.578, 0.295, 0.395, 'head', 0.03, 0.03);
box('Front lip', 'box', [0, 0.217, 1.865], [X * 2 + 0.024, 0.044, 0.5], [0, 0, 0], 'black', mid);

// ---------- Cabin: flat glass between straight bars ----------
const yR = 1.145, xR = 0.525, xG = 0.71, z0 = 0.93, z1 = 0.13, z2 = -0.47, z3 = -1.31;
const G = (z, k = 0) => [xG, on(topY, z) + k, z]; // where the side glass stands on the body
slab('Windshield', [[0, 0.8, z0], [xG, 0.8, z0], [xR, yR, z1], [0, yR, z1]], 'glass', [0, 1, 1], { t: 0.015 });
slab('Door window, front', [G(z0 - 0.02), [xR, yR - 0.005, z1], G(z1)], 'glass', L, { t: 0.015 });
slab('Door window, back', [G(z1), [xR, yR - 0.005, z1], [xR, yR - 0.005, z2], G(z2 - 0.06)], 'glass', L, { t: 0.015 });
bar('Windshield pillar', [xG - 0.002, 0.797, z0 - 0.01], [xR - 0.002, yR + 0.004, z1 - 0.01], 0.055, 0.035, [1, 0.7, 0.4], 'black');
box('Roof', 'box', [0, yR + 0.012, (z1 + z2 - 0.05) / 2], [xR * 2 + 0.03, 0.03, z1 - z2 + 0.09], [-0.4, 0, 0], 'black', mid);
slab('Rear pillar', [[xR + 0.008, yR, z2 + 0.07], add(G(-0.53), [0.008, 0, 0]), add(G(-0.72), [0.008, 0, 0]), [xR + 0.008, yR, z2 - 0.05]], 'black', L, { t: 0.05 });
slab('Rear glass', [[0, yR, z2 - 0.05], [xR, yR, z2 - 0.05], [0.66, 0.897, z3], [0, 0.897, z3]], 'glass', U, { t: 0.015 });
slab('Rear glass, side', [[xR, yR, z2 - 0.05], G(-0.71), [0.66, 0.897, z3]], 'glass', L, { t: 0.015 });
box('Rear glass, bottom edge', 'box', [0, 0.897, z3 - 0.012], [1.34, 0.022, 0.035], [0, 0, 0], 'black', mid);
flat('Ledge under the windows', 0.93, -0.54, xG - 0.03, XT, 0, 0.04);
flat('Ledge beside the rear glass', -0.54, -1.3, 0.63, XT, 0, 0.04);

// ---------- Deck, wing and tail: flat across ----------
const ZT = -2.13;
flat('Engine cover', -1.3, -1.64, 0, XT);
box('Deck beside the wing', 'box', [0.6875, 0.846, -1.885], [0.125, 0.128, 0.485], [1.3, 0, 0], 'paint');
slab('Deck under the wing', [[0, 0.888, -1.64], [0.63, 0.888, -1.64], [0.63, 0.795, ZT + 0.03], [0, 0.795, ZT + 0.03]], 'paint', U);
box('Wing', 'box', [0, 0.913, -1.915], [1.26, 0.028, 0.43], [1, 0, 0], 'paint', mid);
box('High brake light', 'box', [0, 0.893, ZT + 0.02], [0.5, 0.014, 0.02], [0, 0, 0], 'tail', mid);
const tail = (name, x0, x1, y0, y1, mat, extra = {}) => box(name, 'box', [(x0 + x1) / 2, (y0 + y1) / 2, ZT], [x1 - x0, y1 - y0, 0.03], [0, 0, 0], mat, extra);
slab('Tail, corner', [[0.622, 0.76, ZT + 0.004], [X, 0.765, ZT + 0.004], [XT, 0.914, ZT + 0.004], [0.622, 0.914, ZT + 0.004]], 'paint', B, { d: [0, 0, 0.05] });
box('Line over the taillights', 'box', [0, 0.785, ZT + 0.012], [1.25, 0.014, 0.03], [0, 0, 0], 'black', mid);
box('Taillight, dark back', 'box', [0, 0.701, ZT + 0.012], [1.72, 0.14, 0.04], [0, 0, 0], 'black', mid);
tail('Center panel', -0.116, 0.116, 0.645, 0.775, 'color', { color: '#8f1220', ...mid });
tail('Reverse light', 0.124, 0.235, 0.645, 0.775, 'head');
tail('Taillight', 0.241, 0.635, 0.645, 0.775, 'tail');
tail('Taillight, outer', 0.641, 0.845, 0.642, 0.765, 'color', { color: '#d62a1a' });
tail('Taillight, upper corner', 0.641, 0.745, 0.785, 0.88, 'tail');
box('Rear bumper', 'box', [0, 0.555, -2.11], [X * 2 + 0.024, 0.13, 0.3], [0, 0, 0], 'paint', mid);
box('Rear bumper, beside the plate', 'box', [0.5475, 0.425, -2.095], [0.685, 0.13, 0.27], [0, 0, 0], 'paint');
box('Rear bumper, bottom corner', 'box', [0.79, 0.305, -2.075], [0.17, 0.11, 0.23], [0, 0, 0], 'paint');
box('Plate recess', 'box', [0, 0.42, -2.15], [0.42, 0.15, 0.06], [0, 0, 0], 'black', mid);
box('License plate', 'box', [0, 0.418, -2.2], [0.33, 0.14, 0.05], [0, 0, 0], 'color', { color: '#e9e9e4', ...mid });
box('Rear vents, dark back', 'box', [0, 0.305, -2.08], [1.42, 0.11, 0.06], [0, 0, 0], 'black', mid);
box('Rear vents, slat', 'box', [0.24, 0.335, -2.125], [0.34, 0.014, 0.05], [0, 0, 0], 'trim');
box('Rear vents, slat 2', 'box', [0.24, 0.3, -2.125], [0.34, 0.014, 0.05], [0, 0, 0], 'trim');
box('Rear vents, fin', 'box', [0.435, 0.305, -2.14], [0.035, 0.11, 0.09], [0, 0, 0], 'black');
box('Rear lip', 'box', [0, 0.24, -2.09], [0.9, 0.03, 0.16], [0, 0, 0], 'black', mid);
box('Exhaust tip', 'cyl', [0.573, 0.247, -2.1], [0.15, 0.2, 0.075], [90, 0, 0], 'chrome');
put('Exhaust tip, dark inside', 'cyl', [0.573 * K, 0.247, fz(-2.1) - 0.1005], [0.125 * K, 0.004, 0.054], [90, 0, 0], 'black');

// ---------- Mirrors and small things ----------
box('Mirror', 'box', [0.875, 0.862, 0.53], [0.17, 0.1, 0.11], [0, 0, 0], 'paint');
box('Mirror, glass', 'box', [0.875, 0.862, 0.472], [0.145, 0.078, 0.012], [0, 0, 0], 'glass');
box('Mirror, arm', 'box', [0.775, 0.825, 0.54], [0.1, 0.035, 0.08], [0, 0, 0], 'paint');
box('Wiper', 'box', [0.05, 0.826, 0.905], [0.6, 0.01, 0.014], [0, 0, 0], 'black', mid);
box('Washer jet', 'box', [0.24, 0.803, 0.985], [0.024, 0.014, 0.03], [0, 0, 0], 'black');
box('Seat', 'box', [0.36, 0.66, -0.2], [0.44, 0.6, 0.13], [-16, 0, 0], 'black');
box('Dashboard', 'box', [0, 0.71, 0.62], [1.26, 0.13, 0.34], [0, 0, 0], 'black', mid);
box('Engine', 'box', [0, 0.68, -0.95], [0.72, 0.2, 0.6], [0, 0, 0], 'trim', mid);
box('Engine bulkhead', 'box', [0, 0.6, -0.5], [1.34, 0.5, 0.05], [-8, 0, 0], 'black', mid);
box('Floor', 'box', [0, 0.23, 0], [1.5, 0.06, 1.75], [0, 0, 0], 'black', mid);
box('Floor, front', 'box', [0, 0.4, 1.36], [1.18, 0.4, 0.96], [0, 0, 0], 'black', mid);
box('Floor, rear', 'box', [0, 0.5, -1.38], [1.16, 0.54, 1.2], [0, 0, 0], 'black', mid);
box('Door lines, dark back', 'box', [0.85, 0.52, 0.215], [0.02, 0.4, 1.25], [0, 0, 0], 'black');

const design = {
  id: 'custom-nsx', name: '1991 Honda NSX', base: 'f355', paint: '#b80f18', parts: parts.map(({ mirror, ...p }) => (mirror ? { ...p, mirror } : p)), sym: true,
  wheels: { fz: 1.28, rz: -1, ft: 1.35, rt: 1.37 }, exhaust: { tips: [R(0.573 * K), 0.247, R(fz(-2.1) - 0.1)] },
};
for (const p of parts) if (p.m?.v.some((v) => !Number.isFinite(v))) throw new Error(`${p.name}: bad numbers`);
writeFileSync(new URL('../src/builder/myNSX.js', import.meta.url), `// An NA1 NSX to start from in the Car Builder (made by tools/make-nsx.mjs).\nexport const MY_NSX = ${JSON.stringify(design)};\n`);
console.log(parts.length, 'shapes,', parts.reduce((n, p) => n + (p.m ? p.m.f.length / 3 : 12), 0), 'faces');
