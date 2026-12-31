// A car body made in the Car Builder: simple shapes (boxes, wedges, tapered boxes, cylinders,
// balls), each painted, trimmed, glazed or lit, turned into the same polygon lists the E30 and
// RX-7 bodies use, so the game drives it exactly like them.
import { GTR_PANELS } from '../kitE36Gtr.js';
import * as THREE from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import { softNormals } from './soft.js';
import { carve, cutterTris } from './carve.js';
import { GLASS, BLACK, TRIM, CHROME } from './poly.js';

// The game's own car bodies (the E30 and the RX-7), so a build can start from one: a 'stock'
// part is the whole body, which you can move, size and turn, and add your own shapes onto.
// CarModel hands them over (it defines them), which keeps the two files from importing each other.
const STOCK = {};
export function registerStockShapes(shapes) {
  Object.assign(STOCK, shapes);
}
export const STOCK_NAMES = { e30: 'E30 BODY', rx7: 'RX-7 BODY', s13: 'S13 BODY', civic: 'CIVIC BODY' };

// A stock body's polygons, sorted like a design's, before it is moved: paint, trim, glass, lamps.
const stockCache = new Map();
function stockPolys(model) {
  if (stockCache.has(model)) return stockCache.get(model);
  const shape = STOCK[model];
  if (!shape) return null;
  const { shell, cabin, detail } = shape.build();
  const center = [0, 0.1, 0];
  // Give every polygon its outward direction now, so it still faces out once it is moved.
  const fix = (polys, color) =>
    (polys || []).map((p) => {
      let out = p.out;
      if (!out) {
        const m = p.pts.reduce((s, q) => [s[0] + q[0] / p.pts.length, s[1] + q[1] / p.pts.length, s[2] + q[2] / p.pts.length], [0, 0, 0]);
        out = [m[0] - center[0], m[1] - center[1], m[2] - center[2]];
      }
      return { pts: p.pts, color: color || p.color || [1, 1, 1], out, tex: p.tex || (p.molding ? 'molding' : undefined) };
    });
  // Which photo texture each textured polygon carries on the real car.
  const tag = (polys, tex) => (polys || []).map((p) => ({ ...p, tex }));
  const disc = (x, y, z, r, color) => ({ pts: Array.from({ length: 14 }, (_, k) => [x + Math.cos((k / 14) * Math.PI * 2) * r, y + Math.sin((k / 14) * Math.PI * 2) * r, z]), color, out: [0, 0, 1] });
  const res = {
    paint: fix([...shell.paint, ...(shell.cabinTop || []), ...(cabin.paint || []), ...(detail.paint || [])], [1, 1, 1]),
    trim: [
      ...fix([...shell.trim, ...(cabin.trim || []), ...(detail.trim || []), ...(detail.chrome || []), ...tag(detail.grille, 'grille'), ...tag(detail.kidney, 'kidney')]),
      // Picture panels (lamps, vents, the tail band): grey in the builder, their own picture in
      // the game (with its corners' place in the picture, uv).
      ...fix(detail.decals || [], [0.72, 0.74, 0.77]).map((p, i) => {
        const d = detail.decals[i];
        return { ...p, tex: 'decal', decal: { tex: d.tex, glow: d.glow, lamp: d.lamp }, uv: d.uv };
      }),
    ],
    glass: fix(cabin.glass),
    tail: fix([...(detail.tail || []), ...tag(detail.tailLens, 'tailLens')]),
    // Round headlamps (E30) with their chrome rings.
    head: (shape.lamps || []).map(([x, y, r], i) => ({ ...disc(x, y, shape.nose + 0.014, r, [0.91, 0.93, 0.94]), tex: 'lamp', lamp: i })),
  };
  // Pop-up headlamps (RX-7): closed, a body-colour lid flush in the bonnet.
  for (const [x0, x1, z0, z1] of shape.popups || []) {
    const y0 = shape.section(z0).belt + 0.004;
    const y1 = shape.section(z1).belt + 0.004;
    res.paint.push({ pts: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]], color: [1, 1, 1], out: [0, 1, 0] });
  }
  stockCache.set(model, res);
  return res;
}

const DEG = Math.PI / 180;
export const PART_TYPES = ['box', 'wedge', 'taper', 'pyramid', 'fender', 'arch', 'cyl', 'ball'];
export const MATS = {
  paint: null, // the car's paint, which you change in the tuning shop
  trim: TRIM,
  black: BLACK,
  grille: BLACK, // shown in the game with the slatted grille photo
  chrome: CHROME,
  glass: GLASS,
  head: [0.91, 0.93, 0.94],
  tail: [0.82, 0.08, 0.11],
  color: null, // its own colour
};

const hex = (h) => {
  const c = new THREE.Color(h || '#888888');
  return [c.r, c.g, c.b];
};

const detail = (part) => Math.max(1, Math.min(4, part.d ?? 2));

// The shape of a part, 1 x 1 x 1 about its centre, before sizing.
// A shape drawn in SKETCH mode: its outline (part.o, [[a, b], ...] in metres about its middle)
// made solid, 1 deep, then turned to face the way it was drawn.
//   side: drawn on the side view (a = forward, b = up), thick across the car
//   top: drawn from above (a = across, b = forward), thick up and down
//   front: drawn from the front (a = across, b = up), thick front to back
// part.bev: rounded edges.
export const SKETCH_VIEWS = ['side', 'top', 'front'];
function sketchGeometry(part) {
  const o = part.o || [];
  const shape = new THREE.Shape(o.map(([a, b]) => new THREE.Vector2(a, b)));
  // Holes cut through it (part.h: outlines like part.o).
  for (const hole of part.h || []) shape.holes.push(new THREE.Path(hole.map(([a, b]) => new THREE.Vector2(a, b))));
  const ax = part.view === 'top' ? [0, 2, 1] : part.view === 'front' ? [0, 1, 2] : [2, 1, 0];
  const cb = extrudeBevel(part, ax);
  const g = cb
    ? new THREE.ExtrudeGeometry(shape, { depth: 1 - 2 * cb.t, steps: detail(part), bevelEnabled: true, bevelThickness: cb.t, bevelSize: cb.size, bevelOffset: -cb.size, bevelSegments: 1 }).translate(0, 0, cb.t)
    : new THREE.ExtrudeGeometry(shape, {
        depth: 1,
        steps: detail(part),
        bevelEnabled: !!part.bev,
        bevelThickness: 0.12,
        bevelSize: 0.025,
        bevelSegments: 2,
      });
  g.deleteAttribute('uv');
  const pos = g.toNonIndexed().getAttribute('position');
  const out = [];
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i);
    const b = pos.getY(i);
    const e = pos.getZ(i) - 0.5;
    out.push(part.view === 'top' ? [a, e, b] : part.view === 'front' ? [a, b, e] : [e, b, a]);
  }
  // Side and top swap two directions over, which turns every face inside out: turn them back.
  if (part.view !== 'front') for (let i = 0; i < out.length; i += 3) [out[i + 1], out[i + 2]] = [out[i + 2], out[i + 1]];
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(out.flat(), 3));
  return r;
}

// BEVEL on a shape made by pushing an outline out (a fender, a sketched shape): the outline's
// edges on both faces are cut off at 45 degrees. part.bevel is in metres, so it is turned into
// the shape's unsized space here (ax: which of part.s is along, up and through the outline).
// (A fender or sketch with a bevel has different corners, so its corner moves are put aside.)
export const EXTRUDED = (part) => part.type === 'fender' || part.type === 'arch' || part.type === 'sketch';
function extrudeBevel(part, ax) {
  if (!(part.bevel > 0) || !part.s) return null;
  const sa = Math.abs(part.s[ax[0]]) || 1;
  const sb = Math.abs(part.s[ax[1]]) || 1;
  const st = Math.abs(part.s[ax[2]]) || 1;
  // A sketch's outline is drawn in metres already; a fender's is a 1 x 1 square.
  const prof = part.type === 'sketch' ? 1 : Math.min(sa, sb);
  return { t: Math.min(0.45, part.bevel / st), size: Math.min(part.type === 'sketch' ? 0.2 : 0.03, part.bevel / prof) };
}

function unitGeometry(part) {
  if (part.type === 'sketch') return sketchGeometry(part);
  let g;
  switch (part.type) {
    // More detail: more corners to drag (part.d: 1 plain, 2, or 4 per side).
    case 'cyl':
      g = new THREE.CylinderGeometry(0.5, 0.5, 1, 8 + 4 * detail(part), detail(part));
      break;
    case 'ball':
      g = new THREE.IcosahedronGeometry(0.5, Math.min(3, detail(part)));
      break;
    case 'fender':
    case 'arch': {
      const sh = new THREE.Shape();
      const n = 8 + 4 * detail(part);
      if (part.type === 'arch') {
        // An over fender: just the half-circle band, seen from the side (a flare to bolt over a
        // wheel arch). part.t: how deep the band is, as a share of the arch (a quarter unless
        // changed); its thickness runs across the car.
        const k0 = 1 - Math.min(0.9, Math.max(0.03, part.t ?? 0.25));
        sh.moveTo(0.5, -0.5);
        for (let k = 1; k <= n; k++) {
          const a = (Math.PI * k) / n; // over the top, front to back
          sh.lineTo(Math.cos(a) * 0.5, -0.5 + Math.sin(a));
        }
        for (let k = n; k >= 0; k--) {
          const a = (Math.PI * k) / n; // and back along the inside
          sh.lineTo(Math.cos(a) * 0.5 * k0, -0.5 + Math.sin(a) * k0);
        }
      } else {
        // A square (seen from the side) with a half circle cut up into its bottom edge, wide enough
        // to reach both sides and rising to just under the top (a thin band left above it): a wheel
        // arch. Its thickness runs across the car.
        sh.moveTo(-0.5, -0.5);
        sh.lineTo(-0.5, 0.5);
        sh.lineTo(0.5, 0.5);
        sh.lineTo(0.5, -0.5);
        for (let k = 1; k < n; k++) {
          const a = (Math.PI * k) / n; // from the back corner, up over the top, to the front corner
          sh.lineTo(Math.cos(a) * 0.5, -0.5 + Math.sin(a) * 0.93);
        }
        sh.lineTo(-0.5, -0.5);
      }
      const cb = extrudeBevel(part, [2, 1, 0]);
      const ex = (
        cb
          ? new THREE.ExtrudeGeometry(sh, { depth: 1 - 2 * cb.t, bevelEnabled: true, bevelThickness: cb.t, bevelSize: cb.size, bevelOffset: -cb.size, bevelSegments: 1, curveSegments: 1 }).translate(0, 0, cb.t)
          : new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 1 })
      ).toNonIndexed();
      // (drawn as along and up, extruded along z) -> across the car is x, along it is z
      const src = ex.getAttribute('position');
      const pos = [];
      for (let i = 0; i < src.count; i += 3) {
        // swapping two axes turns the faces inside out, so each triangle is turned back round
        for (const k of [0, 2, 1]) pos.push(src.getZ(i + k) - 0.5, src.getY(i + k), src.getX(i + k));
      }
      g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      break;
    }
    default: {
      const d = detail(part);
      g = new THREE.BoxGeometry(1, 1, 1, d, d, d === 1 ? 1 : d * 2);
    }
  }
  g = g.toNonIndexed();
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + 0.5; // 0 at the bottom, 1 at the top
    if (y <= 0) continue;
    // Wedge: the top slopes down to the front edge (a bonnet, a windscreen, a spoiler).
    // (Every point of the top drops by how far forward it is: a sloped top, with its own corners.)
    if (part.type === 'wedge') pos.setY(i, y * (0.5 - pos.getZ(i)) - 0.5);
    // Pyramid: a square base rising to a point in the middle of the top.
    if (part.type === 'pyramid') {
      pos.setX(i, pos.getX(i) * (1 - y));
      pos.setZ(i, pos.getZ(i) * (1 - y));
    }
    // Taper: the top is narrower and shorter than the bottom (a cabin, a roof).
    if (part.type === 'taper') {
      const t = 1 - (1 - (part.t ?? 0.65)) * y;
      pos.setX(i, pos.getX(i) * t);
      pos.setZ(i, pos.getZ(i) * (0.5 + t / 2));
    }
  }
  return g;
}

// A part's matrix: size, then slant (part.k, only on shapes stretched while tilted, as part of a
// group), then turn (pitch, yaw, roll), then move into place.
export function partMatrix(part, mirrored = false) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...part.p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(part.r[0] * DEG, part.r[1] * DEG, part.r[2] * DEG, 'YXZ')),
    new THREE.Vector3(...part.s),
  );
  if (part.k) {
    const [a, b, c] = part.k;
    const size = new THREE.Matrix4().makeScale(...part.s);
    m.multiply(size.clone().invert()).multiply(new THREE.Matrix4().set(1, a, b, 0, 0, 1, c, 0, 0, 0, 1, 0, 0, 0, 0, 1)).multiply(size);
  }
  if (mirrored) m.premultiply(new THREE.Matrix4().makeScale(-1, 1, 1));
  return m;
}

// ---------- Every part as corners and triangles ----------
// A part's shape is a list of corners (points shared by the faces that meet there) and the
// triangles between them. Dragging a corner moves every face that uses it. The changes are kept
// in part.edits: { cornerIndex: [dx, dy, dz] }, in the part's own unsized space, so they move,
// size and turn with the part.

const KEY = (v) => `${v[0].toFixed(4)},${v[1].toFixed(4)},${v[2].toFixed(4)}`;
function weld(tris) {
  const index = new Map();
  const verts = [];
  const faces = [];
  const meta = [];
  const id = (v) => {
    const k = KEY(v);
    if (!index.has(k)) {
      index.set(k, verts.length);
      verts.push([...v]);
    }
    return index.get(k);
  };
  for (const t of tris) {
    const f = t.pts.map(id);
    if (f[0] === f[1] || f[1] === f[2] || f[0] === f[2]) continue; // squashed flat
    faces.push(f);
    meta.push({ bucket: t.bucket, color: t.color, tex: t.tex, lamp: t.lamp, decal: t.decal, uv: t.uv });
  }
  // Each corner's mirror image across the middle of the car (for editing both sides at once).
  const mirror = verts.map((v) => index.get(KEY([-v[0], v[1], v[2]])) ?? -1);
  return { verts, faces, meta, mirror };
}

const baseCache = new Map();
// The part's corners and triangles before its own edits, in its unsized space (a stock body: in
// car space, where the game puts it).
export function baseMesh(part) {
  const key =
    part.type === 'mesh'
      ? `mesh:${part.m?.id}`
      : part.type === 'stock'
      ? `stock:${part.model}:${part.piece ?? 'all'}`
      : part.type === 'sketch'
        ? `sketch:${part.view}:${detail(part)}:${part.bev ? 1 : 0}:${JSON.stringify(part.o)}:${JSON.stringify(part.h || [])}`
        : `${part.type}:${part.t ?? ''}:${detail(part)}`;
  const bkey = EXTRUDED(part) && part.bevel > 0 ? `${key}:bevel:${part.bevel}:${part.s.map((v) => v.toFixed(3))}` : key;
  return baseFor(part, bkey);
}
function baseFor(part, key) {
  if (baseCache.has(key)) return baseCache.get(key);
  const tris = [];
  if (part.type === 'mesh') {
    // A shape that has been cut (see bakeCut): its own triangles, in metres round p.
    const { v = [], f = [], meta = [] } = part.m || {};
    for (let k = 0; k < f.length; k += 3) {
      const pt = (i) => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]];
      tris.push({ pts: [pt(f[k]), pt(f[k + 1]), pt(f[k + 2])], ...(meta[k / 3] || {}) });
    }
  } else if (part.type === 'stock') {
    const all = stockTris(part.model);
    if (!all) return { verts: [], faces: [], meta: [], mirror: [] };
    if (part.piece == null) for (const t of all) tris.push(t);
    else for (const t of stockPieces(part.model)[part.piece]?.tris || []) tris.push(all[t]);
  } else {
    const pos = unitGeometry(part).getAttribute('position');
    for (let i = 0; i < pos.count; i += 3) tris.push({ pts: [0, 1, 2].map((k) => [pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)]) });
  }
  const mesh = weld(tris);
  baseCache.set(key, mesh);
  return mesh;
}

// A sculpted shape was changed (SMOOTH does it many times a second): let go of the old one.
export function forgetMesh(id) {
  if (!id) return;
  baseCache.delete(`mesh:${id}`);
  for (const cache of [cutCache, triLists]) for (const k of cache.keys()) if (k.includes(`"${id}"`)) cache.delete(k);
}

// A stock body as triangles, each wound to face out, with what it is (paint, trim, glass, lamps).
const trisCache = new Map();
function stockTris(model) {
  if (trisCache.has(model)) return trisCache.get(model);
  const src = stockPolys(model);
  if (!src) return null;
  const tris = [];
  for (const [bucket, list] of Object.entries(src)) {
    for (const p of list) {
      for (let k = 1; k < p.pts.length - 1; k++) {
        let pts = [p.pts[0], p.pts[k], p.pts[k + 1]];
        let uv = p.uv && [p.uv[0], p.uv[k], p.uv[k + 1]];
        const n = normal(pts);
        if (n[0] * p.out[0] + n[1] * p.out[1] + n[2] * p.out[2] < 0) {
          pts = [pts[0], pts[2], pts[1]];
          if (uv) uv = [uv[0], uv[2], uv[1]];
        }
        tris.push({ pts, bucket, color: p.color, tex: p.tex, lamp: p.lamp, decal: p.decal, uv });
      }
    }
  }
  trisCache.set(model, tris);
  return tris;
}

// A stock body cut into about 50 pieces you can pick, move or delete one by one: its panels,
// trim, glass and lamps each grouped into patches that sit together and face the same way
// (matched left and right), named by where they are.
const PIECES = { paint: 15, trim: 8, glass: 3, tail: 1, head: 1 };
const PIECE_NAMES = { paint: 'Panel', trim: 'Trim', glass: 'Glass', tail: 'Taillight', head: 'Headlight' };
const piecesCache = new Map();
export function stockPieces(model) {
  if (piecesCache.has(model)) return piecesCache.get(model);
  const all = stockTris(model);
  if (!all) return [];
  const pieces = [];
  for (const [bucket, k] of Object.entries(PIECES)) {
    const ids = [];
    all.forEach((t, i) => t.bucket === bucket && ids.push(i));
    if (!ids.length) continue;
    // What to group by: where it sits (folded left onto right) and which way it faces.
    const feat = ids.map((i) => {
      const [a, b, c] = all[i].pts;
      const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
      const n = normal(all[i].pts);
      const len = Math.hypot(...n) || 1;
      const side = m[0] < 0 ? -1 : 1;
      return { m, area: len / 2, f: [Math.abs(m[0]), m[1], m[2] * 0.6, (n[0] / len) * side * 0.35, (n[1] / len) * 0.35, (n[2] / len) * 0.35] };
    });
    const groups = kmeans(feat, Math.min(k, ids.length));
    groups.forEach((members) => {
      if (!members.length) return;
      const mx = members.reduce((s2, j) => s2 + Math.abs(feat[j].m[0]) * feat[j].area, 0) / members.reduce((s2, j) => s2 + feat[j].area, 0);
      // Patches along the middle of the car stay whole; the rest split into left and right.
      const halves = mx < 0.25 ? [members] : [members.filter((j) => feat[j].m[0] >= 0), members.filter((j) => feat[j].m[0] < 0)];
      for (const half of halves) {
        if (!half.length) continue;
        const c = [0, 1, 2].map((a) => half.reduce((s2, j) => s2 + feat[j].m[a], 0) / half.length);
        const where = [c[2] > 1.15 ? 'front' : c[2] < -1.15 ? 'rear' : 'middle', halves.length === 1 ? '' : c[0] > 0 ? 'left' : 'right', c[1] > 1.0 ? 'top' : c[1] < 0.5 ? 'low' : ''].filter(Boolean).join(' ');
        pieces.push({ bucket, tris: half.map((j) => ids[j]), name: `${PIECE_NAMES[bucket]} · ${where}`, c });
      }
    });
  }
  // Number repeated names so each piece can be told apart.
  const seen = {};
  for (const p of pieces) {
    seen[p.name] = (seen[p.name] || 0) + 1;
    if (seen[p.name] > 1) p.name += ` ${seen[p.name]}`;
  }
  piecesCache.set(model, pieces);
  return pieces;
}

// Group points into k groups that sit together (k-means, the same every time).
function kmeans(items, k) {
  const d2 = (a, b) => a.reduce((s2, v, i) => s2 + (v - b[i]) ** 2, 0);
  const centres = [items[0].f];
  while (centres.length < k) {
    let best = 0;
    let bd = -1;
    items.forEach((it, i) => {
      const d = Math.min(...centres.map((c) => d2(it.f, c)));
      if (d > bd) [bd, best] = [d, i];
    });
    centres.push(items[best].f);
  }
  let assign = new Int32Array(items.length);
  for (let iter = 0; iter < 14; iter++) {
    assign = Int32Array.from(items.map((it) => {
      let bi = 0;
      let bd = Infinity;
      centres.forEach((c, i) => {
        const d = d2(it.f, c);
        if (d < bd) [bd, bi] = [d, i];
      });
      return bi;
    }));
    for (let c = 0; c < k; c++) {
      let w = 0;
      const sum = new Array(items[0].f.length).fill(0);
      items.forEach((it, i) => {
        if (assign[i] !== c) return;
        w += it.area;
        it.f.forEach((v, a) => (sum[a] += v * it.area));
      });
      if (w > 0) centres[c] = sum.map((v) => v / w);
    }
  }
  const groups = Array.from({ length: k }, () => []);
  assign.forEach((g, i) => groups[g].push(i));
  return groups;
}

// A whole stock body cut into its pieces, each placed where the body was, keeping its reshaping.
export function splitStock(part) {
  const whole = baseMesh(part);
  const index = new Map(whole.verts.map((v, i) => [KEY(v), i]));
  return stockPieces(part.model).map((pc, k) => {
    const piece = { type: 'stock', model: part.model, piece: k, p: [...part.p], s: [...part.s], r: [...part.r], ...(part.k ? { k: [...part.k] } : {}), mat: 'paint' };
    if (part.edits) {
      const edits = {};
      baseMesh(piece).verts.forEach((v, i) => {
        const e = part.edits[index.get(KEY(v))];
        if (e) edits[i] = e;
      });
      if (Object.keys(edits).length) piece.edits = edits;
    }
    return piece;
  });
}

export const pieceName = (part) => (part.type === 'stock' && part.piece != null ? stockPieces(part.model)[part.piece]?.name : null);

function normal([a, b, c]) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
}

// The part's corners with its edits, still in its own space.
export function localCorners(part) {
  const base = baseMesh(part);
  const e = EXTRUDED(part) && part.bevel > 0 ? {} : part.edits || {};
  return base.verts.map((v, i) => (e[i] ? [v[0] + e[i][0], v[1] + e[i][1], v[2] + e[i][2]] : v));
}

// The part placed in the car: corners, triangles (wound to face out) and what each one is.
export function partMesh(part, mirrored = false) {
  const base = baseMesh(part);
  const m = partMatrix(part, mirrored);
  const v = new THREE.Vector3();
  const verts = localCorners(part).map((c) => v.set(...c).applyMatrix4(m).toArray());
  const faces = mirrored ? base.faces.map(([a, b, c]) => [a, c, b]) : base.faces;
  return { verts, faces, meta: base.meta };
}

// ---------- BEVEL: cutting the edges of a shape off flat ----------
// part.bevel: how much (metres) comes off each side of an edge; part.bevelEdges: 'all', 'top'
// (edges round the top faces), 'up' (the upright edges) or 'bottom'.
// For a shape that bulges out everywhere (a box, wedge, taper, pyramid, cylinder, even after
// its corners were moved, as long as it still bulges out) every edge gets a flat plane across it,
// and the shape is what is left inside all the planes. A fender or a sketched shape is bevelled
// as it is made (above). The corners you drag in SHAPE are the shape's own corners, before this.
const bevelCache = new Map();
export function shownMesh(part, mirrored = false) {
  const mesh = partMesh(part, mirrored);
  if (!(part.bevel > 0) || part.type === 'stock' || part.type === 'ball' || EXTRUDED(part)) return mesh;
  const c = [0, 1, 2].map((k) => mesh.verts.reduce((a, v) => a + v[k], 0) / mesh.verts.length);
  const rel = mesh.verts.map((v) => [v[0] - c[0], v[1] - c[1], v[2] - c[2]]);
  const key = `${part.bevel}:${part.bevelEdges || 'all'}:${rel.map((v) => v.map((x) => x.toFixed(4)).join(',')).join(';')}`;
  let cut = bevelCache.get(key);
  if (cut === undefined) {
    cut = bevelConvex(rel, mesh.faces, part.bevel, part.bevelEdges || 'all');
    if (bevelCache.size > 400) bevelCache.clear();
    bevelCache.set(key, cut);
  }
  if (!cut) return mesh;
  return { verts: cut.verts.map((v) => [v[0] + c[0], v[1] + c[1], v[2] + c[2]]), faces: cut.faces, meta: cut.faces.map(() => mesh.meta[0]) };
}
function bevelConvex(verts, faces, b, which) {
  const V = verts.map((v) => new THREE.Vector3(...v));
  // The flat sides (triangles in the same plane count as one side).
  const planes = [];
  const faceSide = faces.map(([i, j, k]) => {
    const n = new THREE.Vector3().subVectors(V[j], V[i]).cross(new THREE.Vector3().subVectors(V[k], V[i]));
    if (n.lengthSq() < 1e-14) return -1;
    n.normalize();
    const d = n.dot(V[i]);
    let s = planes.findIndex((q) => q.n.dot(n) > 0.9999 && Math.abs(q.d - d) < 1e-4);
    if (s < 0) {
      s = planes.length;
      planes.push({ n, d });
    }
    return s;
  });
  // Only for shapes that bulge out everywhere.
  for (const q of planes) for (const v of V) if (q.n.dot(v) > q.d + 1e-4) return null;
  // The size of the shape, so a big bevel can't eat it.
  const box = new THREE.Box3().setFromPoints(V);
  const size = box.getSize(new THREE.Vector3());
  const bb = Math.min(b, 0.45 * Math.min(size.x, size.y, size.z));
  if (bb <= 0) return null;
  const edges = new Map();
  faces.forEach((f, t) => {
    if (faceSide[t] < 0) return;
    for (let e = 0; e < 3; e++) {
      const a = f[e], c = f[(e + 1) % 3];
      const k = a < c ? `${a},${c}` : `${c},${a}`;
      const l = edges.get(k) || { a, c, sides: new Set() };
      l.sides.add(faceSide[t]);
      edges.set(k, l);
    }
  });
  const cuts = [];
  const seen = new Set();
  for (const { a, c, sides } of edges.values()) {
    if (sides.size !== 2) continue;
    const [s1, s2] = [...sides];
    const key = s1 < s2 ? `${s1},${s2}` : `${s2},${s1}`;
    if (seen.has(key)) continue;
    const n1 = planes[s1].n, n2 = planes[s2].n;
    const ang = Math.acos(Math.max(-1, Math.min(1, n1.dot(n2))));
    if (ang < (25 * Math.PI) / 180) continue; // soft facets (round sides of a cylinder) stay
    const dir = new THREE.Vector3().subVectors(V[c], V[a]).normalize();
    const up = Math.abs(dir.y) > 0.7;
    const top = !up && (n1.y > 0.5 || n2.y > 0.5);
    const bottom = !up && (n1.y < -0.5 || n2.y < -0.5);
    if (which === 'up' ? !up : which === 'top' ? !top : which === 'bottom' ? !bottom : false) continue;
    seen.add(key);
    const m = new THREE.Vector3().addVectors(n1, n2).normalize();
    cuts.push({ n: m, d: m.dot(V[a]) - bb * Math.sin(ang / 2) });
  }
  if (!cuts.length) return null;
  const all = [...planes, ...cuts];
  // The new corners: where three planes meet, inside all of them.
  const pts = [];
  const tmp = new THREE.Vector3();
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const nij = new THREE.Vector3().crossVectors(all[i].n, all[j].n);
      if (nij.lengthSq() < 1e-10) continue;
      for (let k = j + 1; k < all.length; k++) {
        const det = all[k].n.dot(nij);
        if (Math.abs(det) < 1e-9) continue;
        // x = (d_i (n_j x n_k) + d_j (n_k x n_i) + d_k (n_i x n_j)) / det
        tmp.crossVectors(all[j].n, all[k].n).multiplyScalar(all[i].d);
        tmp.addScaledVector(new THREE.Vector3().crossVectors(all[k].n, all[i].n), all[j].d);
        tmp.addScaledVector(nij, all[k].d);
        tmp.divideScalar(det);
        if (all.every((q) => q.n.dot(tmp) <= q.d + 1e-6)) pts.push(tmp.clone());
      }
    }
  if (pts.length < 4) return null;
  const hull = new ConvexHull().setFromPoints(pts);
  const out = [];
  const idx = new Map();
  const id = (p) => {
    const k = `${p.x.toFixed(5)},${p.y.toFixed(5)},${p.z.toFixed(5)}`;
    if (!idx.has(k)) {
      idx.set(k, out.length);
      out.push([p.x, p.y, p.z]);
    }
    return idx.get(k);
  };
  const tris = [];
  for (const f of hull.faces) {
    const loop = [];
    let e = f.edge;
    do {
      loop.push(id(e.head().point));
      e = e.next;
    } while (e !== f.edge);
    for (let q = 1; q + 1 < loop.length; q++) tris.push([loop[0], loop[q], loop[q + 1]]);
  }
  return { verts: out, faces: tris };
}

// ---------- REVERSE BUILD: shapes that cut holes ----------
// A part with cut: true is not part of the car: it is taken away from every shape it overlaps
// (a cylinder through a box makes a tunnel). With inv: true as well (INVERT) it is the other way
// round: a shape it overlaps keeps only what is inside it. Several inverted ones (or one and its
// mirror copy) on the same shape each keep their own bit. Shapes it doesn't touch are left alone.
// cutters(design) lists them, once per design.
function meshBox(mesh) {
  const b = new THREE.Box3();
  for (const v of mesh.verts) b.expandByPoint(new THREE.Vector3(...v));
  return b;
}
export function cutters(design) {
  const out = [];
  for (const q of design.parts)
    if (q.cut)
      for (const m of copies(q)) {
        const mesh = shownMesh(q, m);
        out.push({ key: JSON.stringify([q.type, q.m?.id, q.p, q.s, q.r, q.k, q.edits, q.bevel, q.bevelEdges, q.d, q.t, q.o, q.h, m, ...(q.inv ? ['inv'] : [])]), inv: !!q.inv, mesh, box: meshBox(mesh) });
      }
  return out;
}
const cutCache = new Map();
// A part's faces as triangles of points, before any cut: dragging a hole about cuts the same part
// again and again.
const triLists = new Map();
// The part as it ends up: its own mesh with every overlapping cutter taken out of it.
export function finalMesh(part, mirrored, cuts) {
  const mesh = shownMesh(part, mirrored);
  if (!cuts?.length) return mesh;
  const box = meshBox(mesh);
  const hit = cuts.filter((c) => c.box.intersectsBox(box));
  if (!hit.length) return mesh;
  // (m.id: two sculpted parts can sit at the same spot and size)
  const own = JSON.stringify([part.type, part.m?.id, part.model, part.piece, part.p, part.s, part.r, part.k, part.edits, part.bevel, part.bevelEdges, part.d, part.t, part.o, part.h, mirrored]);
  const key = own + hit.map((c) => c.key).join('|');
  if (cutCache.has(key)) return cutCache.get(key);
  // Decals (photo textures on stock bodies) aren't cut: one inside a hole is just dropped.
  const isDecal = (k) => mesh.meta[k]?.tex === 'decal';
  const solidFaces = mesh.faces.map((_, k) => k).filter((k) => !isDecal(k));
  let tris = triLists.get(own);
  if (!tris) {
    tris = solidFaces.map((k) => mesh.faces[k].map((i) => mesh.verts[i]));
    if (triLists.size > 60) triLists.clear();
    triLists.set(own, tris);
  }
  let tags = solidFaces;
  // Overlapping parts share a hole: each takes it a hair deeper or shallower than the next, so
  // their walls never lie in exactly the same place and flicker.
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const grow = 0.0006 + (hash % 8) * 0.0002;
  let cutAny = false;
  const trisOf = (c) => cutterTris(c.mesh.faces.map((f) => f.map((i) => c.mesh.verts[i])), grow);
  // INVERT first: what is inside any of them stays.
  const kept = []; // the inverted shapes that took hold, and what each keeps
  let all = false;
  for (const c of hit) {
    if (!c.inv || all) continue;
    const hole = trisOf(c);
    const r = carve(tris, tags, hole, true);
    if (r === 'miss') continue;
    if (!r) all = true; // (the whole part is inside this one)
    else kept.push({ c, hole, r });
  }
  if (kept.length && !all) {
    let out = { tris: [], tags: [] };
    kept.forEach(({ r }, i) => {
      // (where two overlap, only the first keeps it)
      for (const before of kept.slice(0, i)) if (r.tris.length) r = carve(r.tris, r.tags, before.hole) || r;
      out = { tris: out.tris.concat(r.tris), tags: out.tags.concat(r.tags) };
    });
    ({ tris, tags } = out);
    cutAny = true;
  }
  for (const c of hit) {
    if (c.inv) continue;
    const r = carve(tris, tags, trisOf(c));
    if (!r) continue;
    ({ tris, tags } = r);
    cutAny = true;
  }
  // Only near it: the part stays the shape it was.
  const lost = (c3) => hit.some((c) => !c.inv && c.box.containsPoint(c3)) || (!all && kept.length > 0 && !kept.some(({ c }) => c.box.containsPoint(c3)));
  if (!cutAny && !mesh.faces.some((f, k) => isDecal(k) && lost(new THREE.Vector3(...[0, 1, 2].map((a) => (mesh.verts[f[0]][a] + mesh.verts[f[1]][a] + mesh.verts[f[2]][a]) / 3))))) {
    cutCache.set(key, mesh);
    return mesh;
  }
  // The walls of the hole look like the part's own surface (a stock body: its paint).
  const wall = mesh.meta.find((m) => m?.bucket === 'paint') || mesh.meta[0];
  const verts = [];
  const faces = [];
  const meta = [];
  tris.forEach((t, k) => {
    faces.push([verts.length, verts.length + 1, verts.length + 2]);
    verts.push(...t);
    meta.push(tags[k] === 'cut' ? wall : mesh.meta[tags[k]]);
  });
  const c3 = new THREE.Vector3();
  mesh.faces.forEach((f, k) => {
    if (!isDecal(k)) return;
    c3.set(0, 0, 0);
    for (const i of f) c3.add(new THREE.Vector3(...mesh.verts[i]));
    c3.divideScalar(3);
    if (lost(c3)) return;
    faces.push([verts.length, verts.length + 1, verts.length + 2]);
    verts.push(...f.map((i) => mesh.verts[i]));
    meta.push(mesh.meta[k]);
  });
  const out = { verts, faces, meta, cut: true };
  if (cutCache.size > 200) cutCache.clear();
  cutCache.set(key, out);
  return out;
}

// (finalMesh hands back the part's own shape when no hole reaches it)
const sameMesh = (a, b) => a.faces.length === b.faces.length && a.verts.length === b.verts.length && !a.cut;

// CUT: make a hole for good. The part (one copy of it) with the hole shapes taken out, as a new
// 'mesh' part of its own (null if the holes miss it). Its corners are kept in metres round
// their middle, so it still moves, sizes and turns like any shape.
export function bakeCut(part, mirrored, holes, force = false) {
  const cuts = cutters({ parts: holes });
  const mesh = shownMesh(part, mirrored);
  const out = finalMesh(part, mirrored, cuts);
  if (!force && sameMesh(out, mesh)) return null;
  const c = [0, 1, 2].map((k) => out.verts.reduce((a, q) => a + q[k], 0) / Math.max(1, out.verts.length));
  const v = [];
  for (const q of out.verts) v.push(+(q[0] - c[0]).toFixed(5), +(q[1] - c[1]).toFixed(5), +(q[2] - c[2]).toFixed(5));
  const f = out.faces.flat();
  // What each face is (a stock body's lamps, grille and so on); plain shapes need none.
  const meta = part.type === 'stock' || part.type === 'mesh' ? out.meta.map((m) => (m ? { bucket: m.bucket, color: m.color } : {})) : [];
  const keep = {};
  for (const k of ['mat', 'color', 'tex', 'texFace', 'texWhole', 'texFlip', 'texEach', 'carbon', 'texY', 'glow', 'lamp', 'cornerTex', 'cornerGlow', 'tag', 'g', 'soft', 'plain']) if (part[k] != null) keep[k] = part[k];
  return { type: 'mesh', m: { id: Math.random().toString(36).slice(2, 10), v, f, meta }, p: c.map((x) => +x.toFixed(4)), s: [1, 1, 1], r: [0, 0, 0], ...keep, mat: part.mat || 'paint' };
}

// The part as a mesh-ready geometry in car space, mirrored if asked.
export function partGeometry(part, mirrored = false) {
  const { verts, faces } = partMesh(part, mirrored);
  const pos = [];
  for (const f of faces) for (const k of f) pos.push(...verts[k]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// Every copy of a part: itself, and its mirror image across the middle of the car if it has one.
export const copies = (part) => (part.type !== 'stock' && part.mirror && Math.abs(part.p[0]) > 0.005 ? [false, true] : [false]);

// What a triangle of a part is: paint, trim, glass, headlight or taillight, and its colour.
export function triLook(part, meta) {
  if (part.type === 'stock' || (part.type === 'mesh' && meta?.bucket)) return { bucket: meta.bucket, color: meta.color || [1, 1, 1] };
  const bucket = part.mat === 'paint' ? 'paint' : part.mat === 'glass' ? 'glass' : part.mat === 'head' ? 'head' : part.mat === 'tail' ? 'tail' : 'trim';
  return { bucket, color: part.mat === 'color' ? hex(part.color) : MATS[part.mat] || [1, 1, 1] };
}

// The design's parts as polygons, sorted the way CarModel wants them.
// PHOTO TEXTURES on built parts: a part with tex: '<picture>' shows that picture (public/textures)
// on its faces that look out of the front (or, for a part at the back of the car, out of the
// back; texFace: 'front' | 'back' says which). Parts with the same picture on the same side of
// the car share it, laid flat across all of them (the S13's two-piece tail lamp is one picture);
// each side is a mirror image, from the inner end out. texWhole: one picture across both sides
// (a badge that must read the right way round). lamp: 'head' | 'tail' glows when lit (glow:
// its own glow picture). texY: [bottom, top] heights of the picture, if not the whole face.
// tex: 'trim' is the rubber moulding instead.
const unitZ = (n) => n[2] / (Math.hypot(...n) || 1);
// texFace 'top': the picture lies on the upward face (a bonnet badge), its top toward the back.
const isTop = (part) => part.texFace === 'top';
// texEach: each piece has the whole picture to itself (the F355's four round tail lamps), not
// one picture across every piece of that name on a side.
const texEachKey = (part) => (part.texEach ? `|${part.p.join(',')}` : '');
const texFacing = (part, n, dir) => (isTop(part) ? n[1] / (Math.hypot(...n) || 1) >= 0.6 : unitZ(n) * dir >= 0.6);
const vOf = (part, q) => (isTop(part) ? -q[2] : q[1]); // (the picture's up: toward the back, or up)
const texDir = (part) => (part.texFace === 'back' ? -1 : part.texFace === 'front' ? 1 : part.p[2] >= 0 ? 1 : -1);
function texFrames(design, cuts) {
  const frames = new Map(); // key -> { x0, x1, y0, y1 } (x as |x| unless whole)
  for (const part of design.parts) {
    if (!part.tex || part.tex === 'trim' || part.cut || part.type === 'stock') continue;
    const dir = texDir(part);
    for (const mirrored of copies(part)) {
      const { verts, faces } = finalMesh(part, mirrored, cuts);
      for (const f of faces) {
        const pts = f.map((i) => verts[i]);
        const n = normal(pts);
        if (!texFacing(part, n, dir)) continue;
        for (const q of pts) {
          const key = part.texWhole ? `${part.tex}|whole` : `${part.tex}|${q[0] >= 0 ? 1 : -1}${texEachKey(part)}`;
          const x = part.texWhole ? q[0] : Math.abs(q[0]);
          const F = frames.get(key) || { x0: 9, x1: -9, y0: 9, y1: -9 };
          F.x0 = Math.min(F.x0, x);
          F.x1 = Math.max(F.x1, x);
          F.y0 = Math.min(F.y0, vOf(part, q));
          F.y1 = Math.max(F.y1, vOf(part, q));
          frames.set(key, F);
        }
      }
    }
  }
  return frames;
}

export function designPolys(design) {
  const out = { paint: [], trim: [], glass: [], head: [], tail: [], grille: [], kidney: [], tailLens: [], lamps: new Map(), wing: [], decals: [] };
  const cuts = cutters(design);
  const frames = texFrames(design, cuts);
  for (const part of design.parts) {
    if (part.cut) continue;
    for (const mirrored of copies(part)) {
      const mesh = finalMesh(part, mirrored, cuts);
      const { verts, faces, meta } = mesh;
      const soft = part.soft ? softNormals(mesh) : null; // (rounded off with SMOOTH)
      faces.forEach((f, k) => {
        const pts = f.map((i) => verts[i]);
        const n = normal(pts);
        if (Math.hypot(...n) < 1e-9) return;
        const { bucket, color } = triLook(part, meta[k]);
        if (part.tex && part.type !== 'stock') {
          if (part.tex === 'trim') {
            out.trim.push({ pts, color, out: n, molding: true });
            return;
          }
          const dir = texDir(part);
          // cornerTex: a second picture on the faces that turn the corner at the outer end (the
          // S13's turn signals wrapping round the headlamps), laid along the car.
          const L = Math.hypot(...n) || 1;
          const side0 = pts.reduce((a, q) => a + q[0], 0) >= 0 ? 1 : -1;
          if (part.cornerTex && (n[0] / L) * side0 > 0.35 && Math.abs(n[1] / L) < 0.7) {
            const zs = [], ys = [];
            for (const g of faces) {
              const gp = g.map((i) => verts[i]);
              const gn = normal(gp);
              const gl = Math.hypot(...gn) || 1;
              if ((gn[0] / gl) * side0 > 0.35 && Math.abs(gn[1] / gl) < 0.7) for (const q of gp) zs.push(q[2]), ys.push(q[1]);
            }
            const z0 = minOf(zs), z1 = maxOf(zs), y0 = minOf(ys), y1 = maxOf(ys);
            // Toward the front of the car is the inner end (0), as on the front face.
            const uv = pts.map((q) => [dir > 0 ? (z1 - q[2]) / (z1 - z0 || 1) : (q[2] - z0) / (z1 - z0 || 1), (q[1] - y0) / (y1 - y0 || 1)]);
            out.decals.push({ tex: part.cornerTex, ...(part.cornerGlow ? { glow: part.cornerGlow, lamp: part.lamp } : {}), pts: [pts[0], pts[1], pts[2], pts[2]], uv: [uv[0], uv[1], uv[2], uv[2]] });
            return;
          }
          if (texFacing(part, n, dir)) {
            const side = pts.reduce((a, q) => a + q[0], 0) >= 0 ? 1 : -1;
            const F0 = frames.get(part.texWhole ? `${part.tex}|whole` : `${part.tex}|${side}${texEachKey(part)}`);
            // texY: [bottom, top] of the picture when part of the face is hidden in the body
            // (the S13's grille piece reaches up under the bonnet).
            const F = F0 && part.texY ? { ...F0, y0: part.texY[0], y1: part.texY[1] } : F0;
            if (F) {
              const uv = pts.map((q) => {
                let u;
                // Seen from the front, +x is on the right; from behind, on the left.
                if (part.texWhole) u = (q[0] - F.x0) / (F.x1 - F.x0 || 1);
                else u = (Math.abs(q[0]) - F.x0) / (F.x1 - F.x0 || 1); // inner end 0, outer end 1
                if (part.texWhole && dir < 0) u = 1 - u;
                if (!part.texWhole && part.texFlip) u = 1 - u;
                return [u, (vOf(part, q) - F.y0) / (F.y1 - F.y0 || 1)];
              });
              out.decals.push({ tex: part.tex, glow: part.glow, lamp: part.lamp, pts: [pts[0], pts[1], pts[2], pts[2]], uv: [uv[0], uv[1], uv[2], uv[2]] });
              return;
            }
          }
        }
        // Stock pieces keep the real car's photo textures: the slatted grille, the kidneys,
        // the tail lamp lenses, the rubber mouldings and the round headlamps.
        const tex = part.type === 'stock' ? meta[k]?.tex : part.mat === 'grille' ? 'grille' : undefined;
        if (tex === 'decal') {
          const { decal, uv } = meta[k];
          out.decals.push({ ...decal, pts: [pts[0], pts[1], pts[2], pts[2]], uv: [uv[0], uv[1], uv[2], uv[2]] });
          return;
        }
        if (tex === 'grille' || tex === 'kidney' || tex === 'tailLens') {
          out[tex].push({ pts, color, out: n });
          return;
        }
        if (tex === 'lamp') {
          // A round headlamp: drawn by the car as a real lamp (lens photo, chrome ring) where it sits.
          const L = out.lamps.get(meta[k].lamp) || { sum: [0, 0, 0], n: 0, max: 0, pts: [] };
          for (const q of pts) {
            L.sum = L.sum.map((v, a) => v + q[a]);
            L.n++;
            L.pts.push(q);
          }
          out.lamps.set(meta[k].lamp, L);
          return;
        }
        // A factory wing (parts tagged 'wing'): its own mesh, taken off when a wing is fitted.
        if (part.tag === 'wing' && bucket === 'paint') {
          out.wing.push({ pts, color, out: n, ...(soft ? { soft: soft[k] } : {}) });
          return;
        }
        out[bucket].push({ pts, color, out: n, ...(part.plain ? { bare: 1 } : {}), ...(soft ? { soft: soft[k] } : {}), ...(tex === 'molding' ? { molding: true } : {}) });
      });
    }
  }
  return out;
}

// A stock part's polygons in place (sorted like a design's).
export function stockPartPolys(part) {
  if (!stockPolys(part.model)) return null;
  return designPolys({ parts: [part] });
}

// A CarModel shape descriptor for a design.
// Smallest / largest of a list (of numbers, or of points by one coordinate), without
// Math.min(...list): Safari can't take more than about 65,000 arguments in one call, and a
// sculpted body has far more points than that.
function minOf(list, k) {
  let m = Infinity;
  for (const v of list) {
    const x = k == null ? v : v[k];
    if (x < m) m = x;
  }
  return m;
}
function maxOf(list, k) {
  let m = -Infinity;
  for (const v of list) {
    const x = k == null ? v : v[k];
    if (x > m) m = x;
  }
  return m;
}

// The game's own E36s: stock pieces that a body kit can replace. Those tagged 'front', 'side' or
// 'rear' are fitted with the kit (render/aero.js). The M3's 'fender' panels and the wide ones that
// take their place both live in the body (alt: 'stock' | 'gtr'), so they dent and take paint like
// the rest of it; CarModel shows one set. The body is always measured as stock.
const SWAPS = ['front', 'side', 'rear', 'hood'];
const SWAP_BODY = { 'custom-e30': null, 'custom-my-m3': null, 'custom-e30it': null, 'custom-e36': null, 'custom-e36it': GTR_PANELS, 'custom-e36m3': GTR_PANELS, 'custom-nsx': null };

export function customShape(design) {
  const polys = designPolys(design);
  const swap = {};
  let shown = polys;
  if (design.id in SWAP_BODY) {
    for (const t of SWAPS) swap[t] = design.parts.filter((p) => p.tag === t);
    shown = designPolys({ ...design, parts: design.parts.filter((p) => !SWAPS.includes(p.tag) && p.tag !== 'fender') });
    const add = (parts, alt) => {
      const q = designPolys({ parts });
      for (const k of ['paint', 'trim']) shown[k].push(...q[k].map((p) => ({ ...p, alt })));
    };
    if (SWAP_BODY[design.id]) {
      add(design.parts.filter((p) => p.tag === 'fender'), 'stock');
      add(SWAP_BODY[design.id], 'gtr');
    }
  }
  const all = [...polys.paint, ...polys.trim, ...polys.glass, ...polys.head, ...polys.tail, ...polys.grille, ...polys.kidney, ...polys.tailLens].flatMap((p) => p.pts);
  let nose = 2.1;
  let tail = -2.1;
  if (all.length) {
    nose = maxOf(all, 2);
    tail = minOf(all, 2);
  }
  const body = polys.paint.length ? polys.paint.flatMap((p) => p.pts) : all;
  // How wide the body is near a point along it (for the number boards on the doors).
  // The body measured across at z, by slicing its painted panels there: how wide it is, the
  // underside of its sides (sills, valances), its shoulder line and the top of the bonnet, roof or
  // boot along the middle. Body-kit parts sit on these.
  const tris = [];
  for (const p of polys.paint) for (let k = 1; k < p.pts.length - 1; k++) tris.push([p.pts[0], p.pts[k], p.pts[k + 1]]);
  const cut = new Map();
  const slice = (z) => {
    const pts = [];
    for (const t of tris) {
      for (let e = 0; e < 3; e++) {
        const a = t[e];
        const b = t[(e + 1) % 3];
        if ((a[2] - z) * (b[2] - z) > 0 || a[2] === b[2]) continue;
        const f = (z - a[2]) / (b[2] - a[2]);
        pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      }
    }
    return pts;
  };
  const section = (z) => {
    const key = Math.round(z * 100);
    if (cut.has(key)) return cut.get(key);
    let pts = slice(key / 100);
    for (let d = 0.03; !pts.length && d < 0.4; d += 0.03) pts = slice(key / 100 + (z > 0 ? -d : d)); // just past the ends: step back in
    let hw = 0;
    for (const [x] of pts) hw = Math.max(hw, Math.abs(x));
    if (!hw) hw = 0.8;
    const side = pts.filter(([x]) => Math.abs(x) > hw - 0.15);
    const mid = pts.filter(([x]) => Math.abs(x) < 0.35);
    const bottom = side.length ? minOf(side, 1) : 0.3;
    const belt = side.length ? maxOf(side, 1) : 0.8;
    const top = mid.length ? maxOf(mid, 1) : Math.max(belt, 0.8);
    const s = { hw, hwBelt: hw, bottom, belt, top, rub: Math.max(bottom + 0.02, 0.47) };
    cut.set(key, s);
    return s;
  };
  return {
    id: design.id,
    custom: true,
    swap,
    build: () => ({
      shell: { paint: shown.paint, cabinTop: [], trim: shown.trim },
      cabin: { paint: [], trim: [], glass: shown.glass },
      detail: { trim: [], tail: shown.tail, head: shown.head, grille: shown.grille, kidney: shown.kidney, tailLens: shown.tailLens, factoryWing: shown.wing, decals: shown.decals },
    }),
    // Round headlamps carried over from a stock body: centre, radius.
    lamps: [...polys.lamps.values()].map((L) => {
      // Its outline's bounding box: the centre and (half the width) the radius.
      const xs = L.pts.map((q) => q[0]);
      const ys = L.pts.map((q) => q[1]);
      const [x0, x1, y0, y1] = [minOf(xs), maxOf(xs), minOf(ys), maxOf(ys)];
      return [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0 + (y1 - y0)) / 4];
    }),
    lampZ: polys.lamps.size ? maxOf([...polys.lamps.values()].flatMap((L) => L.pts), 2) : undefined,
    section,
    nose,
    tail,
    plate: design.plate || { y: 0.45, z: tail - 0.012 }, // (design.plate: where the design has a spot for it)
    // The tailpipe: under the right of the tail, unless the design moves it (exhaust.x, game
    // coordinates) or asks for twin tips (exhaust.twin: the spacing between their centres).
    pipe: [design.exhaust?.x ?? -0.5, design.exhaust?.y ?? 0.27, tail + 0.1],
    pipeTwin: design.exhaust?.twin || 0,
    // exhaust.run: the pipe shown running forward under the car to the front wheels.
    pipeRun: !!design.exhaust?.run,
    // exhaust.hood: where the pipe comes out of a hood that has one (the EF Civic's exhaust
    // hood): the tailpipe goes, and the flames come out of there.
    hoodPipe: design.exhaust?.hood || null,
    // exhaust.tips: the design has its own tailpipes (the F355's four chrome tips): no pipe is
    // added, and the flames come out at this point.
    ownTips: design.exhaust?.tips || null,
    door: 0,
  };
}

// A plain car to start from: lower body, cabin, glass, lights, bumpers. Fits the E30's wheels.
export function starterParts() {
  // (Each a plain shape you can reshape corner by corner.)
  return [
    { type: 'box', p: [0, 0.6, 0], s: [1.62, 0.42, 4.25], r: [0, 0, 0], mat: 'paint' },
    { type: 'taper', p: [0, 1.06, -0.25], s: [1.5, 0.5, 2.3], r: [0, 0, 0], mat: 'paint', t: 0.8 },
    { type: 'wedge', p: [0, 1.06, 1.0], s: [1.44, 0.48, 0.5], r: [0, 0, 0], mat: 'glass' },
    { type: 'box', p: [0.6, 0.66, 2.135], s: [0.34, 0.14, 0.03], r: [0, 0, 0], mat: 'head', mirror: true },
    { type: 'box', p: [0.58, 0.68, -2.135], s: [0.36, 0.14, 0.03], r: [0, 0, 0], mat: 'tail', mirror: true },
    { type: 'box', p: [0, 0.42, 2.15], s: [1.66, 0.18, 0.1], r: [0, 0, 0], mat: 'black' },
    { type: 'box', p: [0, 0.42, -2.15], s: [1.66, 0.18, 0.1], r: [0, 0, 0], mat: 'black' },
  ];
}
