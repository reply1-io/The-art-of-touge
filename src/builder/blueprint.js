// BLUEPRINT: look at the car dead straight from the side, front, back or top, lay your own photo of
// that view over it, and drag the shapes' corners on to the photo. Also add corners to a shape's
// lines, take them away, or tap out a whole new shape corner by corner.
// A view only moves corners the two ways it shows, so lining up the side can't upset the widths.
import * as THREE from 'three';
import { baseMesh, localCorners, partMatrix, partMesh, copies, EXTRUDED } from '../render/shapes/custom.js';
import { lines, addCorner, removeCorner, crosses } from './cornerMesh.js';
import { makeBody, dressBody, outlineOf } from './carBody.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mm = (v) => Math.round(v * 1000) / 1000;
// R: which way across the screen goes, U: up it. The nose points left from the side and the top.
const VIEWS = {
  side: { R: [0, 0, -1], U: [0, 1, 0], out: [1, 0, 0], name: 'side' },
  front: { R: [1, 0, 0], U: [0, 1, 0], out: [0, 0, 1], name: 'front' },
  back: { R: [-1, 0, 0], U: [0, 1, 0], out: [0, 0, -1], name: 'back' },
  top: { R: [0, 0, -1], U: [-1, 0, 0], out: [0, 1, 0], name: 'top' },
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const GRAB = 24; // how near a corner a finger has to be, in screen pixels

// ---------- The photos, kept on this device with the car they belong to ----------
let dbp = null;
const openDb = () =>
  (dbp ??= new Promise((ok, fail) => {
    const r = indexedDB.open('touge-blueprints', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  }));
async function keepPhotos(id, data) {
  const tx = (await openDb()).transaction('photos', 'readwrite');
  tx.objectStore('photos').put(data, id);
  return new Promise((ok, fail) => {
    tx.oncomplete = ok;
    tx.onerror = tx.onabort = () => fail(tx.error);
  });
}
async function readPhotos(id) {
  const r = (await openDb()).transaction('photos').objectStore('photos').get(id);
  return new Promise((ok, fail) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}

// app: what the builder lends it (see the end of builder.js).
export function setupBlueprint(app) {
  const { renderer, toast } = app;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  const ray = new THREE.Raycaster();
  const over = document.createElement('canvas');
  over.id = 'bp-over';
  renderer.domElement.after(over);
  const x = over.getContext('2d');

  let on = false;
  let view = 'side';
  let tool = 'move';
  let through = true; // corners right behind each other move together
  let joined = true; // ...and so do the corners of other shapes that touch them
  let across = false; // a new side shape: right across the car, or a panel on both sides
  let alpha = 0.55;
  let photos = {};
  let photosOf = null; // the car these photos belong to
  const at = { h: 0, v: 0.65, k: 100 }; // what is in the middle of the clear part of the screen; pixels a metre
  let free = { x: 0, y: 0, w: 1, h: 1 };
  let part = null;
  let flip = false; // the picked shape's mirror copy is the one you tapped
  let spots = []; // its corners as seen on this view: { h, v, ids (nearest first) }
  let edges = [];
  let picked = []; // the picked corner(s)
  let draft = []; // a new shape's corners so far, [h, v]
  let magnify = null;

  const V = () => VIEWS[view];
  const flat = (p) => [dot(p, V().R), dot(p, V().U)];
  const solid = (h, v, depth = 0) => [0, 1, 2].map((i) => V().R[i] * h + V().U[i] * v + V().out[i] * depth);
  const mid = () => [free.x + free.w / 2, free.y + free.h / 2];
  const toScreen = ([h, v]) => [mid()[0] + (h - at.h) * at.k, mid()[1] - (v - at.v) * at.k];
  const fromScreen = ([sx, sy]) => [at.h + (sx - mid()[0]) / at.k, at.v - (sy - mid()[1]) / at.k];
  const design = () => app.design();

  // ---------- What is on the screen ----------
  function measure() {
    const W = innerWidth;
    const H = innerHeight;
    const top = $('top').getBoundingClientRect().bottom;
    const p = $('bpp').getBoundingClientRect();
    // The controls are along the bottom on an upright phone, down the right on its side.
    free = p.width < W * 0.8 ? { x: 0, y: top, w: p.left, h: H - top } : { x: 0, y: top, w: W, h: Math.max(60, p.top - top) };
  }
  function carBox() {
    const b = new THREE.Box3();
    for (const q of design().parts) if (!q.cut) for (const m of copies(q)) for (const c of partMesh(q, m).verts) b.expandByPoint(new THREE.Vector3(...c));
    if (b.isEmpty()) b.set(new THREE.Vector3(-0.8, 0, -2.1), new THREE.Vector3(0.8, 1.4, 2.1));
    b.min.y = Math.min(0, b.min.y);
    return b;
  }
  function fit() {
    measure();
    const b = carBox();
    const [p, q] = [flat(b.min.toArray()), flat(b.max.toArray())];
    at.h = (p[0] + q[0]) / 2;
    at.v = (p[1] + q[1]) / 2;
    at.k = Math.min((free.w - 36) / Math.abs(p[0] - q[0]), (free.h - 36) / Math.abs(p[1] - q[1]));
  }
  function aimCamera() {
    const [cx, cy] = mid();
    const { R, U, out } = V();
    camera.left = -cx / at.k;
    camera.right = (innerWidth - cx) / at.k;
    camera.top = cy / at.k;
    camera.bottom = (cy - innerHeight) / at.k;
    camera.position.set(...solid(at.h, at.v, 20));
    camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...R), new THREE.Vector3(...U), new THREE.Vector3(...out)));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  // The picked shape's corners and lines, after anything changed.
  function refresh() {
    if (!on) return;
    const next = design().parts[app.selected()] || null;
    if (!next || !part || app.selected() !== part.i || next.type !== part.type) picked = [];
    spots = [];
    edges = [];
    part = null;
    if (next) {
      part = { i: app.selected(), type: next.type };
      if (flip && copies(next).length < 2) flip = false;
      const mesh = partMesh(next, flip);
      picked = picked.filter((i) => i < mesh.verts.length);
      edges = lines(mesh);
      const used = new Set(edges.flat());
      const by = new Map();
      const near = V().out;
      // From the side you look at the +x copy, whichever one is picked.
      const s = view === 'side' && copies(next).length > 1 && mesh.verts.reduce((a, p) => a + p[0], 0) < 0 ? -1 : 1;
      // (the corners on the shape's lines, then any in the middle of a flat side right behind them,
      // so nothing is left behind when they move)
      for (const i of [...used, ...new Set(mesh.faces.flat().filter((n) => !used.has(n)))]) {
        const f = flat(mesh.verts[i]);
        const key = `${Math.round(f[0] * 500)},${Math.round(f[1] * 500)}`;
        if (!by.has(key) && !used.has(i)) continue;
        if (!by.has(key)) by.set(key, { h: f[0], v: f[1], ids: [], d: [] });
        by.get(key).ids.push(i);
      }
      for (const q of by.values()) q.ids.sort((a, b) => (dot(mesh.verts[b], near) - dot(mesh.verts[a], near)) * s);
      spots = [...by.values()];
      // Lines that fall right on top of each other are drawn once (the nearest).
      const one = new Map();
      for (const [a, b] of edges) {
        const [p, q] = [flat(mesh.verts[a]), flat(mesh.verts[b])];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) <= 0.002) continue;
        const key = [p, q].map((c) => c.map((n) => Math.round(n * 1000)).join()).sort().join(';');
        const d = (dot(mesh.verts[a], near) + dot(mesh.verts[b], near)) * s;
        if (!one.has(key) || one.get(key).d < d) one.set(key, { a, b, p, q, d });
      }
      edges = [...one.values()];
    }
    controls();
  }
  // The corners to draw and grab: where they are too tight to tell apart, one for each spot (zoom in
  // for the rest).
  function shownSpots() {
    const seen = new Set();
    const out = [];
    for (const q of spots) {
      const s = toScreen([q.h, q.v]);
      const isPicked = q.ids.some((i) => picked.includes(i));
      const key = `${Math.round(s[0] / 9)},${Math.round(s[1] / 9)}`;
      if (spots.length > 60 && !isPicked && seen.has(key)) continue;
      seen.add(key);
      out.push({ ...q, s, isPicked });
    }
    return out;
  }
  const nearest = (list, p, r) => {
    let best = null;
    for (const q of list) {
      const d = Math.hypot(q.s[0] - p[0], q.s[1] - p[1]);
      if (d < r && (!best || d < best.d)) best = { ...q, d };
    }
    return best;
  };
  function nearLine(p, r) {
    let best = null;
    for (const e of edges) {
      const [a, b] = [toScreen(e.p), toScreen(e.q)];
      const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
      if (l < 100) continue;
      const u = clamp(((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l, 0.02, 0.98);
      const d = Math.hypot(a[0] + (b[0] - a[0]) * u - p[0], a[1] + (b[1] - a[1]) * u - p[1]);
      if (d < r && (!best || d < best.d)) best = { d, e, u };
    }
    return best;
  }
  // The shapes under a point, nearest first.
  function under(p) {
    aimCamera();
    ray.setFromCamera(new THREE.Vector2((p[0] / innerWidth) * 2 - 1, 1 - (p[1] / innerHeight) * 2), camera);
    return ray.intersectObjects(app.shapes().children);
  }

  // ---------- Changing the shape ----------
  // Turns the picked shape into one with corners of its own that can be added to.
  function ownMesh(q) {
    const base = baseMesh(q);
    return { verts: localCorners(q).map((v) => [...v]), faces: base.faces.map((f) => [...f]), meta: q.type === 'mesh' && q.m?.meta?.length ? base.meta.map((m) => ({ bucket: m.bucket, color: m.color })) : [] };
  }
  function putMesh(q, mesh) {
    // (only the corners still in use)
    const index = new Map();
    const v = [];
    const f = mesh.faces.flat().map((i) => {
      if (!index.has(i)) {
        index.set(i, index.size);
        v.push(...mesh.verts[i].map((n) => +n.toFixed(5)));
      }
      return index.get(i);
    });
    if (EXTRUDED(q)) delete q.bevel;
    for (const k of ['edits', 'o', 'h', 'view', 'bev', 't', 'd']) delete q[k];
    q.type = 'mesh';
    q.m = { id: Math.random().toString(36).slice(2, 10), v, f, meta: mesh.meta };
  }
  // Where a corner in the shape's own space is on the view.
  function flatOf(q) {
    const m = partMatrix(q, flip);
    const t = new THREE.Vector3();
    return (c) => flat(t.set(...c).applyMatrix4(m).toArray());
  }
  const pickAt = (spot) => {
    const f = spots.map((q) => ({ q, d: Math.hypot(q.h - spot[0], q.v - spot[1]) })).sort((a, b) => a.d - b.d)[0];
    picked = f && f.d < 0.006 ? (through ? [...f.q.ids] : [f.q.ids[0]]) : [];
  };
  // SYMMETRY for a shape that reaches across the car: the same on the other half.
  const twinSpot = (q) => view !== 'side' && app.shapeOpts.sym && copies(q).length < 2;
  function tapAdd(p) {
    const q = design().parts[app.selected()];
    if (!q) return pickShape(p);
    if (nearest(shownSpots(), p, 10)) return toast('There is already a corner there');
    const hit = nearLine(p, 22);
    if (!hit) return pickShape(p, 'Tap on one of the white lines to add a corner');
    if (q.type === 'stock') return toast('This is a stock body piece: its corners can be moved, not added');
    app.remember();
    const mesh = ownMesh(q);
    const fl = flatOf(q);
    const { e, u } = hit;
    const spot = [e.p[0] + (e.q[0] - e.p[0]) * u, e.p[1] + (e.q[1] - e.p[1]) * u];
    addCorner(mesh, fl, [e.a, e.b], u, through);
    if (twinSpot(q)) {
      const axis = view === 'top' ? 1 : 0;
      const m = (c) => c.map((n, i) => (i === axis ? -n : n));
      const [P, Q, S] = [m(e.p), m(e.q), m(spot)];
      if (Math.abs(spot[axis]) > 0.004) {
        // The line it mirrors to, as the shape is now.
        const l = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
        for (const [a, b] of lines(mesh)) {
          const [A, B] = [fl(mesh.verts[a]), fl(mesh.verts[b])];
          const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
          if (L < 0.004 || Math.abs((B[0] - A[0]) * (Q[1] - P[1]) - (B[1] - A[1]) * (Q[0] - P[0])) / (L * l) > 0.01) continue;
          const t = ((S[0] - A[0]) * (B[0] - A[0]) + (S[1] - A[1]) * (B[1] - A[1])) / (L * L);
          if (t < 0.002 || t > 0.998 || Math.hypot(A[0] + (B[0] - A[0]) * t - S[0], A[1] + (B[1] - A[1]) * t - S[1]) > 0.002) continue;
          addCorner(mesh, fl, [a, b], t, through);
          break;
        }
      }
    }
    putMesh(q, mesh);
    part = { i: app.selected(), type: 'mesh' };
    app.rebuild();
    pickAt(spot);
    controls();
  }
  function tapErase(p) {
    const q = design().parts[app.selected()];
    if (!q) return pickShape(p);
    const hit = nearest(shownSpots(), p, GRAB);
    if (!hit) return pickShape(p, 'Tap a corner to take it away');
    if (q.type === 'stock') return toast('This is a stock body piece: its corners can be moved, not taken away');
    const mesh = ownMesh(q);
    const fl = flatOf(q);
    if (!removeCorner(mesh, fl, through ? hit.ids : [hit.ids[0]])) return toast('The shape needs that corner');
    const axis = view === 'top' ? 1 : 0;
    const spot = [hit.h, hit.v];
    if (twinSpot(q) && Math.abs(spot[axis]) > 0.004) {
      const S = spot.map((n, i) => (i === axis ? -n : n));
      const used = new Set(mesh.faces.flat());
      const ids = [...used].filter((i) => {
        const f = fl(mesh.verts[i]);
        return Math.hypot(f[0] - S[0], f[1] - S[1]) < 0.002;
      });
      if (ids.length) removeCorner(mesh, fl, through ? ids : ids.slice(0, 1));
    }
    if (mesh.faces.length < 4) return toast('The shape needs that corner');
    app.remember();
    picked = [];
    putMesh(q, mesh);
    app.rebuild();
  }
  let lastTap = null;
  function pickShape(p, miss) {
    const hits = under(p);
    const order = [...new Map(hits.map((h) => [h.object.userData.part, h.object.userData])).values()];
    if (!order.length) {
      if (miss && app.selected() >= 0) return toast(miss);
      flip = false;
      return app.select(-1);
    }
    // Tap the same place again for the shape behind.
    const again = lastTap && Math.hypot(lastTap[0] - p[0], lastTap[1] - p[1]) < 14;
    lastTap = p;
    const now = order.findIndex((o) => o.part === app.selected());
    const pick = again && now >= 0 ? order[(now + 1) % order.length] : order[0];
    flip = !!pick.mirrored;
    picked = [];
    app.select(pick.part);
  }

  // ---------- Dragging a corner ----------
  function startCorner() {
    const i = app.selected();
    const q = design().parts[i];
    app.remember();
    if (EXTRUDED(q) && q.bevel > 0) {
      // (a bevelled fender or sketch ignores corner moves until its bevel is made part of it)
      const spot = flat(partMesh(q, flip).verts[picked[0]]);
      putMesh(q, ownMesh(q));
      part = { i, type: 'mesh' };
      refresh();
      pickAt(spot);
      if (!picked.length) return null;
    }
    const verts = partMesh(q, flip).verts;
    const hold = picked.map((k) => verts[k]);
    const twin = copies(q).length > 1;
    const sym = app.shapeOpts.sym;
    const R = app.shapeOpts.soft;
    const near = (v, list, s) => {
      let d = Infinity;
      for (const c of list) d = Math.min(d, Math.hypot(v[0] - c[0] * s, v[1] - c[1], v[2] - c[2]));
      return d < 0.0015 ? 1 : R > 0 && d < R ? (1 - (d / R) ** 2) ** 2 : 0;
    };
    const targets = [];
    design().parts.forEach((o, j) => {
      const self = j === i;
      if (!self && (o.cut || (!joined && !sym) || (EXTRUDED(o) && o.bevel > 0))) return;
      const own = partMesh(o, self && flip).verts;
      const move = [];
      own.forEach((v, n) => {
        let w = self ? (picked.includes(n) ? 1 : R > 0 ? near(v, hold, 1) : 0) : joined ? near(v, hold, 1) : 0;
        // With "together" off, a corner that only sits right behind stays put.
        if (self && !through && w === 1 && !picked.includes(n)) w = 0;
        const m = (self ? sym && !twin : sym || (twin && joined)) ? near(v, hold, -1) : 0;
        if (w > 0 || m > 0) move.push([n, w, m]);
      });
      if (move.length) targets.push({ o, move, edits0: structuredClone(o.edits || {}), back: new THREE.Matrix3().setFromMatrix4(partMatrix(o, self && flip)).invert() });
    });
    return { spot0: flat(hold[0]), targets };
  }
  function moveCorner(g) {
    let h = g.c.spot0[0] + (g.p[0] - g.s[0]) / at.k;
    let v = g.c.spot0[1] - (g.p[1] - g.s[1]) / at.k;
    // SNAP: on to another corner of this shape that is up, down or right there.
    if (app.snapOn()) {
      const reach = 6 / at.k;
      let [bh, bv] = [reach, reach];
      const [h0, v0] = [h, v];
      for (const q of g.others) {
        if (Math.abs(q[0] - h0) < bh) [bh, h] = [Math.abs(q[0] - h0), q[0]];
        if (Math.abs(q[1] - v0) < bv) [bv, v] = [Math.abs(q[1] - v0), q[1]];
      }
    }
    if (view !== 'top') v = Math.max(-0.1, v);
    const d = new THREE.Vector3(...solid(h - g.c.spot0[0], v - g.c.spot0[1]));
    const m = new THREE.Vector3(-d.x, d.y, d.z);
    const t = new THREE.Vector3();
    for (const { o, move, edits0, back } of g.c.targets) {
      const edits = { ...edits0 };
      for (const [n, w, wm] of move) {
        t.set(0, 0, 0).addScaledVector(d, w).addScaledVector(m, wm).divideScalar(Math.max(1, w + wm)).applyMatrix3(back);
        const e = edits0[n] || [0, 0, 0];
        const to = [e[0] + t.x, e[1] + t.y, e[2] + t.z].map((c) => Math.round(c * 1e5) / 1e5);
        if (to.some((c) => c)) edits[n] = to;
        else delete edits[n];
      }
      if (Object.keys(edits).length) o.edits = edits;
      else delete o.edits;
    }
    magnify = toScreen([h, v]);
    app.rebuild(true);
  }

  // ---------- A new shape, tapped out corner by corner ----------
  function snapPoint(p) {
    if (app.snapOn()) {
      let best = null;
      for (const q of design().parts) {
        if (q.cut) continue;
        for (const c of partMesh(q).verts)
          for (const s of copies(q).length > 1 ? [1, -1] : [1]) {
            const f = flat([c[0] * s, c[1], c[2]]);
            const t = toScreen(f);
            const d = Math.hypot(t[0] - p[0], t[1] - p[1]);
            if (d < 9 && (!best || d < best.d)) best = { d, f };
          }
      }
      if (best) return best.f;
    }
    return fromScreen(p);
  }
  function tapShape(p) {
    const hit = nearest(draft.map((c, i) => ({ s: toScreen(c), i })), p, 20);
    if (hit?.i === 0 && draft.length > 2) return finishShape();
    if (hit) return toast(hit.i ? 'Tap the first corner (the red one) to close the shape' : 'Add at least 3 corners');
    if (draft.length >= 150) return toast('150 corners is the most one shape can have');
    // On a line already drawn: a corner in the middle of it.
    for (let i = 0; i + 1 < draft.length; i++) {
      const [a, b] = [toScreen(draft[i]), toScreen(draft[i + 1])];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const u = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l);
      if (u > 0.05 && u < 0.95 && Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l < 9) {
        draft.splice(i + 1, 0, fromScreen(p));
        return controls();
      }
    }
    draft.push(snapPoint(p));
    controls();
  }
  function finishShape() {
    if (draft.length < 3) return toast('Tap at least 3 corners first');
    if (crosses(draft)) return toast('Two of its lines cross: drag a corner so they don’t');
    const hs = draft.map((c) => c[0]);
    const vs = draft.map((c) => c[1]);
    const c = [(Math.min(...hs) + Math.max(...hs)) / 2, (Math.min(...vs) + Math.max(...vs)) / 2];
    if (Math.max(...hs) - Math.min(...hs) < 0.005 || Math.max(...vs) - Math.min(...vs) < 0.005) return toast('That shape has no size to it');
    // It sits on whatever part of the car it was drawn over.
    const box = carBox();
    const [lo, hi] = [box.min.toArray(), box.max.toArray()];
    const a = V().out.findIndex((n) => n);
    const s = V().out[a];
    const hit = under(toScreen(c)).find((o) => !design().parts[o.object.userData.part]?.cut);
    const wide = view === 'side' && across;
    const deep = wide ? Math.max(0.2, hi[0] - lo[0]) : 0.1;
    const face = hit ? hit.point.getComponent(a) : view === 'side' ? 0.8 : s > 0 ? hi[a] : lo[a];
    const p = solid(...c);
    p[a] = wide ? 0 : face;
    const kind = view === 'back' ? 'front' : view;
    const own = (w) => (kind === 'side' ? [w[2] - p[2], w[1] - p[1]] : kind === 'top' ? [w[0] - p[0], w[2] - p[2]] : [w[0] - p[0], w[1] - p[1]]).map(mm);
    const o = draft.map((q) => own(solid(...q)));
    app.remember();
    const twin = view === 'side' ? !wide : app.shapeOpts.sym && Math.min(...o.map((q) => q[0] + p[0])) * Math.max(...o.map((q) => q[0] + p[0])) >= -1e-4;
    design().parts.push({ type: 'sketch', bp: view, view: kind, o, p: p.map(mm), s: [0, 1, 2].map((i) => (i === a ? mm(deep) : 1)), r: [0, 0, 0], mat: 'paint', d: 1, ...(twin ? { mirror: true } : { nosym: true }), ...app.cutKind() });
    draft = [];
    flip = false;
    setTool('move');
    app.rebuild();
    app.select(design().parts.length - 1);
    const got = outlines();
    const left = SIDES.filter((v) => !got[v]);
    toast(!got[view] ? 'Shape made: drag its corners to fit' : left.length ? `Got the ${V().name}. Still to draw: ${left.join(', ')}` : 'You have all four sides: tap MAKE CAR');
  }

  // ---------- MAKE CAR: the outlines from all four views into one solid body ----------
  const SIDES = ['side', 'front', 'back', 'top'];
  // How each view's outline is handed to makeBody.
  const SEEN = {
    side: [(v) => [-v[2], v[1]], ([h, v]) => [-h, v]],
    front: [(v) => [v[0], v[1]], (q) => q],
    back: [(v) => [-v[0], v[1]], (q) => q],
    top: [(v) => [-v[2], -v[0]], ([h, v]) => [-h, v]],
  };
  // The biggest shape drawn from each view. One that is only a panel (a bonnet, a bumper) doesn't count.
  function outlines() {
    const best = {};
    const old = design().made?.shapes || {};
    const look = (q, i, kept) => {
      if (q.cut || (q.type !== 'sketch' && q.type !== 'mesh') || (q.name && !q.bp)) return;
      const mesh = partMesh(q);
      const size = [0, 1, 2].map((k) => Math.max(...mesh.verts.map((v) => v[k])) - Math.min(...mesh.verts.map((v) => v[k])));
      // (one with corners added may have forgotten its view: go by which way it is flat)
      let way = q.bp || q.view || (size[2] < 0.35 && size[0] > 0.6 ? 'front' : size[1] < 0.35 && size[2] > 1.5 ? 'top' : size[2] > 1.5 && size[1] > 0.5 ? 'side' : null);
      if (way === 'front' && q.p[2] < 0) way = 'back';
      if (!SEEN[way]) return;
      const pts = outlineOf(mesh, SEEN[way][0]).map(SEEN[way][1]);
      if (pts.length < 3) return;
      const big = Math.abs(pts.reduce((s, a, k) => s + a[0] * pts[(k + 1) % pts.length][1] - pts[(k + 1) % pts.length][0] * a[1], 0) / 2);
      const rank = kept ? 0 : q.bp || q.type === 'sketch' ? 2 : 1;
      const was = best[way];
      if (!was || rank > was.rank || (rank === was.rank && big > was.big)) best[way] = { i, q, pts, big, rank };
    };
    // Drawn on the car now, or else the ones the last MAKE CAR used.
    design().parts.forEach((q, i) => look(q, i, false));
    const long = (l, k) => Math.max(...l.map((p) => p[k])) - Math.min(...l.map((p) => p[k]));
    const whole = () => {
      if (!best.side) return;
      for (const v of ['front', 'back']) if (best[v] && (long(best[v].pts, 1) < long(best.side.pts, 1) * 0.6 || long(best[v].pts, 0) < 0.5)) delete best[v];
      if (best.top && long(best.top.pts, 0) < long(best.side.pts, 0) * 0.6) delete best.top;
    };
    if (!best.side && old.side) look(old.side, -1, true);
    whole();
    for (const v of ['front', 'back', 'top']) if (!best[v] && old[v]) look(old[v], -1, true);
    // A car made before the drawings were kept: read them back off its body.
    const body = design().parts.find((q) => q.name === 'Body');
    if (body && !design().made) for (const v of ['side', 'front']) if (!best[v]) {
      const pts = outlineOf(partMesh(body), SEEN[v][0]).map(SEEN[v][1]);
      if (pts.length > 2) best[v] = { i: -1, pts, body: true };
    }
    return best;
  }
  const MADE = ['Body', 'Side window', 'Windscreen', 'Rear window', 'Headlight', 'Taillight', 'Wheel well'];
  function makeCar() {
    if (tool === 'shape' && draft.length) return toast('Finish the shape you are drawing first');
    const got = outlines();
    if (!got.side) return toast('Draw the whole car from the SIDE first, with SHAPE');
    if (!got.front && !got.back) return toast('Now draw the whole car from the FRONT, with SHAPE');
    const used = new Set(Object.values(got).map((o) => o.i));
    const again = design().parts.some((q) => q.name === 'Body');
    const rest = design().parts.filter((q, i) => !used.has(i) && !(again && MADE.includes(q.name)));
    const left = SIDES.filter((v) => !got[v]);
    const say = [];
    if (left.length) say.push(`Not drawn yet: <strong>${left.join(' and ').toUpperCase()}</strong>. You can make the car now and add ${left.length > 1 ? 'them' : 'it'} later: draw ${left.length > 1 ? 'them' : 'it'}, then tap MAKE CAR again.`);
    if (again) say.push('This makes the body, windows and lights again, so changes you made to those are replaced.');
    if (rest.length) say.push(`There ${rest.length === 1 ? 'is 1 other shape' : `are ${rest.length} other shapes`} on this car.`);
    if (!say.length) return build([]);
    app.ask(say.join('</p><p>'), rest.length ? [['JUST THE NEW CAR', () => build([])], ['KEEP THE OTHERS TOO', () => build(rest)]] : [['MAKE IT', () => build([])]]);
    function build(keep) {
      const W = app.axles();
      const body = makeBody({ side: got.side.pts, front: got.front?.pts, back: got.back?.pts, top: got.top?.pts, wheels: [{ z: W.fz, r: W.r }, { z: W.rz, r: W.r }] });
      if (!body?.faces.length) return toast('Those shapes don’t line up into a car');
      app.remember();
      const solidPart = (name, verts, faces, more) => {
        const [lo, hi] = [0, 1, 2].map((k) => verts.map((v) => v[k])).reduce(([a, b], c) => [[...a, Math.min(...c)], [...b, Math.max(...c)]], [[], []]);
        const p = lo.map((v, k) => mm((v + hi[k]) / 2));
        const q = { p, s: [1, 1, 1], r: [0, 0, 0], ...more, name };
        putMesh(q, { verts: verts.map((v) => v.map((n, k) => n - p[k])), faces, meta: [] });
        return q;
      };
      const parts = [solidPart('Body', body.verts, body.faces, { mat: 'paint', nosym: true })];
      const { sheets, boxes } = dressBody(body);
      for (const { name, mat, mirror, quads } of sheets) parts.push(solidPart(name, quads.flat(), quads.flatMap((_, k) => [[k * 4, k * 4 + 1, k * 4 + 2], [k * 4, k * 4 + 2, k * 4 + 3]]), { mat, ...(mirror ? { mirror: true } : { nosym: true }) }));
      for (const b of boxes) parts.push({ type: 'box', d: 1, r: [0, 0, 0], ...b, p: b.p.map(mm) });
      // The wheels sit just inside the body, with something dark behind them.
      // (unless you set how wide apart they are yourself)
      const track = (z) => mm(clamp(2 * (Math.min(body.half(W.r * 1.9, z - 0.2), body.half(W.r * 1.9, z + 0.2)) - 0.125), 1, 2));
      const auto = { ft: track(W.fz), rt: track(W.rz) };
      const own = { ...(design().wheels || {}) };
      for (const k of ['ft', 'rt']) if (again || own[k] === design().made?.[k]) delete own[k];
      design().wheels = { ...auto, ...own };
      design().made = { ...auto, shapes: Object.fromEntries(Object.entries(got).filter(([, o]) => o.q).map(([v, o]) => [v, structuredClone({ ...o.q, bp: v })])) };
      for (const { z0, z1, y0, y1 } of body.wells) {
        const z = (z0 + z1) / 2;
        const wide = Math.min(z > (body.nose + body.tail) / 2 ? design().wheels.ft : design().wheels.rt, 2 * body.half(0.3, z)) - 0.28;
        if (y1 - y0 > 0.05) parts.push({ type: 'box', d: 1, name: 'Wheel well', mat: 'black', nosym: true, p: [0, mm((y0 + y1) / 2), mm(z)], s: [mm(wide), mm(y1 - y0), mm(z1 - z0)], r: [0, 0, 0] });
      }
      design().parts = [...keep, ...parts];
      app.wheelsMoved();
      app.select(-1);
      app.rebuild();
      open(false);
      app.show3d();
      toast('That’s your car. UNDO goes back to your drawings');
    }
  }

  // ---------- Fingers: one moves a corner (or the view), two always zoom ----------
  const pts = new Map();
  let g = null;
  const spread = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.max(30, Math.hypot(a[0] - b[0], a[1] - b[1])), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
  };
  function wheelHandles() {
    if (tool !== 'move' || !app.wheelsShown() || view === 'top') return [];
    const W = app.axles();
    if (view === 'side') return [['fz', -W.fz], ['rz', -W.rz]].map(([k, h]) => ({ k, s: toScreen([h, W.r]) }));
    const front = view === 'front';
    return [{ k: front ? 'ft' : 'rt', s: toScreen([(front ? W.ft : W.rt) / 2, W.r]) }];
  }
  function finish() {
    const was = g;
    g = null;
    magnify = null;
    if (!was?.moved) return;
    if (was.t === 'corner') {
      if (was.dirty) moveCorner(was);
      magnify = null;
      app.rebuild();
    }
    if (was.t === 'photo') savePhotos();
    if (was.t === 'draft') controls();
  }
  over.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.isPrimary && pts.size) {
      pts.clear();
      finish();
    }
    try {
      over.setPointerCapture(e.pointerId);
    } catch {}
    if (pts.size && g?.moved && g.t !== 'view' && g.t !== 'photo') return; // a palm, mid-drag
    const p = [e.clientX, e.clientY];
    pts.set(e.pointerId, p);
    if (pts.size === 2) {
      finish();
      g = { t: 'pinch', ...spread() };
      return;
    }
    if (pts.size > 2) return;
    g = { t: 'view', s: p, l: p, p };
    if (tool === 'photo' && photos[view]) g.t = 'photo';
    if (tool === 'shape') {
      const hit = nearest(draft.map((c, i) => ({ s: toScreen(c), i })), p, GRAB);
      if (hit) Object.assign(g, { t: 'draft', i: hit.i, c0: draft[hit.i] });
    }
    if (tool === 'move') {
      const hit = nearest(shownSpots(), p, GRAB);
      const wh = nearest(wheelHandles(), p, GRAB);
      if (wh && !hit && !picked.length) Object.assign(g, { t: 'wheel', k: wh.k });
      else if (hit && !(picked.length && hit.isPicked)) {
        // (a picked corner under your finger wins over its neighbours)
        const mine = picked.length && nearest(shownSpots().filter((q) => q.isPicked), p, GRAB);
        Object.assign(g, { t: 'corner', ids: mine ? picked : through ? hit.ids : [hit.ids[0]] });
      } else if (picked.length) Object.assign(g, { t: 'corner', ids: picked });
    }
  });
  over.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    const p = [e.clientX, e.clientY];
    pts.set(e.pointerId, p);
    if (g.t === 'pinch') {
      if (pts.size < 2) return;
      const n = spread();
      const f = clamp(n.d / g.d, 0.7, 1.4);
      const a = fromScreen(g.m);
      const ph = tool === 'photo' && photos[view];
      if (ph) {
        const b = fromScreen(n.m);
        const w = clamp(ph.w * f, 0.5, 40);
        ph.h = b[0] + ((ph.h - a[0]) * w) / ph.w;
        ph.v = b[1] + ((ph.v - a[1]) * w) / ph.w;
        ph.w = w;
        savePhotos();
      } else {
        zoomAt(g.m, f);
        at.h -= (n.m[0] - g.m[0]) / at.k;
        at.v += (n.m[1] - g.m[1]) / at.k;
      }
      Object.assign(g, n);
      return;
    }
    if (!g.moved) {
      if (Math.hypot(p[0] - g.s[0], p[1] - g.s[1]) < 7) return;
      g.moved = true;
      if (g.t === 'corner') {
        picked = [...g.ids];
        g.c = startCorner();
        if (!g.c) g.t = 'view';
        else g.others = spots.filter((q) => !q.ids.some((i) => picked.includes(i))).map((q) => [q.h, q.v]);
        controls();
      }
      if (g.t === 'wheel') app.remember();
    }
    const d = [(p[0] - g.l[0]) / at.k, (p[1] - g.l[1]) / at.k];
    if (g.t === 'view') {
      at.h = clamp(at.h - d[0], -4, 4);
      at.v = clamp(at.v + d[1], -4, 4);
    } else if (g.t === 'photo') {
      photos[view].h += d[0];
      photos[view].v -= d[1];
    } else if (g.t === 'draft') {
      draft[g.i] = [g.c0[0] + (p[0] - g.s[0]) / at.k, g.c0[1] - (p[1] - g.s[1]) / at.k];
      magnify = toScreen(draft[g.i]);
    } else if (g.t === 'wheel') {
      const h = fromScreen(p)[0];
      app.setWheel(g.k, g.k.endsWith('t') ? Math.abs(h) * 2 : -h);
    } else if (g.t === 'corner') g.dirty = true; // (moved once a frame, in draw)
    g.l = g.p = p;
  });
  const lift = (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (!g) return;
    if (g.t === 'pinch') {
      const l = [...pts.values()][0];
      g = l && tool !== 'photo' ? { t: 'view', s: l, l, p: l, moved: true } : null;
      return;
    }
    const tapped = !g.moved && e.type === 'pointerup';
    finish();
    if (tapped) tap(p);
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) over.addEventListener(n, lift);
  for (const n of ['touchstart', 'touchmove']) over.addEventListener(n, (e) => e.cancelable && e.preventDefault(), { passive: false });
  over.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const f = Math.exp(-e.deltaY * 0.001);
      if (tool === 'photo' && photos[view]) {
        photos[view].w = clamp(photos[view].w * f, 0.5, 40);
        savePhotos();
      } else zoomAt([e.clientX, e.clientY], f);
    },
    { passive: false },
  );
  function zoomAt(p, f) {
    const a = fromScreen(p);
    at.k = clamp(at.k * f, 25, 4000);
    const b = fromScreen(p);
    at.h += a[0] - b[0];
    at.v += a[1] - b[1];
  }
  function tap(p) {
    if (tool === 'photo') return;
    if (tool === 'add') return tapAdd(p);
    if (tool === 'erase') return tapErase(p);
    if (tool === 'shape') return tapShape(p);
    const hit = nearest(shownSpots(), p, GRAB);
    if (hit) {
      if (through) picked = [...hit.ids];
      else {
        // One at a time: tap again for the one behind.
        const k = hit.ids.indexOf(picked[0]);
        picked = [hit.ids[(k + 1) % hit.ids.length]];
      }
      return controls();
    }
    if (picked.length) {
      picked = [];
      return controls();
    }
    pickShape(p);
  }

  // ---------- Photos ----------
  let saving = 0;
  function savePhotos() {
    clearTimeout(saving);
    const id = design().id;
    saving = setTimeout(() => {
      const data = { alpha, photos: Object.fromEntries(Object.entries(photos).map(([v, q]) => [v, { h: q.h, v: q.v, w: q.w, rot: q.rot, flip: q.flip, url: q.url }])) };
      keepPhotos(id, data).catch(() => toast('Your phone would not keep the photo: it stays only until you close this page'));
    }, 400);
  }
  const loadImage = (url) =>
    new Promise((ok, fail) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = fail;
      im.src = url;
    });
  // Each car has its own photos.
  async function syncPhotos() {
    const id = design().id;
    if (photosOf === id) return;
    photosOf = id;
    photos = {};
    draft = [];
    controls();
    try {
      const was = await readPhotos(id);
      if (!was || photosOf !== id) return;
      const got = {};
      for (const [v, q] of Object.entries(was.photos || {})) if (VIEWS[v]) got[v] = { ...q, img: await loadImage(q.url) };
      if (photosOf !== id) return;
      photos = { ...got, ...photos };
      if (was.alpha >= 0) alpha = was.alpha;
      controls();
    } catch {
      // No photos then.
    }
  }
  $('bp-file').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const v = view;
    const id = design().id;
    const src = URL.createObjectURL(file);
    try {
      const im = await loadImage(src);
      const s = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * s));
      c.height = Math.max(1, Math.round(im.naturalHeight * s));
      const cx = c.getContext('2d');
      cx.fillStyle = '#fff';
      cx.fillRect(0, 0, c.width, c.height);
      cx.drawImage(im, 0, 0, c.width, c.height);
      if (design().id !== id) return;
      // About the size of the car to start with.
      const b = carBox();
      const [p, q] = [b.min.toArray(), b.max.toArray()].map((n) => [dot(n, VIEWS[v].R), dot(n, VIEWS[v].U)]);
      photos[v] = { img: c, url: c.toDataURL('image/jpeg', 0.85), h: (p[0] + q[0]) / 2, v: (p[1] + q[1]) / 2, w: Math.abs(p[0] - q[0]) / 0.85, rot: 0, flip: false };
      savePhotos();
      if (view === v) setTool('photo');
    } catch {
      toast('Couldn’t open that picture. Try a JPEG or PNG');
    } finally {
      URL.revokeObjectURL(src);
    }
  };

  // ---------- Drawing it ----------
  function line(a, b) {
    x.moveTo(...a);
    x.lineTo(...b);
  }
  function blob(s, r, fill, edge = '#14161a', w = 1.5) {
    x.beginPath();
    x.arc(s[0], s[1], r, 0, 7);
    x.fillStyle = fill;
    x.fill();
    x.lineWidth = w;
    x.strokeStyle = edge;
    x.stroke();
  }
  function drawOver() {
    const r = Math.min(2, devicePixelRatio || 1);
    const [W, H] = [innerWidth, innerHeight];
    if (over.width !== Math.round(W * r) || over.height !== Math.round(H * r)) {
      over.width = Math.round(W * r);
      over.height = Math.round(H * r);
    }
    x.setTransform(r, 0, 0, r, 0, 0);
    x.clearRect(0, 0, W, H);
    const ph = photos[view];
    if (ph) {
      const s = toScreen([ph.h, ph.v]);
      const w = ph.w * at.k;
      const h = (w * ph.img.height) / ph.img.width;
      x.save();
      x.globalAlpha = alpha;
      x.translate(...s);
      x.rotate((ph.rot * Math.PI) / 180);
      x.scale(ph.flip ? -1 : 1, 1);
      x.drawImage(ph.img, -w / 2, -h / 2, w, h);
      x.restore();
    }
    // Where the ground is, and the middle of the car.
    x.lineWidth = 1;
    x.strokeStyle = '#ffffff70';
    x.setLineDash([6, 6]);
    x.beginPath();
    const o = toScreen([0, 0]);
    line([0, o[1]], [W, o[1]]);
    if (view === 'front' || view === 'back') line([o[0], 0], [o[0], H]);
    x.stroke();
    x.setLineDash([]);
    if (tool !== 'photo') {
      x.beginPath();
      for (const e of edges) line(toScreen(e.p), toScreen(e.q));
      x.lineWidth = 3.5;
      x.strokeStyle = '#0009';
      x.stroke();
      x.lineWidth = 1.5;
      x.strokeStyle = '#fff';
      x.stroke();
    }
    if (tool === 'shape') {
      x.beginPath();
      draft.forEach((c, i) => (i ? x.lineTo(...toScreen(c)) : x.moveTo(...toScreen(c))));
      if (draft.length > 2) {
        x.closePath();
        x.fillStyle = '#e8a33a40';
        x.fill();
      }
      x.lineWidth = 2;
      x.strokeStyle = '#e8a33a';
      x.stroke();
      draft.forEach((c, i) => blob(toScreen(c), i ? 5.5 : 8, i ? '#fff' : '#ff3b30'));
    } else if (tool !== 'photo') {
      const list = shownSpots();
      const small = list.length > 120 ? 3.5 : 5;
      for (const q of list) if (!q.isPicked) blob(q.s, small, '#ffd23f');
      for (const q of list) if (q.isPicked) blob(q.s, 9, '#ff3b30', '#fff', 3);
      for (const w of wheelHandles()) {
        x.fillStyle = '#6cb4ff';
        x.fillRect(w.s[0] - 7, w.s[1] - 7, 14, 14);
        x.strokeStyle = '#14161a';
        x.lineWidth = 1.5;
        x.strokeRect(w.s[0] - 7, w.s[1] - 7, 14, 14);
      }
    }
    if (magnify) {
      // A magnifier in the far corner, so your finger doesn't hide where the corner is going.
      const R = 52;
      const z = 2.6;
      const cx = magnify[0] < free.x + free.w / 2 ? free.x + free.w - R - 10 : free.x + R + 10;
      const cy = free.y + R + 8;
      const [sw, sh] = [(2 * R) / z, (2 * R) / z];
      x.save();
      x.beginPath();
      x.arc(cx, cy, R, 0, 7);
      x.fillStyle = '#1a1e25';
      x.fill();
      x.clip();
      const gl = renderer.domElement;
      const q = gl.width / W;
      const img = { x: magnify[0] - sw / 2, y: magnify[1] - sh / 2 };
      x.drawImage(gl, img.x * q, img.y * q, sw * q, sh * q, cx - R, cy - R, 2 * R, 2 * R);
      if (ph) {
        x.globalAlpha = alpha;
        x.translate(cx, cy);
        x.scale(z, z);
        x.translate(-magnify[0], -magnify[1]);
        x.translate(...toScreen([ph.h, ph.v]));
        x.rotate((ph.rot * Math.PI) / 180);
        x.scale(ph.flip ? -1 : 1, 1);
        const w = ph.w * at.k;
        const h = (w * ph.img.height) / ph.img.width;
        x.drawImage(ph.img, -w / 2, -h / 2, w, h);
      }
      x.restore();
      x.beginPath();
      line([cx - R, cy], [cx + R, cy]);
      line([cx, cy - R], [cx, cy + R]);
      x.lineWidth = 1.2;
      x.strokeStyle = '#ff3b30';
      x.stroke();
      x.beginPath();
      x.arc(cx, cy, R, 0, 7);
      x.lineWidth = 3;
      x.strokeStyle = '#fff';
      x.stroke();
    }
  }
  function draw() {
    if (g?.t === 'corner' && g.dirty) {
      g.dirty = false;
      moveCorner(g);
    }
    aimCamera();
    renderer.render(app.scene, camera);
    drawOver();
  }

  // ---------- Buttons ----------
  const HELP = {
    move: () => (app.selected() < 0 ? 'Tap a shape to see its corners. Drag a blue square to move the wheels.' : picked.length ? 'Drag anywhere to move the red corner. Tap an empty spot to let go.' : 'Drag a corner on to the photo. Tap another shape to pick it; tap again for the one behind.'),
    add: () => (app.selected() < 0 ? 'Tap a shape first.' : 'Tap a white line to put a corner there.'),
    erase: () => (app.selected() < 0 ? 'Tap a shape first.' : 'Tap a corner to take it away.'),
    shape: () => (draft.length ? 'Keep tapping round the outline. Tap the red corner to close it.' : 'Tap round a panel on the photo, corner by corner.'),
    photo: () => (photos[view] ? `Drag and pinch the photo until it lines up with the car${view === 'side' || view === 'top' ? ', nose to the left' : ''}.` : `Add a straight-on ${V().name} photo, taken from far back and zoomed in.`),
  };
  function controls() {
    if (!on) return;
    for (const b of document.querySelectorAll('[data-bpv]')) b.classList.toggle('on', b.dataset.bpv === view);
    for (const b of document.querySelectorAll('[data-bpt]')) b.classList.toggle('on', b.dataset.bpt === tool);
    const ph = photos[view];
    const show = (id, yes) => ($(id).style.display = yes ? '' : 'none');
    show('bp-corner', tool !== 'photo' && tool !== 'shape');
    show('bp-new', tool === 'shape');
    show('bp-photo', tool === 'photo');
    show('bp-tune', tool === 'photo' && !!ph);
    show('bp-across', view === 'side');
    show('bp-flip', !!ph);
    show('bp-remove', !!ph);
    $('bp-help').textContent = HELP[tool]();
    $('bp-through').classList.toggle('on', through);
    $('bp-join').classList.toggle('on', joined);
    $('bp-sym').classList.toggle('on', app.shapeOpts.sym);
    $('bp-soft').textContent = app.shapeOpts.soft ? `SOFT ${Math.round(app.shapeOpts.soft * 100)} cm` : 'SOFT OFF';
    $('bp-soft').classList.toggle('on', app.shapeOpts.soft > 0);
    $('bp-across').textContent = across ? 'RIGHT ACROSS' : 'BOTH SIDES';
    $('bp-pick').textContent = ph ? 'CHANGE PHOTO' : `ADD ${V().name.toUpperCase()} PHOTO`;
    $('bp-alpha').value = alpha;
    $('bp-tilt').value = ph?.rot || 0;
    $('bp-tilt-v').textContent = `${(ph?.rot || 0).toFixed(1)}°`;
  }
  function setTool(t) {
    tool = t;
    if (t !== 'move') picked = [];
    if (t !== 'shape') draft = [];
    controls();
  }
  function setView(v) {
    finish();
    if (v !== view) draft = [];
    view = v;
    picked = [];
    flip = false;
    lastTap = null;
    fit();
    refresh();
  }
  function open(yes) {
    finish();
    pts.clear();
    on = yes;
    document.body.classList.toggle('blueprint', yes);
    $('b-blueprint').classList.toggle('on', yes);
    draft = [];
    picked = [];
    if (yes) {
      // Exact corners are the point here: soft pulling starts off.
      app.shapeOpts.soft = 0;
      tool = 'move';
      syncPhotos();
      controls();
      setView(view);
    }
    app.opened(yes);
  }
  for (const b of document.querySelectorAll('[data-bpv]')) b.onclick = () => setView(b.dataset.bpv);
  for (const b of document.querySelectorAll('[data-bpt]')) b.onclick = () => setTool(b.dataset.bpt);
  $('b-blueprint').onclick = () => open(!on);
  $('bp-done').onclick = () => open(false);
  $('bp-fit').onclick = fit;
  $('bp-through').onclick = () => {
    through = !through;
    picked = [];
    controls();
    toast(through ? 'Corners right behind each other move together' : 'One corner at a time: tap it again for the one behind');
  };
  $('bp-join').onclick = () => {
    joined = !joined;
    controls();
    toast(joined ? 'Shapes that touch at a corner stay joined' : 'Only the picked shape moves');
  };
  $('bp-sym').onclick = () => {
    app.shapeOpts.sym = !app.shapeOpts.sym;
    controls();
  };
  $('bp-soft').onclick = () => {
    const s = [0, 0.1, 0.25, 0.5];
    app.shapeOpts.soft = s[(s.indexOf(app.shapeOpts.soft) + 1) % s.length];
    controls();
  };
  $('bp-across').onclick = () => {
    across = !across;
    controls();
  };
  $('bp-back').onclick = () => {
    if (!draft.pop()) toast('No corners yet');
    controls();
  };
  $('bp-close').onclick = finishShape;
  $('bp-car').onclick = makeCar;
  $('bp-pick').onclick = () => $('bp-file').click();
  $('bp-flip').onclick = () => {
    photos[view].flip = !photos[view].flip;
    savePhotos();
  };
  $('bp-remove').onclick = () => {
    delete photos[view];
    savePhotos();
    controls();
  };
  $('bp-alpha').oninput = (e) => {
    alpha = +e.target.value;
    savePhotos();
  };
  $('bp-tilt').oninput = (e) => {
    if (!photos[view]) return;
    photos[view].rot = +e.target.value;
    savePhotos();
    controls();
  };

  return {
    get on() {
      return on;
    },
    draw,
    // This car's photos, where you lined them up (for STAMP).
    async photosNow() {
      await syncPhotos();
      return photos;
    },
    // The car changed: a drag, UNDO, another car opened.
    changed() {
      if (!on) return;
      if (design().id !== photosOf) {
        syncPhotos();
        setView(view);
      } else refresh();
    },
    resize() {
      if (on) fit();
    },
    // For testing.
    state: () => ({ view, tool, picked, spots, edges, draft, free, at: { ...at }, photos, toScreen, fromScreen }),
  };
}
