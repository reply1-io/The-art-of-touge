// Builds the Car Builder's NA1 NSX starter body out of about a hundred separate shapes. Every
// number here was measured off photos of a real 1991 car (side, front, back and both corners), with
// each photo's camera worked out from known sizes: wheelbase 2.53 m, height 1.17 m, the tyres.
//   node tools/make-nsx.mjs        writes src/builder/myNSX.js
// Metres: x left, y up from the ground, z forward from midway between the axles.
import { writeFileSync } from 'node:fs';

const FZ = 1.265, RZ = -1.265;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// A smooth curve through [x, y] points that never wobbles past them (monotone cubic).
function curve(pts) {
  pts = [...pts].sort((a, b) => a[0] - b[0]);
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0;
    while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
// A smooth path through points in space, t from 0 to 1 by distance along it.
function path(pts) {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])));
  const L = at.at(-1), c = pts[0].map((_, k) => curve(pts.map((p, i) => [at[i] / L, p[k]])));
  return (t) => c.map((f) => f(clamp(t, 0, 1)));
}

// ---------- The body side: ten points down the side of the car, at nine places along it ----------
const STATIONS = [
  [1.87, [[0.575, 0.619], [0.6341, 0.609], [0.6841, 0.585], [0.7205, 0.552], [0.7432, 0.515], [0.7568, 0.475], [0.7632, 0.435], [0.765, 0.38], [0.7595, 0.3], [0.7477, 0.2]]],
  [1.74, [[0.6, 0.678], [0.6618, 0.668], [0.7147, 0.64], [0.7544, 0.6], [0.7809, 0.55], [0.7985, 0.49], [0.8074, 0.44], [0.81, 0.38], [0.8047, 0.3], [0.7941, 0.2]]],
  [1.5, [[0.64, 0.762], [0.7102, 0.748], [0.7672, 0.715], [0.8111, 0.665], [0.8401, 0.605], [0.855, 0.53], [0.8611, 0.46], [0.862, 0.39], [0.8559, 0.3], [0.8436, 0.195]]],
  [1.25, [[0.655, 0.803], [0.7293, 0.787], [0.7897, 0.752], [0.8455, 0.7], [0.8733, 0.645], [0.8873, 0.565], [0.891, 0.47], [0.8901, 0.39], [0.8826, 0.3], [0.8659, 0.195]]],
  [0.85, [[0.7, 0.796], [0.765, 0.78], [0.815, 0.748], [0.857, 0.702], [0.879, 0.655], [0.883, 0.58], [0.883, 0.49], [0.888, 0.424], [0.876, 0.3], [0.856, 0.19]]],
  [0.25, [[0.722, 0.829], [0.776, 0.812], [0.822, 0.776], [0.856, 0.722], [0.876, 0.66], [0.872, 0.585], [0.874, 0.49], [0.884, 0.424], [0.868, 0.3], [0.85, 0.19]]],
  [-0.5, [[0.706, 0.864], [0.77, 0.848], [0.83, 0.805], [0.868, 0.742], [0.886, 0.672], [0.882, 0.585], [0.884, 0.49], [0.893, 0.424], [0.88, 0.3], [0.86, 0.19]]],
  [-1.25, [[0.63, 0.895], [0.735, 0.88], [0.822, 0.828], [0.872, 0.755], [0.896, 0.672], [0.905, 0.585], [0.908, 0.49], [0.905, 0.41], [0.893, 0.3], [0.87, 0.2]]],
  [-1.7, [[0.607, 0.908], [0.715, 0.888], [0.803, 0.828], [0.855, 0.75], [0.88, 0.672], [0.892, 0.585], [0.896, 0.49], [0.893, 0.41], [0.878, 0.315], [0.845, 0.25]]],
  [-2.05, [[0.605, 0.916], [0.68, 0.89], [0.745, 0.83], [0.793, 0.757], [0.828, 0.68], [0.848, 0.6], [0.858, 0.5], [0.855, 0.42], [0.838, 0.335], [0.79, 0.27]]],
];
const SX = Array.from({ length: 10 }, (_, k) => curve(STATIONS.map(([z, p]) => [z, p[k][0]])));
const SY = Array.from({ length: 10 }, (_, k) => curve(STATIONS.map(([z, p]) => [z, p[k][1]])));
const sectionAt = new Map();
function section(z) { // the outline at z, t from 0 (top edge) to 9 (bottom)
  const key = z.toFixed(4);
  if (!sectionAt.has(key)) sectionAt.set(key, [curve(SX.map((f, k) => [k, f(z)])), curve(SY.map((f, k) => [k, f(z)]))]);
  return sectionAt.get(key);
}
const side = (z, t) => { const [x, y] = section(z); return [x(t), y(t), z]; };
function tAt(z, y) { // which t is at height y
  const f = section(z)[1];
  let a = 0, b = 9;
  for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (f(m) > y) a = m; else b = m; }
  return (a + b) / 2;
}
const sideY = (z, y) => side(z, tAt(z, y));

// ---------- The front top: headlight pods either side of a dip down the middle of the bonnet ----------
const pod = curve([[2.05, 0.532], [1.95, 0.579], [1.888, 0.612], [1.826, 0.64], [1.764, 0.669], [1.702, 0.693], [1.64, 0.716], [1.578, 0.738], [1.516, 0.758], [1.392, 0.788], [1.268, 0.803], [1.144, 0.807], [1.02, 0.807], [0.85, 0.798], [0.74, 0.794]]);
const dip = curve([[2.02, 0], [1.9, 0.01], [1.7, 0.026], [1.4, 0.032], [1.15, 0.024], [0.98, 0.012]]);
const valley = curve([[2.0, 0.315], [1.7, 0.37], [1.3, 0.415], [1.0, 0.45]]);
function top(x, z) {
  const xv = valley(z), up = sm(xv, xv + 0.055, x), s0 = side(z, 0);
  const crown = -0.006 * sm(0.52, 0.7, x) - 0.004 * (x / 0.4) ** 2 * (1 - up);
  const y = pod(z) - dip(z) * (1 - up) + crown;
  return [x, lerp(y, s0[1], sm(s0[0] - 0.09, s0[0], x)), z];
}
// across the car from the middle out over the shoulder: w 0..1 is the top, on past 1 the side's t + 1
const over = (z, w) => (w <= 1 ? top(section(z)[0](0) * w, z) : side(z, w - 1));

// ---------- Making shapes ----------
const parts = [];
let ids = 0;
const R = (v) => +v.toFixed(4);
function mesh(name, verts, faces, mat, extra = {}) {
  const lo = [0, 1, 2].map((k) => Math.min(...verts.map((v) => v[k])));
  const hi = [0, 1, 2].map((k) => Math.max(...verts.map((v) => v[k])));
  const p = lo.map((v, k) => R((v + hi[k]) / 2));
  parts.push({ type: 'mesh', m: { id: `nsxb${ids++}`, v: verts.flatMap((v) => v.map((c, k) => R(c - p[k]))), f: faces.flat() }, p, s: [1, 1, 1], r: [0, 0, 0], mat, name, mirror: true, ...extra });
}
const box = (name, type, p, s, r, mat, extra = {}) => parts.push({ type, p, s, r, mat, name, mirror: true, ...extra });
const sub = (a, b) => a.map((v, k) => v - b[k]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
// A curved panel: a grid of points as a solid sheet, thick inwards (away from `out`). lift: raised.
function panel(name, grid, mat, { t = 0.018, out, lift = 0, ...extra } = {}) {
  const n = grid.length, m = grid[0].length;
  const at = (i, j) => grid[clamp(i, 0, n - 1)][clamp(j, 0, m - 1)];
  const normal = (i, j) => cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)));
  let vote = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) vote += normal(i, j).reduce((s, v, k) => s + v * out[k], 0);
  const flip = vote < 0;
  const verts = [], faces = [];
  for (const inner of [0, 1])
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        let nn = unit(normal(i, j));
        if (flip) nn = nn.map((v) => -v);
        verts.push(at(i, j).map((v, k) => v + nn[k] * (lift - (inner ? t : 0))));
      }
  const id = (i, j, k) => k * n * m + i * m + j;
  const quad = (a, b, c, d) => { faces.push([a, b, c], [a, c, d]); };
  const q = (a, b, c, d) => (flip ? quad(d, c, b, a) : quad(a, b, c, d));
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < m - 1; j++) {
      q(id(i, j, 0), id(i + 1, j, 0), id(i + 1, j + 1, 0), id(i, j + 1, 0));
      q(id(i, j + 1, 1), id(i + 1, j + 1, 1), id(i + 1, j, 1), id(i, j, 1));
    }
  for (let i = 0; i < n - 1; i++) {
    q(id(i, 0, 1), id(i + 1, 0, 1), id(i + 1, 0, 0), id(i, 0, 0));
    q(id(i, m - 1, 0), id(i + 1, m - 1, 0), id(i + 1, m - 1, 1), id(i, m - 1, 1));
  }
  for (let j = 0; j < m - 1; j++) {
    q(id(0, j, 0), id(0, j + 1, 0), id(0, j + 1, 1), id(0, j, 1));
    q(id(n - 1, j, 1), id(n - 1, j + 1, 1), id(n - 1, j + 1, 0), id(n - 1, j, 0));
  }
  mesh(name, verts, faces, mat, extra);
}
const grid = (nu, nv, fn) => Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => fn(i / nu, j / nv)));
const G = 0.003; // half a panel gap
const L = [1, 0, 0], U = [0, 1, 0], F = [0, 0, 1], B = [0, 0, -1];

// ---------- Doors, wings and quarters ----------
const doorFront = curve([[0.2, 0.8], [0.28, 0.806], [0.305, 0.813], [0.451, 0.843], [0.596, 0.85], [0.705, 0.83], [0.76, 0.795], [0.8, 0.752]]);
const doorBack = curve([[0.276, -0.26], [0.3, -0.335], [0.39, -0.411], [0.511, -0.489], [0.657, -0.528], [0.79, -0.547], [0.862, -0.535]]);
// a point on the side at height fraction v between two heights, on an edge that wanders with height
const onEdge = (edge, t0, y1, v) => { let z = edge(0.6); let p; for (let k = 0; k < 6; k++) { const a = typeof t0 === 'function' ? t0(z) : t0; p = side(z, lerp(a, tAt(z, y1), v)); z = edge(p[1]); } return [z, p[1]]; };
{
  const f = (v, t0, y1) => onEdge((y) => doorFront(y) - G, t0, y1, v)[0], b = (v, t0, y1) => onEdge((y) => doorBack(y) + G, t0, y1, v)[0];
  panel('Door, upper', grid(14, 5, (u, v) => { const z = lerp(f(v, 0, 0.6), b(v, 0, 0.6), u); return side(z, lerp(0, tAt(z, 0.6), v)); }), 'paint', { out: L });
  const T = (z) => tAt(z, 0.6), rows = [0, 0.25, 0.47, 0.64, 0.77, 0.86, 0.92, 0.96, 0.985, 1];
  panel('Door, lower', grid(14, 9, (u, w) => { const v = rows[Math.round(w * 9)], z = lerp(f(v, T, 0.282), b(v, T, 0.282), u); return side(z, lerp(T(z), tAt(z, 0.282), v)); }), 'paint', { out: L });
}
const arch = (zc, hw, y0, h) => (z) => y0 + h * Math.sqrt(Math.max(0, 1 - ((z - zc) / hw) ** 2)); // the opening's edge
const FA = arch(1.262, 0.345, 0.395, 0.325), RA = arch(-1.262, 0.355, 0.4, 0.328);
const lipOut = (p, k) => [p[0] + k, p[1], p[2]];
// the wing over the wheel: columns front to back, each running from the top edge to the opening
const wingTop = curve([[0.74, 1.3], [0.85, 0.55], [1.2, 0.75], [1.55, 0.85], [1.76, 1.0]]); // where the bonnet's edge runs
const overArch = (zc, hw, A, tTop, sgn) => (u, v) => {
  const z = zc + sgn * hw * Math.cos(Math.PI * clamp(u, 0.012, 0.988)); // more columns where it's steep
  const p = side(z, lerp(tTop(z), tAt(z, A(z)), v));
  return lipOut(p, 0.012 * sm(0.82, 1, v) * sm(0, 0.12, Math.min(u, 1 - u)));
};
const T1 = 2.3, T2 = 3; // where the shoulder strip ends, front and back
const seamF = curve([[0.4, 1.727], [0.56, 1.758], [0.65, 1.776], [0.7, 1.782]]); // bumper seam, down the side
panel('Front fender, shoulder', grid(22, 5, (u, v) => {
  const T = (z) => lerp(wingTop(z), T1, v); let a = 0.8, b = 1.77;
  for (let k = 0; k < 6; k++) { a = doorFront(side(a, T(a))[1]) + G; b = seamF(side(b, T(b))[1]) - G; }
  const z = lerp(b, a, u); return side(z, T(z));
}), 'paint', { out: [1, 1, 0] });
panel('Front fender, over the wheel', grid(18, 5, overArch(1.262, 0.345, FA, () => T1, 1)), 'paint', { out: L });
panel('Front fender, behind the wheel', grid(4, 9, (u, v) => {
  const edge = (vv) => { let z = 0.83; for (let k = 0; k < 6; k++) z = doorFront(side(z, lerp(T1, tAt(z, 0.205), vv))[1]) + G; return z; };
  const z = lerp(0.919, edge(v), u); return side(z, lerp(T1, tAt(z, 0.205), v));
}), 'paint', { out: L });
panel('Front fender, ahead of the wheel', grid(4, 5, (u, v) => {
  let z = 1.74; for (let k = 0; k < 6; k++) z = seamF(side(z, lerp(T1, tAt(z, 0.408), v))[1]) - G;
  z = lerp(1.605, z, u); return side(z, lerp(T1, tAt(z, 0.408), v));
}), 'paint', { out: L });
const inEdge = curve([[0.434, -0.655], [0.455, -0.68], [0.596, -0.727], [0.671, -0.746]]); // the intake's back edge
panel('Rear quarter, above the intake', grid(4, 5, (u, v) => {
  const z = lerp(onEdge((y) => doorBack(y) - G, 0, 0.674, v)[0], -0.75, u); return side(z, lerp(0, tAt(z, 0.674), v));
}), 'paint', { out: L });
panel('Rear quarter, shoulder', grid(22, 6, (u, v) => side(lerp(-0.753, -2.03, u), T2 * v)), 'paint', { out: [1, 1, 0] });
panel('Rear quarter, behind the intake', grid(4, 7, (u, v) => {
  const y = side(-0.8, lerp(T2, tAt(-0.8, 0.436), v))[1], z = lerp(y > 0.671 ? -0.75 : inEdge(y), -0.908, u); return side(z, lerp(T2, tAt(z, 0.436), v));
}), 'paint', { out: L });
panel('Rear quarter, over the wheel', grid(18, 5, overArch(-1.262, 0.355, RA, () => T2, 1)), 'paint', { out: L });
const seamR = curve([[0.36, -1.912], [0.5, -1.918], [0.63, -1.92]]);
panel('Rear quarter, behind the wheel', grid(6, 2, (u, v) => { const z = lerp(-1.616, -2.03, u); return side(z, lerp(T2, tAt(z, 0.632), v)); }), 'paint', { out: L });
panel('Rear quarter, low, behind the wheel', grid(4, 4, (u, v) => { const y = lerp(0.632, 0.37, v), z = lerp(-1.616, seamR(y) + G, u); return sideY(z, y); }), 'paint', { out: L });
panel('Side sill', grid(9, 2, (u, v) => sideY(lerp(0.805, -0.27, u), lerp(0.274, 0.192, v))), 'paint', { out: L });
panel('Side sill, back', grid(6, 9, (u, v) => { const y = [0.43, 0.39, 0.35, 0.32, 0.3, 0.29, 0.282, 0.277, 0.274, 0.192][Math.round(v * 9)]; return sideY(lerp(doorBack(Math.max(0.276, y)) - G, -0.905, u), y); }), 'paint', { out: L });
panel('Sill, underneath', grid(8, 1, (u, v) => { const p = sideY(lerp(0.9, -0.89, u), 0.193); return [p[0] - 0.012 - 0.05 * v, 0.192 - 0.02 * v, p[2]]; }), 'black', { out: L });
panel('Side intake, ramp', grid(5, 5, (u, v) => { const y = lerp(0.671, 0.436, v), z = lerp(doorBack(y) - G, inEdge(y) + 0.015, u), p = sideY(z, y); return [p[0] - 0.012 - 0.085 * sm(0, 1, u), y, z]; }), 'paint', { out: L });
panel('Side intake, opening', grid(1, 5, (u, v) => { const y = lerp(0.668, 0.438, v), z = inEdge(y) + 0.07 * (1 - u) + 0.004, p = sideY(z, y); return [p[0] - lerp(0.083, 0.012, u), y, z]; }), 'black', { out: [1, 0, 1], t: 0.006 });
for (let k = 0; k < 4; k++) panel(`Side intake, slat ${k + 1}`, grid(2, 1, (u, v) => { const y = 0.63 - 0.05 * k - 0.008 * v, z = inEdge(y) + 0.062 * (1 - u) + 0.004, p = sideY(z, y); return [p[0] - lerp(0.073, 0.016, u), y, z]; }), 'trim', { out: [1, 0, 1], t: 0.006 });

// ---------- Bonnet ----------
const cowl = (x) => 0.985 - 0.245 * (x / 0.72) ** 2; // its back edge, curved like the glass
const seamH = (x) => 1.83 - 0.02 * (x / 0.7) ** 2; // its front edge, against the bumper
const hoodPt = (w, z) => over(z, w <= 1 ? w : 1 + (w - 1) * wingTop(z));
const solveZ = (w, edge) => { let z = 1.4; for (let k = 0; k < 12; k++) z = edge(hoodPt(w, z)[0]); return z; };
const hoodW = (u) => (u < 0.86 ? u / 0.86 : 1 + (u - 0.86) / 0.14); // the last bit rolls over the pod's outer edge
const hood = (v0, v1) => (u, v) => { const w = hoodW(u), z = lerp(solveZ(w, seamH) - G, solveZ(w, cowl), lerp(v0, v1, v)); return hoodPt(w, z); };
panel('Hood, front', grid(20, 6, hood(0, 0.42)), 'paint', { out: U });
panel('Hood, back', grid(20, 6, hood(0.42, 1)), 'paint', { out: U });
// pop-ups: corners read off the front photo
const lidEdge = [curve([[1.56, 0.705], [1.7, 0.69], [1.81, 0.665]]), curve([[1.56, 0.442], [1.7, 0.438], [1.81, 0.43]])];
const wAtX = (x, z) => { let a = 0, b = 3; for (let k = 0; k < 28; k++) { const m = (a + b) / 2; if (over(z, m)[0] < x) a = m; else b = m; } return (a + b) / 2; };
const lidGrid = (grow) => grid(9, 8, (u, v) => {
  const round = 0.022 * (1 - Math.min(1, Math.min(u, 1 - u) / 0.12)) ** 2; // front corners rounded
  const z = lerp(1.829 - 0.012 * u - round + grow, 1.575 - grow, v), x = lerp(lidEdge[1](z) - grow, lidEdge[0](z) + grow, u);
  return over(z, wAtX(x, z));
});
panel('Pop-up headlight, gap', lidGrid(0.006), 'black', { out: U, lift: 0.0025, t: 0.012 });
panel('Pop-up headlight lid', lidGrid(0), 'paint', { out: U, lift: 0.0055, t: 0.012 });

// ---------- Nose and front bumper ----------
// the outline from above, middle of the nose round to the front wheel
const NP = path([[0, 2.14], [0.2, 2.123], [0.42, 2.062], [0.58, 1.985], [0.7, 1.885], [0.765, 1.79], [0.8, 1.71], [0.82, 1.65], [0.833, 1.606]]);
const NT = (x) => { let a = 0, b = 1; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (NP(m)[0] < x) a = m; else b = m; } return (a + b) / 2; }; // how far round, at a width
const leanF = curve([[0.17, -0.075], [0.2, -0.055], [0.24, -0.026], [0.3, -0.008], [0.38, 0], [0.47, 0], [0.5, -0.006], [0.52, -0.016]]);
function nose(s, y, k = 0) { // s: how far round; k: pushed in
  const [x, z] = NP(s), a = NP(Math.max(0, s - 0.01)), b = NP(Math.min(1, s + 0.01));
  const n = unit([-(b[1] - a[1]), 0, b[0] - a[0]]), d = (leanF(y) * (1 - 0.6 * sm(0.75, 1, s)) - k);
  return [x + n[0] * d * sm(0, 0.08, s), y, z + n[2] * d];
}
const YA = 0.518; // where the face of the bumper turns into the sloping top
const sCorner = NT(0.77);
panel('Nose', grid(22, 7, (u, v) => {
  const s = u * sCorner, A = nose(s, YA);
  // the far edge: along the bonnet's front, then down the side seam
  let S, slope;
  if (u < 0.72) { const w = hoodW(u / 0.72), z = solveZ(w, seamH) + G; S = hoodPt(w, z); }
  else { const q = (u - 0.72) / 0.28; let z = 1.77; for (let k = 0; k < 6; k++) z = seamF(side(z, lerp(wingTop(z), tAt(z, YA), q))[1]) + G; S = side(z, lerp(wingTop(z), tAt(z, YA), q)); }
  const e = sm(0.72, 1, u), C = [lerp(A[0], S[0], lerp(0.35, 0.5, e)), lerp(YA + 0.01 * (1 - e), S[1], lerp(0.12, 0.5, e)), lerp(A[2], S[2], lerp(0.18, 0.5, e))];
  return A.map((c, k) => (1 - v) ** 2 * c + 2 * v * (1 - v) * C[k] + v * v * S[k]);
}), 'paint', { out: [0.2, 1, 0.6] });
const band = (name, s0, s1, y0, y1, nu, nv, mat, extra = {}, k = 0) => panel(name, grid(nu, nv, (u, v) => nose(lerp(s0, s1, u), lerp(y0, y1, v), k)), mat, { out: [0.6, 0, 1], ...extra });
const sLamp0 = NT(0.405), sLamp1 = NT(0.735);
band('Bumper, between the lamps', 0, sLamp0, 0.455, YA, 6, 2, 'paint');
band('Turn signal housing', sLamp0, sLamp1, 0.45, YA, 8, 1, 'black', {}, 0.018);
band('Turn signal, clear outer end', NT(0.625), NT(0.7), 0.466, 0.511, 3, 1, 'head', { t: 0.02 }, 0.002);
band('Turn signal, amber', NT(0.478), NT(0.622), 0.464, 0.509, 4, 1, 'color', { t: 0.02, color: '#c8743a' }, 0.002);
band('Turn signal, clear inner end', NT(0.42), NT(0.475), 0.463, 0.508, 2, 1, 'head', { t: 0.02 }, 0.002);
band('Bumper, beside the lamp', sLamp1, sCorner, 0.455, YA, 3, 2, 'paint');
band('Bumper, across the middle', 0.0, sCorner, 0.43, 0.453, 14, 1, 'paint');
panel('Bumper, corner by the fender', grid(4, 4, (u, v) => { const y = lerp(0.412, YA, v), z1 = seamF(y) + G, a = nose(sCorner, y), b = sideY(z1, y); return mix(a, b, u); }), 'paint', { out: L });
// a panel with a rounded opening in it: from the opening's edge out to the panel's own
function ring(name, [x0, x1, y0, y1, r], [X0, X1, Y0, Y1], n, half) {
  const S = (x) => NT(clamp(x, 0, 0.8329));
  const rim = (q, a, b, c, d, rr) => { // q 0..1 clockwise from the middle of the top (or the top left)
    const pts = [];
    if (half) pts.push([0, d], [b - rr, d]); else pts.push([a + rr, d], [b - rr, d]);
    const arc = (cx, cy, from) => { for (let k = 1; k <= 4; k++) { const g = from - (k / 4) * (Math.PI / 2); pts.push([cx + rr * Math.cos(g), cy + rr * Math.sin(g)]); } };
    arc(b - rr, d - rr, Math.PI / 2); pts.push([b, c + rr]); arc(b - rr, c + rr, 0);
    if (half) pts.push([0, c]);
    else { pts.push([a + rr, c]); arc(a + rr, c + rr, -Math.PI / 2); pts.push([a, d - rr]); arc(a + rr, d - rr, -Math.PI); }
    return pts;
  };
  const inn = rim(0, x0, x1, y0, y1, r), outr = rim(0, X0, X1, Y0, Y1, 0.002);
  const dense = (P) => P.flatMap((p, i) => (i === P.length - 1 ? [p] : Array.from({ length: Math.hypot(P[i + 1][0] - p[0], 0) > 0.1 ? n : 1 }, (_, k, a = Math.hypot(P[i + 1][0] - p[0], 0) > 0.1 ? n : 1) => mix(p, P[i + 1], k / a))));
  // the same number of steps along both rims
  const steps = inn.map((p, i) => (i < inn.length - 1 && Math.abs(inn[i + 1][0] - p[0]) > 0.1 ? n : 1));
  const walk = (P) => P.flatMap((p, i) => (i === P.length - 1 ? [p] : Array.from({ length: steps[i] }, (_, k) => mix(p, P[i + 1], k / steps[i]))));
  const a = walk(inn), b = walk(outr);
  panel(name, a.map((p, i) => [0, 0.25, 0.5, 0.75, 1].map((v) => { const q = mix(p, b[i], v); return nose(S(q[0]), q[1]); })), 'paint', { out: [0.4, 0, 1] });
}
ring('Bumper, round the middle opening', [0, 0.35, 0.252, 0.421, 0.04], [0, 0.385, 0.236, 0.4295], 6, true);
ring('Bumper, round the side duct', [0.4, 0.678, 0.302, 0.378, 0.02], [0.3865, 0.77, 0.236, 0.4295], 8, false);
band('Bumper, side ahead of the wheel', NT(0.7705), 1, 0.236, 0.4085, 5, 4, 'paint', { out: L });
band('Middle opening, dark inside', 0, NT(0.37), 0.24, 0.43, 5, 1, 'black', { t: 0.01 }, 0.06);
band('Middle opening, bar', 0, NT(0.352), 0.337, 0.345, 5, 1, 'trim', { t: 0.012 }, 0.03);
band('Side duct, dark inside', NT(0.39), NT(0.7), 0.29, 0.39, 6, 1, 'black', { t: 0.01 }, 0.045);
band('Fog light', NT(0.415), NT(0.54), 0.31, 0.37, 3, 2, 'head', { t: 0.03 }, 0.012);
band('Fog light, frame', NT(0.405), NT(0.55), 0.303, 0.377, 3, 1, 'trim', { t: 0.025 }, 0.02);
band('Front lip', 0, 0.985, 0.192, 0.233, 20, 1, 'black');
panel('Front lip, underneath', grid(14, 1, (u, v) => { const p = nose(u * 0.985, 0.192); return [p[0] * (1 - 0.1 * v), 0.191, p[2] - 0.12 * v]; }), 'black', { out: [0, -1, 0], t: 0.008 });

// ---------- Cabin ----------
// the edge of the roof: up the A-pillar, back along the door glass, to the top of the rear pillar
const railX = curve([[0.755, 0.725], [0.664, 0.704], [0.496, 0.652], [0.276, 0.583], [0.09, 0.52], [-0.1, 0.503], [-0.375, 0.498], [-0.49, 0.492]]);
const railY = curve([[0.755, 0.787], [0.664, 0.825], [0.496, 0.924], [0.276, 1.046], [0.13, 1.112], [0.05, 1.133], [-0.1, 1.142], [-0.375, 1.139], [-0.49, 1.134]]);
const rail = (z) => [railX(z), railY(z), z];
const screen = (u, v) => {
  const b = [0.688 * u, 0.8 + 0.002 * u, 0.965 - 0.235 * u * u], t = [0.49 * u, 1.153 - 0.022 * u * u, 0.195 - 0.12 * u * u];
  const p = mix(b, t, v), h = Math.sin(Math.PI * v) * 0.014; return [p[0] + 0.01 * u * Math.sin(Math.PI * v), p[1] + h, p[2] + h * 0.5];
};
panel('Cowl under the windshield', grid(10, 1, (u, v) => { const x = 0.7 * u, z = lerp(cowl(x) - 0.004, 0.972 - 0.235 * u * u, v); return [x, lerp(top(Math.min(x, 0.69), cowl(x))[1] - 0.008, 0.798, v), z]; }), 'black', { out: U });
panel('Windshield', grid(10, 8, screen), 'glass', { out: [0, 1, 1], t: 0.01 });
const strip = (name, z0, z1, n, mat) => panel(name, grid(n, 2, (u, v) => { const z = lerp(z0, z1, u), p = rail(z); return [[p[0] - 0.036, p[1] + 0.016, z + 0.012], [p[0] - 0.01, p[1] + 0.009, z + 0.003], [p[0] + 0.008, p[1] - 0.014, z]][Math.round(v * 2)]; }), mat, { out: [0.7, 0.7, 0] });
strip('A-pillar', 0.75, 0.09, 9, 'black');
strip('Roof rail', 0.09, -0.49, 7, 'black');
const roofMid = curve([[0.2, 1.156], [0.03, 1.167], [-0.16, 1.17], [-0.357, 1.165], [-0.512, 1.148]]);
const roofPt = (u, z) => { const e = rail(z), x = (e[0] - 0.034) * u; return [x, lerp(roofMid(z), e[1] + 0.0155, u ** 2.6), z]; };
panel('Roof', grid(9, 7, (u, v) => { const z = lerp(0.188 - 0.12 * u * u, -0.5, v); return roofPt(u, z); }), 'black', { out: U });
const sill = (z) => { const p = side(z, 0); return [p[0] - 0.006, p[1] + 0.006, z]; };
const glassSide = (p, q, v) => { const r = mix(p, q, v); r[0] += 0.012 * Math.sin(Math.PI * v); return r; };
// the door glass: its back edge leans back as it comes down
panel('Door window', grid(12, 5, (u, v) => { const a = sill(lerp(0.69, -0.5, u)), r = rail(lerp(0.672, -0.372, u)); return glassSide(a, [r[0] + 0.004, r[1] - 0.012, r[2]], v); }), 'glass', { out: L, t: 0.01 });
panel('Window trim', grid(10, 1, (u, v) => { const p = sill(lerp(0.7, -0.51, u)); return [p[0] + 0.008 - 0.008 * v, p[1] - 0.008 + 0.016 * v, p[2]]; }), 'black', { out: L, t: 0.01 });
const pillarBack = path([[0.486, 1.137, -0.492], [0.585, 0.995, -0.612], [0.664, 0.872, -0.72]]); // where the back glass starts
panel('Rear pillar', grid(3, 6, (u, v) => { const a0 = rail(-0.375), a1 = sill(-0.503), f = glassSide([a0[0] + 0.004, a0[1] - 0.01, a0[2]], a1, v), b = pillarBack(v); b[2] += 0.003; const p = mix(f, b, u); p[0] += 0.004; return p; }), 'black', { out: L });
panel('Vent in the rear pillar', grid(2, 1, (u, v) => { const y = lerp(0.945, 0.9, v), z = lerp(-0.462 - 0.02 * v, -0.51 - 0.02 * v, u); return [0.715 - (y - 0.86) * 0.62, y, z]; }), 'trim', { out: L, t: 0.02 });

// the back glass: one big bubble that comes right round the sides
const glassMid = curve([[-0.5, 1.15], [-0.681, 1.11], [-0.876, 1.055], [-1.07, 0.983], [-1.2, 0.936], [-1.335, 0.89]]);
const EDGE = [[0, 0.486, 1.137, -0.496], [0.17, 0.585, 0.995, -0.616], [0.33, 0.664, 0.873, -0.726], [0.55, 0.65, 0.886, -0.93], [0.76, 0.6, 0.896, -1.12], [0.9, 0.52, 0.898, -1.23], [1, 0.4, 0.896, -1.29]];
const E = [1, 2, 3].map((k) => curve(EDGE.map((p) => [p[0], p[k]])));
const bubble = (u, v) => {
  const e = E.map((f) => f(v)), zc = lerp(-0.503, -1.335, v), yc = glassMid(zc), a = (u * Math.PI) / 2;
  return [e[0] * Math.sin(a), lerp(e[1], Math.max(yc, e[1]), Math.cos(a) ** 0.8), lerp(zc, e[2], u ** 2.2)];
};
panel('Rear glass', grid(12, 14, (u, v) => bubble(u * 0.97, v * 0.985)), 'glass', { out: U, t: 0.01 });
panel('Rear glass, edge trim', grid(1, 14, (u, v) => { const p = bubble(lerp(0.97, 1, u), v); return [p[0] + 0.006 * u, p[1] + 0.002, p[2]]; }), 'black', { out: [0.5, 1, 0], t: 0.012 });
panel('Quarter top, beside the glass', grid(9, 2, (u, v) => { // the flat shoulder between the glass and the side
  const z = lerp(-0.505, -1.29, u); let a = 0, b = 1; for (let k = 0; k < 20; k++) { const m = (a + b) / 2; if (E[2](m) > z) a = m; else b = m; }
  const s = side(z, 0), g = z > -0.72 ? [pillarBack(1)[0] + 0.02 + 0.2 * (z + 0.72), 0, z] : [E[0](a), E[1](a) - 0.004, z]; g[1] = z > -0.72 ? s[1] + 0.004 : g[1]; return mix(s, [Math.min(g[0], s[0] - 0.004), g[1], z], v);
}), 'paint', { out: U });

// ---------- Deck, wing and tail ----------
// tail outline from above
const tz = curve([[0, -2.165], [0.3, -2.156], [0.5, -2.132], [0.65, -2.095], [0.76, -2.045], [0.82, -2.015], [0.86, -1.95]]);
const deckY = curve([[-1.29, 0.892], [-1.45, 0.888], [-1.62, 0.878], [-1.8, 0.85], [-2.0, 0.806], [-2.12, 0.788]]);
panel('Engine cover', grid(8, 5, (u, v) => { const x = 0.6 * u, z0 = x < 0.4 ? -1.342 + 0.045 * (x / 0.4) ** 2 : -1.297 + 0.0, z = lerp(z0, -1.64, v); const e = side(z, 0); return [lerp(0, e[0] - 0.003, u), lerp(deckY(z), e[1], sm(0.55, 1, u)), z]; }), 'paint', { out: U });
panel('Deck under the wing', grid(6, 5, (u, v) => { const z = lerp(-1.643, tz(0.6 * u) + 0.02, v); return [0.6 * u, deckY(z), z]; }), 'paint', { out: U });
const wingMid = curve([[0, 0.922], [0.35, 0.922], [0.62, 0.916]]);
panel('Rear wing', grid(10, 6, (u, v) => { const x = 0.607 * u, z = lerp(-1.665 + 0.02 * u * u, tz(x) + 0.03, v); return [x, wingMid(x) - 0.022 * (1 - sm(0, 0.35, v)) - 0.004 * v, z]; }), 'paint', { out: U, t: 0.026 });
panel('Rear wing, back edge', grid(10, 1, (u, v) => { const x = 0.607 * u; return [x, wingMid(x) - 0.004 - 0.02 * v, tz(x) + 0.03 - 0.008 * v]; }), 'paint', { out: B, t: 0.012 });
panel('High brake light', grid(8, 1, (u, v) => { const x = 0.6 * u; return [x, 0.897 - 0.013 * v, tz(x) + 0.03]; }), 'tail', { out: B, t: 0.02 });
panel('Wing opening, end wall', grid(4, 2, (u, v) => { const z = lerp(-1.66, -2.09, u); return [0.602, lerp(deckY(z) - 0.004, 0.897, v), z]; }), 'black', { out: [-1, 0, 0], t: 0.01 });
// the quarter's rolled-over corner where it meets the lights
const lobe = path([[0.62, 0.897], [0.69, 0.866], [0.738, 0.81], [0.775, 0.745], [0.805, 0.68], [0.816, 0.642]]);
const tailAt = (x, y, k = 0) => [x, y, tz(x) + k];
panel('Corner round the taillight', grid(8, 2, (u, v) => { const t = lerp(0, tAt(-2.03, 0.634), u), a = side(-2.032, t), l = lobe(u); return v < 0.5 ? a : v < 1 ? [lerp(a[0], l[0], 0.55), lerp(a[1], l[1], 0.55), lerp(a[2], tz(l[0]), 0.7)] : [l[0], l[1], tz(l[0]) - 0.002]; }), 'paint', { out: [0.7, 0.3, -1] });
const lampRow = (name, x0, x1, y0, y1, n, mat, extra = {}, k = -0.004) => panel(name, grid(n, 2, (u, v) => { const x = lerp(x0, x1, u); return tailAt(x, lerp(typeof y0 === 'function' ? y0(x) : y0, typeof y1 === 'function' ? y1(x) : y1, v), k); }), mat, { out: B, t: 0.02, ...extra });
const lobeY = curve(Array.from({ length: 25 }, (_, k) => { const p = lobe(k / 24); return [p[0], p[1] - 0.008]; }));
lampRow('Taillight backing', 0, 0.812, 0.632, (x) => (x < 0.6 ? 0.785 : lobeY(x)), 16, 'black', { t: 0.012 }, 0.012);
lampRow('Center panel', 0, 0.119, 0.642, 0.772, 2, 'color', { color: '#a01420' });
lampRow('Reverse light', 0.133, 0.232, 0.65, 0.764, 2, 'head', {}, -0.006);
lampRow('Reverse light, red surround', 0.124, 0.24, 0.642, 0.772, 2, 'tail');
lampRow('Taillight', 0.2405, 0.632, 0.642, 0.772, 8, 'tail');
lampRow('Rear turn signal', 0.633, 0.804, 0.642, (x) => Math.min(0.772, lobeY(x)), 6, 'color', { color: '#c9512b' });
lampRow('Brake light, upper corner', 0.628, 0.75, 0.776, (x) => Math.max(0.777, lobeY(x)), 6, 'tail');
lampRow('Line over the taillights', 0, 0.618, 0.776, 0.786, 8, 'trim', { t: 0.012 }, -0.003);
// rear bumper: a shelf under the lights, then down and back in
const RP = path([[0, -2.165], [0.3, -2.156], [0.5, -2.132], [0.65, -2.095], [0.76, -2.04], [0.825, -1.98], [0.85, -1.9], [0.868, -1.8], [0.876, -1.7], [0.88, -1.62]]);
const RT = (x) => { let a = 0, b = 1; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (RP(m)[0] < x) a = m; else b = m; } return (a + b) / 2; };
const outR = curve([[0.2, -0.13], [0.26, -0.07], [0.32, -0.005], [0.37, 0.045], [0.42, 0.073], [0.5, 0.088], [0.56, 0.085], [0.585, 0.076], [0.603, 0.047], [0.614, 0.006], [0.634, 0]]);
function tail(s, y, k = 0) {
  const [x, z] = RP(s), a = RP(Math.max(0, s - 0.01)), b = RP(Math.min(1, s + 0.01)), n = unit([b[1] - a[1], 0, -(b[0] - a[0])]);
  const d = outR(y) * (1 - 0.86 * sm(0.52, 0.78, s)) - k; return [x + Math.abs(n[0]) * d * sm(0, 0.08, s), y, z + n[2] * d];
}
const sR = (() => { let a = 0.3, b = 1; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (RP(m)[1] < -1.925) a = m; else b = m; } return a; })();
const rband = (name, s0, s1, ys, nu, mat, extra = {}, k = 0) => panel(name, grid(nu, ys.length - 1, (u, v) => tail(lerp(s0, s1, u), ys[Math.round(v * (ys.length - 1))], k)), mat, { out: [0.4, 0.1, -1], ...extra });
rband('Rear bumper, shelf', 0, sR, [0.63, 0.614, 0.603, 0.585, 0.56], 18, 'paint');
rband('Rear bumper, face', RT(0.205), sR, [0.557, 0.5, 0.46, 0.42, 0.372], 14, 'paint');
rband('Rear bumper, over the plate', 0, RT(0.205), [0.557, 0.53, 0.495], 4, 'paint');
rband('Rear bumper, side', sR + 0.004, 1, [0.366, 0.32, 0.28, 0.25], 6, 'paint', { out: L });
rband('Rear bumper, lower corner', RT(0.66), sR + 0.002, [0.366, 0.33, 0.29, 0.25], 6, 'paint');
rband('Plate recess', 0, RT(0.21), [0.497, 0.4, 0.3], 4, 'black', {}, 0.05);
box('License plate', 'box', [0, 0.405, -2.248], [0.33, 0.165, 0.008], [0, 0, 0], 'color', { color: '#e9e9e4', mirror: false });
rband('Rear vents', RT(0.2), RT(0.65), [0.366, 0.3, 0.25], 6, 'black', {}, 0.055);
for (let k = 0; k < 2; k++) rband(`Rear vents, slat ${k + 1}`, RT(0.21), RT(0.4), [0.345 - 0.04 * k, 0.335 - 0.04 * k], 4, 'trim', { t: 0.02 }, 0.035);
rband('Rear vents, fin', RT(0.415), RT(0.46), [0.366, 0.3, 0.235], 2, 'black', { t: 0.05 }, 0.01);
rband('Rear valance', 0, RT(0.41), [0.3, 0.262, 0.225], 6, 'black', {}, 0.03);
box('Exhaust tip', 'cyl', [0.573, 0.232, -2.06], [0.15, 0.2, 0.075], [90, 0, 0], 'chrome', { d: 4 });
box('Exhaust tip, dark inside', 'cyl', [0.573, 0.232, -2.1605], [0.128, 0.004, 0.056], [90, 0, 0], 'black', { d: 4 });
box('Exhaust, center pipe', 'cyl', [0.573, 0.232, -2.163], [0.05, 0.006, 0.05], [90, 0, 0], 'trim', { d: 3 });

// ---------- Fittings ----------
const shell = (name, rows, mat) => { // rounded rings from front to back, closed at both ends
  const N = 16, verts = [], faces = [];
  rows.forEach(([z, k, dx]) => { for (let a = 0; a < N; a++) { const g = (a / N) * 2 * Math.PI, c = Math.cos(g), q = Math.sin(g), r = (v) => Math.sign(v) * Math.abs(v) ** 0.72; verts.push([0.857 + dx + 0.092 * k * r(c), 0.846 + 0.068 * k * r(q) * (1 - 0.16 * c) + 0.01 * c, z - 0.03 * c * k]); } });
  for (let i = 0; i < rows.length - 1; i++) for (let a = 0; a < N; a++) { const b = (a + 1) % N, p = i * N + a, q = i * N + b; faces.push([p, q + N, q], [p, p + N, q + N]); }
  const cap = (o, back) => { for (let a = 1; a < N - 1; a++) faces.push(back ? [o, o + a + 1, o + a] : [o, o + a, o + a + 1]); };
  cap(0, false); cap((rows.length - 1) * N, true); mesh(name, verts, faces, mat);
};
shell('Mirror', [[0.576, 0.3, -0.012], [0.568, 0.52, -0.01], [0.548, 0.76, -0.006], [0.52, 0.92, -0.002], [0.48, 1, 0], [0.44, 1, 0]], 'paint');
shell('Mirror, glass', [[0.439, 0.9, 0], [0.434, 0.9, 0]], 'glass');
box('Mirror, stalk', 'taper', [0.8, 0.796, 0.51], [0.07, 0.05, 0.12], [0, -8, -24], 'paint', { t: 0.7 });
{ // flush things that follow the body
  const patch = (name, z0, z1, y0, y1, mat, lift, extra = {}) => panel(name, grid(4, 3, (u, v) => sideY(lerp(z0, z1, u), lerp(y0, y1, v))), mat, { out: L, lift, t: 0.008, ...extra });
  patch('Fuel door, gap', -0.768, -0.958, 0.842, 0.715, 'black', 0.001);
  patch('Fuel door', -0.773, -0.953, 0.838, 0.72, 'paint', 0.0035);
  patch('Side marker', 0.96, 0.9, 0.667, 0.64, 'head', 0.006);
  patch('Door lock', -0.408, -0.424, 0.775, 0.759, 'chrome', 0.003);
}
box('Washer jet', 'box', [0.24, 0.802, 0.985], [0.02, 0.014, 0.03], [0, 0, 0], 'black');
box('Wiper', 'box', [0.05, 0.823, 0.925], [0.62, 0.008, 0.012], [0, 4, 1], 'black', { mirror: false });
panel('Nose badge', grid(2, 1, (u, v) => { const z = lerp(2.0, 1.955, v); return [0.042 * u, pod(z) - dip(z) + 0.0, z]; }), 'color', { out: U, lift: 0.012, t: 0.012, color: '#b3131f' });
box('Seat', 'taper', [0.36, 0.63, -0.22], [0.46, 0.66, 0.2], [-18, 0, 0], 'black', { t: 0.7 });
box('Dashboard', 'box', [0, 0.7, 0.66], [1.24, 0.13, 0.42], [0, 0, 0], 'black', { mirror: false });
box('Engine bulkhead', 'box', [0, 0.6, -0.5], [1.26, 0.62, 0.04], [-10, 0, 0], 'black', { mirror: false });
box('Engine', 'box', [0, 0.66, -0.95], [0.72, 0.26, 0.62], [0, 0, 0], 'trim', { mirror: false });
box('Floor', 'box', [0, 0.21, 0.02], [1.5, 0.05, 1.74], [0, 0, 0], 'black', { mirror: false });
box('Floor, front', 'box', [0, 0.25, 1.42], [1.0, 0.1, 1.1], [0, 0, 0], 'black', { mirror: false });
box('Floor, rear', 'box', [0, 0.32, -1.42], [1.0, 0.16, 1.2], [0, 0, 0], 'black', { mirror: false });
const liner = (name, zc, hw, y0, h) => panel(name, grid(14, 1, (u, v) => { const a = lerp(-0.35, Math.PI + 0.35, u), y = y0 + Math.sin(a) * (h + 0.012), z = zc + Math.cos(a) * (hw + 0.012); return [lerp(0.5, sideY(z, y)[0] - 0.022, v), y, z]; }), 'black', { out: U, t: 0.008 });
liner('Front wheel well', 1.262, 0.345, 0.395, 0.325);
liner('Rear wheel well', -1.262, 0.355, 0.4, 0.328);
const wall = (name, zc, hw, y0, h) => panel(name, grid(12, 1, (u, v) => { const c = lerp(-1, 1, u); return [0.5, lerp(0.2, y0 + (h + 0.014) * Math.sqrt(Math.max(0, 1 - c * c)), v), zc + c * (hw + 0.012)]; }), 'black', { out: L, t: 0.008 });
wall('Front wheel well, inner wall', 1.262, 0.345, 0.395, 0.325);
wall('Rear wheel well, inner wall', -1.262, 0.355, 0.4, 0.328);
// black behind the panel gaps, so they read as thin dark lines
const back = (name, n, fn) => panel(name, grid(n, 1, (u, v) => { const [z, y] = fn(u, v), p = sideY(z, y); return [p[0] - 0.02, p[1], p[2]]; }), 'black', { out: L, t: 0.006 });
back('Gap, front of the door', 8, (u, v) => { const y = lerp(0.78, 0.25, u); return [doorFront(y) + lerp(-0.025, 0.025, v), y]; });
back('Gap, back of the door', 8, (u, v) => { const y = lerp(0.84, 0.25, u); return [doorBack(Math.max(0.277, y)) + lerp(-0.004, 0.03, v), y]; });
back('Gap, under the door', 8, (u, v) => [lerp(0.8, -0.26, u), lerp(0.3, 0.255, v)]);

const design = {
  id: 'custom-nsx', name: '1991 Honda NSX', base: 'f355', paint: '#b80f18', parts: parts.map(({ mirror, ...p }) => (mirror ? { ...p, mirror } : p)), sym: true,
  wheels: { fz: FZ, rz: RZ, ft: 1.51, rt: 1.53 }, exhaust: { tips: [0.573, 0.232, -2.16] },
};
for (const p of parts) if (p.m?.v.some((v) => !Number.isFinite(v))) throw new Error(`${p.name}: bad numbers`);
writeFileSync(new URL('../src/builder/myNSX.js', import.meta.url), `// An NA1 NSX to start from in the Car Builder (made by tools/make-nsx.mjs).\nexport const MY_NSX = ${JSON.stringify(design)};\n`);
console.log(parts.length, 'shapes,', parts.reduce((n, p) => n + (p.m ? p.m.f.length / 3 : 12), 0), 'faces');
