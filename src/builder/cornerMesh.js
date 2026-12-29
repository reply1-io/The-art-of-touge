// BLUEPRINT's corner work, kept apart so it can be tested: adding a corner to a shape's edge and
// taking one away. A mesh here is { verts: [[x, y, z]], faces: [[a, b, c]], meta: [] } and flat(v)
// says where a corner is on the straight-on view, as [across, up].

const keyOf = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);

// The edges you can see as lines: where two faces meet at an angle, or a face just ends. (Not the
// lines across a flat side that only exist because it is made of triangles.)
export function lines({ verts, faces }) {
  const by = new Map();
  for (const f of faces) {
    const [a, b, c] = f.map((i) => verts[i]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n);
    if (l < 1e-10) continue;
    for (let k = 0; k < 3; k++) {
      const key = keyOf(f[k], f[(k + 1) % 3]);
      if (!by.has(key)) by.set(key, { a: f[k], b: f[(k + 1) % 3], n: [] });
      by.get(key).n.push(n.map((x) => x / l));
    }
  }
  const out = [];
  for (const e of by.values()) {
    const [p, q] = e.n;
    if (e.n.length !== 2 || p[0] * q[0] + p[1] * q[1] + p[2] * q[2] < 0.9995) out.push([e.a, e.b]);
  }
  return out;
}

// A new corner where the edge a-b is tapped (u: how far along it). Every edge lying along the same
// line on the view gets one at the same spot, so the near and far side of the shape stay alike;
// through = false does just that one edge. Returns the new corners' numbers.
export function addCorner(mesh, flat, [a, b], u, through = true) {
  const { verts, faces, meta } = mesh;
  const A = flat(verts[a]);
  const B = flat(verts[b]);
  const at = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u];
  const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (len < 1e-4) return [];
  const edges = new Map();
  if (through) for (const f of faces) for (let k = 0; k < 3; k++) edges.set(keyOf(f[k], f[(k + 1) % 3]), [f[k], f[(k + 1) % 3]]);
  else edges.set(keyOf(a, b), [a, b]);
  const made = [];
  for (const [i, j] of edges.values()) {
    const P = flat(verts[i]);
    const Q = flat(verts[j]);
    const d = [Q[0] - P[0], Q[1] - P[1]];
    const l = Math.hypot(...d);
    if (l < 1e-4) continue;
    if (Math.abs(d[0] * (B[1] - A[1]) - d[1] * (B[0] - A[0])) / (l * len) > 0.01) continue; // another direction
    if (Math.abs((at[0] - P[0]) * d[1] - (at[1] - P[1]) * d[0]) / l > 0.0015) continue; // beside it
    const t = ((at[0] - P[0]) * d[0] + (at[1] - P[1]) * d[1]) / (l * l);
    if (t * l < 0.002 || (1 - t) * l < 0.002) continue; // past its end
    const n = verts.length;
    verts.push(verts[i].map((v, k) => v + (verts[j][k] - v) * t));
    made.push(n);
    for (let k = faces.length - 1; k >= 0; k--) {
      const f = faces[k];
      const e = [0, 1, 2].find((s) => keyOf(f[s], f[(s + 1) % 3]) === keyOf(i, j));
      if (e == null) continue;
      const [p, q, r] = [f[e], f[(e + 1) % 3], f[(e + 2) % 3]];
      faces[k] = [p, n, r];
      faces.push([n, q, r]);
      if (meta.length) meta.push(meta[k]);
    }
  }
  return made;
}

// Take corners away (all at one spot on the view): each slides on to its neighbour along the shape's
// lines, and the faces that leaves flat go. False if the shape would be left with nothing to it.
export function removeCorner(mesh, flat, ids) {
  const { verts, faces } = mesh;
  const gone = new Set(ids);
  const here = flat(verts[ids[0]]);
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const joined = (list) => {
    const m = new Map(ids.map((i) => [i, new Set()]));
    for (const [a, b] of list) {
      if (gone.has(a) && !gone.has(b)) m.get(a).add(b);
      if (gone.has(b) && !gone.has(a)) m.get(b).add(a);
    }
    return m;
  };
  const strong = joined(lines(mesh));
  const all = joined(faces.flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]]));
  // The spot they all go to: the nearest one along a line.
  let spot = null;
  for (const m of [strong, all]) {
    for (const set of m.values())
      for (const j of set) {
        const q = flat(verts[j]);
        const d = near(q, here);
        if (d > 0.001 && (!spot || d < spot.d)) spot = { d, q };
      }
    if (spot) break;
  }
  if (!spot) return false;
  const to = new Map();
  for (const i of ids) {
    const depth = (j) => Math.hypot(...verts[i].map((v, k) => v - verts[j][k]));
    const pick = [...all.get(i)].filter((j) => near(flat(verts[j]), spot.q) < 0.002).sort((a, b) => depth(a) - depth(b))[0];
    if (pick != null) to.set(i, pick);
  }
  if (!to.size) return false;
  // One that only touches others at this spot goes along with them.
  const beside = new Map(ids.map((i) => [i, new Set()]));
  for (const f of faces) for (const i of f) if (gone.has(i)) for (const j of f) if (j !== i && gone.has(j)) beside.get(i).add(j);
  for (let more = true; more; ) {
    more = false;
    for (const i of ids) {
      if (to.has(i)) continue;
      const j = [...beside.get(i)].find((n) => to.has(n));
      if (j == null) continue;
      to.set(i, to.get(j));
      more = true;
    }
  }
  const kept = [];
  const meta = [];
  faces.forEach((f, k) => {
    const g = f.map((i) => to.get(i) ?? i);
    if (g[0] === g[1] || g[1] === g[2] || g[0] === g[2]) return;
    kept.push(g);
    if (mesh.meta.length) meta.push(mesh.meta[k]);
  });
  if (kept.length < 4 && kept.length < faces.length / 2) return false;
  mesh.faces = kept;
  mesh.meta = meta;
  return true;
}

// Does this outline cross over itself?
export function crosses(pts) {
  const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const n = pts.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const [a, b, c, d] = [pts[i], pts[i + 1], pts[j], pts[(j + 1) % n]];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
    }
  return false;
}
