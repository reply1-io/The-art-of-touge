// Clipping faces against a closed solid (for REVERSE BUILD, see carve.js), with a BSP tree of the
// solid's own faces.
// A polygon: { pts: [[x, y, z], ...], tag } (tag rides along so each face keeps what it was).

const EPS = 1e-5;
const COPLANAR = 0, FRONT = 1, BACK = 2, SPANNING = 3;

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function lerp(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function planeOf(pts) {
  // Newell's method: steady even for long thin polygons.
  let n = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(...n);
  if (l < 1e-12) return null;
  n = n.map((x) => x / l);
  return { n, w: dot(n, pts[0]) };
}

function poly(pts, tag, plane) {
  const p = plane || planeOf(pts);
  return p ? { pts, tag, plane: p } : null;
}
// Split polygon p by plane into the four lists.
function split(plane, p, coFront, coBack, front, back) {
  let type = 0;
  const types = p.pts.map((v) => {
    const t = dot(plane.n, v) - plane.w;
    const k = t < -EPS ? BACK : t > EPS ? FRONT : COPLANAR;
    type |= k;
    return k;
  });
  if (type === COPLANAR) (dot(plane.n, p.plane.n) > 0 ? coFront : coBack).push(p);
  else if (type === FRONT) front.push(p);
  else if (type === BACK) back.push(p);
  else {
    const f = [], b = [];
    for (let i = 0; i < p.pts.length; i++) {
      const j = (i + 1) % p.pts.length;
      const ti = types[i], tj = types[j];
      const vi = p.pts[i], vj = p.pts[j];
      if (ti !== BACK) f.push(vi);
      if (ti !== FRONT) b.push(vi);
      if ((ti | tj) === SPANNING) {
        const t = (plane.w - dot(plane.n, vi)) / dot(plane.n, sub(vj, vi));
        const v = lerp(vi, vj, t);
        f.push(v);
        b.push(v);
      }
    }
    if (f.length >= 3) front.push({ pts: f, tag: p.tag, plane: p.plane });
    if (b.length >= 3) back.push({ pts: b, tag: p.tag, plane: p.plane });
  }
}

class Node {
  constructor(polys) {
    this.plane = null;
    this.front = null;
    this.back = null;
    this.polys = [];
    if (polys) this.build(polys);
  }
  clipPolygons(polys) {
    if (!this.plane) return [...polys];
    let front = [], back = [];
    for (const p of polys) split(this.plane, p, front, back, front, back);
    if (this.front) front = this.front.clipPolygons(front);
    back = this.back ? this.back.clipPolygons(back) : [];
    return front.concat(back);
  }
  build(polys) {
    const work = [[this, polys]];
    while (work.length) {
      const [n, ps] = work.pop();
      if (!ps.length) continue;
      if (!n.plane) n.plane = ps[0].plane;
      const front = [], back = [];
      for (const p of ps) split(n.plane, p, n.polys, n.polys, front, back);
      if (front.length) work.push([(n.front ??= new Node()), front]);
      if (back.length) work.push([(n.back ??= new Node()), back]);
    }
  }
}

// Triangles ([[a, b, c], ...] of points, each with a tag) to polygons.
export function solid(tris, tags) {
  const out = [];
  tris.forEach((t, i) => {
    const p = poly(t, tags ? tags[i] : 0);
    if (p) out.push(p);
  });
  return out;
}

// What's left of a triangle outside a closed solid (its polygons, from solid()): a list of flat
// convex polygons.
export function clipOutside(hole) {
  const bsp = new Node(hole);
  return (tri) => {
    const p = poly(tri, 0);
    return p ? bsp.clipPolygons([p]).map((q) => q.pts) : [];
  };
}

export const _test = { planeOf, cross };
