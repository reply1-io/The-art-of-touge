// REVERSE BUILD: taking a hole shape out of a part, face by face.
//
// Car parts are rarely perfect solids: a stock body is a set of open shells, and a sculpted one has
// hairline gaps. So nothing here relies on the part being closed, and faces the hole doesn't touch
// come through exactly as they were (no slivers, however many times a part is cut):
//   1. every face that crosses the hole is trimmed to what's outside it;
//   2. the hole's own faces are cut along the part's surface, and the bits inside the part become
//      the walls. Inside is judged by winding number (how much of the view the part wraps round a
//      point), which small gaps don't upset. An open shell has no inside, so it gets a clean hole.
// Triangles in and out: [[a, b, c], ...] of [x, y, z], each with a tag; walls are tagged 'cut'.
import { solid, clipOutside } from './csg.js';

const EPS = 1e-6;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function areaVec(pts) {
  const s = [0, 0, 0];
  for (let i = 1; i + 1 < pts.length; i++) {
    const c = cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0]));
    for (let k = 0; k < 3; k++) s[k] += c[k] / 2;
  }
  return s;
}
const areaOf = (pts) => Math.hypot(...areaVec(pts));
function boxOf(pts) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const p of pts)
    for (let k = 0; k < 3; k++) {
      if (p[k] < lo[k]) lo[k] = p[k];
      if (p[k] > hi[k]) hi[k] = p[k];
    }
  return { lo, hi };
}
const meet = (a, b, g = 0) => [0, 1, 2].every((k) => a.lo[k] <= b.hi[k] + g && b.lo[k] <= a.hi[k] + g);

// The hole shape, wound to face out and a hair bigger (grow, metres): a block set flush with a
// surface then goes right through it, rather than leaving a paper-thin skin.
export function cutterTris(tris, grow) {
  const { lo, hi } = boxOf(tris.flat());
  const c = mix(lo, hi, 0.5);
  const k = [0, 1, 2].map((i) => 1 + (2 * grow) / Math.max(1e-3, hi[i] - lo[i]));
  const big = tris.map((t) => t.map((p) => p.map((x, i) => c[i] + (x - c[i]) * k[i])));
  let vol = 0;
  for (const [a, b, d] of big) vol += dot(sub(a, c), cross(sub(b, c), sub(d, c)));
  return vol < 0 ? big.map(([a, b, d]) => [a, d, b]) : big;
}

// Winding number of a set of triangles round points: 1 inside a solid, 0 outside. The triangles
// sit in a tree of groups; a group far off counts as one flat patch, so a whole car body is quick.
class Winding {
  constructor(tris) {
    const list = [];
    for (const t of tris) {
      const n = areaVec(t);
      const w = Math.hypot(...n);
      if (w > 0) list.push({ t, n, w, m: [0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3) });
    }
    this.root = this.#group(list);
  }
  #group(list) {
    const g = { n: [0, 0, 0], c: [0, 0, 0], r: 0, tris: null, a: null, b: null };
    let w = 0;
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const x of list) {
      w += x.w;
      for (let k = 0; k < 3; k++) {
        g.n[k] += x.n[k];
        g.c[k] += x.m[k] * x.w;
        if (x.m[k] < lo[k]) lo[k] = x.m[k];
        if (x.m[k] > hi[k]) hi[k] = x.m[k];
      }
    }
    if (w > 0) for (let k = 0; k < 3; k++) g.c[k] /= w;
    for (const { t } of list) for (const p of t) g.r = Math.max(g.r, Math.hypot(p[0] - g.c[0], p[1] - g.c[1], p[2] - g.c[2]));
    if (list.length <= 8) g.tris = list.map((x) => x.t);
    else {
      const size = [0, 1, 2].map((k) => hi[k] - lo[k]);
      const k = size.indexOf(Math.max(...size));
      list.sort((x, y) => x.m[k] - y.m[k]);
      g.a = this.#group(list.slice(0, list.length >> 1));
      g.b = this.#group(list.slice(list.length >> 1));
    }
    return g;
  }
  at(p) {
    const [px, py, pz] = p;
    let sum = 0;
    const stack = [this.root];
    while (stack.length) {
      const c = stack.pop();
      const dx = c.c[0] - px, dy = c.c[1] - py, dz = c.c[2] - pz;
      const L2 = dx * dx + dy * dy + dz * dz;
      if (L2 > c.r * c.r * 6) {
        sum += (c.n[0] * dx + c.n[1] * dy + c.n[2] * dz) / (L2 * Math.sqrt(L2));
        continue;
      }
      if (!c.tris) {
        stack.push(c.a, c.b);
        continue;
      }
      for (const [t0, t1, t2] of c.tris) {
        const ax = t0[0] - px, ay = t0[1] - py, az = t0[2] - pz;
        const bx = t1[0] - px, by = t1[1] - py, bz = t1[2] - pz;
        const ex = t2[0] - px, ey = t2[1] - py, ez = t2[2] - pz;
        const la = Math.sqrt(ax * ax + ay * ay + az * az);
        const lb = Math.sqrt(bx * bx + by * by + bz * bz);
        const le = Math.sqrt(ex * ex + ey * ey + ez * ez);
        const det = ax * (by * ez - bz * ey) + ay * (bz * ex - bx * ez) + az * (bx * ey - by * ex);
        sum += 2 * Math.atan2(det, la * lb * le + (ax * bx + ay * by + az * bz) * le + (bx * ex + by * ey + bz * ez) * la + (ex * ax + ey * ay + ez * az) * lb);
      }
    }
    return sum / (4 * Math.PI);
  }
}
// (dragging a hole about asks for the same part over and over)
const windings = new WeakMap();
function windingOf(tris) {
  let w = windings.get(tris);
  if (!w) windings.set(tris, (w = new Winding(tris)));
  return w;
}

// Where triangle t crosses the plane (n, w): the two ends of the crossing, or null.
function crossing(t, n, w) {
  const d = t.map((p) => dot(n, p) - w);
  if ((d[0] > EPS && d[1] > EPS && d[2] > EPS) || (d[0] < -EPS && d[1] < -EPS && d[2] < -EPS)) return null;
  const out = [];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    if (Math.abs(d[i]) <= EPS) out.push(t[i]);
    else if (Math.abs(d[j]) > EPS && d[i] * d[j] < 0) out.push(mix(t[i], t[j], d[i] / (d[i] - d[j])));
  }
  return out.length === 2 ? out : null;
}

// Split a flat convex polygon along the line through a and b (both on its plane), if the stretch
// from a to b really passes through it.
function splitAlong(pts, n, a, b) {
  const dir = sub(b, a);
  const len = Math.hypot(...dir);
  if (len < 1e-6) return null;
  const side = cross(n, dir).map((x) => x / len);
  const w = dot(side, a);
  const d = pts.map((p) => dot(side, p) - w);
  const T = 2e-5;
  if (!d.some((x) => x > T) || !d.some((x) => x < -T)) return null;
  // Does a-b overlap the polygon?
  let t0 = 0, t1 = 1;
  for (let i = 0; i < pts.length; i++) {
    const e = sub(pts[(i + 1) % pts.length], pts[i]);
    const inn = cross(n, e);
    const da = dot(inn, sub(a, pts[i])), db = dot(inn, sub(b, pts[i]));
    if (da < 0 && db < 0) return null;
    if (da < 0) t0 = Math.max(t0, da / (da - db));
    else if (db < 0) t1 = Math.min(t1, da / (da - db));
  }
  if ((t1 - t0) * len < 2e-5) return null;
  const f = [], k = [];
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    if (d[i] >= -EPS) f.push(pts[i]);
    if (d[i] <= EPS) k.push(pts[i]);
    if ((d[i] > EPS && d[j] < -EPS) || (d[i] < -EPS && d[j] > EPS)) {
      const v = mix(pts[i], pts[j], d[i] / (d[i] - d[j]));
      f.push(v);
      k.push(v);
    }
  }
  return f.length >= 3 && k.length >= 3 ? [f, k] : null;
}

// Drop corners that sit on top of each other.
function tidy(pts) {
  return pts.filter((p, i) => Math.hypot(...sub(p, pts[(i + 1) % pts.length])) > 1e-6);
}
// A convex polygon as triangles, fanned from the corner that avoids the thinnest ones.
function fan(pts) {
  const n = pts.length;
  if (n === 3) return [pts];
  let best = null;
  let bestMin = -1;
  for (let s = 0; s < n; s++) {
    let min = Infinity;
    for (let i = 1; i + 1 < n; i++) min = Math.min(min, areaOf([pts[s], pts[(s + i) % n], pts[(s + i + 1) % n]]));
    if (min > bestMin) {
      bestMin = min;
      best = s;
    }
  }
  const out = [];
  for (let i = 1; i + 1 < n; i++) out.push([pts[best], pts[(best + i) % n], pts[(best + i + 1) % n]]);
  return out;
}

// Where a trimmed face got a new corner on an edge, the face next door gets the same corner: with
// it missing, single pixels of background can show through along the edge.
function seal(keep) {
  const pts = new Map();
  for (const k of keep) if (k.fresh) for (const p of k.pts) pts.set(p.map((x) => x.toFixed(6)).join(), p);
  const all = [...pts.values()];
  if (!all.length) return;
  const reach = boxOf(all);
  // Sorted along the car, so each edge only looks at the corners beside it.
  all.sort((a, b) => a[2] - b[2]);
  const zs = Float64Array.from(all, (p) => p[2]);
  const from = (z) => {
    let lo = 0, hi = zs.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (zs[m] < z) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  const T = 2e-6;
  for (const k of keep) {
    if (!meet(boxOf(k.pts), reach, T)) continue;
    const out = [];
    let added = false;
    k.pts.forEach((a, i) => {
      out.push(a);
      const b = k.pts[(i + 1) % k.pts.length];
      const d = sub(b, a);
      const L2 = dot(d, d);
      if (L2 < 1e-10) return;
      const z1 = Math.max(a[2], b[2]) + T;
      const on = [];
      for (let q = from(Math.min(a[2], b[2]) - T); q < all.length && zs[q] <= z1; q++) {
        const e = sub(all[q], a);
        const t = dot(e, d) / L2;
        if (t * t * L2 < 1e-10 || (1 - t) * (1 - t) * L2 < 1e-10 || t < 0 || t > 1) continue;
        if (Math.hypot(e[0] - d[0] * t, e[1] - d[1] * t, e[2] - d[2] * t) < T) on.push([t, all[q]]);
      }
      if (!on.length) return;
      added = true;
      on.sort((x, y) => x[0] - y[0]);
      for (const [, p] of on) out.push(p);
    });
    if (added) {
      k.pts = out;
      k.fresh = true;
    }
  }
}

// Take the hole (closed, from cutterTris) out of the part. null if it doesn't touch it.
// invert: the other way round, everything outside the shape goes and what is inside it stays. null
// if the part is all inside it (nothing to cut), 'miss' if none of it is.
export function carve(tris, tags, hole, invert = false) {
  // (inside out, the shape is a solid that fills everything round it)
  if (invert) hole = hole.map(([a, b, c]) => [a, c, b]);
  const holeBox = boxOf(hole.flat());
  const outside = clipOutside(solid(hole));
  const keep = []; // { pts, tag }
  const near = []; // the part's faces round the hole, as they were
  let touched = false;
  tris.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const a = t[0][k], b = t[1][k], c = t[2][k];
      if ((a > holeBox.hi[k] && b > holeBox.hi[k] && c > holeBox.hi[k]) || (a < holeBox.lo[k] && b < holeBox.lo[k] && c < holeBox.lo[k])) {
        if (invert) touched = true;
        else keep.push({ pts: t, tag: tags[i] });
        return;
      }
    }
    near.push(t);
    const whole = areaOf(t);
    if (whole < 1e-12) return;
    const bits = outside(t);
    const left = bits.reduce((a, b) => a + areaOf(b), 0);
    // Hardly nicked: leave the face alone.
    if (left > whole * (1 - 1e-6) - 1e-10) return void keep.push({ pts: t, tag: tags[i] });
    touched = true;
    for (const b of bits) {
      const p = tidy(b);
      if (p.length >= 3 && areaOf(p) > 1e-9) keep.push({ pts: p, tag: tags[i], fresh: true });
    }
  });
  let wind = null;
  const nearBox = near.map(boxOf);
  // The walls: each face of the hole, cut along the part's surface.
  const bits = [];
  for (const h of hole) {
    const n0 = areaVec(h);
    const L = Math.hypot(...n0);
    if (L < 1e-10) continue;
    const n = n0.map((x) => x / L);
    const w = dot(n, h[0]);
    const hb = boxOf(h);
    let polys = [h];
    near.forEach((t, i) => {
      if (!meet(nearBox[i], hb, EPS)) return;
      const x = crossing(t, n, w);
      if (!x) return;
      const next = [];
      for (const p of polys) {
        const s = splitAlong(p, n, x[0], x[1]);
        if (s) next.push(...s);
        else next.push(p);
      }
      polys = next;
    });
    for (const p of polys) {
      const a = areaOf(p);
      if (a < 1e-9) continue;
      // A wall goes where there is part just beyond the hole's face. (Asked a hair outside the
      // face, so it also holds where this hole lies flush against the wall of another one.)
      const c = [0, 1, 2].map((k) => p.reduce((s, q) => s + q[k], 0) / p.length + n[k] * 1e-4);
      bits.push({ pts: p, a, w: (wind ??= windingOf(tris)).at(c) });
    }
  }
  // A solid says 1 or 0; an open shell says something in between, and has no walls to show.
  const total = bits.reduce((s, b) => s + b.a, 0);
  const unsure = bits.reduce((s, b) => s + (Math.abs(b.w) > 0.2 && Math.abs(b.w) < 0.8 ? b.a : 0), 0);
  const walls = unsure > total * 0.3 ? [] : bits.filter((b) => Math.abs(b.w) > 0.5);
  if (!touched && !walls.length) return null;
  if (invert && !keep.length && !walls.length) return 'miss';
  const outTris = [];
  const outTags = [];
  const emit = (pts, tag) => {
    for (const t of fan(pts)) {
      if (areaOf(t) < 1e-10) continue;
      outTris.push(t);
      outTags.push(tag);
    }
  };
  seal(keep);
  for (const k of keep) k.fresh ? emit(k.pts, k.tag) : (outTris.push(k.pts), outTags.push(k.tag));
  for (const b of walls) {
    const p = tidy(b.pts);
    if (p.length >= 3) emit([...p].reverse(), 'cut');
  }
  return { tris: outTris, tags: outTags };
}
