// STAMP: put a photo from your gallery on the car as its paint, then slide it about, size it and turn
// it, looking at the car in 3D or dead straight from the side, front, back or top.
import * as THREE from 'three';
import { copies, partMesh } from '../render/shapes/custom.js';
import { drawStroke, viewWeights, VIEWS as FACES } from '../render/shapes/paintLayer.js';
import { axesOf, placings, fromOtherSide } from '../render/shapes/stampPaint.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mm = (v) => Math.round(v * 1000) / 1000;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// R: across the screen, U: up it, n: toward you.
const FLAT = {
  side: { R: [0, 0, -1], U: [0, 1, 0], n: [1, 0, 0] },
  far: { R: [0, 0, 1], U: [0, 1, 0], n: [-1, 0, 0] },
  front: { R: [1, 0, 0], U: [0, 1, 0], n: [0, 0, 1] },
  back: { R: [-1, 0, 0], U: [0, 1, 0], n: [0, 0, -1] },
  top: { R: [0, 0, -1], U: [-1, 0, 0], n: [0, 1, 0] },
};
const SIDES = ['ONE SIDE', 'BOTH SIDES', 'BOTH: WORDS OK'];

export function setupStamp(app) {
  const { renderer, toast, camera, controls, art } = app;
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  const ray = new THREE.Raycaster();
  const over = document.createElement('canvas');
  over.id = 'st-over';
  renderer.domElement.after(over);
  const x = over.getContext('2d');

  let on = false;
  let view = '3d';
  let sel = -1; // which entry of the drawing is picked
  const at = { h: 0, v: 0.65, k: 100 };
  let free = { x: 0, y: 0, w: 1, h: 1 };
  let live = null; // while one moves: everything under it, already drawn
  let dirty = false;

  const design = () => app.design();
  const list = () => design().paintLayer || [];
  const st = () => (sel >= 0 && list()[sel]?.pic ? list()[sel] : null);
  const mid = () => [free.x + free.w / 2, free.y + free.h / 2];
  const cam = () => (view === '3d' ? camera : ortho);

  // ---------- Looking ----------
  function measure() {
    const top = $('top').getBoundingClientRect().bottom;
    const p = $('stp').getBoundingClientRect();
    free = p.width < innerWidth * 0.8 ? { x: 0, y: top, w: p.left, h: innerHeight - top } : { x: 0, y: top, w: innerWidth, h: Math.max(60, p.top - top) };
  }
  function carBox() {
    const b = new THREE.Box3();
    for (const q of design().parts) if (!q.cut) for (const m of copies(q)) for (const c of partMesh(q, m).verts) b.expandByPoint(new THREE.Vector3(...c));
    if (b.isEmpty()) b.set(new THREE.Vector3(-0.8, 0, -2.1), new THREE.Vector3(0.8, 1.4, 2.1));
    return b;
  }
  // The car's middle and size on a flat view: { h, v, w, tall }.
  function extent(V) {
    const b = carBox();
    const [p, q] = [b.min.toArray(), b.max.toArray()];
    const [h0, h1, v0, v1] = [dot(p, V.R), dot(q, V.R), dot(p, V.U), dot(q, V.U)];
    return { h: (h0 + h1) / 2, v: (v0 + v1) / 2, w: Math.abs(h1 - h0), tall: Math.abs(v1 - v0), c: b.getCenter(new THREE.Vector3()).toArray() };
  }
  function fit() {
    measure();
    if (view === '3d') return;
    const e = extent(FLAT[view]);
    Object.assign(at, { h: e.h, v: e.v, k: Math.min((free.w - 40) / e.w, (free.h - 40) / e.tall) });
  }
  function aim() {
    const [cx, cy] = mid();
    if (view === '3d') {
      // (the car in the middle of what the controls leave clear)
      camera.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - cx, innerHeight / 2 - cy, innerWidth, innerHeight);
      camera.updateMatrixWorld();
      return;
    }
    const { R, U, n } = FLAT[view];
    Object.assign(ortho, { left: -cx / at.k, right: (innerWidth - cx) / at.k, top: cy / at.k, bottom: (cy - innerHeight) / at.k });
    ortho.position.set(...[0, 1, 2].map((i) => R[i] * at.h + U[i] * at.v + n[i] * 20));
    ortho.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...R), new THREE.Vector3(...U), new THREE.Vector3(...n)));
    ortho.updateProjectionMatrix();
    ortho.updateMatrixWorld();
  }
  function shoot(p) {
    aim();
    ray.setFromCamera(new THREE.Vector2((p[0] / innerWidth) * 2 - 1, 1 - (p[1] / innerHeight) * 2), cam());
    return ray;
  }
  // The spot of the car under a point: { p, n } (facing you).
  function onCar(p) {
    const hit = shoot(p).intersectObjects(app.shapes().children).find((h) => !design().parts[h.object.userData.part]?.cut);
    if (!hit) return null;
    let n = hit.face.normal.toArray();
    if (dot(n, ray.ray.direction.toArray()) > 0) n = n.map((v) => -v);
    return { p: hit.point.toArray(), n };
  }
  // Where a point on the screen falls on a stamp's own flat plane, from its middle: [right, up].
  function onPlane(pl, p) {
    const { origin, direction } = shoot(p).ray;
    const [o, d] = [origin.toArray(), direction.toArray()];
    const k = dot(d, pl.n);
    if (k > -0.05) return null; // it faces away
    const t = dot(pl.p.map((v, i) => v - o[i]), pl.n) / k;
    const { a, b } = axesOf(pl.n);
    const q = o.map((v, i) => v + d[i] * t - pl.p[i]);
    return [dot(q, a), dot(q, b)];
  }
  const screen = (p) => {
    const v = new THREE.Vector3(...p).project(cam());
    return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
  };
  const corners = (s, pl) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => screen(pl.p.map((v, k) => v + (pl.r[k] * i * s.w + pl.d[k] * j * s.h) / 2)));
  const facing = (pl) => {
    const eye = view === '3d' ? camera.position.toArray().map((v, i) => v - pl.p[i]) : FLAT[view].n;
    return dot(pl.n, eye) / Math.hypot(...eye) > 0.08;
  };
  const inside = (s, pl, q) => {
    const v = q.map((c, i) => c - pl.p[i]);
    return Math.abs(dot(v, pl.r)) <= s.w / 2 && Math.abs(dot(v, pl.d)) <= s.h / 2;
  };
  // Is the picked stamp under this point? (-1 no, 0 the stamp, 1 its copy on the other side)
  function overPicked(p) {
    const s = st();
    if (!s) return -1;
    return placings(s).findIndex((pl) => {
      if (!facing(pl)) return false;
      const q = onPlane(pl, p);
      if (!q) return false;
      const { a, b } = axesOf(pl.n);
      return inside(s, pl, pl.p.map((v, i) => v + a[i] * q[0] + b[i] * q[1]));
    });
  }
  // The top stamp on the spot of the car under a point.
  function stampAt(p) {
    const hit = onCar(p);
    if (!hit) return -1;
    const l = list();
    for (let i = l.length - 1; i >= 0; i--) if (l[i].pic && placings(l[i]).some((pl) => dot(pl.n, hit.n) > 0.35 && inside(l[i], pl, hit.p))) return i;
    return -1;
  }

  // ---------- Changing one ----------
  function begin() {
    app.remember();
    hold();
  }
  // Draw everything below it once, so moving it only redraws what is on top.
  function hold() {
    const c = document.createElement('canvas');
    c.width = art.canvas.width;
    c.height = art.canvas.height;
    const g = c.getContext('2d');
    for (const s of list().slice(0, sel)) drawStroke(g, s);
    live = { c, sel };
  }
  function paintLive() {
    if (!live || live.sel !== sel) hold();
    const g = art.ctx;
    g.clearRect(0, 0, art.canvas.width, art.canvas.height);
    g.drawImage(live.c, 0, 0);
    for (const s of list().slice(sel)) drawStroke(g, s);
    art.tex.needsUpdate = true;
  }
  function done() {
    live = null;
    dirty = false;
    app.changed();
    controlsNow();
  }
  // Which way a stamp should face on a surface: exactly along the car's side, front or top when it is
  // near enough to it, or when the photo is too big to follow one panel.
  function settle(n, s, was) {
    if (n[1] < -0.4) return was;
    const w = viewWeights(n);
    const i = w.indexOf(Math.max(...w));
    const f = FACES[i].n;
    if (Math.max(s.w, s.h) > 0.9) {
      // (and it doesn't flip back and forth over a rounded edge)
      const axis = FACES.some((q) => dot(q.n, was) > 0.999);
      return axis && dot(n, was) > dot(n, f) - 0.15 ? was : f;
    }
    return dot(n, f) > 0.97 ? f : n;
  }

  // ---------- Fingers ----------
  const pts = new Map();
  let g = null;
  const spread = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.max(30, Math.hypot(a[0] - b[0], a[1] - b[1])), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  };
  const near = (a, b, r) => Math.hypot(a[0] - b[0], a[1] - b[1]) < r;
  const handle = () => {
    const s = st();
    if (!s) return null;
    aim();
    const pl = placings(s).find(facing);
    if (!pl) return null;
    // Just outside the corner, so on a small photo there is still room to take hold of the photo.
    const o = screen(pl.p);
    let c = corners(s, pl)[2];
    const l = Math.hypot(c[0] - o[0], c[1] - o[1]) || 1;
    const out = Math.max(l + 16, 44) / l;
    c = [o[0] + (c[0] - o[0]) * out, o[1] + (c[1] - o[1]) * out];
    // (always somewhere you can reach)
    return { pl, s: [clamp(c[0], free.x + 18, free.x + free.w - 18), clamp(c[1], free.y + 18, free.y + free.h - 18)] };
  };
  function finish() {
    const was = g;
    g = null;
    if (was?.edited) {
      if (dirty) paintLive();
      done();
    }
  }
  const edit = () => {
    if (g.edited) return;
    begin();
    g.edited = true;
  };
  over.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.isPrimary && pts.size) {
      pts.clear();
      finish();
    }
    try {
      over.setPointerCapture(e.pointerId);
    } catch {}
    const p = [e.clientX, e.clientY];
    pts.set(e.pointerId, p);
    if (pts.size === 2) {
      const mine = g && (g.t === 'move' || g.t === 'size');
      const edited = g?.edited;
      const s = st();
      g = { t: mine ? 'pinch' : 'zoom', ...spread(), edited };
      if (mine) g.s0 = { w: s.w, h: s.h, t: s.t };
      g.from = { d: g.d, a: g.a };
      return;
    }
    if (pts.size > 2) return;
    g = { t: 'look', s: p, l: p };
    const h = handle();
    if (h && near(h.s, p, 24)) {
      const s = st();
      const q = onPlane(h.pl, p);
      if (q) return void Object.assign(g, { t: 'size', pl: h.pl, q, s0: { w: s.w, h: s.h, t: s.t }, way: placings(s)[0] === h.pl || h.pl.p[0] === s.p[0] ? 1 : -1 });
    }
    const k = overPicked(p);
    if (k >= 0) Object.assign(g, { t: 'move', copy: k });
  });
  over.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    const p = [e.clientX, e.clientY];
    pts.set(e.pointerId, p);
    const s = st();
    if (g.t === 'pinch' || g.t === 'zoom') {
      if (pts.size < 2) return;
      const n = spread();
      if (g.t === 'pinch') {
        if (!s) return;
        edit();
        const f = n.d / g.from.d;
        size(s, g.s0, f);
        s.t = turned(g.s0.t + (((n.a - g.from.a) * 180) / Math.PI) * (view === 'far' && s.p[0] > 0 ? -1 : 1));
        dirty = true;
      } else {
        zoom(g.m, n.d / g.d);
        pan(n.m[0] - g.m[0], n.m[1] - g.m[1]);
      }
      Object.assign(g, n);
      return;
    }
    if (!g.moved) {
      if (Math.hypot(p[0] - g.s[0], p[1] - g.s[1]) < 7) return;
      g.moved = true;
    }
    if (g.t === 'look') {
      if (view === '3d') orbit(p[0] - g.l[0], p[1] - g.l[1]);
      else pan(p[0] - g.l[0], p[1] - g.l[1]);
    } else if (s && g.t === 'move') {
      edit();
      if (g.copy === 1) {
        // You have hold of its copy on the other side: work from that one.
        Object.assign(s, fromOtherSide(s));
        g.copy = 0;
      }
      move(s, p);
      dirty = true;
    } else if (s && g.t === 'size') {
      const q = onPlane(g.pl, p);
      if (q) {
        edit();
        size(s, g.s0, Math.hypot(...q) / Math.max(0.01, Math.hypot(...g.q)));
        s.t = turned(g.s0.t - ((Math.atan2(q[1], q[0]) - Math.atan2(g.q[1], g.q[0])) * 180 * g.way) / Math.PI);
        dirty = true;
      }
    }
    g.l = p;
  });
  function move(s, p) {
    if (view !== '3d') {
      const { R, U } = FLAT[view];
      const d = [(p[0] - g.l[0]) / at.k, -(p[1] - g.l[1]) / at.k];
      s.p = s.p.map((v, i) => v + R[i] * d[0] + U[i] * d[1]);
    } else {
      // It stays under your finger, over whatever part of the car that is.
      if (!g.grab) g.grab = onPlane(placings(s)[0], g.s) || [0, 0];
      const hit = onCar(p);
      if (!hit) return;
      s.n = settle(hit.n, s, s.n);
      const { a, b } = axesOf(s.n);
      s.p = hit.p.map((v, i) => v - a[i] * g.grab[0] - b[i] * g.grab[1]);
    }
    s.p = s.p.map((v, i) => mm(clamp(v, [-1.3, -0.4, -3][i], [1.3, 2.2, 3][i])));
    s.n = s.n.map((v) => mm(v));
  }
  function size(s, from, f) {
    const k = clamp(f, 0.04 / Math.min(from.w, from.h), 8 / Math.max(from.w, from.h));
    s.w = mm(from.w * k);
    s.h = mm(from.h * k);
  }
  // SNAP: straight when it is nearly straight.
  function turned(t) {
    t = ((((t + 180) % 360) + 360) % 360) - 180;
    const q = Math.round(t / 90) * 90;
    return Math.round((app.snapOn() && Math.abs(t - q) < 4 ? q : t) * 10) / 10;
  }
  function orbit(dx, dy) {
    const o = camera.position.clone().sub(controls.target);
    const sp = new THREE.Spherical().setFromVector3(o);
    sp.theta -= dx * 0.008;
    sp.phi = clamp(sp.phi - dy * 0.008, 0.05, Math.PI * 0.52);
    camera.position.setFromSpherical(sp).add(controls.target);
    camera.lookAt(controls.target);
  }
  function zoom(m, f) {
    if (view === '3d') {
      const o = camera.position.clone().sub(controls.target);
      camera.position.copy(controls.target).add(o.setLength(clamp(o.length() / f, 1, 16)));
      return;
    }
    const [cx, cy] = mid();
    const k = clamp(at.k * f, 25, 4000);
    at.h += (m[0] - cx) / at.k - (m[0] - cx) / k;
    at.v -= (m[1] - cy) / at.k - (m[1] - cy) / k;
    at.k = k;
  }
  function pan(dx, dy) {
    if (view !== '3d') {
      at.h = clamp(at.h - dx / at.k, -4, 4);
      at.v = clamp(at.v + dy / at.k, -4, 4);
      return;
    }
    const k = (2 * camera.position.distanceTo(controls.target) * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight;
    const d = new THREE.Vector3(-dx * k, dy * k, 0).applyQuaternion(camera.quaternion);
    camera.position.add(d);
    controls.target.add(d);
  }
  const lift = (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (!g) return;
    if (g.t === 'pinch' || g.t === 'zoom') {
      const edited = g.edited;
      finish();
      g = null;
      const l = [...pts.values()][0];
      if (l && !edited) g = { t: 'look', s: l, l, moved: true };
      return;
    }
    const tapped = !g.moved && e.type === 'pointerup';
    finish();
    if (!tapped) return;
    const i = stampAt(p);
    // (tap the one you have again: the one under it, if there is one, or let go)
    sel = i === sel ? -1 : i;
    controlsNow();
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) over.addEventListener(n, lift);
  for (const n of ['touchstart', 'touchmove']) over.addEventListener(n, (e) => e.cancelable && e.preventDefault(), { passive: false });
  over.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom([e.clientX, e.clientY], Math.exp(-e.deltaY * 0.001));
    },
    { passive: false },
  );

  // ---------- Photos ----------
  const loadImage = (url) =>
    new Promise((ok, fail) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = fail;
      im.src = url;
    });
  // Small enough to keep with the car: the paint shows 5 mm a pixel, so more would be wasted. A
  // picture with see-through parts keeps them.
  async function shrink(im) {
    const [w, h] = [im.naturalWidth || im.width, im.naturalHeight || im.height];
    const make = (most) => {
      const k = Math.min(1, most / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k));
      c.height = Math.max(1, Math.round(h * k));
      const q = c.getContext('2d', { willReadFrequently: true });
      q.imageSmoothingQuality = 'high';
      q.drawImage(im, 0, 0, c.width, c.height);
      return [c, q];
    };
    const [c, q] = make(1000);
    const px = q.getImageData(0, 0, c.width, c.height).data;
    let clear = false;
    for (let i = 3; i < px.length && !clear; i += 4 * 7) clear = px[i] < 250;
    const url = clear ? make(600)[0].toDataURL('image/png') : c.toDataURL('image/jpeg', 0.82);
    await loadImage(url);
    return { url, ratio: h / w };
  }
  function add(s) {
    app.remember();
    (design().paintLayer ??= []).push(s);
    sel = list().length - 1;
    done();
  }
  // Where a new one goes: the middle of what you are looking at.
  function spot(w, h) {
    if (view !== '3d') {
      const V = FLAT[view];
      const e = extent(V);
      return { p: e.c.map(mm), n: V.n, m: view === 'side' || view === 'far' ? 1 : 0 };
    }
    const [cx, cy] = mid();
    for (const dy of [0, 0.08, 0.16, -0.08, 0.24]) {
      const hit = onCar([cx, cy + free.h * dy]);
      if (hit) {
        const n = settle(hit.n, { w, h }, [1, 0, 0]).map(mm);
        return { p: hit.p.map(mm), n, m: Math.abs(n[0]) > 0.7 ? 1 : 0 };
      }
    }
    return { p: extent(FLAT.side).c.map(mm), n: [1, 0, 0], m: 1 };
  }
  $('st-file').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const id = design().id;
    const src = URL.createObjectURL(file);
    try {
      const { url, ratio } = await shrink(await loadImage(src));
      if (design().id !== id) return;
      const k = 0.8 / Math.max(1, ratio);
      const [w, h] = [mm(k), mm(k * ratio)];
      add({ pic: url, ...spot(w, h), w, h, t: 0, o: 1 });
      toast('Photo on: drag it to move it, pinch it or drag the corner to size and turn it');
    } catch {
      toast('Couldn’t open that picture. Try a JPEG or PNG');
    } finally {
      URL.revokeObjectURL(src);
    }
  };
  // The photos you lined up in BLUEPRINT, laid on exactly where you put them.
  let lined = {};
  async function readBlueprint() {
    const id = design().id;
    const got = await app.blueprintPhotos().catch(() => ({}));
    if (design().id === id) lined = got;
    controlsNow();
  }
  $('st-lined').onclick = async () => {
    const id = design().id;
    const all = [];
    try {
      for (const v of ['side', 'front', 'back', 'top']) {
        const q = lined[v];
        if (!q) continue;
        const { url, ratio } = await shrink(q.img);
        const { R, U, n } = FLAT[v];
        const c = extent(FLAT[v]).c;
        const p = [0, 1, 2].map((i) => mm(R[i] * q.h + U[i] * q.v + Math.abs(n[i]) * c[i]));
        all.push({ pic: url, bp: v, p, n, w: mm(q.w), h: mm(q.w * ratio), t: q.rot || 0, ...(q.flip ? { f: 1 } : {}), o: 1, m: v === 'side' ? 1 : 0 });
      }
    } catch {
      return toast('Couldn’t read those photos');
    }
    if (!all.length || design().id !== id) return;
    app.remember();
    // (again: they take the place of the last ones, under anything you drew or stamped since)
    design().paintLayer = [...all, ...list().filter((s) => !all.some((q) => q.bp === s.bp && s.pic))];
    sel = -1;
    done();
    toast(`${all.length} Blueprint ${all.length === 1 ? 'photo' : 'photos'} on the car: tap one to adjust it`);
  };

  // ---------- Drawing ----------
  function drawOver() {
    const r = Math.min(2, devicePixelRatio || 1);
    const [W, H] = [innerWidth, innerHeight];
    if (over.width !== Math.round(W * r) || over.height !== Math.round(H * r)) {
      over.width = Math.round(W * r);
      over.height = Math.round(H * r);
    }
    x.setTransform(r, 0, 0, r, 0, 0);
    x.clearRect(0, 0, W, H);
    const s = st();
    if (!s) return;
    for (const pl of placings(s)) {
      if (!facing(pl)) continue;
      x.beginPath();
      corners(s, pl).forEach((c, i) => (i ? x.lineTo(...c) : x.moveTo(...c)));
      x.closePath();
      x.lineWidth = 4;
      x.strokeStyle = '#0008';
      x.stroke();
      x.lineWidth = 2;
      x.strokeStyle = '#e8a33a';
      x.stroke();
    }
    const h = handle();
    if (!h) return;
    x.beginPath();
    x.arc(...h.s, 11, 0, 7);
    x.fillStyle = '#e8a33a';
    x.fill();
    x.lineWidth = 3;
    x.strokeStyle = '#fff';
    x.stroke();
  }
  function draw() {
    if (dirty) {
      dirty = false;
      paintLive();
      sliders();
    }
    aim();
    app.arrow.visible = app.grid.visible = view === '3d';
    renderer.render(app.scene, cam());
    drawOver();
  }

  // ---------- Buttons ----------
  function sliders() {
    const s = st();
    if (!s) return;
    $('st-size').value = Math.log(Math.max(s.w, s.h));
    $('st-size-v').textContent = `${Math.round(Math.max(s.w, s.h) * 100)} cm`;
    $('st-tall').value = Math.log(s.h / s.w);
    $('st-turn').value = s.t;
    $('st-turn-v').textContent = `${Math.round(s.t)}°`;
    $('st-solid').value = s.o ?? 1;
    $('st-solid-v').textContent = `${Math.round((s.o ?? 1) * 100)}%`;
  }
  function controlsNow() {
    if (!on) return;
    const s = st();
    if (!s) sel = -1;
    for (const b of document.querySelectorAll('[data-stv]')) b.classList.toggle('on', b.dataset.stv === view || (view === 'far' && b.dataset.stv === 'side'));
    document.querySelector('[data-stv="side"]').textContent = view === 'far' ? 'SIDE 2' : 'SIDE';
    $('st-edit').style.display = s ? '' : 'none';
    $('st-lined').style.display = Object.keys(lined).length ? '' : 'none';
    $('st-sides').textContent = SIDES[s?.m || 0];
    $('st-sides').classList.toggle('on', !!s?.m);
    $('st-flip').classList.toggle('on', !!s?.f);
    const any = list().some((q) => q.pic);
    $('st-help').textContent = s
      ? view === '3d' ? 'Drag the photo over the car. Pinch it, or drag the orange dot, to size and turn it. Drag anywhere else to look around.' : 'Drag the photo to move it. Pinch it, or drag the orange dot, to size and turn it.'
      : any ? 'Tap a photo on the car to pick it. Drag to look around.' : 'Add a photo from your gallery and it goes on the car like paint.';
    sliders();
    measure();
  }
  function setView(v) {
    finish();
    // SIDE again: the car's other side.
    view = v === 'side' && view === 'side' ? 'far' : v;
    controlsNow();
    fit();
  }
  function open(yes) {
    finish();
    pts.clear();
    on = yes;
    sel = -1;
    document.body.classList.toggle('stamping', yes);
    $('b-stamp').classList.toggle('on', yes);
    app.opened(yes);
    if (yes) {
      lined = {};
      readBlueprint();
      controlsNow();
      fit();
    } else {
      camera.clearViewOffset();
      controls.update();
    }
  }
  $('b-stamp').onclick = () => open(!on);
  $('st-done').onclick = () => open(false);
  $('st-add').onclick = () => $('st-file').click();
  for (const b of document.querySelectorAll('[data-stv]')) b.onclick = () => setView(b.dataset.stv);
  const act = (id, fn) =>
    ($(id).onclick = () => {
      const s = st();
      if (!s) return;
      app.remember();
      fn(s);
      done();
    });
  act('st-fit', (s) => {
    // The whole of the side, front, back or top it is on.
    const n = settle(s.n, { w: 9, h: 9 }, [0, 0, 0]);
    const V = Object.values(FLAT).find((q) => dot(q.n, n) > 0.9);
    const e = extent(V);
    const lying = Math.abs(Math.round(s.t / 90)) % 2 === 1;
    Object.assign(s, { n: [...V.n], p: e.c.map(mm), t: Math.round(s.t / 90) * 90, w: mm(lying ? e.tall : e.w), h: mm(lying ? e.w : e.tall) });
  });
  act('st-flip', (s) => (s.f ? delete s.f : (s.f = 1)));
  act('st-sides', (s) => {
    s.m = ((s.m || 0) + 1) % 3;
    toast(['On this side only', 'On both sides, as a mirror image', 'On both sides, with words the right way round'][s.m]);
  });
  act('st-copy', (s) => {
    const V = axesOf(s.n);
    const q = structuredClone(s);
    delete q.bp;
    q.p = q.p.map((v, i) => mm(v + (V.a[i] - V.b[i]) * 0.12));
    list().push(q);
    sel = list().length - 1;
  });
  act('st-del', () => {
    list().splice(sel, 1);
    if (!list().length) delete design().paintLayer;
    sel = -1;
  });
  const slide = (id, fn) => {
    let going = false;
    $(id).oninput = (e) => {
      const s = st();
      if (!s) return;
      if (!going) begin();
      going = true;
      fn(s, +e.target.value);
      dirty = true;
    };
    $(id).onchange = () => {
      if (going) {
        paintLive();
        done();
      }
      going = false;
    };
  };
  slide('st-size', (s, v) => size(s, { w: s.w, h: s.h }, Math.exp(v) / Math.max(s.w, s.h)));
  // (the longer way stays the size it is)
  slide('st-tall', (s, v) => {
    const long = Math.max(s.w, s.h);
    const k = Math.exp(v);
    [s.w, s.h] = k > 1 ? [mm(long / k), mm(long)] : [mm(long), mm(long * k)];
  });
  slide('st-turn', (s, v) => (s.t = v));
  slide('st-solid', (s, v) => (s.o = v));

  let lastCar = null;
  return {
    get on() {
      return on;
    },
    draw,
    changed() {
      if (!on) return;
      live = null;
      if (design().id !== lastCar) {
        lastCar = design().id;
        sel = -1;
        lined = {};
        readBlueprint();
        fit();
      }
      controlsNow();
    },
    resize() {
      if (on) fit();
    },
    // For testing.
    state: () => {
      aim();
      const s = st();
      return { view, sel, free, stamp: s && { ...s, pic: s.pic.length }, corners: s && placings(s).filter(facing).map((pl) => corners(s, pl)), handle: handle()?.s };
    },
  };
}
