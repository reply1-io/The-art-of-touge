// Builds the Car Builder's NA1 NSX the way the hand-made cars in the garage are built: big flat
// slabs meeting at hard creases, one bevel along the shoulder, flat glass, straight pillars, and
// plain boxes and wedges for the small stuff. The corner points were measured off photos of a real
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

// A flat slab: a polygon (it may have notches) given thickness. `out` says which way it faces;
// it's thick the other way, by t, or along `d` when that's given.
function slab(name, pts, mat, out, { t = 0.04, d, ...extra } = {}) {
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
const box = (name, type, p, s, r, mat, extra = {}) => parts.push({ type, p: p.map(R), s: s.map(R), r, mat, name, mirror: true, ...extra });
const mid = { mirror: false };
// a straight bar from a to b, as a real turned box: w across, h thick, `up` the way it faces
function bar(name, a, b, w, h, up, mat) {
  const z = new THREE.Vector3(...sub(b, a)), len = z.length(); z.normalize();
  const y = new THREE.Vector3(...up); y.addScaledVector(z, -y.dot(z)).normalize();
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z), 'YXZ');
  box(name, 'box', mix(a, b, 0.5), [w, h, len], [e.x, e.y, e.z].map((v) => +((v * 180) / Math.PI).toFixed(2)), mat);
}

// ---------- The two lines that make the car: the shoulder crease, and the edge above it ----------
const S = { nose: [0.798, 0.6, 1.76], fw: [0.888, 0.748, 1.262], df: [0.888, 0.74, 0.785], db: [0.888, 0.752, -0.54], rw: [0.9, 0.762, -1.262], tail: [0.822, 0.715, -2.018] };
const T = { nose: [0.655, 0.67, 1.76], fw: [0.695, 0.802, 1.262], df: [0.715, 0.797, 0.785], db: [0.712, 0.863, -0.54], rw: [0.655, 0.895, -1.262], tail: [0.628, 0.914, -2.095] };
const bevel = (name, a, b) => slab(name, [S[a], T[a], T[b], S[b]], 'paint', [1, 1, 0], { t: 0.05 });
bevel('Front fender, top front', 'nose', 'fw');
bevel('Front fender, top back', 'fw', 'df');
bevel('Door, top', 'df', 'db');
bevel('Rear fender, top front', 'db', 'rw');
bevel('Rear fender, top back', 'rw', 'tail');

// ---------- Sides: flat slabs, thick enough that the wheel arches look cut out of a block ----------
const xSide = (z) => (z > 1.262 ? lerp(0.888, 0.798, (z - 1.262) / 0.498) : z > -0.54 ? 0.888 : z > -1.262 ? lerp(0.888, 0.9, (-0.54 - z) / 0.722) : lerp(0.9, 0.822, (-1.262 - z) / 0.756));
const wall = (name, zy, mat = 'paint', t = 0.2) => slab(name, zy.map(([z, y]) => [xSide(z), y, z]), mat, L, { d: [-t, 0, 0] });
const tuck = (y) => 0.034 * Math.max(0, (0.42 - y) / 0.23); // below the crease the side leans in
const low = (name, zy, t = 0.2) => slab(name, zy.map(([z, y]) => [xSide(z) - tuck(y), y, z]), 'paint', L, { d: [-t, 0, 0] });
const arch = (zc, hw, y0, h, a0, a1, n = 6) => Array.from({ length: n + 1 }, (_, k) => { const a = (lerp(a0, a1, k / n) * Math.PI) / 180; return [zc + hw * Math.cos(a), y0 + h * Math.sin(a)]; });
const FA = [1.262, 0.348, 0.4, 0.322], RA = [-1.262, 0.357, 0.4, 0.33], g = 0.003;
wall('Front fender, front', [[1.262, 0.748], [1.76, 0.6], [1.735, 0.405], ...arch(...FA, 0, 90)]);
wall('Front fender, back', [[1.262, 0.748], ...arch(...FA, 90, 176), [0.914, 0.42], [0.845 + g, 0.42], [0.845 + g, 0.6], [0.785 + g, 0.74]]);
low('Front fender, bottom', [[0.914, 0.42], [0.845 + g, 0.42], [0.812 + g, 0.28], [0.812 + g, 0.19], [0.905, 0.19]]);
wall('Door', [[0.785 - g, 0.74], [0.845 - g, 0.6], [0.845 - g, 0.42], [-0.415 + g, 0.42], [-0.525 + g, 0.64], [-0.54 + g, 0.752]]);
low('Door, bottom', [[0.845 - g, 0.42], [0.812 - g, 0.283], [-0.29 + g, 0.283], [-0.415 + g, 0.42]]);
low('Side sill', [[0.812, 0.278], [0.812, 0.19], [-0.905, 0.19], [-0.905, 0.278]]);
low('Rear fender, bottom front', [[-0.415 - g, 0.42], [-0.29 - g, 0.281], [-0.905, 0.281], [-0.912, 0.42]]);
wall('Rear fender, front', [[-0.54, 0.762], [-1.262, 0.762], ...arch(...RA, 90, 4), [-0.905, 0.423], [-0.66, 0.423], [-0.748, 0.672], [-0.53, 0.672]].map(([z, y]) => [z, z === -0.54 ? 0.752 : y]));
wall('Rear fender, back', [[-1.262, 0.762], [-2.018, 0.715], [-2.018, 0.62], [-1.93, 0.6], [-1.93, 0.365], [-1.617, 0.365], ...arch(...RA, 180, 90)]);
low('Rear fender, bottom back', [[-1.617, 0.362], [-1.93, 0.362], [-1.86, 0.25], [-1.6, 0.25]]);
// the intake: the side dives in behind the door
slab('Side intake, ramp', [[0.884, 0.672, -0.528], [0.79, 0.672, -0.735], [0.79, 0.423, -0.65], [0.884, 0.423, -0.42]], 'paint', L, { t: 0.03 });
slab('Side intake, hole', [[0.878, 0.672, -0.745], [0.79, 0.672, -0.7], [0.79, 0.423, -0.615], [0.878, 0.423, -0.657]], 'black', [1, 0, 1], { t: 0.02 });
for (let k = 0; k < 3; k++) box(`Side intake, slat ${k + 1}`, 'box', [0.84, 0.61 - 0.06 * k, -0.695 + 0.021 * k], [0.09, 0.012, 0.03], [0, 27, 0], 'trim');
{ // fuel door and the little side light
  const on = (t, w) => mix(mix(S.db, S.rw, t), mix(T.db, T.rw, t), w);
  slab('Fuel door', [on(0.32, 0.12), on(0.57, 0.12), on(0.57, 0.66), on(0.32, 0.66)].map((p) => add(p, [0.004, 0.006, 0])), 'paint', [1, 1, 0], { t: 0.012 });
}
box('Side light', 'box', [0.889, 0.655, 0.93], [0.012, 0.026, 0.056], [0, 0, 0], 'head');
box('Door lock', 'box', [0.889, 0.735, -0.44], [0.012, 0.016, 0.016], [0, 0, 0], 'chrome');

// ---------- Hood: a flat middle, with a raised block either side for the pop-ups ----------
const H = { // [z, middle height, x of the dip's edge, x and height of the raised part]
  back: { c: [0, 0.797, 0.955], v: [0.42, 0.795, 0.905], p: [0.47, 0.803, 0.9] },
  half: { c: [0, 0.768, 1.33], v: [0.39, 0.766, 1.33], p: [0.445, 0.797, 1.3] },
  front: { c: [0, 0.627, 1.835], v: [0.335, 0.627, 1.83], p: [0.395, 0.657, 1.815] },
};
const Tb = [0.708, 0.8, 0.8]; // where the raised part meets the pillar
slab('Hood, back', [H.back.c, H.back.v, H.half.v, H.half.c], 'paint', U);
slab('Hood, front', [H.half.c, H.half.v, H.front.v, H.front.c], 'paint', U);
slab('Hood, step back', [H.back.v, H.back.p, H.half.p, H.half.v], 'paint', U);
slab('Hood, step front', [H.half.v, H.half.p, H.front.p, H.front.v], 'paint', U);
slab('Hood, side back', [H.back.p, Tb, T.fw, H.half.p], 'paint', U);
const podA = H.half.p, podB = T.fw, podC = T.nose, podD = H.front.p;
slab('Hood, side front', [podA, podB, podC, podD], 'paint', U);
const onPod = (u, v, k) => add(mix(mix(podA, podB, u), mix(podD, podC, u), v), [0, k, k * 0.35]);
slab('Pop-up headlight, gap', [onPod(0.09, 0.5, 0.004), onPod(0.93, 0.5, 0.004), onPod(0.93, 0.94, 0.004), onPod(0.8, 0.995, 0.004), onPod(0.09, 0.995, 0.004)], 'black', U, { t: 0.02 });
slab('Pop-up headlight', [onPod(0.12, 0.52, 0.01), onPod(0.9, 0.52, 0.01), onPod(0.9, 0.925, 0.01), onPod(0.785, 0.97, 0.01), onPod(0.12, 0.97, 0.01)], 'paint', U, { t: 0.025 });

// ---------- Nose and front bumper: four straight runs seen from above ----------
const P = [[0, 2.14], [0.4, 2.075], [0.765, 1.8], [0.826, 1.61]];
const yN = 0.52;
const at = (i, x, y, k = 0) => { const [a, b] = [P[i], P[i + 1]], t = (x - a[0]) / (b[0] - a[0]), l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x + (k * (a[1] - b[1])) / l, y, lerp(a[1], b[1], t) + (k * (b[0] - a[0])) / l]; };
const run = (name, i, xy, mat, k = 0, t = 0.05) => slab(name, xy.map(([x, y]) => at(i, x, y, k)), mat, i < 2 ? F : L, { t });
slab('Nose, middle', [H.front.c, H.front.v, at(0, 0.36, yN), at(0, 0, yN)], 'paint', [0, 1, 1]);
slab('Nose, step', [H.front.v, H.front.p, at(1, 0.4, yN), at(0, 0.36, yN)], 'paint', [0, 1, 1]);
slab('Nose, over the light', [H.front.p, T.nose, at(1, 0.4, yN)], 'paint', [0, 1, 1]);
slab('Nose, corner', [T.nose, at(1, 0.765, yN), at(1, 0.4, yN)], 'paint', [0.3, 1, 1]);
slab('Nose, side', [T.nose, S.nose, at(2, 0.765, yN)], 'paint', [1, 1, 0.5]);
run('Bumper, middle', 0, [[0, yN], [0.4, yN], [0.4, 0.238], [0, 0.238], [0, 0.254], [0.32, 0.254], [0.352, 0.284], [0.352, 0.392], [0.325, 0.42], [0, 0.42]], 'paint', 0, 0.09);
run('Bumper, corner top', 1, [[0.4, yN], [0.415, yN], [0.415, 0.455], [0.735, 0.455], [0.735, yN], [0.765, yN], [0.765, 0.34], [0.678, 0.34], [0.678, 0.378], [0.42, 0.378], [0.42, 0.34], [0.4, 0.34]], 'paint', 0, 0.07);
run('Bumper, corner bottom', 1, [[0.4, 0.34], [0.42, 0.34], [0.42, 0.3], [0.678, 0.3], [0.678, 0.34], [0.765, 0.34], [0.765, 0.238], [0.4, 0.238]], 'paint', 0, 0.07);
slab('Bumper, side top', [at(2, 0.765, yN), S.nose, [xSide(1.735), 0.405, 1.735], at(2, 0.765, 0.405)], 'paint', L);
slab('Bumper, side', [at(2, 0.765, 0.405), at(2, 0.826, 0.405), at(2, 0.826, 0.238), at(2, 0.765, 0.238)], 'paint', L, { t: 0.12 });
run('Grille, dark back', 0, [[0, 0.24], [0.37, 0.24], [0.37, 0.43], [0, 0.43]], 'black', -0.07, 0.02);
run('Grille, bar', 0, [[0, 0.333], [0.36, 0.333], [0.36, 0.347], [0, 0.347]], 'trim', -0.035, 0.02);
run('Turn signal, dark back', 1, [[0.41, 0.45], [0.74, 0.45], [0.74, yN], [0.41, yN]], 'black', -0.03, 0.02);
run('Turn signal, inner', 1, [[0.425, 0.462], [0.485, 0.462], [0.485, 0.512], [0.425, 0.512]], 'head', -0.006, 0.03);
run('Turn signal, amber', 1, [[0.488, 0.462], [0.62, 0.462], [0.62, 0.512], [0.488, 0.512]], 'color', -0.006, 0.03);
parts.at(-1).color = '#d9771f';
run('Turn signal, outer', 1, [[0.623, 0.462], [0.72, 0.462], [0.72, 0.512], [0.623, 0.512]], 'head', -0.006, 0.03);
run('Fog light, dark back', 1, [[0.41, 0.29], [0.69, 0.29], [0.69, 0.385], [0.41, 0.385]], 'black', -0.045, 0.02);
run('Fog light', 1, [[0.43, 0.306], [0.55, 0.306], [0.55, 0.372], [0.43, 0.372]], 'head', -0.015, 0.03);
slab('Front lip', [[0, 0.236, 2.15], [0.405, 0.236, 2.085], [0.78, 0.236, 1.806], [0.836, 0.236, 1.612], [0, 0.236, 1.612]], 'black', U, { d: [0, -0.04, 0] });

// ---------- Cabin: flat glass between straight bars ----------
const W = { c: [0, 0.8, 0.955], b: [0.7, 0.803, 0.79], t: [0.492, 1.137, 0.085], tc: [0, 1.156, 0.16] };
const Q = { t: [0.49, 1.137, -0.375], b: [0.708, 0.862, -0.505], gt: [0.482, 1.137, -0.49], gb: [0.664, 0.875, -0.72], gl: [0.55, 0.893, -1.25] };
slab('Windshield', [W.c, W.b, W.t, W.tc], 'glass', [0, 1, 1], { t: 0.015 });
slab('Door window, front', [[0.708, 0.8, 0.77], [0.497, 1.13, 0.08], [0.712, 0.829, 0.08]], 'glass', L, { t: 0.015 });
slab('Door window, back', [[0.712, 0.829, 0.08], [0.497, 1.13, 0.08], Q.t, Q.b], 'glass', L, { t: 0.015 });
bar('Windshield pillar', [0.71, 0.795, 0.805], [0.492, 1.147, 0.075], 0.05, 0.03, [1, 0.6, 0.3], 'black');
bar('Roof edge', [0.489, 1.145, 0.085], [0.485, 1.142, -0.49], 0.05, 0.03, [0.4, 1, 0], 'black');
slab('Roof', [[0, 1.17, 0.165], [0.485, 1.156, 0.085], [0.48, 1.152, -0.49], [0, 1.162, -0.5]], 'black', U, { t: 0.025 });
slab('Rear pillar', [Q.t, Q.b, Q.gb, Q.gt].map((p) => add(p, [0.006, 0.004, 0])), 'black', L, { t: 0.04 });
box('Rear pillar, vent', 'box', [0.655, 0.935, -0.492], [0.012, 0.045, 0.05], [0, 0, 38], 'trim');
box('Windshield, top edge', 'box', [0.2, 1.156, 0.125], [0.58, 0.02, 0.045], [28, 0, 0], 'black');
slab('Rear glass', [[0, 1.152, -0.5], Q.gt, Q.gl, [0, 0.891, -1.335]], 'glass', U, { t: 0.015 });
slab('Rear glass, side', [Q.gt, Q.gb, Q.gl], 'glass', L, { t: 0.015 });
box('Rear glass, top edge', 'box', [0.2, 1.151, -0.505], [0.57, 0.02, 0.04], [-15, 0, 0], 'black');
slab('Rear fender, beside the glass', [T.db, Q.b, Q.gb, Q.gl, T.rw], 'paint', U);

// ---------- Deck, wing and tail ----------
slab('Engine cover', [[0, 0.891, -1.335], Q.gl, T.rw, mix(T.rw, T.tail, 0.46), [0, 0.89, -1.645]], 'paint', U);
const tz = (x, k = 0) => (x < 0.62 ? lerp(-2.155, -2.1, x / 0.62) : -2.1 + (x - 0.62) * 0.41) + k;
slab('Deck under the wing', [[0, 0.888, -1.645], [0.61, 0.888, -1.645], [0.61, 0.79, tz(0.61, 0.03)], [0, 0.79, tz(0, 0.03)]], 'paint', U);
slab('Wing', [[0, 0.923, -1.69], [0.6, 0.919, -1.69], [0.628, 0.914, -1.69], [0.628, 0.914, tz(0.62, 0.005)], [0, 0.923, tz(0, 0.005)]], 'paint', U, { d: [0, -0.026, 0] });
slab('Wing, end', [[0.612, 0.895, -1.66], [0.612, 0.895, -2.085], [0.612, 0.78, -2.085], [0.612, 0.88, -1.66]], 'black', L, { d: [-0.012, 0, 0] });
box('High brake light', 'box', [0.15, 0.889, -2.128], [0.36, 0.012, 0.03], [0, -5, 0], 'tail');
const tail = (name, xy, mat, k = 0, t = 0.03) => slab(name, xy.map(([x, y]) => [x, y, tz(x, -k)]), mat, B, { d: [0, 0, t] });
tail('Taillight, dark back', [[0, 0.632], [0.62, 0.632], [0.62, 0.785], [0, 0.785]], 'black', -0.012);
tail('Taillight, dark back outer', [[0.62, 0.632], [0.815, 0.632], [0.815, 0.715], [0.62, 0.905]], 'black', -0.012);
tail('Center panel', [[0, 0.645], [0.116, 0.645], [0.116, 0.772], [0, 0.772]], 'color', 0.002);
parts.at(-1).color = '#8f1220';
tail('Reverse light', [[0.126, 0.645], [0.235, 0.645], [0.235, 0.772], [0.126, 0.772]], 'head', 0.002);
tail('Taillight', [[0.24, 0.645], [0.62, 0.645], [0.62, 0.772], [0.24, 0.772]], 'tail', 0.002);
tail('Taillight, outer', [[0.622, 0.645], [0.802, 0.645], [0.802, 0.7], [0.735, 0.772], [0.622, 0.772]], 'color', 0.002);
parts.at(-1).color = '#d2451e';
tail('Taillight, upper corner', [[0.63, 0.78], [0.727, 0.78], [0.63, 0.885]], 'tail', 0.002);
const E = [[0, -2.25], [0.62, -2.178], [0.842, -2.0], [0.852, -1.932]];
const by = (i, t, y, k = 0) => { const a = E[i], b = E[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [lerp(a[0], b[0], t) + (k * (b[1] - a[1])) / l, y, lerp(a[1], b[1], t) - (k * (b[0] - a[0])) / l]; };
slab('Rear bumper, shelf', [[0, 0.632, -2.14], [0.62, 0.632, -2.085], [0.815, 0.632, -2.0], [0.842, 0.6, -2.0], [0.62, 0.6, -2.178], [0, 0.6, -2.25]], 'paint', U, { d: [0, -0.04, 0] });
const xr = 0.62;
slab('Rear bumper, middle', [[0, 0.6], [xr, 0.6], [xr, 0.365], [0.205, 0.365], [0.205, 0.495], [0, 0.495]].map(([x, y]) => by(0, x / xr, y)), 'paint', B, { t: 0.08 });
slab('Rear bumper, corner', [by(1, 0, 0.6), by(1, 1, 0.6), by(1, 1, 0.365), by(1, 0, 0.365)], 'paint', B, { t: 0.08 });
slab('Rear bumper, side', [by(2, 0, 0.6), by(2, 1, 0.6), by(2, 1, 0.365), by(2, 0, 0.365)], 'paint', L, { t: 0.08 });
slab('Rear bumper, corner bottom', [by(1, 0.2, 0.365), by(1, 1, 0.365), [0.8, 0.25, -1.94], [0.7, 0.25, -2.02]], 'paint', B, { t: 0.05 });
slab('Rear bumper, side bottom', [by(2, 0, 0.365), by(2, 1, 0.365), [0.812, 0.25, -1.86], [0.8, 0.25, -1.94]], 'paint', L, { t: 0.05 });
box('Plate recess', 'box', [0, 0.4, -2.17], [0.43, 0.2, 0.05], [0, 0, 0], 'black', mid);
box('License plate', 'box', [0, 0.405, -2.215], [0.33, 0.165, 0.05], [0, 0, 0], 'color', { color: '#e9e9e4', ...mid });
box('Rear vents, dark back', 'box', [0, 0.31, -2.08], [1.0, 0.13, 0.05], [0, 0, 0], 'black', mid);
box('Rear vents, slat', 'box', [0.31, 0.335, -2.115], [0.2, 0.014, 0.05], [0, 0, 0], 'trim');
box('Rear vents, slat 2', 'box', [0.31, 0.3, -2.115], [0.2, 0.014, 0.05], [0, 0, 0], 'trim');
box('Rear vents, fin', 'box', [0.435, 0.3, -2.13], [0.035, 0.13, 0.08], [0, 0, 0], 'black');
box('Rear lip', 'wedge', [0, 0.243, -2.09], [0.84, 0.045, 0.14], [0, 180, 0], 'black', mid);
box('Exhaust tip', 'cyl', [0.573, 0.232, -2.07], [0.15, 0.18, 0.075], [90, 0, 0], 'chrome');
box('Exhaust tip, dark inside', 'cyl', [0.573, 0.232, -2.1605], [0.125, 0.004, 0.054], [90, 0, 0], 'black');

// ---------- Mirrors and small things ----------
box('Mirror', 'box', [0.862, 0.846, 0.5], [0.165, 0.112, 0.07], [0, 0, 0], 'paint');
box('Mirror, front', 'taper', [0.862, 0.846, 0.56], [0.165, 0.05, 0.112], [90, 0, 0], 'paint', { t: 0.6 });
box('Mirror, glass', 'box', [0.86, 0.846, 0.462], [0.14, 0.088, 0.012], [0, 0, 0], 'glass');
box('Mirror, arm', 'box', [0.79, 0.798, 0.52], [0.09, 0.035, 0.08], [0, -8, -28], 'paint');
box('Wiper', 'box', [0.05, 0.828, 0.925], [0.6, 0.01, 0.014], [0, 0, 0], 'black', mid);
box('Washer jet', 'box', [0.24, 0.795, 0.98], [0.024, 0.014, 0.03], [0, 0, 0], 'black');
box('Seat', 'box', [0.36, 0.66, -0.2], [0.44, 0.6, 0.13], [-16, 0, 0], 'black');
box('Dashboard', 'box', [0, 0.71, 0.62], [1.26, 0.13, 0.34], [0, 0, 0], 'black', mid);
box('Engine', 'box', [0, 0.68, -0.95], [0.72, 0.2, 0.6], [0, 0, 0], 'trim', mid);
box('Engine bulkhead', 'box', [0, 0.6, -0.5], [1.34, 0.5, 0.05], [-8, 0, 0], 'black', mid);
box('Floor', 'box', [0, 0.23, 0], [1.6, 0.06, 1.75], [0, 0, 0], 'black', mid);
box('Floor, front', 'box', [0, 0.42, 1.27], [1.18, 0.42, 0.78], [0, 0, 0], 'black', mid);
box('Floor, rear', 'box', [0, 0.5, -1.38], [1.16, 0.54, 1.2], [0, 0, 0], 'black', mid);
box('Door lines, dark back', 'box', [0.862, 0.58, 0.21], [0.02, 0.29, 1.24], [0, 0, 0], 'black');

const design = {
  id: 'custom-nsx', name: '1991 Honda NSX', base: 'f355', paint: '#b80f18', parts: parts.map(({ mirror, ...p }) => (mirror ? { ...p, mirror } : p)), sym: true,
  wheels: { fz: 1.265, rz: -1.265, ft: 1.51, rt: 1.53 }, exhaust: { tips: [0.573, 0.232, -2.16] },
};
for (const p of parts) if (p.m?.v.some((v) => !Number.isFinite(v))) throw new Error(`${p.name}: bad numbers`);
writeFileSync(new URL('../src/builder/myNSX.js', import.meta.url), `// An NA1 NSX to start from in the Car Builder (made by tools/make-nsx.mjs).\nexport const MY_NSX = ${JSON.stringify(design)};\n`);
console.log(parts.length, 'shapes,', parts.reduce((n, p) => n + (p.m ? p.m.f.length / 3 : 12), 0), 'faces');
