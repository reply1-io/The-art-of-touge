// Builds the Car Builder's NA1 NSX starter body: about a hundred separate shapes (curved panels
// with real thickness, plus plain boxes, wedges and cylinders), at the real car's size.
//   node tools/make-nsx.mjs        writes src/builder/myNSX.js
// Metres: x left, y up from the ground, z forward. Parts with mirror: true are made on the left.
import { writeFileSync } from 'node:fs';

const FZ = 1.3, RZ = -1.23, WY = 0.305; // axles (2.53 m apart), wheel centre height
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// A smooth curve through [x, y] points (monotone cubic, so it never wobbles past them).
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

// ---------- The car's lines ----------
const wide = curve([[2.05, 0.735], [1.92, 0.8], [1.74, 0.852], [1.5, 0.882], [1.3, 0.888], [0.9, 0.872], [0.4, 0.866], [-0.2, 0.872], [-0.66, 0.888], [-1.23, 0.905], [-1.6, 0.9], [-1.85, 0.878], [-2.02, 0.84]]);
const belt = curve([[2.05, 0.535], [1.8, 0.632], [1.5, 0.722], [1.3, 0.752], [1.0, 0.767], [0.66, 0.777], [0, 0.805], [-0.66, 0.842], [-1.23, 0.868], [-1.7, 0.878], [-2.1, 0.882]]);
const mid = curve([[2.17, 0.522], [2.0, 0.585], [1.75, 0.656], [1.45, 0.722], [1.2, 0.768], [1.0, 0.796], [0.7, 0.82]]); // bonnet, along the middle
const deck = curve([[-1.38, 0.912], [-1.6, 0.9], [-1.9, 0.896], [-2.1, 0.892]]);
const low = curve([[2.0, 0.2], [1.0, 0.165], [-0.6, 0.165], [-1.7, 0.2], [-2.05, 0.235]]);
// the body side at a height: tucked in at the sill, fullest at about half height, rolling in to the shoulder
const roll = curve([[0, -0.075], [0.16, -0.022], [0.42, 0], [0.68, -0.004], [0.88, -0.022], [1, -0.055]]);
const shoulderX = (z) => wide(z) - 0.055;
function side(z, y) {
  const t = (y - 0.165) / (belt(z) - 0.165);
  let x = wide(z) + roll(clamp(t, 0, 1));
  // the scallop in the door that feeds the intake behind it
  if (z > -0.66) x -= 0.06 * sm(-0.02, -0.62, z) * sm(0.3, 0.42, y) * (1 - sm(0.7, 0.79, y));
  return [x, y, z];
}
// the top of the front end: the wings stand a little proud of the bonnet over the wheels
function top(x, z) {
  const xb = shoulderX(z), u = clamp(x / xb, 0, 1);
  const crest = 0.016 * Math.exp(-(((u - 0.86) / 0.13) ** 2)) * sm(2.0, 1.55, z);
  return [x, lerp(mid(z), belt(z), u ** 2.4) + crest, z];
}
function rearTop(x, z) {
  const u = clamp(x / shoulderX(z), 0, 1);
  return [x, lerp(deck(z), belt(z), u ** 2.2), z];
}
// nose and tail seen from above: how far forward (back) the skin is at each width
const nosePlan = curve([[0, 2.262], [0.3, 2.245], [0.52, 2.19], [0.66, 2.11], [0.75, 2.01], [0.81, 1.9], [0.852, 1.74]]);
const tailPlan = curve([[0, -2.172], [0.4, -2.162], [0.64, -2.135], [0.77, -2.08], [0.845, -1.98], [0.88, -1.86], [0.9, -1.7]]);
const noseLean = curve([[0.16, -0.075], [0.24, -0.02], [0.34, 0], [0.42, -0.004], [0.48, -0.03], [0.53, -0.085]]);
const tailLean = curve([[0.22, 0.085], [0.32, 0.02], [0.45, 0], [0.58, 0.004], [0.66, 0.02], [0.86, 0.04]]);

// The cabin's side rail: up the A-pillar, along the roof, down to the rear deck.
const railX = curve([[0.74, 0.706], [0.45, 0.63], [0.14, 0.562], [-0.15, 0.54], [-0.45, 0.535], [-0.8, 0.545], [-1.1, 0.565], [-1.4, 0.6]]);
const railY = curve([[0.74, 0.806], [0.45, 0.965], [0.14, 1.098], [-0.12, 1.128], [-0.4, 1.118], [-0.7, 1.066], [-1.05, 0.982], [-1.4, 0.902]]);
const rail = (z) => [railX(z), railY(z), z];
const roofY = curve([[0.26, 1.124], [0, 1.164], [-0.15, 1.17], [-0.45, 1.152], [-0.8, 1.09], [-1.1, 1.008], [-1.4, 0.914]]);

// ---------- Making shapes ----------
const parts = [];
let ids = 0;
const R = (v) => +v.toFixed(4);
function mesh(name, verts, faces, mat, extra = {}) {
  const lo = [0, 1, 2].map((k) => Math.min(...verts.map((v) => v[k])));
  const hi = [0, 1, 2].map((k) => Math.max(...verts.map((v) => v[k])));
  const p = lo.map((v, k) => R((v + hi[k]) / 2));
  parts.push({ type: 'mesh', m: { id: `nsx${ids++}`, v: verts.flatMap((v) => v.map((c, k) => R(c - p[k]))), f: faces.flat() }, p, s: [1, 1, 1], r: [0, 0, 0], mat, name, mirror: true, ...extra });
}
const box = (name, type, p, s, r, mat, extra = {}) => parts.push({ type, p, s, r, mat, name, mirror: true, ...extra });
const sub = (a, b) => a.map((v, k) => v - b[k]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
// A curved panel: a grid of points (rows x cols) as a solid sheet, thick inwards (away from `out`).
function panel(name, grid, mat, { t = 0.022, out, ...extra } = {}) {
  const n = grid.length, m = grid[0].length;
  const at = (i, j) => grid[clamp(i, 0, n - 1)][clamp(j, 0, m - 1)];
  const flip = (() => {
    const i = Math.floor((n - 1) / 2), j = Math.floor((m - 1) / 2);
    const c = cross(sub(at(i + 1, j), at(i, j)), sub(at(i, j + 1), at(i, j)));
    return c[0] * out[0] + c[1] * out[1] + c[2] * out[2] < 0;
  })();
  const verts = [], faces = [];
  for (const inner of [0, 1])
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        let nn = unit(cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1))));
        if (flip) nn = nn.map((v) => -v);
        verts.push(at(i, j).map((v, k) => v - (inner ? nn[k] * t : 0)));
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
// fn(u, v) sampled on a grid, u and v from 0 to 1
const grid = (nu, nv, fn) => Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => fn(i / nu, j / nv)));
const G = 0.004; // half a panel gap

// ---------- Body sides ----------
const L = [1, 0, 0], U = [0, 1, 0], F = [0, 0, 1], B = [0, 0, -1];
const DOOR = [0.66, -0.62], NOSE = 1.76, TAIL = -1.72;
// Round a wheel arch: rays from the arch's edge out to the panel's own edges.
function archPanel(name, zc, r, zFront, zBack, a0, a1, n) {
  panel(name, grid(n, 3, (u, v) => {
    const a = lerp(a0, a1, u) * Math.PI / 180; // 0 = straight ahead, 90 = up, 180 = straight back
    const c = Math.cos(a), s = Math.sin(a);
    const in_ = [zc + c * r, WY + s * r];
    const yLow = (z) => low(z) + 0.03;
    // how far this ray runs before it meets the front, back, top or bottom edge
    let lo = r, d = 3;
    const inside = (k) => { const z = zc + c * k, y = WY + s * k; return z <= zFront && z >= zBack && y <= belt(z) - G && y >= yLow(z); };
    for (let k = 0; k < 40; k++) { const m = (lo + d) / 2; if (inside(m)) lo = m; else d = m; }
    d = lo;
    const o = [zc + c * d, WY + s * d];
    const p = side(lerp(in_[0], o[0], v), clamp(lerp(in_[1], o[1], v), 0.17, 9));
    p[0] += 0.012 * (1 - v) ** 3; // a rolled lip round the arch
    return p;
  }), 'paint', { out: L });
}
const corner = (zc, z, y) => (Math.atan2(y - WY, z - zc) * 180) / Math.PI;
{
  const r = 0.352, f0 = NOSE - G, b0 = DOOR[0] + G;
  const A = [corner(FZ, f0, 0.23), corner(FZ, f0, belt(f0)), corner(FZ, b0, belt(b0)), 360 + corner(FZ, b0, 0.196)];
  archPanel('Front fender, ahead of the wheel', FZ, r, f0, b0, A[0], A[1], 5);
  archPanel('Front fender, over the wheel', FZ, r, f0, b0, A[1], A[2], 10);
  archPanel('Front fender, behind the wheel', FZ, r, f0, b0, A[2], A[3], 5);
}
{
  const r = 0.362, f0 = -0.69, b0 = TAIL + G;
  const A = [corner(RZ, f0, 0.196) , corner(RZ, f0, belt(f0)), corner(RZ, b0, belt(b0)), 360 + corner(RZ, b0, 0.24)];
  archPanel('Rear quarter, ahead of the wheel', RZ, r, f0, b0, A[0], A[1], 5);
  archPanel('Rear quarter, over the wheel', RZ, r, f0, b0, A[1], A[2], 10);
  archPanel('Rear quarter, behind the wheel', RZ, r, f0, b0, A[2], A[3], 5);
}
const [dz0, dz1] = [DOOR[0] - G, DOOR[1]];
panel('Door, upper', grid(9, 3, (u, v) => { const z = lerp(dz0, dz1, u); return side(z, lerp(0.55, belt(z) - G, v)); }), 'paint', { out: L });
panel('Door, lower', grid(9, 3, (u, v) => { const z = lerp(dz0, dz1, u); return side(z, lerp(0.262, 0.55, v)); }), 'paint', { out: L });
panel('Side sill', grid(8, 2, (u, v) => { const z = lerp(0.93, -0.86, u); return side(z, lerp(0.165, 0.254, v)); }), 'paint', { out: L });
panel('Sill lip', grid(6, 1, (u, v) => { const z = lerp(0.9, -0.84, u); return [side(z, 0.17)[0] - 0.005 + 0.012 * (1 - v), lerp(0.125, 0.168, v), z]; }), 'black', { out: L });
// the shoulder: the band that rolls the side over into the glass
panel('Door top, shoulder', grid(8, 1, (u, v) => { const z = lerp(dz0, dz1, u); return [shoulderX(z) - 0.045 * v, belt(z) + 0.006 * v, z]; }), 'paint', { out: U });
// intake behind the door
box('Side intake, inside', 'box', [0.8, 0.57, -0.72], [0.09, 0.4, 0.13], [0, 0, 0], 'black');
panel('Side intake, blade', grid(1, 5, (u, v) => { const y = lerp(0.37, 0.79, v); const [x] = side(-0.7, y); return [x - 0.004 - 0.05 * u, y, -0.67 + 0.01 * u]; }), 'paint', { out: F, t: 0.02 });

// ---------- Front ----------
const nose = (x, y) => [x, y, nosePlan(x) + noseLean(y)];
// round the corner evenly: more steps where the plan turns
const plan = (u) => 0.852 * Math.sin((u * Math.PI) / 2) ** 0.92;
const hoodFront = (x) => nosePlan(x) - 0.092;
// the bumper's upper edge: along the front of the bonnet, then back along the shoulder
const XC = 0.765;
const noseEdge = (x) => {
  if (x <= XC) return top(x, hoodFront(x) + G);
  const z = lerp(hoodFront(XC) + G, NOSE + G, (x - XC) / (0.852 - XC));
  return [shoulderX(z), belt(z) - G, z];
};
const noseUp = (x, y0, v) => {
  const a = [x, y0, nosePlan(x) + noseLean(y0) * (1 - sm(0.7, 0.852, x))], b = noseEdge(x);
  const p = a.map((c, k) => lerp(c, b[k], v));
  const bulge = 0.022 * Math.sin(Math.PI * v);
  p[1] += bulge * 0.6; p[2] += bulge * (1 - sm(0.66, 0.84, x)); p[0] += bulge * 0.6 * sm(0.6, 0.8, x);
  return p;
};
const frontBand = (name, u0, u1, y0, y1, nu, nv, mat, extra) => panel(name, grid(nu, nv, (u, v) => { const x = plan(lerp(u0, u1, u)); return nose(x, lerp(y0, typeof y1 === 'function' ? y1(x) : y1, v)); }), mat, { out: F, ...extra });
panel('Front bumper, top middle', grid(4, 4, (u, v) => { const x = plan(0.42 * u); return v < 0.3 ? nose(x, lerp(0.405, 0.49, v / 0.25)) : noseUp(x, 0.49, (v - 0.25) / 0.75); }), 'paint', { out: F });
panel('Front bumper, corner', grid(10, 3, (u, v) => noseUp(plan(lerp(0.42, 1, u)), 0.488, v)), 'paint', { out: [1, 0, 1] });
panel('Front bumper, side', grid(6, 3, (u, v) => { const x = plan(lerp(0.62, 1, u)); const y = lerp(0.2, 0.41, v); return [x, y, nosePlan(x) + noseLean(y) * (1 - sm(0.7, 0.852, x))]; }), 'paint', { out: [1, 0, 1] });
frontBand('Front bumper, lower lip', 0, 0.62, 0.165, 0.235, 6, 2, 'paint');
frontBand('Front bumper, bar between the vents', 0.4, 0.62, 0.235, 0.41, 2, 3, 'paint');
frontBand('Middle intake', 0, 0.4, 0.235, 0.405, 4, 1, 'black', { t: 0.02 });
parts.at(-1).p[2] -= 0.035;
frontBand('Middle intake, slat', 0, 0.395, 0.313, 0.327, 4, 1, 'trim', { t: 0.012 });
parts.at(-1).p[2] -= 0.018;
frontBand('Turn signal and running light', 0.42, 0.66, 0.418, 0.482, 5, 1, 'head', { t: 0.03 });
panel('Turn signal, amber end', grid(3, 1, (u, v) => { const x = plan(lerp(0.66, 0.82, u)); const y = lerp(0.418, 0.482, v); return [x, y, nosePlan(x) + noseLean(y) * (1 - sm(0.7, 0.852, x))]; }), 'color', { out: [1, 0, 1], t: 0.03, color: '#f08a1c' });
panel('Bumper, beside the signal', grid(3, 1, (u, v) => { const x = plan(lerp(0.825, 1, u)); const y = lerp(0.414, 0.486, v); return [x, y, nosePlan(x)]; }), 'paint', { out: [1, 0, 1] });
box('Fog light', 'cyl', [0.655, 0.315, 2.085], [0.1, 0.05, 0.1], [90, 32, 0], 'head');
box('Fog light, ring', 'cyl', [0.652, 0.315, 2.08], [0.125, 0.05, 0.125], [90, 32, 0], 'black');
panel('Chin spoiler', grid(8, 1, (u, v) => { const x = plan(u) * 0.985; return [x, 0.15 - 0.012 * v, nosePlan(x) - 0.07 + 0.035 * v]; }), 'black', { out: U, t: 0.014 });

// bonnet, its lids and the wing tops
const cowl = (x) => 1.055 - 0.31 * (x / 0.7) ** 2; // the back edge of the bonnet, curved like the glass
const hoodEdge = curve([[2.2, 0.56], [1.9, 0.6], [1.5, 0.635], [1.0, 0.655], [0.7, 0.66]]);
panel('Hood, front', grid(5, 5, (u, v) => { const x0 = 0.985 * u; const zf = 1.62; const z = (() => { const x = x0 * hoodEdge(1.9); return lerp(hoodFront(x), zf, v); })(); return top(x0 * hoodEdge(z), z); }), 'paint', { out: U });
panel('Hood, back', grid(5, 5, (u, v) => { const x0 = 0.985 * u; const z = lerp(1.62 - 0.0, cowl(x0 * 0.655), v); return top(x0 * hoodEdge(z), z); }), 'paint', { out: U });
panel('Fender top, front', grid(3, 5, (u, v) => { const z0 = hoodFront(lerp(hoodEdge(1.95), XC, u)); const z = lerp(z0, 1.62, v); return top(lerp(hoodEdge(z) + 0.004, shoulderX(z), u), z); }), 'paint', { out: U });
panel('Fender top, back', grid(3, 7, (u, v) => { const z = lerp(1.62, lerp(cowl(0.66), DOOR[0], sm(0, 0.6, u)) , v); return top(lerp(hoodEdge(z) + 0.004, shoulderX(z), u), z); }), 'paint', { out: U });
const lid = (x, z) => { const p = top(x, z); p[1] += 0.007; return p; };
panel('Pop-up headlight lid', grid(4, 3, (u, v) => { const z = lerp(1.985, 1.7, v); return lid(lerp(0.36, 0.585 + 0.03 * v, u), z - 0.1 * u * u * (1 - v)); }), 'paint', { out: U, t: 0.016 });
panel('Pop-up headlight, gap', grid(4, 3, (u, v) => { const z = lerp(1.993, 1.692, v); const p = top(lerp(0.352, 0.593 + 0.03 * v, u), z - 0.1 * u * u * (1 - v)); p[1] += 0.002; return p; }), 'black', { out: U, t: 0.01 });
panel('Cowl under the windshield', grid(6, 1, (u, v) => { const x = 0.7 * u; return [x, top(Math.min(x, 0.69), cowl(x))[1] - 0.006 + 0.01 * v, cowl(x) - 0.012 - 0.05 * v]; }), 'black', { out: U });

// ---------- Cabin ----------
const screen = (u, v) => { // u across, v up
  const b = [0.688 * u, 0.806 + 0.002 * u, 1.02 - 0.29 * u * u], t = [0.545 * u, 1.13 - 0.028 * u * u, 0.235 - 0.105 * u * u];
  const p = b.map((c, k) => lerp(c, t[k], v));
  p[1] += 0.022 * Math.sin(Math.PI * v); p[2] += 0.012 * Math.sin(Math.PI * v);
  return p;
};
panel('Windshield', grid(6, 5, screen), 'glass', { out: [0, 1, 1], t: 0.012 });
const strip = (name, z0, z1, n, wIn, wOut, mat, lift = 0.004) => panel(name, grid(n, 1, (u, v) => {
  const z = lerp(z0, z1, u), p = rail(z);
  return v ? [p[0] + wOut, p[1] - wOut * 1.25 + lift, z] : [p[0] - wIn, p[1] + wIn * 0.45 + lift, z];
}), mat, { out: [0.7, 0.7, 0] });
strip('A-pillar', 0.735, 0.14, 5, 0.024, 0.022, 'black');
strip('Roof rail', 0.14, -0.66, 6, 0.03, 0.024, 'black');
const roofPt = (x, z) => { const e = rail(z), u = clamp(x / e[0], 0, 1); return [x, lerp(roofY(z), e[1] + 0.012, u ** 2.2), z]; };
panel('Roof, front', grid(5, 3, (u, v) => { const z = lerp(0.232 - 0.1 * u * u, -0.13, v); return roofPt(0.965 * u * (railX(z) - 0.02), z); }), 'black', { out: U });
panel('Roof, back', grid(5, 3, (u, v) => { const z = lerp(-0.134, -0.47, v); return roofPt(0.965 * u * (railX(z) - 0.02), z); }), 'black', { out: U });
// side glass, leaning in from the shoulder to the rail
const sill = (z) => [shoulderX(z) - 0.047, belt(z) + 0.008, z];
const sideGlass = (z0, z1, h0, h1, n) => grid(n, 3, (u, v) => {
  const a = sill(lerp(z0, z1, u)), r = rail(lerp(h0, h1, u)), b = [r[0] + 0.018, r[1] - 0.022, r[2]];
  const p = a.map((c, k) => lerp(c, b[k], v)); p[0] += 0.014 * Math.sin(Math.PI * v); return p;
});
panel('Door window', sideGlass(0.665, -0.4, 0.64, -0.33, 9), 'glass', { out: L, t: 0.012 });
panel('B-pillar', sideGlass(-0.404, -0.455, -0.334, -0.385, 1), 'black', { out: L });
panel('Quarter window', sideGlass(-0.459, -0.86, -0.389, -0.62, 4), 'glass', { out: L, t: 0.012 });
panel('Window trim, bottom', grid(9, 1, (u, v) => { const z = lerp(0.665, -0.86, u), s = sill(z); return [s[0] + 0.012 - 0.01 * v, s[1] - 0.006 + 0.018 * v, z]; }), 'black', { out: L, t: 0.012 });
// the rear pillars that run down either side of the engine glass
panel('Rear pillar', grid(6, 4, (u, v) => {
  const a = sill(lerp(-0.866, -1.42, u)), r = rail(lerp(-0.625, -1.4, u));
  const p = a.map((c, k) => lerp(c, [r[0], r[1], r[2]][k], v)); p[1] += 0.012 * Math.sin(Math.PI * v) * (1 - u); return p;
}), 'paint', { out: [1, 0.6, 0] });
panel('Quarter shoulder', grid(7, 1, (u, v) => { const z = lerp(-0.66, -1.42, u); return [shoulderX(z) - 0.05 * v, belt(z) + 0.007 * v, z]; }), 'paint', { out: U });
const hatch = (u, v) => { const z = lerp(-0.485, -1.4, v), e = rail(z), x = u * (e[0] - 0.02); return [x, lerp(roofY(z), e[1] + 0.01, u ** 2.2), z]; };
panel('Rear glass over the engine', grid(5, 6, (u, v) => hatch(u * 0.93, 0.03 + 0.74 * v)), 'glass', { out: U, t: 0.012 });
panel('Rear glass, side trim', grid(1, 7, (u, v) => hatch(0.93 + 0.07 * u, v)), 'black', { out: U });
panel('Rear glass, top trim', grid(4, 1, (u, v) => hatch(u * 0.93, 0.03 * v)), 'black', { out: U });
panel('Engine cover vent', grid(5, 2, (u, v) => hatch(u * 0.93, 0.775 + 0.225 * v)), 'black', { out: U });
for (let k = 0; k < 3; k++) panel(`Engine cover, slat ${k + 1}`, grid(4, 1, (u, v) => { const p = hatch(u * 0.86, 0.81 + 0.066 * k + 0.03 * v); p[1] += 0.012 - 0.008 * v; return p; }), 'trim', { out: U, t: 0.008 });

// ---------- Rear ----------
panel('Trunk lid', grid(5, 4, (u, v) => { const z = lerp(-1.41, -2.075 + 0.06 * u * u, v); return rearTop(0.66 * u, z); }), 'paint', { out: U });
panel('Trunk side', grid(2, 4, (u, v) => { const x = lerp(0.666, 1, u); const z1 = lerp(-2.018, -1.93, u); const z = lerp(-1.424, z1, v); return rearTop(u === 1 ? shoulderX(z) : lerp(0.666, shoulderX(z), u), z); }), 'paint', { out: U });
const tplan = (u) => 0.9 * Math.sin((u * Math.PI) / 2) ** 0.95;
const tail = (x, y, k = 0) => [x - 0.03 * sm(0.62, 0.88, y) * sm(0.6, 0.85, x), y, tailPlan(x) + (tailLean(y) + k) * (1 - sm(0.8, 0.9, x) * 0.9)];
const rearBand = (name, u0, u1, y0, y1, nu, nv, mat, extra = {}, k = 0) => panel(name, grid(nu, nv, (u, v) => tail(tplan(lerp(u0, u1, u)), lerp(y0, y1, v), k)), mat, { out: [0.5, 0, -1], ...extra });
rearBand('Rear bumper, middle', 0, 0.42, 0.33, 0.45, 4, 2, 'paint');
rearBand('Rear bumper, side', 0.42, 1, 0.33, 0.6, 8, 3, 'paint');
rearBand('Rear bumper, bottom corner', 0.7, 1, 0.235, 0.326, 5, 2, 'paint');
rearBand('Rear valance', 0, 0.7, 0.2, 0.326, 6, 2, 'black');
rearBand('Bumper top strip', 0, 1, 0.604, 0.628, 10, 1, 'black', {}, 0.004);
rearBand('Rear corner, above the bumper', 0.8, 1, 0.632, 0.872, 4, 3, 'paint');
// the light bar runs the whole width of the tail
rearBand('Taillight', 0.42, 0.796, 0.665, 0.79, 6, 2, 'tail', { t: 0.035 }, -0.004);
rearBand('Taillight bar, middle', 0, 0.415, 0.665, 0.79, 4, 1, 'color', { color: '#8e1016', t: 0.03 });
rearBand('Taillight, line through it', 0, 0.796, 0.722, 0.73, 8, 1, 'black', { t: 0.01 }, -0.009);
rearBand('Taillight surround', 0, 0.8, 0.632, 0.808, 8, 1, 'black', { t: 0.012 }, 0.026);
rearBand('Reverse light', 0.44, 0.56, 0.672, 0.716, 2, 1, 'head', { t: 0.01 }, -0.01);
rearBand('Rear turn signal', 0.62, 0.79, 0.672, 0.716, 3, 1, 'color', { color: '#e8781a', t: 0.01 }, -0.01);
rearBand('Tail panel, above the lights', 0, 0.8, 0.8, 0.868, 8, 1, 'paint', {}, 0.004);
panel('Tail edge', grid(8, 1, (u, v) => { const x = tplan(0.8 * u); const a = tail(x, 0.868, 0.004), z = -2.075 + 0.06 * (Math.min(x, 0.66) / 0.66) ** 2 + 0.09 * sm(0.66, 0.82, x); return v ? [Math.min(a[0], 0.8), rearTop(x, z)[1], z] : a; }), 'paint', { out: [0, 1, -1] });
box('License plate', 'box', [0, 0.528, -2.164], [0.33, 0.135, 0.012], [-4, 0, 0], 'color', { color: '#e9e9e4', mirror: false });
rearBand('Bumper, beside the plate', 0.29, 0.42, 0.452, 0.6, 2, 2, 'paint');
rearBand('License plate recess', 0, 0.29, 0.446, 0.604, 3, 1, 'black', {}, 0.016);
box('Exhaust tip, outer', 'cyl', [0.53, 0.262, -2.12], [0.075, 0.14, 0.075], [90, 0, 0], 'chrome');
box('Exhaust tip, inner', 'cyl', [0.44, 0.262, -2.125], [0.075, 0.14, 0.075], [90, 0, 0], 'chrome');
box('Exhaust, dark inside outer', 'cyl', [0.53, 0.262, -2.189], [0.058, 0.004, 0.058], [90, 0, 0], 'black');
box('Exhaust, dark inside inner', 'cyl', [0.44, 0.262, -2.194], [0.058, 0.004, 0.058], [90, 0, 0], 'black');
box('Rear fog light', 'box', [0.66, 0.285, -2.03], [0.12, 0.04, 0.03], [0, 24, 0], 'tail');
// the wing: a low bridge across the tail, tied in at both ends
const wing = (x, w) => { const e = sm(0.62, 0.815, x); return [x, 0.99 - 0.012 * (x / 0.6) ** 2 - 0.075 * e - 0.012 * w, lerp(-1.99, -2.165, w) + 0.075 * (x / 0.8) ** 2]; };
panel('Rear wing', grid(9, 2, (u, v) => wing(0.8 * u, v)), 'paint', { out: U, t: 0.028 });
panel('Rear wing, end', grid(1, 3, (u, v) => { const p = wing(0.79, v); return u ? [0.808, 0.86, p[2]] : [0.8, p[1] + 0.004, p[2]]; }), 'paint', { out: L, t: 0.05 });
box('High brake light', 'box', [0, 0.968, -2.158], [0.36, 0.016, 0.02], [0, 0, 0], 'tail', { mirror: false });

// ---------- Fittings ----------
box('Mirror', 'taper', [0.885, 0.862, 0.475], [0.17, 0.1, 0.09], [0, -8, 0], 'paint', { t: 0.8 });
box('Mirror, glass', 'box', [0.888, 0.86, 0.427], [0.135, 0.075, 0.008], [0, -8, 0], 'glass');
box('Mirror, arm', 'box', [0.812, 0.822, 0.49], [0.085, 0.03, 0.055], [0, 0, 18], 'black');
box('Door handle', 'box', [0.846, 0.742, -0.52], [0.012, 0.024, 0.13], [0, -4, 0], 'black');
box('Front side marker', 'box', [0.862, 0.5, 1.8], [0.012, 0.03, 0.1], [0, -14, 0], 'color', { color: '#f08a1c' });
box('Rear side marker', 'box', [0.888, 0.5, -1.8], [0.012, 0.03, 0.1], [0, 8, 0], 'tail');
box('Wiper, left', 'box', [0.27, 0.834, 0.955], [0.5, 0.01, 0.014], [0, 8, 2], 'black', { mirror: false });
box('Wiper, right', 'box', [-0.29, 0.834, 0.945], [0.5, 0.01, 0.014], [0, -9, -2], 'black', { mirror: false });
box('Fuel door', 'box', [0.822, 0.852, -1.08], [0.05, 0.006, 0.13], [0, 0, -30], 'paint', { mirror: false });
box('Seat', 'box', [0.36, 0.62, -0.28], [0.42, 0.62, 0.16], [-16, 0, 0], 'black');
panel('Door card, inside', grid(4, 2, (u, v) => { const z = lerp(0.6, -0.6, u); return [side(z, 0.5)[0] - 0.05, lerp(0.24, belt(z) - 0.07, v), z]; }), 'black', { out: [-1, 0, 0], t: 0.01 });
box('Engine bulkhead', 'box', [0, 0.62, -0.5], [1.3, 0.8, 0.04], [-14, 0, 0], 'black', { mirror: false });
box('Dashboard', 'box', [0, 0.72, 0.72], [1.28, 0.14, 0.5], [0, 0, 0], 'black', { mirror: false });
box('Floor', 'box', [0, 0.2, 0.05], [1.44, 0.08, 1.66], [0, 0, 0], 'black', { mirror: false });
box('Floor, front', 'box', [0, 0.24, 1.42], [1.0, 0.14, 1.2], [0, 0, 0], 'black', { mirror: false });
box('Floor, rear', 'box', [0, 0.3, -1.42], [1.0, 0.18, 1.3], [0, 0, 0], 'black', { mirror: false });
// black linings: behind the panel gaps, and inside the wheel arches
const liner = (name, zc, r) => panel(name, grid(12, 1, (u, v) => { const a = lerp(-12, 192, u) * Math.PI / 180; return [lerp(0.52, 0.825, v), WY + Math.sin(a) * r, zc + Math.cos(a) * r]; }), 'black', { out: U, t: 0.01 });
liner('Front wheel well', FZ, 0.372);
liner('Rear wheel well', RZ, 0.382);
const seam = (name, n, fn, out) => panel(name, grid(n, 1, fn), 'black', { out, t: 0.008 });
const inside = (p, d) => [p[0] - d, p[1], p[2]];
seam('Gap, front of the door', 5, (u, v) => inside(side(DOOR[0] + lerp(-0.03, 0.03, v), lerp(0.2, belt(DOOR[0]) - 0.02, u)), 0.026), L);
seam('Gap, under the door', 6, (u, v) => { const z = lerp(DOOR[0], DOOR[1], u); return inside(side(z, lerp(0.235, 0.285, v)), 0.026); }, L);
seam('Gap, front bumper', 4, (u, v) => { const z = NOSE + lerp(-0.03, 0.03, v); return inside(side(z, lerp(0.22, belt(z) - 0.02, u)), 0.03); }, L);
seam('Gap, rear bumper', 4, (u, v) => { const z = TAIL + lerp(-0.03, 0.03, v); return inside(side(z, lerp(0.24, belt(z) - 0.02, u)), 0.03); }, L);

const design = {
  id: 'custom-nsx', name: '1991 Honda NSX', base: 'f355', paint: '#c4121a', parts: parts.map(({ mirror, ...p }) => (mirror ? { ...p, mirror } : p)), sym: true,
  wheels: { fz: FZ, rz: RZ, ft: 1.51, rt: 1.53 }, exhaust: { tips: [0.485, 0.262, -2.17] },
};
writeFileSync(new URL('../src/builder/myNSX.js', import.meta.url), `// An NA1 NSX to start from in the Car Builder (made by tools/make-nsx.mjs).\nexport const MY_NSX = ${JSON.stringify(design)};\n`);
console.log(parts.length, 'shapes,', parts.reduce((n, p) => n + (p.m ? p.m.f.length / 3 : 12), 0), 'faces');
