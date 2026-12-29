// MAKE CAR: one solid body out of the outlines drawn from the side, front, back and top.
//   side   how long and tall it is, and its shape along the middle
//   front, back   how wide it is at each height, at the nose and at the tail (blended in between)
//   top    how it narrows along its length, toward the nose and tail
// The body is the side outline, pushed out each way as far as the others say. No three.js here, so it
// can be tested. side: [[z, y], ...]  front, back: [[x, y], ...]  top: [[z, x], ...]  in metres; the
// last three can be whole or just one half, and any but the side (and one of front/back) can be left out.

const EPS = 1e-6;
const lerp = (a, b, t) => a + (b - a) * t;
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
export const inside = (pts, x, y) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [a, b] = pts[i];
    const [d, e] = pts[j];
    if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) c = !c;
  }
  return c;
};

// The outline of a shape seen along one axis (flat says where a corner is on that view): the edge of
// all its faces that look this way.
export function outlineOf({ verts, faces }, flat) {
  const P = verts.map(flat);
  const next = new Map();
  const seen = new Set();
  const front = faces.filter((f) => area(f.map((i) => P[i])) > 1e-7);
  for (const f of front) for (let k = 0; k < 3; k++) seen.add(`${f[k]},${f[(k + 1) % 3]}`);
  for (const s of seen) {
    const [a, b] = s.split(',').map(Number);
    if (!seen.has(`${b},${a}`)) next.set(a, [...(next.get(a) || []), b]);
  }
  let best = [];
  while (next.size) {
    const start = next.keys().next().value;
    const loop = [];
    let at = start;
    do {
      loop.push(P[at]);
      const to = next.get(at);
      if (!to) break;
      const n = to.pop();
      if (!to.length) next.delete(at);
      at = n;
    } while (at !== start);
    if (Math.abs(area(loop)) > Math.abs(area(best))) best = loop;
  }
  return best;
}

// How far out an outline reaches at each place along it, as points to run straight lines between:
// [[along, out], ...]. pts: [[out, along], ...]. A step in it becomes a very steep slope.
function profile(pts) {
  const at = (t) => {
    let w = 0;
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      if (a[1] > t !== b[1] > t) w = Math.max(w, Math.abs(lerp(a[0], b[0], (t - a[1]) / (b[1] - a[1]))));
    });
    return w;
  };
  const all = [];
  for (const y of pts.map((p) => p[1]).sort((a, b) => a - b)) if (!all.length || y - all.at(-1) > 0.012) all.push(y);
  if (all.length < 2) return null;
  const out = [];
  all.forEach((y, i) => {
    const under = i ? at(lerp(all[i - 1], y, 0.999)) : null;
    const over = i + 1 < all.length ? at(lerp(y, all[i + 1], 0.001)) : null;
    if (under != null) out.push([y, under]);
    if (over != null && (under == null || Math.abs(over - under) > 0.01)) out.push([under == null ? y : y + 0.01, over]);
  });
  // Corners that make no real difference are left out.
  const thin = (l) => {
    let [worst, k] = [0.006, 0];
    for (let i = 1; i + 1 < l.length; i++) {
      const d = Math.abs(l[i][1] - read([l[0], l.at(-1)], l[i][0]));
      if (d > worst) [worst, k] = [d, i];
    }
    return k ? [...thin(l.slice(0, k + 1)).slice(0, -1), ...thin(l.slice(k))] : [l[0], l.at(-1)];
  };
  // An end that closes in to the middle all at once (a bumper, a roof) is a blunt end, not a point.
  const blunt = (l) => {
    const [from, reach] = [l[0][0], Math.abs(l.at(-1)[0] - l[0][0]) * 0.12];
    let k = 0;
    while (k + 2 < l.length && Math.abs(l[k + 1][0] - from) < reach && (l[k + 1][1] - l[k][1]) / (Math.abs(l[k + 1][0] - l[k][0]) || 1e-9) > 2) k++;
    return k ? [[from, l[k][1]], ...l.slice(k + (Math.abs(l[k][0] - from) < 0.02 ? 1 : 0))] : l;
  };
  return blunt(blunt(thin(out)).reverse()).reverse();
}
function read(list, t) {
  if (t <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) if (t <= list[i][0]) return lerp(list[i - 1][1], list[i][1], (t - list[i - 1][0]) / (list[i][0] - list[i - 1][0] || 1));
  return list.at(-1)[1];
}
// A flat piece that bulges out everywhere, cut along c on one axis: [the low side, the high side].
function slice(p, axis, c) {
  const part = (s) =>
    p.flatMap((a, i) => {
      const b = p[(i + 1) % p.length];
      const [da, db] = [(a[axis] - c) * s, (b[axis] - c) * s];
      const keep = da >= -EPS ? [a] : [];
      return (da > EPS && db < -EPS) || (da < -EPS && db > EPS) ? [...keep, a.map((v, k) => lerp(v, b[k], da / (da - db)))] : keep;
    });
  return [part(-1), part(1)].map((q) => (q.length > 2 && Math.abs(area(q.map((v) => [v[2], v[1]]))) > 1e-7 ? q : null));
}

export function makeBody({ side, front, back, top: plan, wheels = [] }) {
  const ys = side.map((p) => p[1]);
  const settled = [];
  for (const y of [...ys].sort((a, b) => a - b)) if (!settled.length || y - settled.at(-1) > 0.012) settled.push(y);
  const settle = (y, list) => list.reduce((b, l) => (Math.abs(l - y) < Math.abs(b - y) ? l : b), list[0]);
  const S = side.map(([z, y]) => [z, settle(y, settled)]);
  const top = Math.max(...S.map((p) => p[1]));
  const bottom = Math.min(...S.map((p) => p[1]));
  const [tail, nose] = [Math.min(...S.map((p) => p[0])), Math.max(...S.map((p) => p[0]))];
  if (top - bottom < 0.05 || nose - tail < 0.05) return null;

  // Drawings from different views never agree to the centimetre: each is stretched to meet the side
  // one, and corners at nearly the same place are put at the same place.
  const snap = (v, list, r) => {
    const n = settle(v, list);
    return Math.abs(n - v) < r ? n : v;
  };
  const upright = (pts) => {
    const list = pts && profile(pts);
    if (!list) return null;
    const [lo, hi] = [list[0][0], list.at(-1)[0]];
    const base = Math.min(lo, bottom);
    // Door mirrors would run the length of the car: nothing up there is wider than the doors.
    const doors = Math.max(...list.filter((p) => p[0] <= lo + (hi - lo) * 0.55).map((p) => p[1]), 0.3);
    return { doors, list: list.map(([y, w]) => [snap(base + ((y - base) * (top - base)) / (hi - base), settled, 0.025), Math.min(doors, w)]) };
  };
  let F = upright(front);
  let R = upright(back);
  if (!F && !R) return null;
  const doors = (F || R).doors;
  // (the car is one width: the back drawing is brought to the front one's)
  if (F && R) R.list = R.list.map(([y, w]) => [y, (w * F.doors) / R.doors]);
  F ||= R;
  R ||= F;
  const zs = S.map((p) => p[0]);
  let T = plan && profile(plan.map(([z, x]) => [x, z]));
  if (T) {
    const [lo, hi] = [T[0][0], T.at(-1)[0]];
    const most = Math.min(doors + 0.03, Math.max(...T.map((p) => p[1])));
    T = T.map(([z, w]) => [snap(tail + ((z - lo) * (nose - tail)) / (hi - lo), zs, 0.04), Math.min(1, w / most)]);
  }
  const half = (y, z) => Math.max(0.02, lerp(read(R.list, y), read(F.list, y), Math.max(0, Math.min(1, (z - tail) / (nose - tail)))) * (T ? read(T, z) : 1));

  // Wheel arches, unless the side drawing already has them.
  const arches = [];
  for (const { z, r } of wheels) {
    if (!inside(S, z, r * 1.7)) continue;
    const R = r + 0.055;
    const n = 6;
    const arch = [[z + R, -1]];
    for (let k = 0; k <= n; k++) arch.push([z + Math.cos((Math.PI * k) / n) * R, r + Math.sin((Math.PI * k) / n) * R]);
    arch.push([z - R, -1]);
    arches.push(arch);
  }
  // Something dark goes behind each wheel, filling the arch (yours or the made one).
  const solid = (z, y) => inside(S, z, y) && !arches.some((a) => inside(a, z, y));
  const wells = wheels.flatMap(({ z, r }) => {
    const reach = (dz, dy) => {
      let d = 0;
      while (d < r * 2 && !solid(z + dz * d, r + dy * d)) d += 0.01;
      return d < r * 2 ? d : null;
    };
    const [up, a, b] = [reach(0, 1), reach(-1, 0), reach(1, 0)];
    if (!up) return [];
    return [{ z0: z - (a ?? r) - 0.02, z1: z + (b ?? r) + 0.02, y0: Math.max(bottom + 0.01, 0.12), y1: r + up + 0.01 }];
  });
  // Slice it at every height where something changes: between two slices all the edges are straight.
  const edges = [S, ...arches].flatMap((p, shape) => p.map((a, i) => ({ shape, a, b: p[(i + 1) % p.length] })));
  const cut = [...S, ...arches.flat()].map((p) => p[1]);
  for (const e of edges)
    for (const g of edges) {
      if (e.shape >= g.shape) continue;
      const [d, h] = [[e.b[0] - e.a[0], e.b[1] - e.a[1]], [g.b[0] - g.a[0], g.b[1] - g.a[1]]];
      const den = d[0] * h[1] - d[1] * h[0];
      if (Math.abs(den) < 1e-9) continue;
      const t = ((g.a[0] - e.a[0]) * h[1] - (g.a[1] - e.a[1]) * h[0]) / den;
      const u = ((g.a[0] - e.a[0]) * d[1] - (g.a[1] - e.a[1]) * d[0]) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) cut.push(e.a[1] + d[1] * t);
    }
  const Y = [];
  for (const y of cut.filter((v) => v >= bottom - EPS && v <= top + EPS).sort((a, b) => a - b)) if (!Y.length || y - Y.at(-1) > 1e-4) Y.push(y);
  const bands = [];
  for (let i = 0; i + 1 < Y.length; i++) {
    const [y0, y1] = [Y[i], Y[i + 1]];
    const m = (y0 + y1) / 2;
    const zOf = (e, y) => lerp(e.a[0], e.b[0], Math.max(0, Math.min(1, (y - e.a[1]) / (e.b[1] - e.a[1]))));
    const on = edges.filter((e) => e.a[1] > m !== e.b[1] > m).sort((e, g) => zOf(e, m) - zOf(g, m));
    const is = [S, ...arches].map(() => false);
    const list = [];
    let from = null;
    for (const e of on) {
      const was = is[0] && !is.slice(1).some(Boolean);
      is[e.shape] = !is[e.shape];
      const now = is[0] && !is.slice(1).some(Boolean);
      if (!was && now) from = e;
      if (was && !now) list.push({ a: [zOf(from, y0), zOf(from, y1)], b: [zOf(e, y0), zOf(e, y1)] });
    }
    bands.push({ y0, y1, list: list.filter((c) => c.b[0] - c.a[0] > 1e-5 || c.b[1] - c.a[1] > 1e-5) });
  }
  // One flat side of the car, cut wherever its width starts changing differently.
  const spread = (list, r) => list.sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1] > r);
  const inner = (list, lo, hi) => list.slice(1, -1).map((p) => p[0]).filter((v) => v > lo + 0.004 && v < hi - 0.004);
  const levels = spread([...inner(F.list, bottom, top), ...inner(R.list, bottom, top)], 0.008);
  const stations = T ? spread(inner(T, tail, nose), 0.008) : [];
  let pieces = bands.flatMap(({ y0, y1, list }) => list.map(({ a, b }) => ({ p: [[1, y0, b[0]], [1, y0, a[0]], [1, y1, a[1]], [1, y1, b[1]]], tag: '' })));
  for (const [axis, list] of [[1, levels], [2, stations]])
    for (const c of list)
      pieces = pieces.flatMap(({ p, tag }) => {
        const [lo, hi] = slice(p, axis, c);
        return [...(lo ? [{ p: lo, tag: `${tag}0` }] : []), ...(hi ? [{ p: hi, tag: `${tag}1` }] : [])];
      });
  const flat = tidyMesh(pieces.map((q) => q.p), pieces.map((q) => q.tag));
  // Out to its width on both sides, and closed all the way round the rim.
  const n = flat.verts.length;
  const verts = [...flat.verts.map(([, y, z]) => [half(y, z), y, z]), ...flat.verts.map(([, y, z]) => [-half(y, z), y, z])];
  const faces = flat.faces.flatMap(([a, b, c]) => [[a, b, c], [a + n, c + n, b + n]]);
  const has = new Set(flat.faces.flatMap(([a, b, c]) => [`${a},${b}`, `${b},${c}`, `${c},${a}`]));
  for (const e of has) {
    const [a, b] = e.split(',').map(Number);
    if (!has.has(`${b},${a}`)) faces.push([b, a, a + n], [b, a + n, b + n]);
  }
  const span = (y) => {
    const b = bands.find((q) => y >= q.y0 - EPS && y <= q.y1 + EPS);
    if (!b?.list.length) return null;
    const t = (y - b.y0) / (b.y1 - b.y0);
    return { back: Math.min(...b.list.map((c) => lerp(c.a[0], c.a[1], t))), front: Math.max(...b.list.map((c) => lerp(c.b[0], c.b[1], t))) };
  };
  return { verts, faces, span, half, Y: spread([...Y, ...levels], 0.004), top, bottom, nose, tail, doors, arches: arches.length, wells };
}

// Flat pieces that lie in one plane become one panel, and corners that aren't corners any more go, so
// what is left to drag is the real shape.
// (tags: only pieces with the same tag are joined)
function tidyMesh(polys, tags) {
  const verts = [];
  const index = new Map();
  const id = (p) => {
    // (within 1 mm is the same corner)
    const c = p.map((v) => Math.round(v * 1000));
    for (const dx of [0, -1, 1]) for (const dy of [0, -1, 1]) for (const dz of [0, -1, 1]) {
      const n = index.get(`${c[0] + dx},${c[1] + dy},${c[2] + dz}`);
      if (n != null && Math.hypot(...verts[n].map((v, k) => v - p[k])) < 0.001) return n;
    }
    index.set(c.join(), verts.length);
    verts.push(p);
    return verts.length - 1;
  };
  const tag = [];
  let list = [];
  polys.forEach((q, i) => {
    const p = q.map(id).filter((v, k, l) => v !== l[(k + 1) % l.length]);
    if (p.length < 3) return;
    list.push(p);
    tag.push(tags[i]);
  });
  const sub = (a, b) => a.map((v, k) => v - b[k]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const onLine = (p, a, b) => {
    const d = sub(b, a);
    const l = Math.hypot(...d);
    const t = dot(sub(p, a), d) / (l * l);
    return t > 1e-5 && t < 1 - 1e-5 && Math.hypot(...cross(sub(p, a), d)) / l < 0.0005 ? t : null;
  };
  // Every corner that lies on a piece's edge becomes one of its corners, so neighbours match up.
  list = list.map((p) =>
    p.flatMap((a, i) => {
      const b = p[(i + 1) % p.length];
      const mid = verts.map((v, n) => [n === a || n === b ? null : onLine(v, verts[a], verts[b]), n]).filter((q) => q[0] != null).sort((q, r) => q[0] - r[0]);
      return [a, ...mid.map((q) => q[1])];
    }),
  );
  const normalOf = (p) => {
    const n = [0, 0, 0];
    p.forEach((a, i) => cross(verts[a], verts[p[(i + 1) % p.length]]).forEach((v, k) => (n[k] += v)));
    const l = Math.hypot(...n);
    return l > 1e-8 ? n.map((v) => v / l) : null;
  };
  const N = list.map(normalOf);
  const owner = new Map();
  list.forEach((p, i) => p.forEach((a, k) => owner.set(`${a},${p[(k + 1) % p.length]}`, i)));
  const group = list.map(() => -1);
  const groups = [];
  list.forEach((_, i) => {
    if (group[i] >= 0) return;
    const g = [i];
    group[i] = groups.length;
    for (let q = 0; q < g.length; q++)
      list[g[q]].forEach((a, k, p) => {
        const j = owner.get(`${p[(k + 1) % p.length]},${a}`);
        if (j == null || group[j] >= 0 || tag[i] !== tag[j]) return;
        if (N[i] && N[j] && dot(N[i], N[j]) < 0.99995) return;
        if (!N[i] !== !N[j]) return;
        group[j] = groups.length;
        g.push(j);
      });
    groups.push(g);
  });
  const loops = [];
  for (const g of groups) {
    const has = new Set();
    for (const i of g) list[i].forEach((a, k, p) => has.add(`${a},${p[(k + 1) % p.length]}`));
    const next = new Map();
    let plain = true;
    for (const e of has) {
      const [a, b] = e.split(',').map(Number);
      if (has.has(`${b},${a}`)) continue;
      if (next.has(a)) plain = false;
      next.set(a, b);
    }
    const loop = [];
    if (plain && next.size) for (let at = next.keys().next().value; next.has(at) && loop.length < 9999; ) {
      loop.push(at);
      const n = next.get(at);
      next.delete(at);
      at = n;
    }
    // (a panel with a hole in it, or that touches itself, stays in pieces)
    if (plain && !next.size && loop.length > 2) loops.push({ p: loop, n: N[g[0]] });
    else for (const i of g) loops.push({ p: list[i], n: N[i] });
  }
  const keep = new Set();
  for (const { p } of loops) p.forEach((v, i) => onLine(verts[v], verts[p[(i + p.length - 1) % p.length]], verts[p[(i + 1) % p.length]]) == null && keep.add(v));
  const faces = [];
  for (const { p, n } of loops) {
    const q = p.filter((v) => keep.has(v));
    if (q.length > 2) faces.push(...ears(q, n || normalOf(p) || [0, 1, 0]));
  }
  return { verts, faces };

  // A flat outline cut into triangles, the best shaped ones first.
  function ears(p, n) {
    const out = [];
    const P = p.slice();
    const turn = (a, b, c) => dot(cross(sub(verts[b], verts[a]), sub(verts[c], verts[a])), n);
    while (P.length > 3) {
      let best = null;
      for (let i = 0; i < P.length; i++) {
        const [a, b, c] = [P[(i + P.length - 1) % P.length], P[i], P[(i + 1) % P.length]];
        const t = turn(a, b, c);
        if (t < 1e-7) continue;
        if (P.some((v) => v !== a && v !== b && v !== c && turn(a, b, v) > -1e-8 && turn(b, c, v) > -1e-8 && turn(c, a, v) > -1e-8)) continue;
        const long = Math.max(...[[a, b], [b, c], [c, a]].map(([u, v]) => Math.hypot(...sub(verts[u], verts[v]))));
        const good = t / (long * long);
        if (!best || good > best.good) best = { i, good, f: [a, b, c] };
      }
      if (!best) break;
      out.push(best.f);
      P.splice(best.i, 1);
    }
    for (let i = 1; i + 1 < P.length; i++) out.push([P[0], P[i], P[i + 1]]);
    return out;
  }
}

// Windows and lamps for it, as shapes of their own (so they can be moved, reshaped or deleted).
// Sheets: { name, mat, mirror, quads: [[4 corners]] }; boxes: { name, mat, mirror, p, s }.
export function dressBody(body) {
  const { span, top, bottom } = body;
  const out = { sheets: [], boxes: [] };
  // Up from the bottom of the windows: the screens lean, the bonnet and boot lie nearly flat.
  const step = 0.01;
  let belt = null;
  for (let y = top - 0.09; y > bottom + (top - bottom) * 0.4; y -= step) {
    const [a, b] = [span(y), span(y - step)];
    if (!a || !b || (b.front - a.front) / step > 3 || (a.back - b.back) / step > 3.6) break;
    belt = y - step;
  }
  const y0 = belt == null ? 0 : belt + 0.04;
  const y1 = top - 0.075;
  if (belt != null && y1 - y0 > 0.12) {
    const rows = [y0, ...body.Y.filter((y) => y > y0 + 0.02 && y < y1 - 0.02), y1].map((y) => ({ y, ...span(y) }));
    const lift = 0.012;
    const pane = (from, to) => ({ name: 'Side window', mat: 'glass', mirror: true, quads: [0, 1, 2, 3].flatMap((k) => strips((r) => [k, k + 1].map((n) => {
      const z = lerp(r.front - 0.1, r.back + 0.1, lerp(from, to, n / 4));
      return [body.half(r.y, z) + lift, r.y, z];
    }))) });
    const strips = (fn) => rows.slice(1).map((r, i) => {
      const [a, b] = [fn(rows[i]), fn(r)];
      return [a[0], a[1], b[1], b[0]];
    });
    if (rows.every((r) => r.front - r.back > 0.5)) out.sheets.push(pane(0, 0.49), pane(0.53, 1));
    const wide = (r, z) => body.half(r.y, z) - 0.08;
    if (rows.every((r) => wide(r, r.front) > 0.17 && wide(r, r.back) > 0.17)) {
      out.sheets.push({ name: 'Windscreen', mat: 'glass', quads: strips((r) => [[-wide(r, r.front), r.y + 0.006, r.front + lift], [wide(r, r.front), r.y + 0.006, r.front + lift]]) });
      out.sheets.push({ name: 'Rear window', mat: 'glass', quads: strips((r) => [[wide(r, r.back), r.y + 0.006, r.back - lift], [-wide(r, r.back), r.y + 0.006, r.back - lift]]) });
    }
  }
  // Lamps: just under the top of the nose and the tail.
  for (const [name, mat, end] of [['Headlight', 'head', 1], ['Taillight', 'tail', -1]]) {
    const tip = end > 0 ? body.nose : body.tail;
    let y = null;
    for (let t = bottom + 0.1; t < bottom + (top - bottom) * 0.62; t += 0.01) {
      const s = span(t);
      if (s && Math.abs((end > 0 ? s.front : s.back) - tip) < 0.16) y = t;
    }
    if (y == null) continue;
    y -= 0.09;
    const s = span(y);
    if (!s) continue;
    const z = end > 0 ? s.front : s.back;
    const w = body.half(y, z);
    if (w < 0.34) continue;
    out.boxes.push({ name, mat, mirror: true, p: [w - 0.2, y, z], s: [0.28, 0.11, 0.05] });
  }
  return out;
}
