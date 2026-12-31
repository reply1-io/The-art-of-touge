// SMOOTH: a brush that rounds off edges and corners. No three.js here, so it can be tested.
//
// It works on "shapes": { verts: [[x, y, z]] in the car's space, faces: [[a, b, c]], meta: [],
// refine: may it get more corners?, twin: it has a mirror copy across the middle of the car }.
// Each spot under the brush goes to the average of the surface round it, straight in or out only: a
// flat panel averages out to itself, so it stays flat, and an edge comes out as an even curve. That
// depends only on where the spot is, not on how the shape is cut into triangles, so the curve has no
// lumps and shapes that meet stay joined. Triangles near an edge are split first, so they can bend.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const areaVec = (a, b, c) => cross(sub(b, a), sub(c, a));

export const MOST = 14000; // triangles in one shape: past this it is smoothed but not split any finer
const SHARP = Math.cos((4 * Math.PI) / 180); // flatter than this is not an edge

// How far a point is from the line between a and b.
function toSegment(p, a, b) {
  const d = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), d) / (dot(d, d) || 1)));
  return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t);
}
// How far apart two lines are (near enough: from points along the first).
function segmentGap(a, b, c, d) {
  let best = Math.min(toSegment(c, a, b), toSegment(d, a, b));
  for (let k = 0; k <= 4; k++) best = Math.min(best, toSegment([0, 1, 2].map((i) => a[i] + ((b[i] - a[i]) * k) / 4), c, d));
  return best;
}

// ---------- Which faces are hidden, pressed against (or inside) another shape ----------
// Where two blocks touch, the edge between them is a join, not a corner to round off.
export function solidOf(verts, faces) {
  const n = new Map();
  for (const f of faces) for (let k = 0; k < 3; k++) {
    const [a, b] = [f[k], f[(k + 1) % 3]];
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    n.set(key, (n.get(key) || 0) + 1);
  }
  for (const c of n.values()) if (c % 2) return null; // (open: it has no inside)
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const v of verts) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k], v[k]);
    hi[k] = Math.max(hi[k], v[k]);
  }
  return { tris: faces.map((f) => f.map((i) => verts[i])), lo, hi };
}
const RAY = [0.5377, 0.7213, 0.4367];
function within(p, s) {
  for (let k = 0; k < 3; k++) if (p[k] < s.lo[k] || p[k] > s.hi[k]) return false;
  let odd = false;
  for (const [a, b, c] of s.tris) {
    const e1 = sub(b, a);
    const e2 = sub(c, a);
    const h = cross(RAY, e2);
    const det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const q = sub(p, a);
    const u = dot(q, h) / det;
    if (u < 0 || u > 1) continue;
    const g = cross(q, e1);
    const v = dot(RAY, g) / det;
    if (v < 0 || u + v > 1) continue;
    if (dot(e2, g) / det > 0) odd = !odd;
  }
  return odd;
}
function hidden(shape, k, solids) {
  shape.hid ??= [];
  if (shape.hid[k] !== undefined) return shape.hid[k];
  const p = shape.faces[k].map((i) => shape.verts[i]);
  const n = areaVec(...p);
  const l = len(n) || 1;
  const mid = [0, 1, 2].map((i) => (p[0][i] + p[1][i] + p[2][i]) / 3);
  // (just off the face, a little in from each corner)
  const spots = [mid, ...p.map((q) => q.map((v, i) => v + (mid[i] - v) * 0.06))].map((q) => q.map((v, i) => v + (n[i] / l) * 0.003));
  return (shape.hid[k] = solids.some((s) => s.of !== shape && spots.every((q) => within(q, s))));
}

// ---------- The part of the shapes near the brush, joined up ----------
// Corners at the same spot count as one, in whichever shapes they are, so panels that meet stay
// joined. spots: [{ at }], tris: [{ s, k, g: [spot, spot, spot], hid }]
// edges: [{ a, b, on: the triangles you can see that meet there, all: those and the hidden ones }]
function near(shapes, solids, c, r) {
  const spots = [];
  const tris = [];
  const cells = new Map();
  const CELL = 0.002;
  // (two corners of one shape are never the same spot, however close)
  const spotAt = (p, s) => {
    const q = p.map((v) => Math.round(v / CELL));
    for (const x of [0, -1, 1]) for (const y of [0, -1, 1]) for (const z of [0, -1, 1])
      for (const i of cells.get(`${q[0] + x},${q[1] + y},${q[2] + z}`) || []) {
        if (spots[i].of.has(s) || dist(spots[i].at, p) > 0.001) continue;
        spots[i].of.add(s);
        return i;
      }
    const key = q.join();
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(spots.length);
    spots.push({ at: [...p], of: new Set([s]) });
    return spots.length - 1;
  };
  for (const s of shapes) {
    const seen = new Map();
    for (let k = 0; k < s.faces.length; k++) {
      const f = s.faces[k];
      const [a, b, d] = [s.verts[f[0]], s.verts[f[1]], s.verts[f[2]]];
      let out = false;
      for (let i = 0; i < 3 && !out; i++) out = Math.min(a[i], b[i], d[i]) > c[i] + r || Math.max(a[i], b[i], d[i]) < c[i] - r;
      if (out) continue;
      const g = f.map((v) => {
        if (!seen.has(v)) {
          seen.set(v, spotAt(s.verts[v], s));
        }
        return seen.get(v);
      });
      if (g[0] === g[1] || g[1] === g[2] || g[0] === g[2]) continue;
      tris.push({ s, k, g, hid: hidden(s, k, solids) });
    }
  }
  const edges = new Map();
  tris.forEach((t) => {
    for (let i = 0; i < 3; i++) {
      const [a, b] = [t.g[i], t.g[(i + 1) % 3]];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!edges.has(key)) edges.set(key, { a: Math.min(a, b), b: Math.max(a, b), on: [], all: [] });
      const e = edges.get(key);
      e.all.push({ t, i });
      if (!t.hid) e.on.push({ t, i });
    }
  });
  return { spots, tris, edges: [...edges.values()] };
}

// Split the triangles beside the edges until they are fine enough to make a round shape.
// wants(A, B): is this side one that needs it?
function refine(shapes, solids, c, r, fine, wants) {
  for (let pass = 0; pass < 40; pass++) {
    const area = near(shapes, solids, c, r);
    const size = (e) => (e.l ??= dist(area.spots[e.a].at, area.spots[e.b].at));
    for (const e of area.edges) for (const { t } of e.all) (t.e ??= []).push(e);
    const todo = new Set();
    for (let e of area.edges) {
      const [A, B] = [area.spots[e.a].at, area.spots[e.b].at];
      if (!e.on.length || size(e) <= fine * 1.4 || toSegment(c, A, B) > r) continue;
      if (!wants(A, B)) continue;
      // Splitting a triangle anywhere but its longest side makes slivers: do the longest one first
      // (which may be the longest of the triangle beyond it, and so on).
      for (let k = 0; k < 40; k++) {
        const longer = e.all.flatMap(({ t }) => t.e).reduce((x, y) => (size(y) > size(x) + 1e-6 ? y : x), e);
        if (longer === e) break;
        // (it reaches out past what was looked at: stop here)
        if (longer.all.length < 2 && toSegment(c, area.spots[longer.a].at, area.spots[longer.b].at) > r) break;
        e = longer;
      }
      todo.add(e);
    }
    const used = new Set();
    let did = false;
    for (const e of todo) {
      if (e.all.some(({ t }) => used.has(t) || !t.s.refine || t.s.faces.length >= MOST)) continue;
      // (a long side reaching out past the brush: every triangle on it has to be known)
      if (e.all.length < 2 && toSegment(c, area.spots[e.a].at, area.spots[e.b].at) > r) continue;
      did = true;
      const mid = area.spots[e.a].at.map((v, k) => (v + area.spots[e.b].at[k]) / 2);
      const made = new Map();
      for (const { t, i } of e.all) {
        used.add(t);
        const { s, k } = t;
        if (!made.has(s)) made.set(s, s.verts.push([...mid]) - 1);
        const m = made.get(s);
        const f = s.faces[k];
        const [p, q, o] = [f[i], f[(i + 1) % 3], f[(i + 2) % 3]];
        s.faces[k] = [p, m, o];
        s.faces.push([m, q, o]);
        if (!s.hid[k]) s.hid[k] = undefined;
        else s.hid[s.faces.length - 1] = true;
        s.dirty = true;
        if (s.meta.length) s.meta.push(s.meta[k]);
      }
    }
    if (!did) return;
  }
}


// How far a point is from a triangle.
function toTriangle(p, a, b, c) {
  const n = areaVec(a, b, c);
  const l = len(n);
  if (l > 1e-12) {
    const h = dot(sub(p, a), n) / l;
    const q = p.map((v, k) => v - (n[k] / l) * h);
    if ([[a, b], [b, c], [c, a]].every(([u, v]) => dot(cross(sub(v, u), sub(q, u)), n) >= 0)) return Math.abs(h);
  }
  return Math.min(toSegment(p, a, b), toSegment(p, b, c), toSegment(p, c, a));
}

// One stroke of the brush. r: how far it reaches, power: 0 to 1. add() the shapes it touches, then
// dab() along the way; each shape's 'now' is where its corners have got to. How round it gets does not
// depend on how fast you rub or how often it is touched on the way: that takes another stroke.
export class Stroke {
  constructor(r, power, solids = []) {
    Object.assign(this, { r, solids, shapes: [], skin: [] });
    this.round = r * (0.25 + 0.95 * power); // how far round each spot is averaged
    this.strong = Math.min(1, 0.25 + power * 1.5);
    this.fine = Math.max(0.028, this.round * 0.45);
  }
  add(s) {
    if (this.shapes.includes(s)) return;
    s.hid ??= [];
    s.w = [];
    s.d = [];
    s.now = s.verts.map((v) => [...v]);
    this.shapes.push(s);
    // The surface as it is before the stroke. (A mirrored shape's other half counts as well.)
    s.faces.forEach((f, k) => {
      if (hidden(s, k, this.solids)) return;
      const p = f.map((i) => s.verts[i]);
      const put = (q) => {
        const n = areaVec(...q);
        const l = len(n);
        if (l > 1e-10) this.skin.push({ p: q, n: n.map((v) => v / l), lo: [0, 1, 2].map((i) => Math.min(q[0][i], q[1][i], q[2][i])), hi: [0, 1, 2].map((i) => Math.max(q[0][i], q[1][i], q[2][i])) });
      };
      put(p);
      if (s.twin) put([p[0], p[2], p[1]].map(([x, y, z]) => [-x, y, z]));
    });
    for (const o of this.shapes) o.d = [];
  }
  around(c, r) {
    return this.skin.filter(({ lo, hi }) => lo[0] < c[0] + r && hi[0] > c[0] - r && lo[1] < c[1] + r && hi[1] > c[1] - r && lo[2] < c[2] + r && hi[2] > c[2] - r);
  }
  // Where the spot p should go, as a move.
  aim(p, skin) {
    const R = this.round;
    const list = skin.filter(({ lo, hi }) => lo[0] < p[0] + R && hi[0] > p[0] - R && lo[1] < p[1] + R && hi[1] > p[1] - R && lo[2] < p[2] + R && hi[2] > p[2] - R);
    // Which way it faces here: every flat side that touches it, counted once.
    const sides = [];
    for (const t of list) if (!sides.some((n) => dot(n, t.n) > 0.999) && toTriangle(p, ...t.p) < 0.0015) sides.push(t.n);
    const out = [0, 1, 2].map((k) => sides.reduce((a, n) => a + n[k], 0));
    const l = len(out);
    if (l < 1e-6 || list.every((t) => dot(t.n, list[0].n) > 0.99999)) return [0, 0, 0];
    const sum = [0, 0, 0];
    const face = [0, 0, 0];
    let all = 0;
    const small = R * 0.3;
    const walk = (a, b, c, n, w) => {
      for (let k = 0; k < 3; k++) if (Math.min(a[k], b[k], c[k]) > p[k] + R || Math.max(a[k], b[k], c[k]) < p[k] - R) return;
      const half = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2];
      const [x, y, z] = [dist(a, b), dist(b, c), dist(c, a)];
      const most = Math.max(x, y, z);
      if (most > small) {
        // (across its longest side)
        const [u, v, o] = most === x ? [a, b, c] : most === y ? [b, c, a] : [c, a, b];
        const m = half(u, v);
        walk(u, m, o, n, w);
        walk(m, v, o, n, w);
        return;
      }
      const area = (len(areaVec(a, b, c)) * w) / 6;
      for (const q of [half(a, b), half(b, c), half(c, a)]) {
        const d = 1 - (dist(q, p) / R) ** 2;
        if (d <= 0) continue;
        const g = area * d * d;
        all += g;
        for (let k = 0; k < 3; k++) {
          sum[k] += g * (q[k] - p[k]);
          face[k] += g * n[k];
        }
      }
    };
    for (const t of list) {
      // The far side of something thin is not part of the surface here.
      const w = Math.min(1, (dot(t.n, out) / l + 0.6) / 0.35);
      if (w > 0) walk(...t.p, t.n, w);
    }
    const f = len(face);
    if (!all || f < 1e-12) return [0, 0, 0];
    const far = dot(sum, face) / f / all;
    return face.map((v) => (v / f) * far);
  }
  // The brush passes from a to b.
  dab(a, b = a) {
    const { r, round, fine } = this;
    const c = a.map((v, k) => (v + b[k]) / 2);
    const reach = r + dist(a, b) / 2;
    const skin = this.around(c, reach + round);
    // The edges here: where the surface turns.
    const lines = [];
    {
      const ends = new Map();
      const at = (q) => q.map((v) => Math.round(v * 500)).join();
      for (const t of skin) for (let i = 0; i < 3; i++) {
        const [p, q] = [t.p[i], t.p[(i + 1) % 3]];
        const [x, y] = [at(p), at(q)];
        const key = x < y ? `${x}|${y}` : `${y}|${x}`;
        const was = ends.get(key);
        if (!was) ends.set(key, { p, q, n: [t.n] });
        else {
          if (!was.used && was.n.some((n) => dot(n, t.n) < SHARP)) {
            was.used = true;
            lines.push([p, q]);
          }
          was.n.push(t.n);
        }
      }
    }
    if (!lines.length) return false;
    refine(this.shapes, this.solids, c, reach, fine, (A, B) => lines.some(([p, q]) => segmentGap(A, B, p, q) < round * 0.8));
    let did = false;
    for (const s of this.shapes) {
      s.verts.forEach((p, i) => {
        s.now[i] ??= [...p];
        const d = toSegment(p, a, b) / r;
        if (d >= 1) return;
        // Full strength in the middle, fading out to nothing at the rim.
        const t = Math.min(1, (1 - d) / 0.45);
        const w = t * t * (3 - 2 * t) * this.strong;
        if (w <= (s.w[i] || 0)) return;
        s.w[i] = w;
        s.d[i] ??= this.aim(p, skin);
        const to = p.map((v, k) => v + s.d[i][k] * w);
        if (s.twin && Math.abs(p[0]) < 0.002) to[0] = p[0];
        if (dist(to, s.now[i]) < 1e-6) return;
        s.now[i] = to;
        s.dirty = true;
        did = true;
      });
    }
    return did;
  }
  // Something resting on the surface (a window) goes along with it. A sheet also gets corners where
  // the surface under it now bends. Changes o.now.
  carry(o, a, b = a) {
    const c = a.map((v, k) => (v + b[k]) / 2);
    const r = this.r + dist(a, b) / 2 + 0.05;
    const from = [];
    for (const s of this.shapes) s.verts.forEach((p, i) => dist(p, c) < r && from.push({ from: p, to: s.now[i] }));
    if (!from.some((q) => dist(q.from, q.to) > 0.001)) return false;
    const near = new Set();
    const mid = (A, B) => A.map((v, k) => (v + B[k]) / 2);
    if (o.refine) refine([o], [], c, r, Math.max(0.045, this.fine), (A, B) => [A, B, mid(A, B)].some((q) => len(follow(from, q) || [0, 0, 0]) > 0.002));
    o.verts.forEach((p, i) => {
      o.now[i] ??= [...p];
      if (dist(p, c) > r - 0.04) return;
      const d = follow(from, p);
      if (!d) return;
      o.now[i] = p.map((v, k) => v + d[k]);
      near.add(i);
    });
    return near.size > 0;
  }
}

// How far something resting on the surface at p should go along with it (null: not near it).
export function follow(moved, p, reach = 0.05) {
  let sum = 0;
  const d = [0, 0, 0];
  let close = Infinity;
  for (const { from, to } of moved) {
    const l = dist(from, p);
    if (l > reach * 2) continue;
    close = Math.min(close, l);
    const w = (1 - l / (reach * 2)) ** 2 / (l * l + 1e-4);
    sum += w;
    for (let k = 0; k < 3; k++) d[k] += (to[k] - from[k]) * w;
  }
  return close < reach && sum ? d.map((v) => v / sum) : null;
}
