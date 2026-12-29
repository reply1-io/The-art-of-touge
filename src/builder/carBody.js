// MAKE CAR: one solid body out of a side outline and a front outline. The body is everywhere that is
// inside both: as long and tall as the side drawing says, and at each height as wide as the front one
// says (so the cabin comes out narrower than the doors). No three.js here, so it can be tested.
//   side: [[z, y], ...]   front: [[x, y], ...] (whole or just one half)   in metres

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

// Half the car's width at a height, just above (up = 1) or below it.
function widthAt(front, y, up) {
  let w = 0;
  const t = y + up * 1e-5;
  front.forEach((a, i) => {
    const b = front[(i + 1) % front.length];
    if (a[1] > t !== b[1] > t) w = Math.max(w, Math.abs(lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1]))));
  });
  return w;
}

export function makeBody({ side, front, wheels = [] }) {
  const ys = side.map((p) => p[1]);
  const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
  const fy = front.map((p) => p[1]);
  const [flo, fhi] = [Math.min(...fy), Math.max(...fy)];
  if (hi - lo < 0.05 || fhi - flo < 0.05) return null;
  // The two drawings rarely agree on the height to the centimetre: the front one is stretched so its
  // roof meets the side one's, and heights that nearly match are made the same.
  const levels = [...new Set(ys)].sort((a, b) => a - b);
  const settled = [];
  for (const y of levels) if (!settled.length || y - settled.at(-1) > 0.012) settled.push(y);
  const settle = (y, list) => list.reduce((b, l) => (Math.abs(l - y) < Math.abs(b - y) ? l : b), list[0]);
  const S = side.map(([z, y]) => [z, settle(y, settled)]);
  const top = Math.max(...S.map((p) => p[1]));
  const bottom = Math.min(...S.map((p) => p[1]));
  const f = Math.abs(flo) < fhi ? (top - Math.min(flo, bottom)) / (fhi - Math.min(flo, bottom)) : 1;
  let F = front.map(([x, y]) => {
    const v = Math.min(flo, bottom) + (y - Math.min(flo, bottom)) * f;
    const n = settle(v, settled);
    return [x, Math.abs(n - v) < 0.03 ? n : v];
  });
  // Door mirrors in the front drawing would run the length of the car: nothing up there is wider
  // than the doors.
  const doors = Math.max(...F.filter((p) => p[1] <= bottom + (top - bottom) * 0.55).map((p) => Math.abs(p[0])), 0.3);
  F = F.map(([x, y]) => [Math.max(-doors, Math.min(doors, x)), y]);
  const fb = Math.min(...F.map((p) => p[1]));
  const ft = Math.max(...F.map((p) => p[1]));
  const wide = (y, up) => widthAt(F, Math.max(fb, Math.min(ft, y)), y <= fb + 1e-6 ? 1 : y >= ft - 1e-6 ? -1 : up);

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
  // Slice it at every height where something changes: between two slices all the edges are straight.
  const edges = [S, ...arches].flatMap((p, shape) => p.map((a, i) => ({ shape, a, b: p[(i + 1) % p.length] })));
  const cut = [...S, ...F, ...arches.flat()].map((p) => p[1]);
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
    const w = [wide(y0, 1), wide(y1, -1)];
    const list = [];
    let from = null;
    for (const e of on) {
      const was = is[0] && !is.slice(1).some(Boolean);
      is[e.shape] = !is[e.shape];
      const now = is[0] && !is.slice(1).some(Boolean);
      if (!was && now) from = e;
      if (was && !now) list.push({ a: [zOf(from, y0), zOf(from, y1)], b: [zOf(e, y0), zOf(e, y1)] });
    }
    bands.push({ y0, y1, w, list: list.filter((c) => c.b[0] - c.a[0] > 1e-5 || c.b[1] - c.a[1] > 1e-5) });
  }
  const polys = [];
  for (const { y0, y1, w, list } of bands)
    for (const { a, b } of list) {
      if (Math.max(...w) < 1e-4) continue;
      polys.push([[w[0], y0, b[0]], [w[0], y0, a[0]], [w[1], y1, a[1]], [w[1], y1, b[1]]]); // +x side
      polys.push([[-w[0], y0, a[0]], [-w[0], y0, b[0]], [-w[1], y1, b[1]], [-w[1], y1, a[1]]]);
      polys.push([[-w[0], y0, b[0]], [w[0], y0, b[0]], [w[1], y1, b[1]], [-w[1], y1, b[1]]]); // front
      polys.push([[w[0], y0, a[0]], [-w[0], y0, a[0]], [-w[1], y1, a[1]], [w[1], y1, a[1]]]); // back
    }
  // The level tops and undersides: where there is car on one side of a slice and not on the other.
  Y.forEach((y, i) => {
    const under = bands[i - 1] ? bands[i - 1].list.map((c) => ({ a: c.a[1], b: c.b[1], w: bands[i - 1].w[1] })) : [];
    const above = bands[i] ? bands[i].list.map((c) => ({ a: c.a[0], b: c.b[0], w: bands[i].w[0] })) : [];
    const all = [...under, ...above];
    const zs = [...new Set(all.flatMap((c) => [c.a, c.b]))].sort((a, b) => a - b);
    const xs = [...new Set(all.flatMap((c) => [c.w, -c.w]))].sort((a, b) => a - b);
    const has = (list, x, z) => list.some((c) => z > c.a && z < c.b && Math.abs(x) < c.w);
    for (let j = 0; j + 1 < zs.length; j++)
      for (let k = 0; k + 1 < xs.length; k++) {
        const [z0, z1, x0, x1] = [zs[j], zs[j + 1], xs[k], xs[k + 1]];
        if (z1 - z0 < 1e-5 || x1 - x0 < 1e-5) continue;
        const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
        const [u, o] = [has(under, x, z), has(above, x, z)];
        if (u && !o) polys.push([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]);
        if (o && !u) polys.push([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]);
      }
  });
  const mesh = tidyMesh(polys);
  const span = (y) => {
    const b = bands.find((q) => y >= q.y0 - EPS && y <= q.y1 + EPS);
    if (!b?.list.length) return null;
    const t = (y - b.y0) / (b.y1 - b.y0);
    return { back: Math.min(...b.list.map((c) => lerp(c.a[0], c.a[1], t))), front: Math.max(...b.list.map((c) => lerp(c.b[0], c.b[1], t))), w: lerp(b.w[0], b.w[1], t) };
  };
  return { ...mesh, span, Y, top, bottom, doors, arches: arches.length };
}

// Flat pieces that lie in one plane become one panel, and corners that aren't corners any more go, so
// what is left to drag is the real shape.
function tidyMesh(polys) {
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
  let list = polys.map((p) => p.map(id)).map((p) => p.filter((v, i) => v !== p[(i + 1) % p.length])).filter((p) => p.length > 2);
  const sub = (a, b) => a.map((v, k) => v - b[k]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const onLine = (p, a, b) => {
    const d = sub(b, a);
    const l = Math.hypot(...d);
    const t = dot(sub(p, a), d) / (l * l);
    return t > 1e-5 && t < 1 - 1e-5 && Math.hypot(...cross(sub(p, a), d)) / l < 0.0011 ? t : null;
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
        if (j == null || group[j] >= 0) return;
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
    const lift = 0.008;
    const pane = (from, to) => ({ name: 'Side window', mat: 'glass', mirror: true, quads: strips((r) => [[r.w + lift, r.y, lerp(r.front - 0.1, r.back + 0.1, from)], [r.w + lift, r.y, lerp(r.front - 0.1, r.back + 0.1, to)]]) });
    const strips = (fn) => rows.slice(1).map((r, i) => {
      const [a, b] = [fn(rows[i]), fn(r)];
      return [a[0], a[1], b[1], b[0]];
    });
    if (rows.every((r) => r.front - r.back > 0.5)) out.sheets.push(pane(0, 0.49), pane(0.53, 1));
    if (rows.every((r) => r.w > 0.25)) {
      out.sheets.push({ name: 'Windscreen', mat: 'glass', quads: strips((r) => [[-r.w + 0.08, r.y + 0.006, r.front + lift], [r.w - 0.08, r.y + 0.006, r.front + lift]]) });
      out.sheets.push({ name: 'Rear window', mat: 'glass', quads: strips((r) => [[r.w - 0.08, r.y + 0.006, r.back - lift], [-r.w + 0.08, r.y + 0.006, r.back - lift]]) });
    }
  }
  // Lamps: just under the top of the nose and the tail.
  for (const [name, mat, end] of [['Headlight', 'head', 1], ['Taillight', 'tail', -1]]) {
    const all = span((top + bottom) / 2) || span(bottom + 0.1);
    if (!all) continue;
    const tip = end > 0 ? Math.max(...body.verts.map((v) => v[2])) : Math.min(...body.verts.map((v) => v[2]));
    let y = null;
    for (let t = bottom + 0.1; t < bottom + (top - bottom) * 0.62; t += 0.01) {
      const s = span(t);
      if (s && Math.abs((end > 0 ? s.front : s.back) - tip) < 0.16) y = t;
    }
    if (y == null) continue;
    y -= 0.09;
    const s = span(y);
    if (!s || s.w < 0.4) continue;
    out.boxes.push({ name, mat, mirror: true, p: [s.w - 0.2, y, (end > 0 ? s.front : s.back)], s: [0.28, 0.11, 0.05] });
  }
  return out;
}
