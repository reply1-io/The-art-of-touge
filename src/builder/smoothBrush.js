// SMOOTH mode: the brush on the screen. What it does to the shapes is in smooth.js.
import * as THREE from 'three';
import { baseMesh, copies, forgetMesh, partMatrix, shownMesh } from '../render/shapes/custom.js';
import { Stroke, solidOf, MOST } from './smooth.js';

const $ = (id) => document.getElementById(id);
const at = (v, m) => new THREE.Vector3(...v).applyMatrix4(m).toArray();

// What lies on the body and goes along with it.
const RIDES = ['glass', 'head', 'tail'];

export function setupSmooth(app) {
  const { scene, toast } = app;
  const design = () => app.design();
  let on = false;
  let stroke = null;
  const opts = { r: 0.12, power: 0.4, both: true };

  // A ring on the car showing how far the brush reaches.
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true, side: THREE.DoubleSide }));
  ring.renderOrder = 12;
  ring.visible = false;
  scene.add(ring);

  // A part as a shape the brush can work on. A stock piece with photos on it (a grille, a lamp) keeps
  // its own corners, which are only moved; anything else becomes corners and triangles of its own.
  function shapeOf(part) {
    if (stroke.shapes.has(part)) return stroke.shapes.get(part);
    const mesh = shownMesh(part);
    const keep = part.type === 'stock' && mesh.meta.some((m) => m?.tex || m?.lamp || m?.decal);
    const tagged = part.type === 'stock' || (part.type === 'mesh' && part.m?.meta?.length);
    const s = {
      part,
      keep,
      refine: !keep,
      twin: copies(part).length > 1,
      verts: mesh.verts.map((v) => [...v]),
      faces: mesh.faces.map((f) => [...f]),
      meta: tagged ? mesh.meta.map((m) => (m?.bucket ? { bucket: m.bucket, color: m.color } : {})) : [],
      hid: [],
      now: mesh.verts.map((v) => [...v]),
      p0: [...part.p],
      back: partMatrix(part).invert(),
    };
    stroke.shapes.set(part, s);
    for (const q of stroke.solids) if (q.part === part && !q.mirrored) q.of = s;
    return s;
  }
  // Back into the part, in its own unsized space, so it still moves, sizes and turns as before.
  function put(s) {
    const { part } = s;
    if (s.whole) {
      // A plain block (a lamp) moves whole.
      part.p = s.p0.map((x, k) => +(x + s.now.reduce((a, v, i) => a + v[k] - s.verts[i][k], 0) / s.now.length).toFixed(5));
      return;
    }
    if (s.keep) {
      const base = baseMesh(part).verts;
      const edits = {};
      s.now.forEach((v, i) => {
        const d = at(v, s.back).map((x, k) => +(x - base[i][k]).toFixed(5));
        if (d.some((x) => Math.abs(x) > 2e-5)) edits[i] = d;
      });
      if (Object.keys(edits).length) part.edits = edits;
      return;
    }
    if (part.m) forgetMesh(part.m.id);
    for (const k of ['edits', 'o', 'h', 'view', 'bev', 'bevel', 'bevelEdges', 't', 'd', 'model', 'piece']) delete part[k];
    const v = [];
    for (const q of s.now) for (const x of at(q, s.back)) v.push(+x.toFixed(5));
    part.type = 'mesh';
    part.soft = true;
    part.m = { id: Math.random().toString(36).slice(2, 10), v, f: s.faces.flat(), meta: s.meta };
  }

  // The brush passes from a to b, over these parts. Windows and lamps lying on them go along.
  function touch(a, b, parts) {
    const { work } = stroke;
    for (const s of parts.map(shapeOf)) work.add(s);
    const flip = ([x, y, z]) => [-x, y, z];
    const ways = [[a, b]];
    if (opts.both || work.shapes.some((s) => s.twin)) ways.push([flip(a), flip(b)]);
    let did = false;
    for (const [p, q] of ways) did = work.dab(p, q) || did;
    if (!did) return;
    stroke.did = true;
    for (const s of work.shapes) {
      if (s.dirty) stroke.changed.add(s);
      if (s.refine && s.faces.length >= MOST) stroke.full = true;
    }
    for (const part of design().parts) {
      if (part.cut || part.type === 'stock' || !RIDES.includes(part.mat) || work.shapes.some((s) => s.part === part)) continue;
      const s = shapeOf(part);
      if (part.type !== 'mesh') Object.assign(s, { whole: true, refine: false });
      for (const [p, q] of ways) if (work.carry(s, p, q)) stroke.changed.add(s);
    }
  }

  // What is under the pointer: the nearest shape, and any lying right behind it (the body under a
  // window), and the shapes whose rims meet theirs.
  function under(e) {
    const hits = app.hits(e);
    if (!hits.length) return null;
    const { parts } = design();
    const found = new Set();
    let first = null;
    for (const h of hits) {
      const part = parts[h.object.userData.part];
      if (!part || part.cut) continue;
      first ??= h;
      if (h.distance > first.distance + 0.05) break;
      found.add(part);
    }
    if (!first) return null;
    const p = first.point.toArray();
    // Shapes joined to it that the brush reaches too.
    const reach = new THREE.Sphere(first.point, opts.r);
    for (const q of stroke.boxes) if (q.box.intersectsSphere(reach)) found.add(q.part);
    // (glass or a lamp is only worked on itself where there is nothing under it)
    if ([...found].some((q) => !RIDES.includes(q.mat))) for (const q of [...found]) if (RIDES.includes(q.mat)) found.delete(q);
    if (opts.both) for (const q of [...found]) {
      const j = app.partnerOf(parts.indexOf(q));
      if (j >= 0) found.add(parts[j]);
    }
    return { p, n: first.face.normal, parts: [...found] };
  }
  function show(hit) {
    ring.visible = !!hit;
    if (!hit) return;
    ring.position.set(...hit.p).addScaledVector(hit.n, 0.004);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), hit.n);
    ring.scale.setScalar(opts.r);
  }

  let waiting = 0;
  function draw() {
    waiting = 0;
    if (!stroke) return;
    const { parts } = design();
    for (const s of stroke.changed) {
      s.dirty = false;
      const i = parts.indexOf(s.part);
      s.holed ??= app.holed(i);
      if (s.whole || s.holed) {
        put(s);
        app.redo(i);
      } else app.redo(i, { verts: s.now, faces: s.faces, meta: s.meta });
      stroke.touched.add(s);
    }
    stroke.changed.clear();
  }

  function start(e) {
    if (!e.isPrimary || !app.hits(e).length) return false;
    app.remember();
    stroke = { shapes: new Map(), changed: new Set(), touched: new Set(), began: Date.now(), solids: [], boxes: [], last: null, did: false };
    for (const part of design().parts) {
      if (part.cut) continue;
      for (const mirrored of copies(part)) {
        const mesh = shownMesh(part, mirrored);
        const solid = solidOf(mesh.verts, mesh.faces);
        if (solid) stroke.solids.push({ ...solid, part, mirrored });
        const box = new THREE.Box3();
        for (const v of mesh.verts) box.expandByPoint(new THREE.Vector3(...v));
        stroke.boxes.push({ part, box });
      }
    }
    stroke.work = new Stroke(opts.r, opts.power, stroke.solids);
    move(e);
    return true;
  }
  function move(e) {
    stroke.finger = [e.pointerId, [e.clientX, e.clientY]];
    // (hits are read off the car as last drawn, so catch up first)
    if (waiting) return;
    const hit = under(e);
    show(hit);
    if (!hit) return;
    const { last } = stroke;
    const gap = last ? Math.hypot(...hit.p.map((v, k) => v - last[k])) : 0;
    if (last && gap < opts.r * 0.2) return;
    // (a quick swipe is filled in, unless it jumped across a gap)
    touch(last && gap < opts.r * 4 ? last : hit.p, hit.p, hit.parts);
    stroke.last = hit.p;
    waiting = requestAnimationFrame(draw);
  }
  // pinched: a second finger came down. If the first had only just landed, it wasn't meant to rub.
  function end(pinched = false) {
    if (waiting) cancelAnimationFrame(waiting);
    draw();
    const was = stroke;
    stroke = null;
    ring.visible = false;
    if (pinched && was.did && Date.now() - was.began < 300) {
      app.undo();
      return;
    }
    for (const s of was.touched) if (!s.whole && !s.holed) put(s);
    if (!was.did) app.forget(); // (nothing changed: no step to undo)
    else app.rebuild();
    if (was.full) toast('This shape is as fine as it gets: it still smooths, but more roughly');
  }

  function set(v) {
    if (stroke) end();
    on = v;
    document.body.classList.toggle('smoothing', on);
    $('b-smooth').classList.toggle('on', on);
    app.opened(on);
  }
  const slide = (id, fn) => {
    $(id).oninput = () => ($(`${id}-v`).textContent = fn(+$(id).value));
    $(id).oninput();
  };
  slide('sm-size', (v) => {
    opts.r = v / 200;
    return `${v} cm`;
  });
  slide('sm-power', (v) => {
    opts.power = v / 100;
    return `${v}%`;
  });
  $('sm-both').onclick = () => {
    opts.both = !opts.both;
    $('sm-both').classList.toggle('on', opts.both);
  };
  $('b-smooth').onclick = () => set(!on);
  $('sm-done').onclick = () => set(false);
  return {
    get on() {
      return on;
    },
    get busy() {
      return !!stroke;
    },
    // (which finger is rubbing, and where it is)
    finger: () => stroke.finger,
    start,
    move,
    end,
  };
}
