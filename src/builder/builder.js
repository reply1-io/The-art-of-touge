import { MY_M3 } from './myM3.js';
import { MY_S13 } from './myS13.js';
import { MY_CIVIC } from './myCivic.js';
import { MY_RX7 } from './myRx7.js';
import { MY_F355 } from './myF355.js';
import { MY_NSX } from './myNSX.js';
import { MY_E36M3 } from './myE36M3.js';
import { MY_E36 } from './myE36.js';
import { MY_E30_TOURING } from './myE30Touring.js';
import { E30_TOURING } from '../render/kitE30Touring.js';
import { MY_E36_TOURING } from './myE36Touring.js';
import { MY_E30 } from './myE30.js';
import { MY_E30_LOW } from './myE30Low.js';
import { E30_LOW_KIT } from './e30LowKit.js';
import { CIVIC_KIT } from '../render/kitCivic.js';
import { S13_KIT } from '../render/kitS13.js';
// The Car Builder: put shapes together into a car body around the wheels, then save it to your
// garage and drive it. Works by touch: tap a shape to pick it, then drag it to move it, drag its
// handles to size it, or drag its corners to reshape it (the E30 and RX-7 bodies too).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CARS } from '../config.js';
import { CarModel } from '../render/carModel.js';
import { copies, MATS, starterParts, STOCK_NAMES, partMesh, triLook, baseMesh, localCorners, partMatrix, splitStock, pieceName, stockPieces, shownMesh, EXTRUDED, cutters, finalMesh, bakeCut } from '../render/shapes/custom.js';
import { loadDesigns, saveDesign, deleteDesign, newId, loadDraft, saveDraft as keepDraft, flushDraft, dropDraftCar, loadVersions, onSaveState } from './customStore.js';
import { paintTexture, addPaintLayer, drawStroke, strokePoint } from '../render/shapes/paintLayer.js';
import { addSoft, softNormals } from '../render/shapes/soft.js';
import * as sketchPad from './sketchPad.js';
import { setupBlueprint } from './blueprint.js';
import { setupStamp } from './stamp.js';
import { setupSmooth } from './smoothBrush.js';
import { whenStampsLoad } from '../render/shapes/stampPaint.js';
import { place, snapshot, turnAbout, stretchFrom } from './solidGroup.js';

const $ = (id) => document.getElementById(id);
const DRAFT = 'touge.builderDraft.v1';
// Opened as a page in the chat (not inside the game): ADD TO GAME hands over the car's code to
// paste to Claude, who builds it into the game.
const STANDALONE = document.body.dataset.mode === 'artifact';
const SETTINGS = 'touge.settings.v4';

// ---------- The design being worked on ----------
// A new car: the plain starter body, or the game's E30 or RX-7 to build onto.
function blank(start = 'e30') {
  // The game's own My M3, exactly as it ships, to carry on from.
  if (start === 'mym3') return { ...structuredClone(MY_M3), id: newId(), name: 'E30 M3 kit' };
  // (the E30 wagon, with its rack, spoilers and sunroof on, as built)
  if (start === 'e30it') return { ...structuredClone(MY_E30_TOURING), parts: structuredClone([...MY_E30_TOURING.parts, ...E30_TOURING.roofRack, ...E30_TOURING.roof, ...E30_TOURING.lowSpoiler, ...E30_TOURING.stockLights]), id: newId(), name: '325i Touring kit' };
  // (with its stock bumpers, which the game keeps with the kit so the custom ones can swap in)
  if (start === 'mys13') return { ...structuredClone(MY_S13), parts: structuredClone([...MY_S13.parts, ...S13_KIT.stockFront, ...S13_KIT.stockRear]), id: newId(), name: 'S13 kit' };
  // The game's own FC RX-7 body, as it ships.
  if (start === 'nsx') return { ...structuredClone(MY_NSX), id: newId(), name: 'NSX' };
  // The game's E30 325i coupe as it ships (its stock bumpers and skirts are tagged 'front', 'rear'
  // and 'side', so kit parts made on it can take their place).
  if (start === 'mye30') return { ...structuredClone(MY_E30), id: newId(), name: '325i kit' };
  // His own low-poly E30, in pieces and with its photos on, to build kits on.
  if (start === 'e30low') return { ...structuredClone(MY_E30_LOW), id: newId(), name: 'E30 low poly kit' };
  if (start === 'e30lowkit') return { ...structuredClone(MY_E30_LOW), parts: structuredClone([...MY_E30_LOW.parts, ...Object.values(E30_LOW_KIT).flat()]), id: newId(), name: 'E30 sport kit' };
  if (start === 'e36m3') return { ...structuredClone(MY_E36M3), id: newId(), name: 'E36 M3 kit' };
  if (start === 'e36it') return { ...structuredClone(MY_E36_TOURING), id: newId(), name: '328i Touring kit' };
  if (start === 'e36') return { ...structuredClone(MY_E36), id: newId(), name: '328i kit' };
  if (start === 'f355') return { ...structuredClone(MY_F355), id: newId(), name: 'F355 kit' };
  if (start === 'rx7' || start === 'myrx7') return { ...structuredClone(MY_RX7), id: newId(), name: 'RX-7 kit' };
  // The game's own EF Civic body, as it ships.
  if (start === 'civic' || start === 'mycivic') return { ...structuredClone(MY_CIVIC), parts: structuredClone([...MY_CIVIC.parts, ...CIVIC_KIT.stockFront, ...CIVIC_KIT.stockSide, ...CIVIC_KIT.stockFenders, ...CIVIC_KIT.stockHood, ...CIVIC_KIT.stockWing, ...CIVIC_KIT.stockMirrors]), id: newId(), name: 'Civic SiR kit' };
  // The game's bodies come in pieces (about 50), so any bit of them can be picked or deleted.
  const stock = STOCK_NAMES[start] ? start : 'e30';
  const parts = start === 'plain' ? starterParts() : splitStock(stockPart(stock));
  const paint = stock === 'rx7' ? '#c8241d' : '#efeee6';
  const label = { e30: '325i', rx7: 'RX-7', s13: 'S13', civic: 'Civic SiR' }[stock];
  return { id: newId(), name: start === 'plain' ? 'My car' : `${label} kit`, base: start === 'plain' ? 'e30' : stock, paint, parts };
}
function stockPart(model) {
  return { type: 'stock', model, p: [0, 0, 0], s: [1, 1, 1], r: [0, 0, 0], mat: 'paint' };
}
let design;
try {
  // car-builder.html?start=s13 (or civic, e30, plain) opens a fresh car of that kind.
  const start = new URLSearchParams(location.search).get('start');
  // ?start=mym3 opens the game's own My M3, exactly as it ships, to carry on from.
  const was = loadDraft();
  design = (start && blank(start)) || was || blank();
  if (start) {
    // The link is used up: from here on a refresh opens the car you're working on, not a new one.
    const url = new URL(location.href);
    url.searchParams.delete('start');
    history.replaceState(null, '', url);
    // The car that was open before, if it never made it into MY CARS, goes there now.
    if (was && !loadDesigns().some((d) => d.id === was.id)) saveDesign(was);
  }
} catch {
  design = blank();
}
let selected = -1;
let mode = 'move';
const steps = { move: 0.05, size: 0.05, turn: 5, tilt: 5 };
const undoStack = [];
const redoStack = []; // what UNDO took back, for REDO

let changed = false; // by you, since it was opened: only then is it kept in MY CARS as you go
function remember() {
  changed = true;
  undoStack.push(packed(design));
  if (undoStack.length > 80) undoStack.shift();
  redoStack.length = 0; // a new change: what was undone can't be redone any more
}
// Steps to undo, as text. Photos (STAMP) are big and don't change, so each is kept once.
const photoIds = new Map();
const photoList = [];
function packed(d) {
  return JSON.stringify(d, (k, v) => {
    if (k !== 'pic' || typeof v !== 'string') return v;
    if (!photoIds.has(v)) photoIds.set(v, photoList.push(v) - 1);
    return photoIds.get(v);
  });
}
const unpacked = (t) => JSON.parse(t, (k, v) => (k === 'pic' && typeof v === 'number' ? photoList[v] : v));
function saveDraft() {
  keepDraft(design, changed);
}

// ---------- Scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1e25);
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
camera.position.set(4.6, 2.4, 5.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.6, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.52;
controls.minDistance = 1.2;
controls.maxDistance = 14;
const hemi = new THREE.HemisphereLight(0xdde6ff, 0x3a3328, 1.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(4, 7, 3);
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.5, far: 30 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.015;
scene.add(sun, sun.target);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // crisp edges
// The floor catches the car's shadow.
const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.55 }));
shadowFloor.rotation.x = -Math.PI / 2;
shadowFloor.position.y = 0.002;
shadowFloor.receiveShadow = true;
scene.add(shadowFloor);
// LIGHT: soft all round; harsh (one strong light from above and to the side, deep shadows); or
// raking (low light skimming across the body from beside you, so every seam, step and
// mismatched panel throws a shadow).
const LIGHTS = ['soft', 'harsh', 'rake'];
let lightMode = (() => {
  try {
    return LIGHTS.includes(localStorage.getItem('builder-light')) ? localStorage.getItem('builder-light') : 'soft';
  } catch {
    return 'soft';
  }
})();
function setLight(mode) {
  lightMode = mode;
  try {
    localStorage.setItem('builder-light', mode);
  } catch {}
  const soft = mode === 'soft';
  hemi.intensity = soft ? 1.6 : mode === 'harsh' ? 0.22 : 0.18;
  sun.intensity = soft ? 2.2 : 4.2;
  sun.castShadow = !soft;
  shadowFloor.visible = !soft;
  if (soft) sun.position.set(4, 7, 3);
  if (mode === 'harsh') sun.position.set(-3.5, 6, 2.5); // high and to the side: hard shadows down every step
  sun.target.position.set(0, 0.5, 0);
  const b = document.getElementById('b-light');
  if (b) b.textContent = `LIGHT: ${mode.toUpperCase()}`;
}
// Raking light follows you round: from your side, low, across the car.
function aimRake() {
  if (lightMode !== 'rake') return;
  const t = controls.target;
  const off = camera.position.clone().sub(t);
  const a = Math.atan2(off.x, off.z) + 1.25;
  sun.position.set(t.x + Math.sin(a) * 6, t.y + 1.3, t.z + Math.cos(a) * 6);
  sun.target.position.copy(t);
}
const grid = new THREE.GridHelper(10, 20, 0x4a5260, 0x2a3038);
scene.add(grid);
// An arrow on the ground pointing to the front of the car.
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 3).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8a33a }));
arrow.position.set(0, 0.01, 3.1);
scene.add(arrow);

const partsGroup = new THREE.Group();
scene.add(partsGroup);
const wheelGroup = new THREE.Group();
scene.add(wheelGroup);
let ghost = null;
let ghostOn = false;

// Both sides draw, so a hairline crack between two shapes shows paint, not the dark background.
const paintMat = new THREE.MeshPhongMaterial({ color: design.paint, flatShading: true, shininess: 70, specular: 0x555555, side: THREE.DoubleSide });
const glassMat = new THREE.MeshLambertMaterial({ color: 0x29323d, transparent: true, opacity: 0.85, flatShading: true });
const headMat = new THREE.MeshLambertMaterial({ color: 0xe8ecf0, emissive: 0x666666, flatShading: true });
const tailMat = new THREE.MeshLambertMaterial({ color: 0xd0141c, emissive: 0x400000, flatShading: true });
const solidMats = new Map();
function matFor(part) {
  if (part.mat === 'paint') return paintMat;
  if (part.mat === 'glass') return glassMat;
  if (part.mat === 'head') return headMat;
  if (part.mat === 'tail') return tailMat;
  const c = part.mat === 'color' ? part.color || '#888888' : '#' + new THREE.Color(...MATS[part.mat]).getHexString();
  if (!solidMats.has(c)) solidMats.set(c, new THREE.MeshLambertMaterial({ color: c, flatShading: true, side: THREE.DoubleSide }));
  return solidMats.get(c);
}

// Each part's meshes (itself and its mirror copy), rebuilt when it changes.
let meshes = [];
let blueprint = null; // BLUEPRINT's straight-on views (set up at the end)
let stamp = null; // STAMP's photos (the same)
let smooth = null; // SMOOTH's brush (the same)
const selBox = new THREE.Box3Helper(new THREE.Box3(), 0xffd23f);
// (in a frame that leans with a tilted group)
const selFrame = new THREE.Group();
selFrame.add(selBox);
scene.add(selFrame);
// The shapes sit a hair behind the handles and corner dots drawn on them.
for (const m of [paintMat, glassMat, headMat, tailMat]) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
const trimMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
// REVERSE BUILD shapes (holes): invisible, so you see just what they cut; you can still tap one to pick it.
// (Fully clear: you only see the cut. Still there to tap and pick; picked, its outline shows.)
const cutMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
let cuts = [];
const BUCKET_MAT = { paint: paintMat, glass: glassMat, head: headMat, tail: tailMat, trim: trimMat };
// The drawing on the car (DRAW): one texture over every surface.
const art = paintTexture(design.paintLayer);
for (const m of Object.values(BUCKET_MAT)) addPaintLayer(addSoft(m), art.tex);
function repaint() {
  art.ctx.clearRect(0, 0, art.canvas.width, art.canvas.height);
  for (const st of design.paintLayer || []) drawStroke(art.ctx, st);
  art.tex.needsUpdate = true;
  whenStampsLoad(design.paintLayer, repaint);
}

// A part's meshes: one per kind of surface (paint, trim, glass, lamps), for itself and its copy.
// (live: its shape while SMOOTH is rubbing it, not put into the part yet)
function partMeshes(part, i, live = null) {
  const list = [];
  for (const mirrored of copies(part)) {
    if (part.cut) {
      const { verts, faces } = shownMesh(part, mirrored);
      const pos = [];
      for (const f of faces) for (const v of f) pos.push(...verts[v]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.Mesh(g, cutMat);
      m.renderOrder = 5;
      m.userData = { part: i, mirrored };
      partsGroup.add(m);
      list.push(m);
      continue;
    }
    const mesh = live ? (mirrored ? { ...live, verts: live.verts.map(([x, y, z]) => [-x, y, z]), faces: live.faces.map(([a, b, c]) => [a, c, b]) } : live) : finalMesh(part, mirrored, cuts);
    const { verts, faces, meta } = mesh;
    const soft = part.soft || live ? softNormals(mesh) : null;
    const by = {};
    faces.forEach((f, k) => {
      const look = triLook(part, meta[k]);
      const b = (by[look.bucket] ??= { pos: [], col: [], nrm: [] });
      if (soft) for (const n of soft[k]) b.nrm.push(...n);
      for (const v of f) {
        b.pos.push(...verts[v]);
        b.col.push(...look.color);
      }
    });
    for (const [bucket, { pos, col, nrm }] of Object.entries(by)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      if (part.plain) g.setAttribute('bare', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1));
      if (soft) g.setAttribute('softN', new THREE.Float32BufferAttribute(nrm, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, BUCKET_MAT[bucket]);
      m.userData = { part: i, mirrored };
      partsGroup.add(m);
      list.push(m);
    }
  }
  return list;
}

// light: only the shapes change (a drag), so the panel and its buttons stay as they are.
function rebuild(light = false) {
  // SYMMETRY on: every shape off the middle line has a live mirror twin on the other side.
  if (design.sym) for (const q of design.parts) if (q.type !== 'stock' && !q.nosym && Math.abs(q.p[0]) >= 0.02) q.mirror = true;
  for (const m of partsGroup.children) m.geometry.dispose();
  partsGroup.clear();
  cuts = cutters(design);
  meshes = design.parts.map((part, i) => partMeshes(part, i));
  for (const m of partsGroup.children) {
    m.castShadow = !m.material?.transparent;
    m.receiveShadow = true;
  }
  paintMat.color.set(design.paint);
  if (!light) repaint();
  showSelection(light);
  saveDraft();
}

function showSelection(light = false) {
  if (selected < 0) grouping = false;
  selBox.visible = selected >= 0 && !!meshes[selected] && mode !== 'shape';
  if (selected >= 0 && meshes[selected]) {
    selBox.box.makeEmpty();
    selFrame.quaternion.identity();
    rig = null;
    if (groupMates(selected).length) {
      const r = groupRig();
      selBox.box.copy(r.box);
      selFrame.quaternion.copy(r.frame);
    } else {
      for (const m of meshes[selected]) {
        m.geometry.computeBoundingBox();
        selBox.box.union(m.geometry.boundingBox);
      }
    }
  }
  $('b-group').textContent = grouping ? 'DONE' : design.parts[selected]?.g ? `GROUP (${1 + groupMates(selected).length})` : 'GROUP';
  $('b-group').classList.toggle('on', grouping);
  $('b-ungroup').style.display = design.parts.some((q) => q.g) ? '' : 'none';
  $('panel').classList.toggle('open', selected >= 0);
  document.body.classList.toggle('editing', selected >= 0);
  $('hint').style.display = selected >= 0 ? 'none' : '';
  showHandles();
  if (selected >= 0 && !light) renderPanel();
  blueprint?.changed();
  stamp?.changed();
}

// Where the wheels go: the car it is built on, unless you've moved them (design.wheels).
function axles() {
  const spec = CARS[design.base] || CARS.e30;
  const w = design.wheels || {};
  return {
    r: spec.wheelRadius || 0.305,
    fz: w.fz ?? spec.frontAxleZ ?? 1.28,
    rz: w.rz ?? spec.rearAxleZ ?? -1.29,
    ft: w.ft ?? spec.trackFront ?? 1.41,
    rt: w.rt ?? spec.trackRear ?? spec.trackFront ?? 1.41,
  };
}
const tyreOn = new THREE.MeshLambertMaterial({ color: 0x18181a, emissive: 0x6a3a00 });
let wheelEdit = null; // 'front' / 'rear' while moving an axle

// The wheels, where the game will put them.
function buildWheels() {
  queueMicrotask(() => wheelGroup.traverse((o) => o.isMesh && (o.castShadow = true)));
  wheelGroup.clear();
  const W = axles();
  const tyre = new THREE.MeshLambertMaterial({ color: 0x18181a });
  const rim = new THREE.MeshLambertMaterial({ color: 0x9da2a8 });
  const r = W.r;
  for (const [z, track, axle] of [[W.fz, W.ft, 'front'], [W.rz, W.rt, 'rear']]) {
    const on = wheelEdit === axle;
    for (const side of [1, -1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.2, 18).rotateZ(Math.PI / 2), on ? tyreOn : tyre);
      w.position.set((side * track) / 2, r, z);
      w.userData.axle = axle;
      const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.6, 14).rotateY((side * Math.PI) / 2), rim);
      face.position.set((side * track) / 2 + side * 0.101, r, z);
      face.userData.axle = axle;
      wheelGroup.add(w, face);
    }
  }
  if (ghostOn) makeGhost();
}

// The car it is built on, see-through, to build around.
function makeGhost() {
  if (ghost) scene.remove(ghost);
  ghost = null;
  if (!ghostOn) return;
  const spec = CARS[design.base] || CARS.e30;
  const model = new CarModel(spec, spec.shape);
  ghost = model.body;
  model.cockpit.root.visible = false;
  ghost.removeFromParent();
  ghost.position.set(0, 0, 0);
  ghost.traverse((o) => {
    if (!o.isMesh) return;
    o.material = new THREE.MeshBasicMaterial({ color: 0x7fb8ff, transparent: true, opacity: 0.14, depthWrite: false, wireframe: false });
    o.raycast = () => {};
  });
  scene.add(ghost);
}

// ---------- Editing panel ----------
const AXES = {
  move: [['SIDE', 0], ['UP', 1], ['FORWARD', 2]],
  size: [['WIDTH', 0], ['HEIGHT', 1], ['LENGTH', 2]],
  turn: [['TILT ↕', 0], ['TURN ↔', 1], ['LEAN', 2]],
};
const STEP_CHOICES = { move: [0.01, 0.05, 0.2], size: [0.01, 0.05, 0.2], turn: [1, 5, 15], tilt: [1, 5] };
const MAT_NAMES = { paint: 'PAINT', trim: 'TRIM', black: 'BLACK', chrome: 'CHROME', glass: 'GLASS', head: 'HEADLIGHT', tail: 'TAILLIGHT', color: 'COLOUR' };

function key() {
  return mode === 'move' ? 'p' : mode === 'size' ? 's' : 'r';
}
// A stock body is sized as a share of its real size (100%); everything else in centimetres.
const isStock = () => design.parts[selected]?.type === 'stock';
function fmt(v) {
  if (mode === 'size' && isStock()) return `${Math.round(v * 100)}%`;
  return mode === 'turn' ? `${Math.round(v)}°` : `${(v * 100).toFixed(0)} cm`;
}

function renderPanel() {
  const part = design.parts[selected];
  const kinds = { mesh: part.name || 'Cut shape', box: 'Box', wedge: 'Wedge', taper: 'Taper', pyramid: 'Pyramid', fender: 'Fender', arch: 'Over fender', cyl: 'Cylinder', ball: 'Ball', sketch: 'Sketched shape', stock: `${STOCK_NAMES[part.model] || 'Body'}` };
  $('pname').textContent = pieceName(part) || kinds[part.type] || 'Shape';
  $('b-split').style.display = part.type === 'stock' && part.piece == null ? '' : 'none';
  $('b-hole').style.display = part.type === 'stock' ? 'none' : '';
  $('b-hole').textContent = part.cut ? 'MAKE SOLID' : 'MAKE HOLE';
  $('b-cutnow').style.display = part.cut ? '' : 'none';
  $('b-hole').classList.toggle('on', !!part.cut);
  $('b-inv').style.display = part.cut ? '' : 'none';
  $('b-inv').classList.toggle('on', !!part.inv);
  for (const b of document.querySelectorAll('#modes [data-mode]')) b.classList.toggle('on', b.dataset.mode === mode);
  const styling = mode === 'style';
  const shaping = mode === 'shape';
  $('style').style.display = styling ? '' : 'none';
  $('shape').style.display = shaping ? '' : 'none';
  $('axes').style.display = mode === 'turn' ? '' : 'none';
  $('steps').style.display = mode === 'turn' || mode === 'move' ? '' : 'none';
  $('drag-hint').style.display = mode === 'move' || mode === 'size' || shaping ? '' : 'none';
  $('drag-hint').textContent = {
    move: 'Drag a straight arrow to slide it that way, a curved arrow to tilt it, or the shape itself to move it freely.',
    size: 'Drag the orange handles to stretch or shrink each side.',
    shape: 'Drag any yellow dot to reshape. SOFT pulls the dots around it too; MIRROR does the other side the same.',
  }[mode] || '';
  if (shaping) {
    $('b-sym').classList.toggle('on', shapeOpts.sym);
    for (const b of document.querySelectorAll('[data-soft]')) b.classList.toggle('on', +b.dataset.soft === shapeOpts.soft);
    $('detail-row').style.display = part.type === 'stock' ? 'none' : '';
    for (const b of document.querySelectorAll('[data-detail]')) b.classList.toggle('on', +b.dataset.detail === (part.d ?? 2));
    $('bevel-row').style.display = part.type === 'stock' || part.type === 'ball' ? 'none' : '';
    for (const b of document.querySelectorAll('[data-bevel]')) b.classList.toggle('on', +b.dataset.bevel === (part.bevel || 0));
    // A fender or sketched shape bevels the edges round its outline, so there's no choosing.
    $('bevel-edges').style.display = EXTRUDED(part) || !(part.bevel > 0) ? 'none' : '';
    for (const b of document.querySelectorAll('[data-edges]')) b.classList.toggle('on', b.dataset.edges === (part.bevelEdges || 'all'));
    return;
  }
  if (mode === 'move') return stepChips('tilt', 'TILT STEP');
  if (mode !== 'turn' && !styling) return;
  if (styling) {
    const mats = $('mats');
    mats.innerHTML = '';
    if (part.type === 'stock') {
      // The stock body keeps its own trim, glass and lamps; its paint is the car's colour.
      mats.innerHTML = '<span class="lbl">The body is painted the car colour (the swatch at the top). Add shapes to change it.</span>';
      $('pcolor').style.display = 'none';
      $('b-mirror').style.display = 'none';
      $('taper').style.display = $('taper-lbl').style.display = 'none';
      return;
    }
    $('b-mirror').style.display = '';
    for (const [m, label] of Object.entries(MAT_NAMES)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.className = part.mat === m ? 'on' : '';
      b.onclick = () => {
        remember();
        part.mat = m;
        rebuild();
      };
      mats.append(b);
    }
    $('pcolor').value = part.color || '#888888';
    $('pcolor').style.display = part.mat === 'color' ? '' : 'none';
    $('b-mirror').classList.toggle('on', !!part.mirror);
    // TOP on a taper (how narrow its top is); THICK on an over fender (how deep its band is).
    const slider = part.type === 'taper' || part.type === 'arch';
    $('taper').style.display = $('taper-lbl').style.display = slider ? '' : 'none';
    $('taper-lbl').textContent = part.type === 'arch' ? 'THICK' : 'TOP';
    if (part.type === 'arch') Object.assign($('taper'), { min: 0.05, max: 0.7, step: 0.01 });
    else Object.assign($('taper'), { min: 0.2, max: 1, step: 0.05 });
    $('taper').value = part.t ?? (part.type === 'arch' ? 0.25 : 0.65);
    return;
  }
  const axes = $('axes');
  axes.innerHTML = '';
  valEls = [];
  for (const [label, k] of AXES[mode]) {
    const row = document.createElement('div');
    row.className = 'axis';
    row.innerHTML = `<span class="lbl">${label}</span><button type="button">−</button><span class="val">${fmt(groupMates(selected).length ? groupTurn()[k] : part[key()][k])}</span><button type="button">+</button>`;
    const [minus, plus] = row.querySelectorAll('button');
    valEls[k] = row.querySelector('.val');
    holdRepeat(minus, () => nudge(k, -1));
    holdRepeat(plus, () => nudge(k, 1));
    axes.append(row);
  }
  stepChips(mode, 'STEP');
}
function stepChips(what, label) {
  const st = $('steps');
  st.innerHTML = `<span class="lbl">${label}</span>`;
  for (const v of STEP_CHOICES[what]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = what === 'turn' || what === 'tilt' ? `${v}°` : `${Math.round(v * 100)} cm`;
    b.className = steps[what] === v ? 'on' : '';
    b.onclick = () => {
      steps[what] = v;
      renderPanel();
    };
    st.append(b);
  }
  if (what === 'tilt') st.insertAdjacentHTML('beforeend', '<span class="lbl" id="tilt-now" style="min-width: 5em"></span>');
}

function nudge(k, dir) {
  if (mode === 'turn' && groupMates(selected).length) return nudgeGroup(k, dir);
  const part = design.parts[selected];
  const arr = part[key()];
  let v = arr[k] + dir * (mode === 'size' && isStock() ? 0.01 : steps[mode]);
  if (mode === 'size') v = Math.max(isStock() ? 0.5 : 0.01, isStock() ? Math.min(1.5, v) : v);
  if (mode === 'move' && k === 1) v = Math.max(-0.2, v);
  if (mode === 'turn') v = ((((v + 180) % 360) + 360) % 360) - 180;
  arr[k] = Math.round(v * 1000) / 1000;
  mirrorToPartner(selected);
  rebuild(true);
  if (valEls[k]) valEls[k].textContent = fmt(arr[k]);
}
// TURN on a group: the whole group turns about its middle.
function nudgeGroup(k, dir) {
  if (groupRig().both && k !== 0) freeTwins();
  const e = groupTurn();
  e[k] = ((((e[k] + dir * steps.turn + 180) % 360) + 360) % 360) - 180;
  const r = groupRig();
  const to = new THREE.Quaternion().setFromEuler(new THREE.Euler(...e.map((v) => (v * Math.PI) / 180), 'YXZ'));
  const q = to.clone().multiply(r.frame.clone().invert());
  applySolid(solidParts(r), turnAbout(r.centre, q), true);
  setFrame(to);
  rebuild(true);
  groupTurn().forEach((v, i) => valEls[i] && (valEls[i].textContent = fmt(v)));
}
let valEls = [];

// Press and hold a button to keep going (after a short pause), like a keyboard key.
function holdRepeat(btn, fn) {
  let timer = null;
  const stop = () => {
    clearTimeout(timer);
    clearInterval(timer);
    timer = null;
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    remember();
    fn();
    timer = setTimeout(() => (timer = setInterval(fn, 70)), 380);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop);
  window.addEventListener('pointerup', stop);
}

for (const b of document.querySelectorAll('#modes [data-mode]')) {
  b.onclick = () => {
    mode = b.dataset.mode;
    showSelection();
  };
}
$('b-done').onclick = () => {
  selected = -1;
  showSelection();
};
$('b-split').onclick = () => {
  const part = design.parts[selected];
  remember();
  const pieces = splitStock(part);
  design.parts.splice(selected, 1, ...pieces);
  selected = -1;
  rebuild();
  toast(`Split into ${pieces.length} pieces: tap any one to move, reshape or delete it`);
};
// ---------- Groups: shapes that act as one solid object ----------
// Parts with the same g are a group: it moves, stretches and tilts as if it were one shape.
// design.gr[g] is how far the group has been tilted (a quaternion), so its box leans with it.
let grouping = false; // tapping shapes adds them to (or takes them out of) the picked one's group
function groupMates(i) {
  const g = design.parts[i]?.g;
  if (!g) return [];
  const out = [];
  design.parts.forEach((q, j) => {
    if (j !== i && q.g === g) out.push(j);
  });
  return out;
}
let rig = null; // the picked group's box and middle, until something changes
const hasTwin = (q) => copies(q).length > 1;
function setFrame(q) {
  const g = design.parts[selected].g;
  (design.gr ??= {})[g] = q.toArray().map((v) => Math.round(v * 1e7) / 1e7);
  rig = null;
}
function groupTurn() {
  const e = new THREE.Euler().setFromQuaternion(groupRig().frame, 'YXZ');
  return [e.x, e.y, e.z].map((v) => Math.round((v * 180 * 100) / Math.PI) / 100);
}
// members: the shapes in it, and whether each one's own copy is across the car from the rest (flip).
// both: the group reaches over the middle of the car and has mirror twins in it.
// box: round all of it, in the group's own (tilted) frame; centre: its middle, in the car.
function groupRig() {
  if (rig) return rig;
  const idx = [selected, ...groupMates(selected)];
  const parts = idx.map((i) => design.parts[i]);
  const frame = new THREE.Quaternion();
  if (idx.length > 1 && design.gr?.[parts[0].g]) frame.fromArray(design.gr[parts[0].g]).normalize();
  const twins = parts.some(hasTwin);
  let side = Math.sign(parts[0].p[0]) || 1;
  let both = false;
  if (twins && !parts.every(hasTwin)) {
    const lone = parts.filter((q) => !hasTwin(q)).map((q) => boxOf(q));
    if (lone.every((b) => b.min.x > -0.02)) side = 1;
    else if (lone.every((b) => b.max.x < 0.02)) side = -1;
    else both = true;
  }
  const members = parts.map((part, n) => ({ part, i: idx[n], flip: hasTwin(part) && !both && idx.length > 1 && Math.sign(part.p[0]) !== side }));
  const back = frame.clone().invert();
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const { part, flip } of members)
    for (const m of both ? copies(part) : [flip]) for (const c of shownMesh(part, m).verts) box.expandByPoint(v.set(...c).applyQuaternion(back));
  const centre = box.getCenter(new THREE.Vector3()).applyQuaternion(frame);
  if (both) centre.x = 0;
  return (rig = { members, both, frame, box, centre });
}
const solidParts = (r) => r.members.map((m) => ({ ...m, m0: snapshot(m.part), x0: m.part.p[0] }));
// Move every shape in the list by the same matrix, as one object.
function applySolid(list, A, turning = false) {
  for (const { part, m0, flip, x0 } of list) {
    place(part, m0, A, flip);
    // With SYMMETRY on, a shape tilted off the middle line shouldn't sprout a twin.
    if (turning && design.sym && part.type !== 'stock' && !part.mirror && Math.abs(x0) < 0.02) part.nosym = true;
  }
  for (const { i } of list) mirrorToPartner(i);
}
// Mirror twins can't follow a group that leans or slides to one side: they become shapes of
// their own in it, so the group stays in one piece.
function freeTwins() {
  const add = [];
  for (const { part } of groupRig().members) {
    if (part.type === 'stock') continue;
    if (hasTwin(part)) add.push({ ...bakeCut(part, true, [], true), ...(part.cut ? { cut: true } : {}), ...(part.inv ? { inv: true } : {}), nosym: true });
    delete part.mirror;
    part.nosym = true;
  }
  design.parts.push(...add);
  rig = null;
  toast('Left and right copies are now separate shapes, so the group stays in one piece');
}
$('b-group').onclick = () => {
  const part = design.parts[selected];
  if (!part) return;
  if (!grouping) {
    grouping = true;
    remember();
    part.g ??= `g${Date.now().toString(36)}`;
    toast('Tap the shapes to group with this one (tap again to take one out), then DONE');
  } else {
    grouping = false;
    // A group of one is no group.
    if (!groupMates(selected).length) delete part.g;
    const n = 1 + groupMates(selected).length;
    toast(n > 1 ? `${n} shapes grouped: they move, size and tilt as one object` : 'Not grouped');
  }
  rebuild();
};
$('b-ungroup').onclick = () => {
  const n = design.parts.filter((q) => q.g).length;
  if (!n) return;
  remember();
  for (const q of design.parts) delete q.g;
  delete design.gr;
  grouping = false;
  rebuild();
  toast(`Ungrouped all ${n} shapes (UNDO puts the groups back)`);
};
function groupTap(i) {
  const g = design.parts[selected].g;
  const q = design.parts[i];
  remember();
  if (q.g === g) delete q.g;
  else q.g = g;
  rebuild();
}

$('b-del').onclick = () => {
  remember();
  design.parts.splice(selected, 1);
  selected = -1;
  rebuild();
};
$('b-dup').onclick = () => {
  remember();
  const copy = JSON.parse(JSON.stringify(design.parts[selected]));
  delete copy.g;
  design.parts.push(copy);
  selected = design.parts.length - 1;
  rebuild();
  toast('Copied: the copy is in the same spot (picked, ready to move)');
};
$('b-mirror').onclick = () => {
  remember();
  const part = design.parts[selected];
  part.mirror = !part.mirror;
  if (part.mirror && Math.abs(part.p[0]) < 0.02) toast('Move it to one side (SIDE) to see the mirror copy');
  rebuild();
};
$('pcolor').oninput = (e) => {
  const part = design.parts[selected];
  part.color = e.target.value;
  rebuild(true);
};
$('pcolor').onchange = () => remember();
$('taper').oninput = (e) => {
  design.parts[selected].t = +e.target.value;
  rebuild(true);
};

// ---------- Adding shapes ----------
const NEW = {
  box: { s: [0.6, 0.3, 0.8] },
  wedge: { s: [1.4, 0.4, 0.8] },
  taper: { s: [1.4, 0.5, 2], t: 0.65 },
  pyramid: { s: [0.5, 0.4, 0.5] },
  fender: { s: [0.06, 0.4, 0.8] },
  arch: { s: [0.08, 0.4, 0.8], t: 0.25 },
  cyl: { s: [0.3, 0.3, 0.3] },
  ball: { s: [0.3, 0.3, 0.3] },
};
for (const b of document.querySelectorAll('[data-add]')) {
  b.onclick = () => {
    remember();
    const type = b.dataset.add;
    if (STOCK_NAMES[type]) {
      // The whole body, where the game puts it, on that car's wheels.
      const pieces = splitStock(stockPart(type));
      design.parts.push(...pieces);
      design.base = type;
      selected = -1;
      mode = 'move';
      syncTop();
      buildWheels();
      rebuild();
      toast(`${STOCK_NAMES[type]} added in ${pieces.length} pieces: tap any piece to move, reshape or delete it`);
      return;
    }
    design.parts.push({ type, p: [0, 1.5, 0], s: [...NEW[type].s], r: [0, 0, 0], mat: 'paint', ...(NEW[type].t ? { t: NEW[type].t } : {}), ...cutKind() });
    selected = design.parts.length - 1;
    mode = 'move';
    rebuild();
    toast(reverseOn && invertOn ? 'New inverted shape (invisible: its outline shows while picked): move it into a shape to keep only what is inside it' : reverseOn ? 'New hole shape (invisible: its outline shows while picked): move it into a shape to cut it out' : 'New shape above the car: move it into place');
  };
}

// ---------- REVERSE BUILD: new shapes cut holes instead of adding ----------
let reverseOn = false;
// INVERT: the hole is everything round the shape, and what is inside it stays.
let invertOn = false;
const cutKind = () => (reverseOn ? { cut: true, ...(invertOn ? { inv: true } : {}) } : {});
function setReverse(on) {
  reverseOn = on;
  $('b-reverse').classList.toggle('on', on);
  $('b-reverse').textContent = on ? 'REVERSE: ON' : 'REVERSE BUILD';
  document.body.classList.toggle('reverse', on);
  $('b-invert').style.display = on ? '' : 'none';
}
function setInvert(on) {
  invertOn = on;
  $('b-invert').classList.toggle('on', on);
  $('b-invert').textContent = on ? 'INVERT: ON' : 'INVERT';
}
$('b-invert').onclick = () => {
  setInvert(!invertOn);
  toast(invertOn ? 'Invert: shapes you add now cut away everything around them. What is inside stays' : 'Invert off: shapes you add cut out what is inside them');
};
// The same for the hole shape you have picked.
$('b-inv').onclick = () => {
  const part = design.parts[selected];
  if (!part?.cut) return;
  remember();
  if (part.inv) delete part.inv;
  else part.inv = true;
  rebuild();
  toast(part.inv ? 'Inverted: the shapes it touches keep only what is inside it' : 'Back to a normal hole');
};
$('b-reverse').onclick = () => {
  setReverse(!reverseOn);
  toast(reverseOn ? 'Reverse build: shapes you add now cut holes through whatever they overlap' : 'Reverse build off: shapes you add are solid again');
};
// CUT: the picked hole shape cuts everything in its path for good, and goes.
$('b-cutnow').onclick = () => {
  const hi = selected;
  const hole = design.parts[hi];
  if (!hole?.cut) return;
  const holes = [hole];
  // A hole on the middle line (or mirrored) cuts both sides alike, so mirrored shapes stay mirrored.
  const even = hole.mirror || Math.abs(hole.p[0]) < 0.02;
  const out = [];
  let n = 0;
  design.parts.forEach((q, i) => {
    if (i === hi) return;
    if (q.cut) return void out.push(q);
    if (q.mirror && !even) {
      const a = bakeCut(q, false, holes);
      const b = bakeCut(q, true, holes);
      if (!a && !b) return void out.push(q);
      // Cut on one side only: the two sides become shapes of their own.
      for (const [m, mirrored] of [[a, false], [b, true]]) out.push({ ...(m || bakeCut(q, mirrored, holes, true)), nosym: true });
      n++;
      return;
    }
    const b = bakeCut(q, false, holes);
    if (!b) return void out.push(q);
    if (q.mirror) b.mirror = true;
    out.push(b);
    n++;
  });
  if (!n) {
    toast('The hole shape is not touching anything to cut');
    return;
  }
  remember();
  design.parts = out;
  selected = -1;
  rebuild();
  toast(`Cut through ${n} shape${n > 1 ? 's' : ''}: the hole is part of them now (UNDO puts it back)`);
};
// Turn the picked shape into a hole, or back into a solid.
$('b-hole').onclick = () => {
  const part = design.parts[selected];
  if (!part || part.type === 'stock') return toast('Body pieces can be cut, but not turned into holes');
  remember();
  delete part.inv;
  if (part.cut) delete part.cut;
  else part.cut = true;
  rebuild();
  toast(part.cut ? 'Now a hole: it cuts through whatever it overlaps' : 'Solid again');
};

// ---------- Handles: orange size handles, yellow corner dots ----------
const handles = new THREE.Group();
handles.renderOrder = 10;
scene.add(handles);
const handleMat = new THREE.MeshBasicMaterial({ color: 0xff8a1f, depthTest: false, transparent: true });
const handleGeo = new THREE.BoxGeometry(1, 1, 1);
// MOVE arrows: one per direction (red across the car, green up, blue along it), 1 long, along +y.
const arrowGeo = (() => {
  const shaft = new THREE.CylinderGeometry(0.035, 0.035, 0.75, 8).translate(0, 0.375, 0);
  const tip = new THREE.ConeGeometry(0.1, 0.25, 12).translate(0, 0.875, 0);
  const merged = new THREE.BufferGeometry();
  const a = shaft.toNonIndexed().getAttribute('position').array;
  const b = tip.toNonIndexed().getAttribute('position').array;
  merged.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b], 3));
  return merged;
})();
const arrowMats = [0xff4d4d, 0x4fd18b, 0x4d8dff].map((color) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }));
// (a wider, invisible grab area round each arrow, so it's easy to catch with a finger)
const arrowGrabGeo = new THREE.CylinderGeometry(0.16, 0.16, 1, 8).translate(0, 0.5, 0);
const arrowGrabMat = new THREE.MeshBasicMaterial({ visible: false });
// TILT arrows: a curved, two-headed arrow round each direction (same colours), radius 1, in the
// xy plane, centred on +x.
const TILT_HALF = 0.5; // half its sweep, in radians
const arcOf = (tube) => new THREE.TorusGeometry(1, tube, 8, 20, TILT_HALF * 2).rotateZ(-TILT_HALF);
const tiltGeo = (() => {
  const tip = (sign) => new THREE.ConeGeometry(0.11, 0.24, 12).scale(1, sign, 1).translate(1, sign * 0.06, 0).rotateZ(sign * TILT_HALF);
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute([arcOf(0.04), tip(1), tip(-1)].flatMap((g) => [...g.toNonIndexed().getAttribute('position').array]), 3));
  return merged;
})();
const tiltGrabGeo = arcOf(0.2);
for (const m of arrowMats) m.side = THREE.DoubleSide;
const UNIT = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const dotMat = new THREE.PointsMaterial({ color: 0xffd23f, size: 6, sizeAttenuation: false });
const activeDot = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30, depthTest: false }));
activeDot.renderOrder = 11;
activeDot.visible = false;
scene.add(activeDot);
let dots = null;
const shapeOpts = { sym: true, soft: 0.1 };

// The part's own box: its corners' extent in its own space.
function localBox(part) {
  const b = new THREE.Box3();
  for (const c of localCorners(part)) b.expandByPoint(new THREE.Vector3(...c));
  return b;
}

function showHandles() {
  handles.clear();
  dots = null;
  if (selected < 0) return;
  const part = design.parts[selected];
  const m = partMatrix(part);
  const camDist = camera.position.distanceTo(controls.target);
  if (mode === 'move') {
    // Arrows out of the middle of the shape, both ways along each direction.
    // (of the whole group, if it is in one)
    const c = groupMates(selected).length ? groupRig().centre.clone() : localBox(part).getCenter(new THREE.Vector3()).applyMatrix4(m);
    const len = camDist * 0.11;
    const turn = [new THREE.Euler(0, 0, -Math.PI / 2), new THREE.Euler(0, 0, 0), new THREE.Euler(Math.PI / 2, 0, 0)];
    for (let a = 0; a < 3; a++)
      for (const sign of [1, -1]) {
        const g = new THREE.Group();
        const arrow = new THREE.Mesh(arrowGeo, arrowMats[a]);
        arrow.renderOrder = 10;
        const grab = new THREE.Mesh(arrowGrabGeo, arrowGrabMat);
        g.add(arrow, grab);
        g.rotation.copy(turn[a]);
        if (sign < 0) g.rotateZ(Math.PI);
        g.position.copy(c);
        g.scale.setScalar(len);
        arrow.userData = grab.userData = { axis: a, centre: c };
        handles.add(g);
      }
    // The curved ones sit between them, on the side facing you.
    const eye = camera.position.clone().sub(c);
    for (let a = 0; a < 3; a++) {
      const [u, v] = [(a + 1) % 3, (a + 2) % 3];
      const mid = Math.atan2(eye.getComponent(v) < 0 ? -1 : 1, eye.getComponent(u) < 0 ? -1 : 1) + (drag?.kind === 'tilt' && drag.axis === a ? drag.shown : 0);
      const g = new THREE.Group();
      const arc = new THREE.Mesh(tiltGeo, arrowMats[a]);
      arc.renderOrder = 10;
      const grab = new THREE.Mesh(tiltGrabGeo, arrowGrabMat);
      g.add(arc, grab);
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(UNIT[u], UNIT[v], UNIT[a])).multiply(new THREE.Quaternion().setFromAxisAngle(UNIT[2], mid));
      g.position.copy(c);
      g.scale.setScalar(len);
      arc.userData = grab.userData = { tilt: true, axis: a, centre: c, radius: len };
      handles.add(g);
    }
  }
  if (mode === 'size' && groupMates(selected).length) {
    // A group: handles on the box round all of it.
    const { box, frame, both } = groupRig();
    for (let a = 0; a < 3; a++)
      for (const sign of [1, -1]) {
        const at = box.getCenter(new THREE.Vector3());
        const opp = at.clone();
        at.setComponent(a, sign > 0 ? box.max.getComponent(a) : box.min.getComponent(a));
        opp.setComponent(a, sign > 0 ? box.min.getComponent(a) : box.max.getComponent(a));
        const h = new THREE.Mesh(handleGeo, handleMat);
        at.applyQuaternion(frame);
        opp.applyQuaternion(frame);
        // With mirror twins on both sides, the width grows out from the middle of the car.
        if (both && a === 0) opp.x = 0;
        h.position.copy(at);
        h.quaternion.copy(frame);
        h.scale.setScalar(camDist * 0.014);
        h.userData = { axis: a, sign, solid: true, opp, ext: both && a === 0 ? Math.abs(at.x) : box.max.getComponent(a) - box.min.getComponent(a) };
        h.renderOrder = 10;
        handles.add(h);
      }
  } else if (mode === 'size') {
    const b = localBox(part);
    const c = b.getCenter(new THREE.Vector3());
    for (let a = 0; a < 3; a++) {
      for (const sign of [1, -1]) {
        const local = c.clone();
        local.setComponent(a, sign > 0 ? b.max.getComponent(a) : b.min.getComponent(a));
        const h = new THREE.Mesh(handleGeo, handleMat);
        h.position.copy(local.clone().applyMatrix4(m));
        h.scale.setScalar(camDist * 0.014);
        h.userData = { axis: a, sign, local };
        h.renderOrder = 10;
        handles.add(h);
      }
    }
  }
  if (mode === 'shape') {
    const { verts, faces, meta } = partMesh(part);
    // A stock body: dots on its panels and glass only (the trim lines, badges and lamps on them
    // follow with SOFT), so they don't bury the car.
    let ids = verts.map((_, i) => i);
    if (part.type === 'stock') {
      const keep = new Set();
      faces.forEach((f, k) => (meta[k].bucket === 'paint' || meta[k].bucket === 'glass') && f.forEach((v) => keep.add(v)));
      // And one dot per 9 cm patch of it: drag one with SOFT on to move the patch around it.
      const cells = new Set();
      ids = [...keep].filter((i) => {
        const c = verts[i].map((x) => Math.round(x / 0.09)).join(',');
        if (cells.has(c)) return false;
        cells.add(c);
        return true;
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(ids.flatMap((i) => verts[i]), 3));
    dots = new THREE.Points(g, dotMat);
    dots.userData.ids = ids;
    handles.add(dots);
  }
}

// ---------- Dragging: shapes, size handles and corners ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function aim(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray;
}
// Where the pointer is on a flat sheet facing the camera through `point`.
function onSheet(plane, out = new THREE.Vector3()) {
  return ray.ray.intersectPlane(plane, out);
}
// How far along a line (through o, along d) the pointer is.
function alongLine(o, d) {
  const u = ray.ray.direction;
  const w0 = new THREE.Vector3().subVectors(o, ray.ray.origin);
  const b = d.dot(u);
  const den = 1 - b * b;
  if (Math.abs(den) < 1e-4) return null;
  return (b * u.dot(w0) - d.dot(w0)) / den;
}

let drag = null;
function startDrag(e) {
  if (selected < 0 || e.target !== renderer.domElement || !e.isPrimary) return false;
  aim(e);
  const part = design.parts[selected];
  const camDir = camera.getWorldDirection(new THREE.Vector3());
  if (mode === 'size') {
    const hit = ray.intersectObjects(handles.children)[0];
    if (!hit) return false;
    const h = hit.object;
    if (h.userData.solid) {
      const { axis, sign, opp, ext } = h.userData;
      if (ext < 1e-4) return false;
      const r = groupRig();
      const dir = UNIT[axis].clone().multiplyScalar(sign).applyQuaternion(r.frame);
      drag = { kind: 'solid', axis, o: h.position.clone(), dir, t0: alongLine(h.position, dir) ?? 0, ext, opp, frame: r.frame.clone(), list: solidParts(r) };
      remember();
      return true;
    }
    const m = partMatrix(part);
    const dir = new THREE.Vector3().setComponent(h.userData.axis, h.userData.sign).transformDirection(m);
    const box = localBox(part);
    const opp = h.userData.local.clone();
    opp.setComponent(h.userData.axis, h.userData.sign > 0 ? box.min.getComponent(h.userData.axis) : box.max.getComponent(h.userData.axis));
    drag = { kind: 'size', axis: h.userData.axis, o: h.position.clone(), dir, t0: alongLine(h.position, dir) ?? 0, s0: [...part.s], p0: [...part.p], ext: box.max.getComponent(h.userData.axis) - box.min.getComponent(h.userData.axis), opp, stretch: new THREE.Vector3().setFromMatrixColumn(m, h.userData.axis).length() / part.s[h.userData.axis] };
  } else if (mode === 'shape') {
    if (!dots) return false;
    const dist = camera.position.distanceTo(controls.target);
    ray.params.Points.threshold = dist * 0.03;
    const hits = ray.intersectObject(dots);
    if (!hits.length) return false;
    // The dot nearest the pointer, among those not hidden behind the body.
    const surface = ray.intersectObjects(meshes[selected])[0];
    const front = hits.filter((h) => !surface || h.distance < surface.distance + 0.04);
    const hit = (front.length ? front : hits).sort((a, b) => a.distanceToRay - b.distanceToRay)[0];
    const world = new THREE.Vector3().fromBufferAttribute(dots.geometry.getAttribute('position'), hit.index);
    const i = dots.userData.ids[hit.index];
    const m = partMatrix(part);
    // The pieces of the same stock body, placed the same way, reshape together, so pulling a
    // panel pulls the trim and the panels next to it too and the body doesn't split at the seams.
    const same = (q) => q === part || (part.type === 'stock' && q.type === 'stock' && q.model === part.model && String(q.p) === String(part.p) && String(q.s) === String(part.s) && String(q.r) === String(part.r) && String(q.k) === String(part.k));
    const targets = design.parts.filter(same).map((q) => ({
      part: q,
      world0: partMesh(q).verts,
      edits0: JSON.parse(JSON.stringify(q.edits || {})),
      mirror: baseMesh(q).mirror,
      toLocal: new THREE.Matrix3().setFromMatrix4(partMatrix(q)).invert(),
    }));
    drag = {
      kind: 'corner',
      i,
      c0: world.toArray(),
      plane: new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, world),
      start: onSheet(new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, world)) || world.clone(),
      targets,
    };
    activeDot.position.copy(world);
    activeDot.scale.setScalar(dist * 0.012);
    activeDot.visible = true;
  } else if (mode === 'move' && ray.intersectObjects(handles.children, true)[0]) {
    // An arrow: the shape slides along that one direction only.
    const grabbed = ray.intersectObjects(handles.children, true)[0];
    const h = grabbed.object.userData;
    if (h.tilt) {
      // A curved arrow: the shape (or the whole group) turns about its middle.
      const c = h.centre.clone();
      const n = UNIT[h.axis];
      const out = grabbed.point.clone().sub(c).projectOnPlane(n).normalize();
      const r = groupRig();
      drag = { kind: 'tilt', axis: h.axis, c, radius: h.radius, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, c), out, side: n.clone().cross(out), at: c.clone().addScaledVector(out, h.radius), turned: 0, last: 0, shown: 0, frame: r.frame.clone(), list: solidParts(r) };
      // Seen nearly edge on, a circle is a line: follow the finger along it instead.
      drag.edge = Math.abs(ray.ray.direction.dot(n)) < 0.3;
      drag.t0 = drag.edge ? alongLine(drag.at, drag.side) ?? 0 : 0;
      if (!drag.edge) drag.last = tiltAngle(drag);
      remember();
      return true;
    }
    const dir = new THREE.Vector3().setComponent(h.axis, 1);
    drag = { kind: 'move', axis: h.axis, o: h.centre.clone(), dir, t0: alongLine(h.centre, dir) ?? 0, p0: [...part.p], flip: 1 };
  } else if (mode === 'move') {
    const hit = ray.intersectObjects(meshes[selected])[0];
    if (!hit) return false;
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, hit.point);
    drag = { kind: 'move', plane, start: hit.point.clone(), p0: [...part.p], flip: hit.object.userData.mirrored ? -1 : 1 };
  } else return false;
  // The rest of its group, as they were when the drag began.
  drag.mates = matesNow();
  drag.both = drag.kind === 'move' && drag.mates.length > 0 && groupRig().both;
  if (drag.kind === 'move' && snapOn) startSnap(drag);
  if (drag.kind === 'corner' && snapOn) drag.cornerSnap = cornerTargets(new Set(drag.targets.map((t) => design.parts.indexOf(t.part))));
  remember();
  return true;
}

function matesNow() {
  const { members } = groupRig();
  return members.slice(1).map((m) => ({ part: m.part, p0: [...m.part.p], flip: m.flip !== members[0].flip ? -1 : 1 }));
}
// How far round the tilt circle the pointer is.
function tiltAngle(d) {
  const p = onSheet(d.plane);
  if (!p) return null;
  p.sub(d.c);
  return Math.atan2(p.dot(d.side), p.dot(d.out));
}
// Tilt or stretch: everything picked goes through one matrix, worked out from where the drag began.
function dragSolid() {
  if (drag.kind === 'solid') {
    const t = alongLine(drag.o, drag.dir);
    if (t == null) return;
    const f = Math.max(Math.min(0.01, drag.ext), Math.round((drag.ext + t - drag.t0) * 1000) / 1000) / drag.ext;
    applySolid(drag.list, stretchFrom(drag.opp, drag.frame, drag.axis, f));
  } else {
    if (drag.edge) {
      const t = alongLine(drag.at, drag.side);
      if (t == null) return;
      drag.turned = (t - drag.t0) / drag.radius;
    } else {
      const now = tiltAngle(drag);
      if (now == null) return;
      const step = now - drag.last;
      drag.turned += Math.atan2(Math.sin(step), Math.cos(step));
      drag.last = now;
    }
    const deg = Math.round((drag.turned * 180) / Math.PI / steps.tilt) * steps.tilt;
    const ang = (deg * Math.PI) / 180;
    if (ang === drag.shown) return;
    if (drag.axis !== 0 && groupRig().both) {
      freeTwins();
      drag.list = solidParts(groupRig());
    }
    drag.shown = ang;
    const q = new THREE.Quaternion().setFromAxisAngle(UNIT[drag.axis], ang);
    applySolid(drag.list, turnAbout(drag.c, q), true);
    if (drag.list.length > 1) setFrame(q.multiply(drag.frame));
    const el = $('tilt-now');
    if (el) el.textContent = `${deg > 0 ? '+' : ''}${deg}°`;
  }
  rebuild(true);
}

function moveDrag(e) {
  aim(e);
  if (drag.kind === 'solid' || drag.kind === 'tilt') return dragSolid();
  const part = design.parts[selected];
  const mm = (v) => Math.round(v * 1000) / 1000;
  if (drag.kind === 'move') {
    let d;
    if (drag.axis != null) {
      const t = alongLine(drag.o, drag.dir);
      if (t == null) return;
      d = drag.dir.clone().multiplyScalar(t - drag.t0);
    } else {
      const p = onSheet(drag.plane);
      if (!p) return;
      d = p.sub(drag.start);
    }
    if (drag.both) {
      // Mirror twins on both sides: dragged freely, the group stays centred on the car. The red
      // arrow does take it sideways, and its twins become shapes of their own.
      if (drag.axis !== 0) d.x = 0;
      else {
        if (Math.abs(d.x) < 0.005) return;
        freeTwins();
        drag.both = false;
        drag.mates = matesNow();
        if (drag.snap) startSnap(drag);
      }
    }
    part.p = [mm(drag.p0[0] + d.x * drag.flip), mm(Math.max(-0.2, drag.p0[1] + d.y)), mm(drag.p0[2] + d.z)];
    // ...and the rest of its group the same way.
    const dp = part.p.map((v, k) => v - drag.p0[k]);
    for (const m of drag.mates) m.part.p = m.p0.map((v, k) => mm(v + dp[k] * (k ? 1 : m.flip)));
    if (drag.snap) {
      const off = snapOffset(drag.snap, dp);
      // (on an arrow, it only snaps along that arrow)
      if (drag.axis != null) for (let k = 0; k < 3; k++) if (k !== drag.axis) off[k] = 0;
      if (drag.both) off[0] = 0;
      if (off.some((v) => v)) {
        part.p = part.p.map((v, k) => mm(v + off[k]));
        for (const m of drag.mates) m.part.p = m.part.p.map((v, k) => mm(v + off[k] * (k ? 1 : m.flip)));
      }
      selBox.material.color.set(off.some((v) => v) ? 0x4fd18b : 0xffd23f);
    }
  } else if (drag.kind === 'size') {
    const t = alongLine(drag.o, drag.dir);
    if (t == null) return;
    const grow = t - drag.t0;
    const a = drag.axis;
    const min = part.type === 'stock' ? 0.5 : 0.01 / Math.max(1e-6, drag.ext);
    const max = part.type === 'stock' ? 1.6 : Infinity;
    part.s = [...drag.s0];
    part.s[a] = Math.min(max, Math.max(min, (drag.ext * drag.s0[a] + grow / drag.stretch) / drag.ext));
    part.s[a] = Math.round(part.s[a] * 1000) / 1000;
    // Keep the opposite side where it was.
    part.p = [...drag.p0];
    const before = drag.opp.clone().applyMatrix4(partMatrix({ ...part, s: drag.s0 }));
    const after = drag.opp.clone().applyMatrix4(partMatrix(part));
    part.p = [mm(drag.p0[0] + before.x - after.x), mm(drag.p0[1] + before.y - after.y), mm(drag.p0[2] + before.z - after.z)];
  } else if (drag.kind === 'corner') {
    const p = onSheet(drag.plane);
    if (!p) return;
    const dw = p.sub(drag.start);
    // SNAP: the corner jumps onto a corner of another shape when it gets close.
    if (drag.cornerSnap) {
      const want = new THREE.Vector3(...drag.c0).add(dw);
      const hit = nearestCorner(drag.cornerSnap, want, camera.position.distanceTo(controls.target) * 0.015);
      if (hit) dw.subVectors(hit, new THREE.Vector3(...drag.c0));
      activeDot.material.color.set(hit ? 0x4fd18b : 0xff3b30);
    }
    const R = shapeOpts.soft;
    const c0 = drag.c0;
    // The corner you hold and its mirror image, wherever they are (in this piece or the next).
    const mc = [-c0[0], c0[1], c0[2]];
    const near = (v, c) => Math.hypot(v[0] - c[0], v[1] - c[1], v[2] - c[2]);
    for (const tg of drag.targets) {
      const dl = dw.clone().applyMatrix3(tg.toLocal);
      const dlm = new THREE.Vector3(-dw.x, dw.y, dw.z).applyMatrix3(tg.toLocal);
      const edits = JSON.parse(JSON.stringify(tg.edits0));
      tg.world0.forEach((v, j) => {
        // The dot you hold moves all the way; with SOFT, the ones around it less the further off.
        const weight = (c) => {
          const d = near(v, c);
          return d < 1e-4 ? 1 : R > 0 && d < R ? (1 - (d / R) ** 2) ** 2 : 0;
        };
        const w = weight(c0);
        const wm = shapeOpts.sym && Math.abs(c0[0]) > 1e-3 ? weight(mc) : 0;
        if (w <= 0 && wm <= 0) return;
        const onMiddle = shapeOpts.sym && Math.abs(v[0]) < 1e-3;
        const e = edits[j] || [0, 0, 0];
        const d = [dl.x * w + dlm.x * wm, dl.y * w + dlm.y * wm, dl.z * w + dlm.z * wm];
        if (onMiddle) d[0] = 0;
        edits[j] = [e[0] + d[0], e[1] + d[1], e[2] + d[2]].map((x) => Math.round(x * 10000) / 10000);
      });
      for (const [k, e] of Object.entries(edits)) if (!e[0] && !e[1] && !e[2]) delete edits[k];
      if (Object.keys(edits).length) tg.part.edits = edits;
      else delete tg.part.edits;
    }
    activeDot.position.fromArray(partMesh(part).verts[drag.i]);
  }
  if (drag.kind === 'move' || drag.kind === 'size') {
    mirrorToPartner(selected);
    for (const m of drag.mates || []) mirrorToPartner(design.parts.indexOf(m.part));
  }
  rebuild(true);
  if (drag.kind === 'move') showHandles(); // the arrows go with it
}

// Two fingers that began on the car while SMOOTH was on: zoom.
let pinch = null;
const spreadOf = (pts) => {
  const [a, b] = [...pts.values()];
  return Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1]));
};
// Grab before the view controls do, so dragging a shape doesn't also spin the view.
document.addEventListener(
  'pointerdown',
  (e) => {
    if (sketching) {
      if (e.target === renderer.domElement && e.isPrimary && sketchDown(e)) {
        e.stopPropagation();
        e.preventDefault();
        controls.enabled = false;
      }
      return;
    }
    if (smooth?.on) {
      // A second finger ends the brush stroke, so it can't scrape along while you try to zoom.
      if (smooth.busy) {
        const first = smooth.finger();
        smooth.end(true);
        const pts = new Map([first, [e.pointerId, [e.clientX, e.clientY]]]);
        pinch = { pts, d: spreadOf(pts), far: camera.position.distanceTo(controls.target) };
        e.stopPropagation();
        e.preventDefault();
      } else if (pinch) {
        e.stopPropagation();
        e.preventDefault();
      } else if (e.target === renderer.domElement && smooth.start(e)) {
        e.stopPropagation();
        e.preventDefault();
        controls.enabled = false;
      }
      return;
    }
    if (drawing) {
      if (!stroke && startStroke(e)) {
        e.stopPropagation();
        e.preventDefault();
        controls.enabled = false;
      }
      return;
    }
    if (boxOn && e.target === renderer.domElement && e.isPrimary) {
      boxStart = [e.clientX, e.clientY];
      drawBox(e);
      e.stopPropagation();
      e.preventDefault();
      controls.enabled = false;
      return;
    }
    if (drag || !startDrag(e)) return;
    down = null; // (a drag, not a tap to pick something)
    e.stopPropagation();
    e.preventDefault();
    controls.enabled = false;
  },
  true,
);
window.addEventListener('pointermove', (e) => {
  if (pinch) {
    if (!pinch.pts.has(e.pointerId)) return;
    pinch.pts.set(e.pointerId, [e.clientX, e.clientY]);
    const far = Math.max(controls.minDistance, Math.min(controls.maxDistance, (pinch.far * pinch.d) / spreadOf(pinch.pts)));
    camera.position.sub(controls.target).setLength(far).add(controls.target);
    return;
  }
  if (smooth?.busy) {
    if (e.isPrimary) smooth.move(e);
  } else if (sketchPen && e.isPrimary) sketchMove(e);
  else if (stroke && e.isPrimary) moveStroke(e);
  else if (boxStart && e.isPrimary) drawBox(e);
  else if (drag && e.isPrimary) moveDrag(e);
});
const endDrag = (e) => {
  if (pinch) {
    if (pinch.pts.has(e.pointerId)) pinch = null;
    controls.enabled = true;
    return;
  }
  if (smooth?.busy) {
    if (!e.isPrimary) return;
    smooth.end();
    controls.enabled = true;
    return;
  }
  if (boxStart) {
    finishBox(e);
    return;
  }
  if (sketchPen) {
    sketchUp();
    return;
  }
  if (stroke) {
    stroke = null;
    controls.enabled = true;
    saveDraft();
    return;
  }
  if (!drag) return;
  drag = null;
  selBox.material.color.set(0xffd23f);
  controls.enabled = true;
  activeDot.visible = false;
  activeDot.material.color.set(0xff3b30);
  showHandles();
};
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);
// Handles stay the same size on screen as you zoom.
controls.addEventListener('change', () => {
  if ((mode === 'size' || mode === 'move') && !drag) showHandles();
});

// ---------- Snap: a moved shape jumps flush against the shapes next to it ----------
// Works on the boxes around each shape: when a side of the moving shape (or group) comes close
// to a side of another shape, it slides the rest of the way so they touch (or line up).
let snapOn = (() => {
  try {
    return localStorage.getItem('builder-snap') !== '0';
  } catch {
    return true;
  }
})();
function boxOf(part, mirrored = false) {
  const b = new THREE.Box3();
  for (const v of shownMesh(part, mirrored).verts) b.expandByPoint(new THREE.Vector3(...v));
  return b;
}
function startSnap(d) {
  const moving = new Set([selected, ...groupMates(selected)]);
  const self = new THREE.Box3();
  const flips = new Map(groupRig().members.map((m) => [m.i, m.flip !== groupRig().members[0].flip]));
  for (const i of moving) self.union(boxOf(design.parts[i], flips.get(i)));
  const others = [];
  design.parts.forEach((q, i) => {
    if (!moving.has(i)) for (const m of copies(q)) others.push(boxOf(q, m));
  });
  // A mirrored shape can butt up against its own copy across the middle.
  const part = design.parts[selected];
  if (part.mirror && moving.size === 1) others.push(boxOf(part, true));
  d.snap = { self, others, mirrorSelf: part.mirror && moving.size === 1 };
  // Corners too: a corner of the moving shape(s) can land exactly on a corner of another.
  d.snap.mine = [];
  for (const i of moving) for (const v of partMesh(design.parts[i], flips.get(i)).verts) d.snap.mine.push(new THREE.Vector3(...v));
  if (d.snap.mine.length > 400) d.snap.mine = d.snap.mine.filter((_, k) => k % Math.ceil(d.snap.mine.length / 400) === 0);
  d.snap.corners = cornerTargets(moving);
}
// Every corner of the shapes not in 'skip' (and their mirror copies), bucketed for quick lookups.
function cornerTargets(skip) {
  const cell = 0.05;
  const grid = new Map();
  design.parts.forEach((q, i) => {
    if (skip.has(i)) return;
    for (const m of copies(q))
      for (const v of partMesh(q, m).verts) {
        const k = v.map((x) => Math.floor(x / cell)).join(',');
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(new THREE.Vector3(...v));
      }
  });
  return { cell, grid };
}
function nearestCorner({ cell, grid }, p, tol) {
  let best = null;
  let bd = tol;
  const r = Math.ceil(tol / cell);
  const c = [p.x, p.y, p.z].map((x) => Math.floor(x / cell));
  for (let a = -r; a <= r; a++)
    for (let b = -r; b <= r; b++)
      for (let e = -r; e <= r; e++)
        for (const v of grid.get(`${c[0] + a},${c[1] + b},${c[2] + e}`) || []) {
          const d = v.distanceTo(p);
          if (d < bd) {
            bd = d;
            best = v;
          }
        }
  return best;
}
function snapOffset(sn, dp) {
  const tol = camera.position.distanceTo(controls.target) * 0.012;
  // Corner onto corner first: that makes the two shapes meet exactly, with no seam.
  {
    const shift = new THREE.Vector3(...dp);
    let best = null;
    let bd = tol;
    const q = new THREE.Vector3();
    for (const v of sn.mine) {
      q.copy(v).add(shift);
      const hit = nearestCorner(sn.corners, q, bd);
      if (hit) {
        bd = hit.distanceTo(q);
        best = hit.clone().sub(q);
      }
    }
    if (best) return best.toArray();
  }
  const a = sn.self.clone().translate(new THREE.Vector3(...dp));
  const off = [0, 0, 0];
  const others = sn.mirrorSelf ? [...sn.others.slice(0, -1), new THREE.Box3(new THREE.Vector3(-a.max.x, a.min.y, a.min.z), new THREE.Vector3(-a.min.x, a.max.y, a.max.z))] : sn.others;
  for (let k = 0; k < 3; k++) {
    let best = tol;
    for (const b of others) {
      // Only shapes that are beside this one (overlapping on the other two directions).
      let beside = true;
      for (let j = 0; j < 3; j++)
        if (j !== k && (a.max.getComponent(j) < b.min.getComponent(j) - tol || a.min.getComponent(j) > b.max.getComponent(j) + tol)) beside = false;
      if (!beside) continue;
      const amin = a.min.getComponent(k), amax = a.max.getComponent(k), bmin = b.min.getComponent(k), bmax = b.max.getComponent(k);
      // Mirror copy across the middle: the gap closes from both sides, so only half the move is needed.
      const half = sn.mirrorSelf && b === others[others.length - 1] && k === 0 ? 0.5 : 1;
      for (const c of [bmax - amin, bmin - amax, bmin - amin, bmax - amax]) {
        if (Math.abs(c * half) < Math.abs(best)) {
          best = c * half;
          off[k] = c * half;
        }
      }
    }
  }
  return off;
}
// SEAL: corners that nearly touch a corner of another shape are pulled onto it, so the shapes
// meet exactly and the little seams between them close. (Undoable.)
// Careful rules, so it only closes seams and never reshapes the car:
//  - each corner pairs with just one other corner (its nearest), closest pairs first, no chains;
//  - a corner never moves more than a third of its shortest edge (thin strips don't get squashed);
//  - body pieces and mirror copies stay put (the shapes come to them);
//  - corners that already meet are left alone.
function sealGaps(tol = 0.015) {
  const pts = []; // { i, j, v, fixed, limit }
  design.parts.forEach((q, i) => {
    if (EXTRUDED(q) && q.bevel > 0) return;
    for (const m of copies(q)) {
      const { verts, faces } = partMesh(q, m);
      const shortest = verts.map(() => Infinity);
      for (const f of faces)
        for (let e = 0; e < 3; e++) {
          const a = f[e], c = f[(e + 1) % 3];
          const d = Math.hypot(verts[a][0] - verts[c][0], verts[a][1] - verts[c][1], verts[a][2] - verts[c][2]);
          if (d > 1e-6) {
            shortest[a] = Math.min(shortest[a], d);
            shortest[c] = Math.min(shortest[c], d);
          }
        }
      verts.forEach((v, j) => pts.push({ i, j, v: new THREE.Vector3(...v), fixed: m || q.type === 'stock', limit: shortest[j] / 4 }));
    }
  });
  const cell = tol;
  const grid = new Map();
  const key = (v) => [v.x, v.y, v.z].map((x) => Math.floor(x / cell));
  pts.forEach((p, n) => {
    const k = key(p.v).join(',');
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(n);
  });
  const pairs = [];
  pts.forEach((p, n) => {
    if (p.fixed) return;
    const c = key(p.v);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let e = -1; e <= 1; e++)
          for (const o of grid.get(`${c[0] + a},${c[1] + b},${c[2] + e}`) || []) {
            const q = pts[o];
            if (q.i === p.i || (!q.fixed && o < n)) continue;
            // Only shapes of the same stuff (a trim strip laid on paint is meant to sit on top).
            const A = design.parts[p.i], B = design.parts[q.i];
            const look = (x) => (x.type === 'stock' ? 'paint' : x.mat === 'color' ? `color${x.color}` : x.mat);
            if (look(A) !== look(B)) continue;
            const d = q.v.distanceTo(p.v);
            if (d < 0.0005 || d >= tol) continue;
            pairs.push({ n, o, d });
          }
  });
  pairs.sort((x, y) => x.d - y.d);
  const used = new Set();
  // Corners already exactly on another shape's corner are spoken for too.
  const moves = new Map(); // part -> { corner: world delta }
  let count = 0;
  const move = (p, to) => {
    if (!moves.has(p.i)) moves.set(p.i, {});
    moves.get(p.i)[p.j] = to.clone().sub(p.v);
    count++;
  };
  for (const { n, o, d } of pairs) {
    if (used.has(n) || used.has(o)) continue;
    const p = pts[n], q = pts[o];
    if (q.fixed) {
      if (d > p.limit) continue;
      move(p, q.v);
    } else {
      // Both can move: meet halfway.
      if (d / 2 > p.limit || d / 2 > q.limit) continue;
      const mid = p.v.clone().add(q.v).multiplyScalar(0.5);
      move(p, mid);
      move(q, mid);
    }
    used.add(n);
    used.add(o);
  }
  if (!count) return 0;
  remember();
  for (const [i, m] of moves) {
    const q = design.parts[i];
    const toLocal = new THREE.Matrix3().setFromMatrix4(partMatrix(q)).invert();
    const edits = { ...(q.edits || {}) };
    for (const [j, d] of Object.entries(m)) {
      const l = d.clone().applyMatrix3(toLocal);
      const e = edits[j] || [0, 0, 0];
      edits[j] = [e[0] + l.x, e[1] + l.y, e[2] + l.z].map((x) => Math.round(x * 10000) / 10000);
    }
    q.edits = edits;
  }
  rebuild();
  return count;
}
$('b-seal').onclick = () => {
  const n = sealGaps();
  toast(n ? `Sealed: ${n} corners pulled together so the shapes meet (UNDO to put them back)` : 'No gaps to seal: the shapes already meet');
};

function setSnap(on) {
  snapOn = on;
  try {
    localStorage.setItem('builder-snap', on ? '1' : '0');
  } catch {}
  $('b-snap').classList.toggle('on', on);
  $('b-snap').textContent = on ? 'SNAP: ON' : 'SNAP: OFF';
}
setSnap(snapOn);
$('b-snap').onclick = () => {
  setSnap(!snapOn);
  toast(snapOn ? 'Snap on: shapes jump flush against each other when they get close' : 'Snap off: shapes move freely');
};

// ---------- Box select (like Stud.io): drag a box and everything inside is picked as one group ----------
let boxOn = false;
let boxStart = null;
let boxEnd = null;
function drawBox(e) {
  boxEnd = [e.clientX, e.clientY];
  const el = $('boxsel');
  el.style.display = 'block';
  el.style.left = `${Math.min(boxStart[0], boxEnd[0])}px`;
  el.style.top = `${Math.min(boxStart[1], boxEnd[1])}px`;
  el.style.width = `${Math.abs(boxEnd[0] - boxStart[0])}px`;
  el.style.height = `${Math.abs(boxEnd[1] - boxStart[1])}px`;
}
// A shape counts as inside when its middle is inside the box.
function partCentreScreen(i) {
  const box = new THREE.Box3();
  for (const m of meshes[i] || []) {
    m.geometry.computeBoundingBox();
    box.union(m.geometry.boundingBox);
  }
  const c = box.isEmpty() ? new THREE.Vector3(...design.parts[i].p) : box.getCenter(new THREE.Vector3());
  const p = c.project(camera);
  if (p.z > 1) return null;
  const r = renderer.domElement.getBoundingClientRect();
  return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
}
function finishBox() {
  $('boxsel').style.display = 'none';
  controls.enabled = true;
  const a = boxStart;
  const b = boxEnd || a;
  boxStart = boxEnd = null;
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  if (x1 - x0 < 8 && y1 - y0 < 8) return; // just a tap
  const inside = [];
  design.parts.forEach((q, i) => {
    const s = partCentreScreen(i);
    if (s && s[0] >= x0 && s[0] <= x1 && s[1] >= y0 && s[1] <= y1) inside.push(i);
  });
  if (!inside.length) {
    toast('Nothing in the box');
    return;
  }
  remember();
  if (inside.length > 1) {
    // Adding to the group you are building, or a new group of everything in the box.
    const g = grouping && selected >= 0 ? design.parts[selected].g : `g${Date.now().toString(36)}`;
    for (const i of inside) design.parts[i].g = g;
  }
  if (!(grouping && selected >= 0)) selected = inside[0];
  setBox(false);
  rebuild();
  toast(inside.length > 1 ? `${inside.length} shapes picked as a group: they move, size and tilt as one object` : 'Picked 1 shape');
}
function setBox(on) {
  boxOn = on;
  $('b-box').classList.toggle('on', on);
  $('b-box').textContent = on ? 'BOX: DRAG NOW' : 'BOX SELECT';
}
$('b-box').onclick = () => {
  setBox(!boxOn);
  if (boxOn) toast('Drag a box around the shapes you want (tap BOX SELECT again to cancel)');
};

// ---------- Picking a shape by tapping it ----------
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (smooth?.on) return;
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
  aim(e);
  const hit = ray.intersectObjects(partsGroup.children)[0];
  // A wheel (with no shape in front of it): move that axle.
  if (!grouping && mode !== 'shape' && wheelGroup.visible) {
    const wh = ray.intersectObjects(wheelGroup.children)[0];
    if (wh && (!hit || wh.distance < hit.distance)) {
      if (selected >= 0) {
        selected = -1;
        showSelection();
      }
      return openWheels(wh.object.userData.axle);
    }
  }
  if (wheelEdit) closeWheels();
  // In SHAPE mode a tap that misses the shape keeps it picked (it is easy to miss a dot).
  if (!hit && mode === 'shape' && selected >= 0) return;
  if (grouping && selected >= 0) {
    if (hit && hit.object.userData.part !== selected) groupTap(hit.object.userData.part);
    return;
  }
  selected = hit ? hit.object.userData.part : -1;
  showSelection();
});

// ---------- Shape options ----------
$('b-sym').onclick = () => {
  shapeOpts.sym = !shapeOpts.sym;
  renderPanel();
};
for (const b of document.querySelectorAll('[data-soft]'))
  b.onclick = () => {
    shapeOpts.soft = +b.dataset.soft;
    renderPanel();
  };
for (const b of document.querySelectorAll('[data-detail]'))
  b.onclick = () => {
    const part = design.parts[selected];
    if ((part.d ?? 2) === +b.dataset.detail) return;
    remember();
    part.d = +b.dataset.detail;
    // A new set of corners: the old reshaping doesn't fit them.
    if (part.edits) {
      delete part.edits;
      toast('More/fewer corners: its reshaping was reset (UNDO brings it back)');
    }
    rebuild();
  };
for (const b of document.querySelectorAll('[data-bevel]'))
  b.onclick = () => {
    const part = design.parts[selected];
    const v = +b.dataset.bevel;
    if ((part.bevel || 0) === v) return;
    remember();
    if (v) part.bevel = v;
    else delete part.bevel;
    // A fender or sketch gets new corners when bevelled, so its corner moves are put aside.
    if (EXTRUDED(part) && part.edits) toast('Bevelled: its dragged corners are off while the bevel is on');
    rebuild();
  };
for (const b of document.querySelectorAll('[data-edges]'))
  b.onclick = () => {
    const part = design.parts[selected];
    remember();
    if (b.dataset.edges === 'all') delete part.bevelEdges;
    else part.bevelEdges = b.dataset.edges;
    rebuild();
  };
$('b-reset-shape').onclick = () => {
  const part = design.parts[selected];
  if (!part.edits) return toast('Nothing to reset');
  remember();
  delete part.edits;
  rebuild();
  toast('Back to its plain shape');
};

// ---------- Drawing on the car ----------
let drawing = false;
let stroke = null;
const brush = { kind: 'hard', r: 0.03, hue: 0.1, sat: 0.75, dark: 0, color: '#e8a33a' };

// Where the pointer is on the car, and which way the body faces there.
function hitCar(e) {
  if (e.target !== renderer.domElement) return null;
  aim(e);
  const hit = ray.intersectObjects(partsGroup.children)[0];
  if (!hit) return null;
  return strokePoint(hit.point.toArray(), hit.face.normal.toArray());
}
function startStroke(e) {
  if (!e.isPrimary) return false;
  const pt = hitCar(e);
  if (!pt) return false;
  remember();
  stroke = { c: brush.color, r: brush.r, h: brush.kind === 'soft' ? 0 : 1, ...(brush.kind === 'erase' ? { e: 1 } : {}), d: [pt] };
  (design.paintLayer ??= []).push(stroke);
  drawStroke(art.ctx, stroke);
  art.tex.needsUpdate = true;
  return true;
}
function moveStroke(e) {
  const pt = hitCar(e);
  if (!pt) return;
  const last = stroke.d[stroke.d.length - 1];
  if (Math.hypot(pt[0] - last[0], pt[1] - last[1], pt[2] - last[2]) < stroke.r * 0.4) return;
  // A big jump (from one panel over a gap to another) starts a fresh line instead of a bridge.
  if (Math.hypot(pt[0] - last[0], pt[1] - last[1], pt[2] - last[2]) > 0.4) {
    stroke = { ...stroke, d: [pt] };
    design.paintLayer.push(stroke);
    drawStroke(art.ctx, stroke);
  } else {
    stroke.d.push(pt);
    drawStroke(art.ctx, { ...stroke, d: [last, pt] });
  }
  art.tex.needsUpdate = true;
}

function setDrawing(on) {
  drawing = on;
  if (on) selected = -1;
  document.body.classList.toggle('drawing', on);
  $('b-draw').classList.toggle('on', on);
  showSelection();
}
$('b-draw').onclick = () => setDrawing(!drawing);
$('b-draw-done').onclick = () => setDrawing(false);
for (const b of document.querySelectorAll('[data-brush]'))
  b.onclick = () => {
    brush.kind = b.dataset.brush;
    for (const x of document.querySelectorAll('[data-brush]')) x.classList.toggle('on', x === b);
  };
$('bsize').oninput = (e) => {
  brush.r = +e.target.value / 2;
  $('bsize-v').textContent = `${Math.round(+e.target.value * 100)} cm`;
};
brush.r = +$('bsize').value / 2;

// The colour wheel: round the edge is the hue, in toward the middle it fades to white. The
// darkness slider takes it down toward black.
const wheel = $('wheel');
function drawWheel() {
  const g = wheel.getContext('2d');
  const W = wheel.width;
  const img = g.createImageData(W, W);
  const c = new THREE.Color();
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - W / 2) / (W / 2);
      const dy = (y - W / 2) / (W / 2);
      const r = Math.hypot(dx, dy);
      const k = (y * W + x) * 4;
      if (r > 1) continue;
      c.setHSL((Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1, 1, 1 - r * 0.5);
      img.data.set([c.r * 255, c.g * 255, c.b * 255, 255], k);
    }
  }
  g.putImageData(img, 0, 0);
  // Where the colour is picked.
  const a = brush.hue * Math.PI * 2;
  const rr = (brush.sat * W) / 2;
  g.strokeStyle = '#000';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(W / 2 + Math.cos(a) * rr, W / 2 + Math.sin(a) * rr, 9, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = '#fff';
  g.lineWidth = 1.5;
  g.stroke();
}
function updateColour() {
  const c = new THREE.Color().setHSL(brush.hue, 1, 1 - brush.sat * 0.5);
  c.multiplyScalar(1 - brush.dark);
  brush.color = '#' + c.getHexString();
  $('swatch').style.background = brush.color;
  $('swatch-hex').textContent = brush.color.toUpperCase();
}
function pickWheel(e) {
  const r = wheel.getBoundingClientRect();
  const dx = (e.clientX - r.left - r.width / 2) / (r.width / 2);
  const dy = (e.clientY - r.top - r.height / 2) / (r.height / 2);
  brush.hue = (Math.atan2(dy, dx) / (Math.PI * 2) + 1) % 1;
  brush.sat = Math.min(1, Math.hypot(dx, dy));
  updateColour();
  drawWheel();
}
wheel.addEventListener('pointerdown', (e) => {
  wheel.setPointerCapture(e.pointerId);
  pickWheel(e);
});
wheel.addEventListener('pointermove', (e) => e.buttons && pickWheel(e));
$('dark').oninput = (e) => {
  brush.dark = +e.target.value;
  updateColour();
};
brush.sat = 0.75;
drawWheel();
updateColour();

// ---------- Sketching a shape with a pen ----------
// A pad laid over the car from the SIDE, the TOP or the FRONT. Draw with the pen: any shape you
// close fills in; the eraser takes ink and fill away. SAVE SHAPE makes everything drawn into solid
// shapes that thick (one per separate blob, holes kept), ready to move, size, reshape and paint.
let sketching = false;
let sketchView = 'side';
let sketchPen = null;
const sketchOpts = { thick: 0.1, bev: false, tool: 'pen', size: 0.02, stab: 0.4 };
const PX = 160; // pixels per metre on the pad (6 mm a pixel)
// Each pad: where it lies and what it covers. a runs across the screen, b up it.
const SHEET = {
  side: { normal: [1, 0, 0], at: 0, a: [-3.5, 3.5], b: [-0.3, 2.7] },
  top: { normal: [0, 1, 0], at: 1.6, a: [-2, 2], b: [-3.5, 3.5] },
  front: { normal: [0, 0, 1], at: 2.4, a: [-2, 2], b: [-0.3, 2.7] },
};
const toSheet = (v) => (sketchView === 'side' ? [v.z, v.y] : sketchView === 'top' ? [v.x, v.z] : [v.x, v.y]);
const fromSheet = ([a, b]) => {
  const at = SHEET[sketchView].at;
  return sketchView === 'side' ? [at, b, a] : sketchView === 'top' ? [a, at, b] : [a, b, at];
};
const pad = document.createElement('canvas');
const padCtx = pad.getContext('2d', { willReadFrequently: true });
const padTex = new THREE.CanvasTexture(pad);
padTex.colorSpace = THREE.SRGBColorSpace;
const padMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: padTex, transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide }));
padMesh.renderOrder = 12;
const padEdge = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x5aa0ff, depthTest: false, transparent: true, opacity: 0.6 }));
padEdge.renderOrder = 12;
let padUndo = [];

function layPad() {
  const sh = SHEET[sketchView];
  pad.width = Math.round((sh.a[1] - sh.a[0]) * PX);
  pad.height = Math.round((sh.b[1] - sh.b[0]) * PX);
  const c = [
    [sh.a[0], sh.b[1]],
    [sh.a[1], sh.b[1]],
    [sh.a[1], sh.b[0]],
    [sh.a[0], sh.b[0]],
  ].map(fromSheet);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...c[0], ...c[1], ...c[2], ...c[0], ...c[2], ...c[3]], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0], 2));
  padMesh.geometry.dispose();
  padMesh.geometry = g;
  padEdge.geometry.dispose();
  padEdge.geometry = new THREE.BufferGeometry().setFromPoints(c.map((p) => new THREE.Vector3(...p)));
  padTex.dispose();
  padTex.needsUpdate = true;
  padUndo = [];
}
// Metres on the pad <-> pixels.
const toPx = ([a, b]) => {
  const sh = SHEET[sketchView];
  return [(a - sh.a[0]) * PX, (sh.b[1] - b) * PX];
};
const fromPx = ([x, y]) => {
  const sh = SHEET[sketchView];
  return [sh.a[0] + x / PX, sh.b[1] - y / PX];
};
function padMask() {
  const d = padCtx.getImageData(0, 0, pad.width, pad.height).data;
  const m = new Uint8Array(pad.width * pad.height);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 100 ? 1 : 0;
  return m;
}
function sketchHit(e) {
  aim(e);
  const sh = SHEET[sketchView];
  const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(...sh.normal), -sh.at), new THREE.Vector3());
  return p ? toPx(toSheet(p)) : null;
}
const INK = '#ff6a2b';
function padLine(a, b) {
  padCtx.globalCompositeOperation = sketchOpts.tool === 'erase' ? 'destination-out' : 'source-over';
  padCtx.strokeStyle = INK;
  padCtx.lineWidth = Math.max(1.5, sketchOpts.size * PX);
  padCtx.lineCap = padCtx.lineJoin = 'round';
  padCtx.beginPath();
  padCtx.moveTo(...a);
  padCtx.lineTo(...b);
  padCtx.stroke();
  padCtx.globalCompositeOperation = 'source-over';
  padTex.needsUpdate = true;
}
function sketchDown(e) {
  const p = sketchHit(e);
  if (!p) return false;
  padUndo.push(padCtx.getImageData(0, 0, pad.width, pad.height));
  if (padUndo.length > 25) padUndo.shift();
  // Which empty bits could be reached from the edge before this line (to fill what it closes).
  const before = sketchOpts.tool === 'pen' ? sketchPad.outside(padMask(), pad.width, pad.height) : null;
  sketchPen = { at: p, before };
  padLine(p, [p[0] + 0.01, p[1]]);
  return true;
}
function sketchMove(e) {
  const raw = sketchHit(e);
  if (!raw) return;
  // Stability: the pen follows your finger only part of the way each time, smoothing the wobble.
  const k = 1 - sketchOpts.stab;
  const p = [sketchPen.at[0] + (raw[0] - sketchPen.at[0]) * k, sketchPen.at[1] + (raw[1] - sketchPen.at[1]) * k];
  padLine(sketchPen.at, p);
  sketchPen.at = p;
}
function sketchUp() {
  if (sketchPen.before) {
    // Fill in whatever this line closed off.
    const fill = sketchPad.newlyEnclosed(padMask(), sketchPen.before, pad.width, pad.height);
    const img = padCtx.getImageData(0, 0, pad.width, pad.height);
    const ink = new THREE.Color(INK);
    let any = false;
    for (let i = 0; i < fill.length; i++) {
      if (!fill[i]) continue;
      img.data.set([ink.r * 255, ink.g * 255, ink.b * 255, 255], i * 4);
      any = true;
    }
    if (any) padCtx.putImageData(img, 0, 0);
    padTex.needsUpdate = true;
  }
  sketchPen = null;
  controls.enabled = true;
}

function setSketchView(v) {
  sketchView = v;
  for (const b of document.querySelectorAll('[data-view]')) b.classList.toggle('on', b.dataset.view === v);
  const sh = SHEET[v];
  layPad();
  // Look straight at the pad.
  controls.target.set(...fromSheet([(sh.a[0] + sh.a[1]) / 2, (sh.b[0] + sh.b[1]) / 2]));
  camera.position.copy(controls.target).add(new THREE.Vector3(...sh.normal).multiplyScalar(fitDist() + 1));
  if (v === 'top') camera.position.z += 0.001;
}
function setSketching(on) {
  sketching = on;
  if (on) {
    if (drawing) setDrawing(false);
    selected = -1;
    showSelection();
    controls.enableRotate = false;
    controls.maxPolarAngle = Math.PI;
    scene.add(padMesh, padEdge);
    setSketchView(sketchView);
  } else {
    scene.remove(padMesh, padEdge);
    controls.enableRotate = true;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.target.set(0, 0.6, 0);
    camera.position.set(...VIEWS[0]).sub(controls.target).setLength(fitDist()).add(controls.target);
  }
  document.body.classList.toggle('sketching', on);
  $('b-sketch').classList.toggle('on', on);
}
$('b-sketch').onclick = () => setSketching(!sketching);
$('sk-cancel').onclick = () => setSketching(false);
for (const b of document.querySelectorAll('[data-view]'))
  b.onclick = () => {
    if (b.dataset.view !== sketchView) setSketchView(b.dataset.view);
  };
for (const b of document.querySelectorAll('[data-tool]'))
  b.onclick = () => {
    sketchOpts.tool = b.dataset.tool;
    for (const x of document.querySelectorAll('[data-tool]')) x.classList.toggle('on', x === b);
  };
$('sk-undo').onclick = () => {
  const img = padUndo.pop();
  if (!img) return toast('Nothing to undo');
  padCtx.putImageData(img, 0, 0);
  padTex.needsUpdate = true;
};
$('sk-clear').onclick = () => {
  padUndo.push(padCtx.getImageData(0, 0, pad.width, pad.height));
  padCtx.clearRect(0, 0, pad.width, pad.height);
  padTex.needsUpdate = true;
};
const slider = (id, key, fmt) => {
  $(id).oninput = (e) => {
    sketchOpts[key] = +e.target.value;
    $(`${id}-v`).textContent = fmt(sketchOpts[key]);
  };
  $(id).dispatchEvent(new Event('input'));
};
slider('sk-size', 'size', (v) => `${Math.round(v * 100 * 10) / 10} cm`);
slider('sk-stab', 'stab', (v) => `${Math.round(v * 100)}%`);
slider('sk-thick', 'thick', (v) => `${Math.round(v * 100)} cm`);
$('sk-round').onclick = () => {
  sketchOpts.bev = !sketchOpts.bev;
  $('sk-round').classList.toggle('on', sketchOpts.bev);
};
$('sk-save').onclick = () => {
  const blobs = sketchPad.outlines(padMask(), pad.width, pad.height);
  // Tiny specks (under 3 cm across) are left out.
  const big = blobs.filter((b) => {
    const xs = b.outer.map((p) => p[0]);
    const ys = b.outer.map((p) => p[1]);
    return Math.max(...xs) - Math.min(...xs) > 0.03 * PX && Math.max(...ys) - Math.min(...ys) > 0.03 * PX;
  });
  if (!big.length) return toast('Draw a shape first (close it to fill it in)');
  remember();
  const t = sketchOpts.thick;
  const s = sketchView === 'side' ? [t, 1, 1] : sketchView === 'top' ? [1, t, 1] : [1, 1, t];
  const first = design.parts.length;
  for (const b of big) {
    // Pixels to metres, smoothed to within 5 mm, about the blob's own middle.
    const toM = (loop) => sketchPad.simplifyLoop(loop, 0.8).map(fromPx);
    const outer = toM(b.outer);
    const xs = outer.map((p) => p[0]);
    const ys = outer.map((p) => p[1]);
    const ca = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cb = (Math.min(...ys) + Math.max(...ys)) / 2;
    const rel = (loop) => loop.map(([a, bb]) => [Math.round((a - ca) * 1000) / 1000, Math.round((bb - cb) * 1000) / 1000]);
    const holes = b.holes.map(toM).filter((h) => h.length >= 3).map(rel);
    design.parts.push({ type: 'sketch', view: sketchView, o: rel(outer), ...(holes.length ? { h: holes } : {}), p: fromSheet([ca, cb]), s, r: [0, 0, 0], mat: 'paint', d: 1, ...(sketchOpts.bev ? { bev: true } : {}), ...cutKind() });
  }
  padCtx.clearRect(0, 0, pad.width, pad.height);
  setSketching(false);
  selected = first;
  mode = 'move';
  rebuild();
  toast(big.length > 1 ? `${big.length} shapes made: drag them into place` : 'Shape made: drag it into place, SIZE it, or SHAPE its corners');
};

// ---------- Top bar ----------
function syncTop() {
  $('name').value = design.name;
  $('base').value = design.base;
  $('paint').value = design.paint;
  $('b-sym-live').classList.toggle('on', !!design.sym);
  if (design.sym) shapeOpts.sym = true;
}
$('name').oninput = (e) => {
  design.name = e.target.value;
  changed = true;
  saveDraft();
};
$('base').onchange = (e) => {
  design.base = e.target.value;
  buildWheels();
  changed = true;
  saveDraft();
};
$('paint').oninput = (e) => {
  design.paint = e.target.value;
  paintMat.color.set(design.paint);
  changed = true;
  saveDraft();
};
$('b-undo').onclick = () => {
  if (!undoStack.length) return toast('Nothing to undo');
  redoStack.push(packed(design));
  design = unpacked(undoStack.pop());
  if (selected >= design.parts.length) selected = -1;
  syncTop();
  buildWheels();
  rebuild();
};
$('b-redo').onclick = () => {
  if (!redoStack.length) return toast('Nothing to redo');
  undoStack.push(packed(design));
  design = unpacked(redoStack.pop());
  if (selected >= design.parts.length) selected = -1;
  syncTop();
  buildWheels();
  rebuild();
};

// ---------- Mirror one whole side of the car on to the other ----------
// from: +1 copies the +x side on to the -x side, -1 the other way.
// Shapes on the side being copied get a mirror copy; shapes on the other side are replaced by
// it; shapes across the middle (the stock body's pieces too) have their reshaping mirrored.
function mirrorSide(from) {
  remember();
  const keep = [];
  for (const part of design.parts) {
    const x = part.p[0];
    const across = part.type === 'stock' || Math.abs(x) < 0.02;
    if (across) {
      if (part.edits) part.edits = mirrorEdits(part, from);
      keep.push(part);
    } else if (part.mirror || Math.sign(x) === from) {
      part.mirror = true;
      keep.push(part);
    }
    // (a shape only on the other side is dropped: the copy takes its place)
  }
  design.parts = keep;
  selected = -1;
  rebuild();
}
// A shape's reshaping, with each corner on the copied side also applied to its mirror image.
function mirrorEdits(part, from) {
  const base = baseMesh(part);
  const edits = {};
  base.verts.forEach((v, j) => {
    const e = part.edits[j];
    const side = Math.sign(Math.round(v[0] * 1000));
    if (side === 0) {
      // on the middle line: keep its up/down and along, centred
      if (e) edits[j] = [0, e[1], e[2]];
    } else if (side === from && e) edits[j] = e;
  });
  base.verts.forEach((v, j) => {
    if (Math.sign(Math.round(v[0] * 1000)) !== from) return;
    const m = base.mirror[j];
    if (m < 0) return;
    const e = part.edits[j];
    if (e) edits[m] = [-e[0], e[1], e[2]];
  });
  return Object.keys(edits).length ? edits : undefined;
}
// ---------- SYMMETRY: everything done on one side is done on the other ----------
// Your own shapes get a mirror twin (one shape drawn both sides). A stock body piece that is only
// on one side (a door, a wing) has a partner piece on the other side: moving, sizing or turning
// it does the same, mirrored, to its partner. Reshaping corners always mirrors while it is on.
function partnerOf(i) {
  const part = design.parts[i];
  if (part?.type !== 'stock' || part.piece == null) return -1;
  const pcs = stockPieces(part.model);
  const c = pcs[part.piece]?.c;
  if (!c || Math.abs(c[0]) < 0.05) return -1; // a piece across the middle is its own mirror
  let best = -1;
  let bd = 0.12;
  design.parts.forEach((q, j) => {
    if (j === i || q.type !== 'stock' || q.model !== part.model || q.piece == null) return;
    const d = pcs[q.piece]?.c;
    if (!d) return;
    const dist = Math.hypot(d[0] + c[0], d[1] - c[1], d[2] - c[2]) + (pcs[q.piece].bucket === pcs[part.piece].bucket ? 0 : 1);
    if (dist < bd) {
      bd = dist;
      best = j;
    }
  });
  return best;
}
// Copy a stock piece's move, size and turn on to its partner, mirrored.
function mirrorToPartner(i) {
  if (!design.sym) return;
  const j = partnerOf(i);
  if (j < 0) return;
  // (both in one group: they already move as one object)
  if (design.parts[i].g && design.parts[i].g === design.parts[j].g) return;
  const a = design.parts[i];
  const b = design.parts[j];
  b.p = [-a.p[0], a.p[1], a.p[2]];
  b.s = [...a.s];
  b.r = [a.r[0], -a.r[1], -a.r[2]];
  if (a.k) b.k = [-a.k[0], -a.k[1], a.k[2]];
  else delete b.k;
}
function setSymmetry(on) {
  remember();
  design.sym = on || undefined;
  if (on) {
    shapeOpts.sym = true;
    // Shapes already made in left/right pairs become one shape with a mirror twin.
    const drop = new Set();
    design.parts.forEach((q, i) => {
      if (q.type === 'stock' || q.mirror || drop.has(i) || Math.abs(q.p[0]) < 0.02) return;
      design.parts.forEach((o, j) => {
        if (j === i || drop.has(j) || o.type !== q.type || o.mirror) return;
        if (Math.hypot(o.p[0] + q.p[0], o.p[1] - q.p[1], o.p[2] - q.p[2]) < 0.03 && Math.hypot(o.s[0] - q.s[0], o.s[1] - q.s[1], o.s[2] - q.s[2]) < 0.03) drop.add(j);
      });
    });
    if (drop.size) {
      const sel = design.parts[selected];
      design.parts = design.parts.filter((_, i) => !drop.has(i));
      selected = sel ? design.parts.indexOf(sel) : -1;
    }
  }
  $('b-sym-live').classList.toggle('on', !!design.sym);
  rebuild();
  toast(on ? 'SYMMETRY on: what you do on one side happens on the other' : 'SYMMETRY off');
}
$('b-sym-live').onclick = () => setSymmetry(!design.sym);

$('b-mirror-all').onclick = () => {
  // Named by what you can see: the side of the car facing the camera, and the far side.
  const near = Math.sign(camera.position.x - controls.target.x) || 1;
  modal(`<div class="row"><strong style="flex:1">MIRROR ONE SIDE ON TO THE OTHER</strong></div>
    <p class="lbl">Everything on the side you pick is copied over the other side (UNDO puts it back). Spin the view to choose which side faces you.</p>
    <div class="row"><button type="button" id="m-near" class="go">THIS SIDE ▶ FAR SIDE</button><button type="button" id="m-far" class="go">FAR SIDE ▶ THIS SIDE</button><button type="button" id="m-close">CANCEL</button></div>`);
  $('m-near').onclick = () => {
    $('modal').classList.remove('open');
    mirrorSide(near);
    toast('The side facing you is mirrored on to the far side');
  };
  $('m-far').onclick = () => {
    $('modal').classList.remove('open');
    mirrorSide(-near);
    toast('The far side is mirrored on to the side facing you');
  };
  $('m-close').onclick = () => $('modal').classList.remove('open');
};
$('b-ghost').onclick = () => {
  ghostOn = !ghostOn;
  $('b-ghost').classList.toggle('on', ghostOn);
  makeGhost();
};
$('b-wheels').onclick = () => {
  wheelGroup.visible = !wheelGroup.visible;
  $('b-wheels').classList.toggle('on', wheelGroup.visible);
};
// Quick views: three-quarter, side, front, back, top.
const VIEWS = [
  [4.6, 2.4, 5.2],
  [6.5, 0.9, 0],
  [0, 1, 6.5],
  [0, 1.2, -6.5],
  [0.01, 7, 0],
];
let view = 0;
$('b-view').onclick = () => {
  view = (view + 1) % VIEWS.length;
  controls.target.set(0, 0.6, 0);
  camera.position.set(...VIEWS[view]).sub(controls.target).setLength(fitDist()).add(controls.target);
};

async function store() {
  if (!design.name.trim()) design.name = 'My car';
  if (!design.parts.length) {
    toast('Add some shapes first');
    return false;
  }
  if (!(await saveDesign(design))) {
    toast('Could not save: the browser refused. Tap CODE, then COPY, to keep it');
    return false;
  }
  return true;
}
$('b-save').onclick = async () => (await store()) && toast(`Saved "${design.name}" to your garage`);
$('b-drive').onclick = async () => {
  if (!(await store())) return;
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS)) || {};
    s.car = design.id;
    localStorage.setItem(SETTINGS, JSON.stringify(s));
  } catch {
    // Pick it in the garage instead.
  }
  location.href = './index.html';
};
$('b-back').onclick = async () => {
  await autosave();
  location.href = './index.html';
};
// The car is saved to MY CARS as you work (customStore saveDraft). Leaving writes the last bit.
function autosave() {
  return flushDraft();
}
// Opening another car: this one is put away safely first.
async function switchTo(next) {
  await flushDraft();
  remember();
  design = next;
  changed = false;
  selected = -1;
  syncTop();
  buildWheels();
  rebuild();
  $('modal').classList.remove('open');
}
// The SAVE button shows where things stand.
let failTold = 0;
onSaveState((state) => {
  $('b-save').textContent = state === 'saved' ? 'SAVED \u2713' : state === 'saving' ? 'SAVING' : 'NOT SAVED';
  $('b-save').classList.toggle('go', state === 'failed');
  if (state === 'failed' && Date.now() - failTold > 60000) {
    failTold = Date.now();
    toast('Your phone refused to save this car. Tap CODE, then COPY, and paste it somewhere safe');
  }
});
window.addEventListener('pagehide', autosave);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && autosave());

if (STANDALONE) {
  $('b-back').style.display = 'none';
  $('b-drive').textContent = 'ADD TO GAME';
  $('b-drive').onclick = async () => {
    if (!(await store())) return;
    const code = JSON.stringify(design);
    modal(`<div class="row"><strong style="flex:1">ADD "${''}" TO THE GAME</strong></div>
      <p>Tap COPY, then paste it into the chat with Claude. Claude builds it into Art of Touge for good, in your garage on every device.</p>
      <textarea id="m-code" readonly></textarea>
      <div class="row"><button type="button" id="m-copy" class="go">COPY</button><button type="button" id="m-close">CLOSE</button></div>`);
    $('modal-box').querySelector('strong').textContent = `ADD "${design.name}" TO THE GAME`;
    $('m-code').value = code;
    $('m-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(code);
        toast('Copied: now paste it in the chat');
      } catch {
        $('m-code').focus();
        $('m-code').select();
        toast('Select all the text and copy it');
      }
    };
    $('m-close').onclick = () => $('modal').classList.remove('open');
  };
}

// ---------- My cars, and sharing a car as code ----------
function modal(html) {
  $('modal-box').innerHTML = html;
  $('modal').classList.add('open');
}
$('modal').onclick = (e) => e.target === $('modal') && $('modal').classList.remove('open');
$('b-cars').onclick = () => {
  const list = loadDesigns();
  modal(`<div class="row"><strong style="flex:1">MY CARS</strong><button type="button" id="m-old">EARLIER VERSIONS</button><button type="button" id="m-new">NEW CAR</button></div>
    ${list.length ? '' : '<p class="lbl">Nothing saved yet. Tap SAVE to keep the car you are building.</p>'}
    ${list.map((d) => `<div class="car"><span></span><button type="button" data-open="${d.id}">OPEN</button><button type="button" data-del="${d.id}">DELETE</button></div>`).join('')}`);
  [...$('modal-box').querySelectorAll('.car span')].forEach((s, i) => (s.textContent = `${list[i].name} · ${list[i].parts.length} shapes`));
  $('m-old').onclick = async () => {
    const old = await loadVersions().catch(() => []);
    modal(`<div class="row"><strong style="flex:1">EARLIER VERSIONS</strong><button type="button" id="m-close">CLOSE</button></div>
      <p class="lbl">${old.length ? 'Copies made every few minutes while you build. Opening one adds it as a separate car: the one you have now stays.' : 'None yet. A copy is made every few minutes while you build.'}</p>
      ${old.map((_, i) => `<div class="car"><span></span><button type="button" data-old="${i}">OPEN</button></div>`).join('')}`);
    [...$('modal-box').querySelectorAll('.car span')].forEach((s, i) => (s.textContent = `${old[i].car.name} \u00b7 ${old[i].car.parts.length} shapes \u00b7 ${new Date(old[i].at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`));
    $('m-close').onclick = () => $('modal').classList.remove('open');
    for (const b of $('modal-box').querySelectorAll('[data-old]'))
      b.onclick = () => {
        const v = old[+b.dataset.old].car;
        switchTo({ ...v, id: newId(), name: `${v.name} (earlier)`.slice(0, 24) }).then(() => {
          changed = true;
          saveDraft();
        });
      };
  };
  $('m-new').onclick = () => {
    modal(`<div class="row"><strong style="flex:1">START A NEW CAR FROM</strong></div>
      <div class="row"><button type="button" data-trims="e30">1989 BMW 3 SERIES</button><button type="button" data-start="civic">1989 HONDA CIVIC SiR</button><button type="button" data-trims="e36">1995 BMW 3 SERIES</button><button type="button" data-start="mys13">1991 NISSAN S13</button><button type="button" data-start="rx7">1989 MAZDA RX-7</button><button type="button" data-start="f355">1995 FERRARI F355</button><button type="button" data-start="nsx">1991 HONDA NSX</button><button type="button" data-start="plain">PLAIN BODY</button></div>`);
    const wire = () => {
      for (const s of $('modal-box').querySelectorAll('[data-start]'))
        s.onclick = () => {
          switchTo(blank(s.dataset.start));
        };
    };
    wire();
    // The 3 Series: pick a trim.
    const TRIMS = {
      e30: ['1989 BMW 3 SERIES', [['mye30', '325i COUPE'], ['e30low', 'LOW POLY 325i'], ['e30lowkit', 'LOW POLY 325i + SPORT KIT'], ['e30it', '325i TOURING WAGON'], ['mym3', 'M3 COUPE'], ['e30', 'ORIGINAL 325i BODY']]],
      e36: ['1995 BMW 3 SERIES', [['e36', '328i COUPE'], ['e36it', '328i TOURING WAGON'], ['e36m3', 'M3 COUPE']]],
    };
    for (const b of $('modal-box').querySelectorAll('[data-trims]'))
      b.onclick = () => {
        const [name, list] = TRIMS[b.dataset.trims];
        modal(`<div class="row"><strong style="flex:1">${name}: PICK A TRIM</strong></div><div class="row">${list.map(([id, t]) => `<button type="button" data-start="${id}">${t}</button>`).join('')}</div>`);
        wire();
      };
  };
  for (const b of $('modal-box').querySelectorAll('[data-open]'))
    b.onclick = () => {
      switchTo(JSON.parse(JSON.stringify(list.find((d) => d.id === b.dataset.open))));
    };
  for (const b of $('modal-box').querySelectorAll('[data-del]'))
    b.onclick = () => {
      const d = list.find((x) => x.id === b.dataset.del);
      if (b.dataset.sure !== '1') {
        b.dataset.sure = '1';
        b.textContent = 'SURE?';
        b.classList.add('go');
        return;
      }
      if (d.id === design.id) {
        changed = false;
        dropDraftCar();
      }
      deleteDesign(d.id).then(() => $('b-cars').onclick());
    };
};
$('b-code').onclick = () => {
  const code = JSON.stringify(design);
  modal(`<div class="row"><strong style="flex:1">CAR CODE</strong></div>
    <p class="lbl">Copy this to keep the car or send it to someone (or to Claude, to build it into the game for good). Paste a code here and tap LOAD to open a car.</p>
    <textarea id="m-code"></textarea>
    <div class="row"><button type="button" id="m-copy">COPY</button><button type="button" id="m-load">LOAD</button><button type="button" id="m-close">CLOSE</button></div>`);
  $('m-code').value = code;
  $('m-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('m-code').value);
      toast('Copied');
    } catch {
      $('m-code').select();
      toast('Select all and copy');
    }
  };
  $('m-load').onclick = () => {
    try {
      const d = JSON.parse($('m-code').value);
      if (!Array.isArray(d.parts)) throw new Error('no parts');
      const next = { ...blank(), ...d, id: d.id && !loadDesigns().some((x) => x.id === d.id && x.name !== d.name) ? d.id : newId() };
      switchTo(next).then(() => {
        changed = true; // (a pasted car is kept straight away)
        saveDraft();
      });
    } catch {
      toast('That is not a car code');
    }
  };
  $('m-close').onclick = () => $('modal').classList.remove('open');
};

let toastTimer = 0;
function toast(text) {
  $('toast').textContent = text;
  $('toast').style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').style.display = 'none'), 2200);
}

// ---------- Run ----------
// A phone held upright sees less of the car side to side: stand further back.
const fitDist = () => (camera.aspect < 1 ? 7.4 / Math.max(0.45, camera.aspect) : 7.4);
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  controls.maxDistance = Math.max(14, fitDist() * 1.6);
  const off = camera.position.clone().sub(controls.target);
  camera.position.copy(controls.target).add(off.setLength(fitDist()));
  blueprint?.resize();
  stamp?.resize();
}
window.addEventListener('resize', resize);
resize();
syncTop();
buildWheels();
rebuild();
setLight(lightMode);
$('b-light').onclick = () => {
  setLight(LIGHTS[(LIGHTS.indexOf(lightMode) + 1) % LIGHTS.length]);
  toast(lightMode === 'soft' ? 'Soft light all round' : lightMode === 'harsh' ? 'Harsh light: one strong light, deep shadows' : 'Raking light: low across the car from your side, so seams and steps throw shadows');
};
renderer.setAnimationLoop(() => {
  if (blueprint?.on) return blueprint.draw();
  if (stamp?.on) return stamp.draw();
  controls.update();
  aimRake();
  renderer.render(scene, camera);
});
// ---------- BLUEPRINT: straight-on views to line the corners up with your photos ----------
blueprint = setupBlueprint({
  renderer,
  scene,
  toast,
  remember,
  rebuild,
  shapeOpts,
  axles,
  design: () => design,
  selected: () => selected,
  select: (i) => {
    selected = i;
    showSelection();
  },
  shapes: () => partsGroup,
  snapOn: () => snapOn,
  wheelsMoved: buildWheels,
  show3d: () => {
    controls.target.set(0, 0.6, 0);
    camera.position.set(...VIEWS[0]).sub(controls.target).setLength(fitDist()).add(controls.target);
  },
  ask: (text, choices) => {
    modal(`<p>${text}</p><div class="row">${choices.map(([t], i) => `<button type="button" class="go" data-ask="${i}">${t}</button>`).join('')}<button type="button" id="m-close">CANCEL</button></div>`);
    for (const b of $('modal-box').querySelectorAll('[data-ask]'))
      b.onclick = () => {
        $('modal').classList.remove('open');
        choices[+b.dataset.ask][1]();
      };
    $('m-close').onclick = () => $('modal').classList.remove('open');
  },
  cutKind,
  wheelsShown: () => wheelGroup.visible,
  setWheel: (k, v) => {
    const W = axles();
    const [lo, hi] = k === 'fz' ? [W.rz + 1.6, 2.2] : k === 'rz' ? [-2.2, W.fz - 1.6] : [1, 2];
    (design.wheels ||= {})[k] = Math.round(Math.max(lo, Math.min(hi, v)) * 1000) / 1000;
    buildWheels();
    saveDraft();
  },
  // Coming in or going out: put the other tools down, and hide what only the 3D view needs.
  opened: (on) => {
    if (on) {
      if (wheelEdit) closeWheels();
      if (boxOn) setBox(false);
      grouping = false;
    }
    for (const o of [grid, arrow, handles, selFrame, shadowFloor]) o.visible = !on;
    if (!on) setLight(lightMode); // (its floor shadow only shows in some lights)
    showSelection();
  },
});
// ---------- STAMP: photos from your gallery as the car's paint ----------
stamp = setupStamp({
  renderer,
  scene,
  camera,
  controls,
  art,
  grid,
  arrow,
  toast,
  remember,
  design: () => design,
  shapes: () => partsGroup,
  snapOn: () => snapOn,
  blueprintPhotos: () => blueprint.photosNow(),
  changed: () => {
    repaint();
    saveDraft();
  },
  opened: (on) => {
    if (on) {
      if (wheelEdit) closeWheels();
      if (boxOn) setBox(false);
      grouping = false;
      selected = -1;
    }
    for (const o of [handles, selFrame]) o.visible = !on;
    grid.visible = arrow.visible = true;
    showSelection();
  },
});
// ---------- SMOOTH: a brush that rounds edges and corners off ----------
smooth = setupSmooth({
  scene,
  toast,
  remember,
  // (a stroke that did nothing)
  forget: () => undoStack.pop(),
  // (a stroke that wasn't meant: as if it never was)
  undo: () => {
    design = unpacked(undoStack.pop());
    rebuild();
  },
  rebuild,
  partnerOf,
  design: () => design,
  hits: (e) => {
    aim(e);
    return ray.intersectObjects(partsGroup.children);
  },
  // (a hole reaches it, so it can't be drawn as it is)
  holed: (i) => {
    const box = new THREE.Box3();
    for (const m of meshes[i] || []) box.expandByObject(m);
    return cuts.some((c) => c.box.intersectsBox(box));
  },
  // Just this part drawn again.
  redo: (i, live) => {
    if (i < 0) return;
    for (const m of meshes[i] || []) {
      m.geometry.dispose();
      partsGroup.remove(m);
    }
    meshes[i] = partMeshes(design.parts[i], i, live);
    for (const m of meshes[i]) {
      m.castShadow = !m.material?.transparent;
      m.receiveShadow = true;
    }
  },
  opened: (on) => {
    if (on) {
      if (wheelEdit) closeWheels();
      if (boxOn) setBox(false);
      grouping = false;
      selected = -1;
      toast('Rub along an edge to round it off');
    }
    showSelection();
  },
});
// For testing: the design, picking a part, and where a roof corner is on screen.
window.__builder = {
  blueprint,
  stamp,
  look: (x, y, z) => {
    controls.target.set(0, 0.6, 0);
    camera.position.set(x, y, z);
    controls.update();
  },
  camera,
  controls,
  get design() {
    return design;
  },
  sketch: () => ({ pen: !!sketchPen, view: sketchView, size: [pad.width, pad.height] }),
  rebuild: () => rebuild(),
  select: (i) => {
    selected = i;
    showSelection();
  },
  dotScreen: () => {
    if (!dots) return null;
    const { verts } = partMesh(design.parts[selected]);
    let best = 0;
    verts.forEach((v, i) => v[1] + v[0] * 0.3 > verts[best][1] + verts[best][0] * 0.3 && (best = i));
    const p = new THREE.Vector3(...verts[best]).project(camera);
    const r = renderer.domElement.getBoundingClientRect();
    return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
  },
  // Where on the screen a size handle (axis 0-2, sign +-1), or a part's middle, is.
  handleScreen: (axis, sign) => {
    const h = handles.children.find((c) => c.userData.axis === axis && c.userData.sign === sign);
    if (!h) return null;
    const p = h.getWorldPosition(new THREE.Vector3()).project(camera);
    const r = renderer.domElement.getBoundingClientRect();
    return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
  },
  partCentreScreen: (i) => partCentreScreen(i),
  partScreen: (i) => {
    const p = new THREE.Vector3(...design.parts[i].p).project(camera);
    const r = renderer.domElement.getBoundingClientRect();
    return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
  },
};

// ---------- Moving the wheels ----------
// Tap a wheel: move its axle forward or back, and set how wide apart the two wheels sit.
// The game puts the wheels (and drives the car) where you leave them.
function openWheels(axle) {
  wheelEdit = axle;
  buildWheels();
  renderWheels();
  $('wpanel').classList.add('open');
  document.body.classList.add('editing');
  $('hint').style.display = 'none';
}
function closeWheels() {
  wheelEdit = null;
  buildWheels();
  $('wpanel').classList.remove('open');
  document.body.classList.remove('editing');
  $('hint').style.display = '';
}
function renderWheels() {
  const W = axles();
  const f = wheelEdit === 'front';
  $('w-front').classList.toggle('on', f);
  $('w-rear').classList.toggle('on', !f);
  $('w-pos').textContent = (f ? W.fz : W.rz).toFixed(2);
  $('w-width').textContent = (f ? W.ft : W.rt).toFixed(2);
  $('w-base').textContent = `Wheelbase ${(W.fz - W.rz).toFixed(2)} m`;
}
function nudgeWheels(key, d) {
  const W = axles();
  const w = (design.wheels ||= {});
  const f = wheelEdit === 'front';
  const k = key === 'pos' ? (f ? 'fz' : 'rz') : f ? 'ft' : 'rt';
  let v = Math.round((W[k] + d) * 1000) / 1000;
  if (k === 'fz') v = Math.max(W.rz + 1.6, Math.min(2.2, v));
  if (k === 'rz') v = Math.min(W.fz - 1.6, Math.max(-2.2, v));
  if (k === 'ft' || k === 'rt') v = Math.max(1.0, Math.min(2.0, v));
  w[k] = v;
  buildWheels();
  renderWheels();
  saveDraft();
}
for (const [id, key, d] of [['w-pos-', 'pos', -0.01], ['w-pos+', 'pos', 0.01], ['w-width-', 'width', -0.01], ['w-width+', 'width', 0.01]]) {
  holdRepeat($(id), () => nudgeWheels(key, d));
}
$('w-front').onclick = () => openWheels('front');
$('w-rear').onclick = () => openWheels('rear');
$('w-reset').onclick = () => {
  remember();
  delete design.wheels;
  buildWheels();
  renderWheels();
  saveDraft();
  toast('Wheels back where the car has them');
};
$('w-done').onclick = closeWheels;
