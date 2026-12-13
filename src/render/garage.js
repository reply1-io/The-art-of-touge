// The tuning shop's garage: a tidy one-car garage at the end of a gravel drive deep in a forest.
// The door is rolled up, so you see out to the trees at the time of day you last drove, and when
// the sun is up it slants in through the doorway onto the floor (real shadows from the walls).
// Inside: a dark blue work desk with a wooden top and a shelf of books, plants, a candle and lamps;
// a brown leather couch and two club chairs round a tyre-and-glass coffee table; motorsport
// posters; a dirt bike leaning on the wall.
import * as THREE from 'three';

// Room size: half width (x), half depth (z), ceiling height. The door is in the front wall (+z).
export const ROOM = { W: 3.7, D: 4.3, H: 3.0, door: { x0: -0.45, x1: 2.75, h: 2.35 } };
// Where the car stands.
export const CAR_SPOT = new THREE.Vector3(1.15, -0.08, -0.1);

// Outside, by the time of day you last drove at.
const LOOKS = {
  morning: { sky: 0xc8d4dc, fog: 0xa9b8b4, sun: 0xffe1b5, sunI: 1.7, sunAt: [-7, 4.2, 14], amb: 0.55, lamps: 0.5 },
  day: { sky: 0x9fc4e4, fog: 0x8faa9c, sun: 0xfff3dc, sunI: 1.9, sunAt: [4, 16, 10], amb: 0.7, lamps: 0.35 },
  sunset: { sky: 0xe39a68, fog: 0x8a6a58, sun: 0xffa060, sunI: 1.8, sunAt: [9, 2.6, 14], amb: 0.45, lamps: 0.8 },
  night: { sky: 0x0a1120, fog: 0x0a1018, sun: 0x8fa6d8, sunI: 0.25, sunAt: [-5, 12, 10], amb: 0.25, lamps: 1.25 },
};

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// A seeded random, so the room and forest look the same each visit.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildGarage(scene, time = 'day') {
  const look = LOOKS[time] || LOOKS.day;
  const { W, D, H, door } = ROOM;
  const rand = rng(7);
  scene.background = new THREE.Color(look.sky);
  scene.fog = new THREE.Fog(look.fog, 14, 60);

  const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const phong = (color, shininess = 30, extra = {}) => new THREE.MeshPhongMaterial({ color, shininess, specular: 0x2a2520, ...extra });
  const add = (mesh, x, y, z, parent = scene) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w, h, d, m, x, y, z, parent) => add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, y, z, parent);
  const cyl = (rt, rb, h, m, x, y, z, seg = 14, parent) => add(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m), x, y, z, parent);

  // ---------- Light ----------
  scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x3a3026, look.amb));
  const sun = new THREE.DirectionalLight(look.sun, look.sunI);
  sun.position.set(CAR_SPOT.x + look.sunAt[0], look.sunAt[1], CAR_SPOT.z + look.sunAt[2]);
  sun.target.position.set(CAR_SPOT.x, 0, CAR_SPOT.z + 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 60 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  // Warm lamps inside (brighter at night).
  const lamp = (x, y, z, i = 1, dist = 6) => {
    const l = new THREE.PointLight(0xffc27a, i * look.lamps, dist, 1.8);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  };

  // ---------- The room ----------
  // Floor: sealed grey concrete, clean, with saw-cut joints.
  const floorTex = canvasTex(512, 512, (g) => {
    g.fillStyle = '#8a8780';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 12000; i++) {
      const v = 120 + rand() * 30;
      g.fillStyle = `rgba(${v},${v - 2},${v - 6},0.5)`;
      g.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
    g.fillStyle = '#6d6a64';
    g.fillRect(0, 255, 512, 2);
    g.fillRect(255, 0, 2, 512);
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(2, 2.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, D * 2), phong(0xffffff, 18, { map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  // Walls: smooth painted drywall, warm off-white, with a dark skirting board.
  const wallMat = mat(0xf1e6cb); // cream above the dado rail
  const T = 0.12; // wall thickness
  box(W * 2 + T * 2, H, T, wallMat, 0, H / 2, -D - T / 2); // back
  box(T, H, D * 2, wallMat, -W - T / 2, H / 2, 0); // left
  box(T, H, D * 2, wallMat, W + T / 2, H / 2, 0); // right
  // Front wall round the door opening.
  const dl = door.x0, dr = door.x1;
  box(dl + W + T, H, T, wallMat, (-W - T + dl) / 2, H / 2, D + T / 2);
  box(W + T - dr, H, T, wallMat, (W + T + dr) / 2, H / 2, D + T / 2);
  box(dr - dl, H - door.h, T, wallMat, (dl + dr) / 2, (H + door.h) / 2, D + T / 2);
  // Ceiling (a slab, so it shades the floor).
  box(W * 2 + T * 2, 0.1, D * 2 + T * 2, mat(0xd8d2c6), 0, H + 0.05, 0);
  const skirt = mat(0x2b2724);
  box(W * 2, 0.1, 0.02, skirt, 0, 0.05, -D + 0.01);
  box(0.02, 0.1, D * 2, skirt, -W + 0.01, 0.05, 0);
  box(0.02, 0.1, D * 2, skirt, W - 0.01, 0.05, 0);
  // Dark green below the dado rail (about 1.1 m up), with a wooden rail along the top.
  const green = phong(0x1f3b2c, 25);
  const railMat = phong(0x6b4a2a, 40);
  const DADO = 1.1;
  const panel = (w, x, z, ry) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    scene.add(g);
    box(w, DADO, 0.02, green, 0, DADO / 2, 0.01, g);
    box(w, 0.05, 0.035, railMat, 0, DADO, 0.018, g);
  };
  panel(W * 2, 0, -D, 0);
  panel(D * 2, -W, 0, Math.PI / 2);
  panel(D * 2, W, 0, -Math.PI / 2);
  panel(dl + W, (-W + dl) / 2, D, Math.PI);
  panel(W - dr, (W + dr) / 2, D, Math.PI);
  // The roller door, rolled up under the ceiling, and its frame.
  const doorMat = phong(0xd9d6cf, 20);
  box(dr - dl - 0.1, 0.06, 2.3, doorMat, (dl + dr) / 2, H - 0.12, D - 1.25);
  const trim = mat(0x3a3632);
  for (const x of [dl - 0.04, dr + 0.04]) box(0.08, door.h, 0.06, trim, x, door.h / 2, D - 0.02);
  box(dr - dl + 0.16, 0.08, 0.06, trim, (dl + dr) / 2, door.h + 0.04, D - 0.02);
  // A ceiling light (on at night), and a strip of LED over the desk.
  box(1.2, 0.04, 0.2, mat(0xf4f0e6, { emissive: time === 'night' ? 0x7a7466 : 0x222222 }), CAR_SPOT.x, H - 0.02, CAR_SPOT.z);
  lamp(CAR_SPOT.x, H - 0.3, CAR_SPOT.z, time === 'night' ? 0.9 : 0.4, 7);

  // ---------- Work desk on the back wall ----------
  const desk = new THREE.Group();
  desk.position.set(1.15, 0, -D + 0.34);
  scene.add(desk);
  const navy = phong(0x1c2a4a, 45);
  const handle = phong(0xb9bcc0, 80);
  const deskW = 2.3;
  box(deskW, 0.84, 0.62, navy, 0, 0.44, 0, desk);
  box(deskW, 0.06, 0.62, mat(0x111418), 0, 0.03, 0, desk); // toe kick
  // Drawers and doors on the front, with handles.
  for (let k = 0; k < 4; k++) {
    const x = -deskW / 2 + 0.3 + k * 0.57;
    for (const [y, h] of k === 1 || k === 2 ? [[0.74, 0.16], [0.56, 0.16], [0.38, 0.16], [0.2, 0.16]] : [[0.68, 0.28], [0.3, 0.44]]) {
      box(0.5, h, 0.01, phong(0x22335a, 50), x, y, 0.315, desk);
      box(0.16, 0.015, 0.025, handle, x, y + h / 2 - 0.05, 0.33, desk);
    }
  }
  // Wooden top: butcher block.
  const woodTex = canvasTex(512, 128, (g) => {
    for (let k = 0; k < 16; k++) {
      const v = 120 + rand() * 40;
      g.fillStyle = `rgb(${v + 40},${v - 5},${v - 55})`;
      g.fillRect(0, k * 8, 512, 8);
      g.fillStyle = 'rgba(60,35,15,0.25)';
      for (let n = 0; n < 6; n++) g.fillRect(rand() * 512, k * 8 + rand() * 8, 40 + rand() * 120, 1);
    }
  });
  const wood = phong(0xffffff, 40, { map: woodTex });
  box(deskW + 0.06, 0.05, 0.68, wood, 0, 0.885, 0.01, desk);
  // The shelf above, on brackets.
  box(2.0, 0.035, 0.26, wood, 0, 1.62, -0.2, desk);
  for (const x of [-0.85, 0.85]) box(0.03, 0.18, 0.2, phong(0x1a1a1a, 30), x, 1.52, -0.2, desk);
  // Books, standing and stacked.
  const bookCols = [0x7a2a24, 0x24406a, 0x2f5a3a, 0xc9b27a, 0x3a3a3a, 0x8a5a2a, 0x5a2a4a, 0xd8d2c0];
  let bx = -0.95;
  for (let k = 0; k < 13; k++) {
    const h = 0.17 + rand() * 0.08;
    const w = 0.025 + rand() * 0.025;
    box(w, h, 0.17, phong(bookCols[k % bookCols.length], 10), bx + w / 2, 1.64 + h / 2, -0.22, desk);
    bx += w + 0.004;
  }
  for (let k = 0; k < 3; k++) box(0.24 - k * 0.02, 0.035, 0.17, phong(bookCols[(k + 3) % 8], 10), 0.42, 1.655 + k * 0.035, -0.22, desk);
  // Plants: a trailing pothos and a little succulent on the shelf, a snake plant on the desk.
  const pot = (x, y, z, r, h, color, parent) => cyl(r, r * 0.8, h, phong(color, 20), x, y + h / 2, z, 12, parent);
  const leaf = mat(0x3f7a3a);
  const leafDark = mat(0x2d5a2b);
  pot(-0.2, 1.64, -0.2, 0.06, 0.09, 0xd9cfc0, desk);
  for (let k = 0; k < 9; k++) {
    const m = add(new THREE.Mesh(new THREE.SphereGeometry(0.035 + rand() * 0.02, 6, 5), k % 2 ? leaf : leafDark), -0.2 + (rand() - 0.5) * 0.14, 1.76 - k * 0.035 + rand() * 0.03, -0.12 + rand() * 0.08, desk);
    m.scale.set(1, 0.7, 1);
  }
  pot(0.75, 1.64, -0.22, 0.045, 0.06, 0x8a5a3a, desk);
  add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), mat(0x7aa07a)), 0.75, 1.73, -0.22, desk);
  pot(-0.95, 0.91, -0.15, 0.075, 0.15, 0x2a2a2a, desk);
  for (let k = 0; k < 6; k++) {
    const blade = add(new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.38 + rand() * 0.12, 4), k % 2 ? leaf : leafDark), -0.95 + (rand() - 0.5) * 0.08, 1.24, -0.15 + (rand() - 0.5) * 0.08, desk);
    blade.rotation.set((rand() - 0.5) * 0.4, rand() * 3, (rand() - 0.5) * 0.4);
  }
  // A candle in a jar on the shelf, lit.
  cyl(0.04, 0.04, 0.08, new THREE.MeshPhongMaterial({ color: 0xe8e0cc, transparent: true, opacity: 0.85 }), 0.15, 1.68, -0.18, 12, desk);
  add(new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.025, 6), new THREE.MeshBasicMaterial({ color: 0xffb347 })), 0.15, 1.735, -0.18, desk);
  const candle = lamp(1.15 + 0.15, 1.8, -D + 0.34 - 0.1, 0.35, 2.5);
  candle.userData.flicker = true;
  // Lamps: a brass desk lamp and a little mushroom lamp on the shelf.
  const brass = phong(0xb08a48, 70);
  cyl(0.07, 0.08, 0.02, brass, 0.85, 0.92, 0.0, 14, desk);
  const arm = box(0.015, 0.4, 0.015, brass, 0.85, 1.1, 0.0, desk);
  arm.rotation.z = 0.2;
  const shade = add(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.12, 14, 1, true), new THREE.MeshPhongMaterial({ color: 0x2a4a3a, side: THREE.DoubleSide })), 0.79, 1.3, 0.04, desk);
  shade.rotation.z = -0.5;
  add(new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe2a8 })), 0.77, 1.27, 0.04, desk);
  lamp(1.15 + 0.75, 1.2, -D + 0.4, 0.8, 3.5);
  cyl(0.02, 0.03, 0.12, brass, -0.55, 1.7, -0.2, 10, desk);
  add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0xf2e6cc, emissive: 0x8a6a3a })), -0.55, 1.76, -0.2, desk);
  lamp(1.15 - 0.55, 1.75, -D + 0.25, 0.6, 3);
  // A notebook, a mug and a ratchet on the desk.
  box(0.22, 0.015, 0.3, mat(0x1a1a1a), 0.2, 0.918, 0.06, desk).rotation.y = 0.15;
  cyl(0.04, 0.04, 0.09, phong(0xc9472c, 40), -0.45, 0.955, 0.1, 12, desk);
  box(0.25, 0.02, 0.03, phong(0x9aa0a6, 90), 0.5, 0.92, 0.15, desk).rotation.y = -0.4;
  // A stool tucked under the desk.
  const stool = new THREE.Group();
  stool.position.set(0.8, 0, -D + 0.85);
  scene.add(stool);
  cyl(0.18, 0.18, 0.06, phong(0x5a3420, 35), 0, 0.62, 0, 16, stool);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const leg = box(0.025, 0.62, 0.025, phong(0x1a1a1a, 40), Math.cos(a) * 0.12, 0.3, Math.sin(a) * 0.12, stool);
    leg.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
  }

  // ---------- The lounge: leather couch, two club chairs, tyre coffee table ----------
  const leather = phong(0x6a3c22, 38);
  const leatherDark = phong(0x55301b, 32);
  // Couch along the left wall, facing the car.
  const couch = new THREE.Group();
  couch.position.set(-W + 0.48, 0, -0.55);
  couch.rotation.y = Math.PI / 2;
  scene.add(couch);
  box(2.0, 0.22, 0.86, leatherDark, 0, 0.2, 0, couch); // base
  for (const x of [-0.48, 0.48]) {
    const c = box(0.94, 0.14, 0.62, leather, x, 0.38, 0.08, couch); // seat cushions
    c.scale.y = 1;
  }
  box(2.0, 0.48, 0.2, leather, 0, 0.6, -0.33, couch); // back
  for (const x of [-0.48, 0.48]) box(0.92, 0.3, 0.14, leather, x, 0.66, -0.2, couch); // back cushions
  for (const x of [-1.0, 1.0]) box(0.16, 0.4, 0.86, leatherDark, x, 0.4, 0, couch); // arms
  for (const x of [-0.9, 0.9]) for (const z of [-0.35, 0.35]) cyl(0.025, 0.02, 0.09, phong(0x241a12, 30), x, 0.045, z, 8, couch);
  box(0.4, 0.3, 0.12, mat(0x8a8a7a), 0.6, 0.6, -0.08, couch).rotation.set(-0.3, 0, 0.1); // a cushion
  // Coffee table: an old tyre lying flat with a round glass top.
  const tableAt = new THREE.Vector3(-W + 1.55, 0, -0.55);
  const tyre = add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.12, 10, 24), phong(0x161616, 8)), tableAt.x, 0.12, tableAt.z);
  tyre.rotation.x = Math.PI / 2;
  const glass = add(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.015, 32), new THREE.MeshPhongMaterial({ color: 0xbcd8d8, transparent: true, opacity: 0.35, shininess: 120, specular: 0xffffff })), tableAt.x, 0.255, tableAt.z);
  glass.castShadow = false;
  // On it: a stack of car magazines and a set of keys.
  box(0.21, 0.02, 0.28, mat(0xc0392b), tableAt.x - 0.1, 0.27, tableAt.z + 0.05).rotation.y = 0.3;
  box(0.21, 0.02, 0.28, mat(0xe8e2d0), tableAt.x - 0.09, 0.29, tableAt.z + 0.05).rotation.y = 0.1;
  // Two club chairs facing the table.
  const chair = (x, z, ry) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    scene.add(g);
    box(0.78, 0.22, 0.78, leatherDark, 0, 0.21, 0, g);
    box(0.56, 0.13, 0.6, leather, 0, 0.385, 0.06, g);
    box(0.78, 0.46, 0.18, leather, 0, 0.6, -0.3, g);
    for (const s of [-1, 1]) box(0.15, 0.32, 0.72, leather, s * 0.32, 0.47, 0.01, g);
    for (const sx of [-0.32, 0.32]) for (const sz of [-0.3, 0.3]) cyl(0.022, 0.018, 0.08, phong(0x241a12, 30), sx, 0.04, sz, 8, g);
  };
  chair(-W + 1.55, -2.0, 0.15);
  chair(-W + 1.5, 0.95, Math.PI - 0.15);
  // A floor lamp behind the couch's end.
  const fl = new THREE.Group();
  fl.position.set(-W + 0.3, 0, 0.75);
  scene.add(fl);
  cyl(0.14, 0.15, 0.025, brass, 0, 0.012, 0, 16, fl);
  cyl(0.012, 0.012, 1.5, brass, 0, 0.76, 0, 8, fl);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.26, 16, 1, true), new THREE.MeshPhongMaterial({ color: 0xeadcc0, emissive: 0x6a5232, side: THREE.DoubleSide })), 0, 1.55, 0, fl);
  lamp(-W + 0.3, 1.45, 0.75, 1.0, 5);

  // A picture frame on a wall: four mouldings round a w x h picture, standing off the wall.
  function wallFrame(x, y, z, ry, w, h, color = 0x5a3b22, t = 0.045) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    scene.add(g);
    const m = phong(color, 40);
    for (const [fw, fh, fx, fy] of [[w + t * 2, t, 0, h / 2 + t / 2], [w + t * 2, t, 0, -h / 2 - t / 2], [t, h, -w / 2 - t / 2, 0], [t, h, w / 2 + t / 2, 0]]) box(fw, fh, 0.035, m, fx, fy, 0.018, g);
    return g;
  }
  // A painting: a little landscape in oils, in a wooden frame.
  function painting(x, y, z, ry, w, h, draw) {
    const tex = canvasTex(256, Math.round((256 * h) / w), draw);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(0xffffff, { map: tex }));
    p.position.set(x + Math.sin(ry) * 0.012, y, z + Math.cos(ry) * 0.012);
    p.rotation.y = ry;
    p.receiveShadow = true;
    scene.add(p);
    wallFrame(x, y, z, ry, w, h, 0x7a5430, 0.06);
  }

  // ---------- Motorsport posters ----------
  const poster = (bg, ink, title, sub, year, draw) =>
    canvasTex(256, 360, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      draw(g, w, h, ink);
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.font = 'bold 46px Impact, "Arial Black", sans-serif';
      g.fillText(title, w / 2, 290);
      g.font = 'bold 20px "Arial Narrow", Arial, sans-serif';
      g.fillText(sub, w / 2, 318);
      g.font = '16px Arial, sans-serif';
      g.fillText(year, w / 2, 344);
    });
  const car = (g, w, h, ink, y = 170) => {
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(30, y);
    g.lineTo(60, y - 32);
    g.lineTo(120, y - 48);
    g.lineTo(170, y - 48);
    g.lineTo(206, y - 26);
    g.lineTo(228, y - 22);
    g.lineTo(228, y);
    g.fill();
    g.beginPath();
    g.arc(72, y, 20, 0, Math.PI * 2);
    g.arc(190, y, 20, 0, Math.PI * 2);
    g.fill();
  };
  const stripes = (cols) => (g, w) => cols.forEach((c, k) => ((g.fillStyle = c), g.fillRect(0, 30 + k * 18, w, 12)));
  const mountain = (g, w, h, ink) => {
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(0, 230);
    g.lineTo(70, 90);
    g.lineTo(120, 150);
    g.lineTo(170, 60);
    g.lineTo(256, 230);
    g.fill();
  };
  const posters = [
    [poster('#f1e9d6', '#1a1a1a', 'RALLY', 'FOREST STAGES', '1987 · ROUND 7', (g, w, h, ink) => (stripes(['#c8241d', '#1a1a1a'])(g, w), car(g, w, h, ink))), -W + 0.005, 1.5, -2.75, Math.PI / 2],
    [poster('#14213d', '#f2c51e', 'TOUGE', 'MOUNTAIN PASS', 'DOWNHILL · NIGHT', (g, w, h, ink) => (mountain(g, w, h, '#2b3d66'), car(g, w, h, ink, 240))), -W + 0.005, 1.5, 1.6, Math.PI / 2],
    [poster('#c8241d', '#ffffff', 'GRAND PRIX', 'TOURING CARS', '1988 · 24 LAPS', (g, w, h, ink) => (stripes(['#ffffff', '#1a1a1a', '#ffffff'])(g, w), car(g, w, h, '#111'))), -2.6, 1.6, -D + 0.005, 0],
    [poster('#e8e8e2', '#1f5a32', 'ENDURO', 'DIRT · MUD · GRAVEL', 'CLUB TROPHY', (g, w, h, ink) => mountain(g, w, h, '#7a9a6a')), W - 0.005, 1.6, 0.6, -Math.PI / 2],
    [poster('#1a1a1a', '#e8711c', 'DRIFT', 'SIDEWAYS SERIES', 'ROUND 3', (g, w, h, ink) => car(g, w, h, ink)), W - 0.005, 1.6, -2.9, -Math.PI / 2],
  ];
  for (const [tex, x, y, z, ry] of posters) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.87), mat(0xffffff, { map: tex }));
    p.position.set(x + Math.sin(ry) * 0.01, y, z + Math.cos(ry) * 0.01);
    p.rotation.y = ry;
    p.receiveShadow = true;
    scene.add(p);
    wallFrame(x, y, z, ry, 0.62, 0.87, 0x15110e);
  }

  // ---------- Paintings, shelves and the rest of the homely bits ----------
  const sky = (top, bottom) => (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, top);
    grd.addColorStop(1, bottom);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  };
  const hills = (g, w, h, col, base, amp, seed) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, base + Math.sin(x * 0.03 + seed) * amp + Math.sin(x * 0.011 + seed * 2) * amp * 1.6);
    g.lineTo(w, h);
    g.fill();
  };
  // Over the couch: misty blue ridges at dusk.
  painting(-W + 0.005, 1.6, -0.55, Math.PI / 2, 1.15, 0.72, (g, w, h) => {
    sky('#e9b98a', '#f4dcc0')(g, w, h);
    g.fillStyle = '#fff3d6';
    g.beginPath();
    g.arc(w * 0.7, h * 0.42, 14, 0, Math.PI * 2);
    g.fill();
    hills(g, w, h, '#7a8fa8', h * 0.5, 10, 1);
    hills(g, w, h, '#4d6580', h * 0.62, 12, 3);
    hills(g, w, h, '#2d3f55', h * 0.75, 9, 5);
  });
  // On the back wall: a pine forest by a lake.
  painting(-0.85, 1.65, -D + 0.005, 0, 0.9, 0.62, (g, w, h) => {
    sky('#9cc3dc', '#dfeef2')(g, w, h);
    hills(g, w, h, '#6f8f7a', h * 0.45, 8, 2);
    g.fillStyle = '#5a86a0';
    g.fillRect(0, h * 0.68, w, h * 0.32);
    g.fillStyle = '#1f3d2a';
    for (let k = 0; k < 14; k++) {
      const x = k * 19 + 6;
      const hh = 30 + ((k * 37) % 25);
      g.beginPath();
      g.moveTo(x, h * 0.7 - hh);
      g.lineTo(x - 9, h * 0.7);
      g.lineTo(x + 9, h * 0.7);
      g.fill();
    }
  });
  // A little one by the door: a red car on a mountain road.
  painting(W - 0.005, 1.55, 2.4, -Math.PI / 2, 0.5, 0.4, (g, w, h) => {
    sky('#f2c27a', '#f7e2b8')(g, w, h);
    hills(g, w, h, '#8a6a4a', h * 0.55, 7, 4);
    g.strokeStyle = '#3a3a3a';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(0, h * 0.9);
    g.quadraticCurveTo(w * 0.5, h * 0.55, w, h * 0.75);
    g.stroke();
    g.fillStyle = '#c0281e';
    g.fillRect(w * 0.45, h * 0.62, 34, 12);
  });
  // A wall clock over the desk.
  const clock = cyl(0.17, 0.17, 0.04, phong(0x222222, 40), 1.15, 2.4, -D + 0.03, 24);
  clock.rotation.x = Math.PI / 2;
  const face = add(new THREE.Mesh(new THREE.CircleGeometry(0.15, 24), mat(0xf2ede0)), 1.15, 2.4, -D + 0.055);
  face.castShadow = false;
  const hand = (len, ang, w) => {
    const h = box(w, len, 0.005, mat(0x111111), 1.15 + Math.sin(ang) * len / 2, 2.4 + Math.cos(ang) * len / 2, -D + 0.06);
    h.rotation.z = -ang;
  };
  hand(0.1, 1.9, 0.012);
  hand(0.13, 5.4, 0.008);
  // Floating shelves: a long one over the couch, two on the right wall by the door.
  const shelf = (x, y, z, ry, len) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    scene.add(g);
    box(len, 0.04, 0.24, wood, 0, 0, 0.12, g);
    return g;
  };
  const decor = (g, len, seed) => {
    const r2 = rng(seed);
    let at = -len / 2 + 0.08;
    while (at < len / 2 - 0.12) {
      const kind = Math.floor(r2() * 6);
      if (kind === 0) {
        // books
        const n = 3 + Math.floor(r2() * 5);
        for (let k = 0; k < n; k++) {
          const h = 0.15 + r2() * 0.08;
          box(0.03, h, 0.16, phong(bookCols[Math.floor(r2() * bookCols.length)], 10), at, 0.02 + h / 2, 0.12, g);
          at += 0.034;
        }
      } else if (kind === 1) {
        // a plant
        cyl(0.05, 0.04, 0.08, phong([0xd9cfc0, 0x2a2a2a, 0x9a5a3a][Math.floor(r2() * 3)], 20), at + 0.05, 0.06, 0.12, 10, g);
        for (let k = 0; k < 5; k++) add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), k % 2 ? leaf : leafDark), at + 0.05 + (r2() - 0.5) * 0.08, 0.13 + r2() * 0.06, 0.12 + (r2() - 0.5) * 0.06, g);
        at += 0.12;
      } else if (kind === 2) {
        // a trophy
        cyl(0.04, 0.05, 0.03, phong(0x2a2a2a, 30), at + 0.05, 0.035, 0.12, 10, g);
        cyl(0.012, 0.012, 0.08, phong(0xd4a640, 90), at + 0.05, 0.09, 0.12, 8, g);
        cyl(0.05, 0.02, 0.07, phong(0xd4a640, 90), at + 0.05, 0.16, 0.12, 12, g);
        at += 0.12;
      } else if (kind === 3) {
        // a little framed photo
        const f = box(0.12, 0.15, 0.015, phong(0x2a2a2a, 30), at + 0.06, 0.095, 0.1, g);
        f.rotation.x = -0.12;
        box(0.09, 0.11, 0.004, mat([0x8fb0c8, 0xc89a6a, 0x7a9a6a][Math.floor(r2() * 3)]), at + 0.06, 0.095, 0.11, g).rotation.x = -0.12;
        at += 0.14;
      } else if (kind === 4) {
        // a model car
        box(0.16, 0.035, 0.07, phong([0xc0281e, 0x1d4fa3, 0xe8e2d0][Math.floor(r2() * 3)], 80), at + 0.08, 0.04, 0.12, g);
        box(0.08, 0.03, 0.06, phong(0x222222, 60), at + 0.07, 0.07, 0.12, g);
        at += 0.18;
      } else {
        // a vase
        const v = add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), phong([0x3a6a7a, 0xc8b89a, 0x8a3a2a][Math.floor(r2() * 3)], 60)), at + 0.05, 0.07, 0.12, g);
        v.scale.y = 1.4;
        at += 0.12;
      }
      at += 0.04;
    }
  };
  decor(shelf(-W, 2.25, -0.55, Math.PI / 2, 1.9), 1.9, 11);
  decor(shelf(W, 1.15, 1.75, -Math.PI / 2, 1.0), 1.0, 12);
  decor(shelf(W, 1.55, 1.75, -Math.PI / 2, 1.0), 1.0, 13);
  decor(shelf(-2.2, 2.25, -D, 0, 1.1), 1.1, 14);
  // Tall plants in the corners.
  const bigPlant = (x, z, seed) => {
    const r2 = rng(seed);
    cyl(0.2, 0.16, 0.38, phong(0xe2d8c8, 20), x, 0.19, z, 14);
    for (let k = 0; k < 22; k++) {
      const a = r2() * Math.PI * 2;
      const rr = r2() * 0.32;
      const lf = add(new THREE.Mesh(new THREE.SphereGeometry(0.09 + r2() * 0.05, 6, 5), k % 3 ? leaf : leafDark), x + Math.cos(a) * rr, 0.75 + r2() * 0.9, z + Math.sin(a) * rr);
      lf.scale.set(1, 0.5, 1.4);
      lf.rotation.y = a;
    }
    cyl(0.02, 0.025, 1.2, mat(0x5a4030), x, 0.9, z, 6);
  };
  bigPlant(-W + 0.4, -D + 0.4, 21);
  bigPlant(-W + 0.4, D - 0.5, 22);
  bigPlant(W - 0.4, D - 0.45, 23);
  // A side table with a record player by the couch.
  const side = new THREE.Group();
  side.position.set(-W + 0.4, 0, -1.95);
  scene.add(side);
  box(0.45, 0.04, 0.45, wood, 0, 0.55, 0, side);
  for (const sx of [-0.19, 0.19]) for (const sz of [-0.19, 0.19]) box(0.03, 0.55, 0.03, phong(0x2a2a2a, 30), sx, 0.275, sz, side);
  box(0.36, 0.08, 0.3, phong(0x3a2a1e, 40), 0, 0.61, 0, side);
  cyl(0.12, 0.12, 0.01, phong(0x111111, 80), -0.03, 0.655, 0, 24, side);

  // ---------- More along and on the walls ----------
  // A red rolling tool chest in the back right corner, a neat pegboard over it.
  const chest = new THREE.Group();
  chest.position.set(W - 0.35, 0, -D + 0.55);
  chest.rotation.y = -Math.PI / 2;
  scene.add(chest);
  const red = phong(0xb3261e, 60);
  box(1.0, 0.95, 0.5, red, 0, 0.55, 0, chest);
  box(1.02, 0.03, 0.52, phong(0x1a1a1a, 50), 0, 1.04, 0, chest);
  for (let k = 0; k < 6; k++) box(0.9, 0.012, 0.02, handle, 0, 0.28 + k * 0.13, 0.26, chest);
  for (const sx of [-0.42, 0.42]) for (const sz of [-0.18, 0.18]) cyl(0.04, 0.04, 0.05, phong(0x111111, 20), sx, 0.04, sz, 10, chest).rotation.z = Math.PI / 2;
  const pegTex = canvasTex(256, 160, (g) => {
    g.fillStyle = '#c9b08a';
    g.fillRect(0, 0, 256, 160);
    g.fillStyle = '#8a7350';
    for (let y = 8; y < 160; y += 12) for (let x = 8; x < 256; x += 12) g.fillRect(x, y, 2, 2);
    g.fillStyle = '#2b2d31';
    for (let k = 0; k < 7; k++) {
      g.fillRect(20 + k * 16, 30, 5, 60 + k * 6);
      g.beginPath();
      g.arc(22 + k * 16, 30, 7, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#c0281e';
    for (let k = 0; k < 4; k++) g.fillRect(150 + k * 22, 30, 9, 50);
    g.fillStyle = '#2b2d31';
    for (let k = 0; k < 4; k++) g.fillRect(152 + k * 22, 80, 4, 40);
  });
  const peg = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.75), mat(0xffffff, { map: pegTex }));
  peg.position.set(W - 0.02, 1.62, -D + 0.55);
  peg.rotation.y = -Math.PI / 2;
  scene.add(peg);
  // A mini fridge by the lounge, magnets and a photo on the door, and a bowl of snacks on top.
  const fridge = new THREE.Group();
  fridge.position.set(-1.75, 0, -D + 0.32);
  scene.add(fridge);
  box(0.55, 0.85, 0.55, phong(0x2a2c30, 70), 0, 0.425, 0, fridge);
  box(0.03, 0.3, 0.03, handle, 0.22, 0.6, 0.29, fridge);
  for (const [mx, my, c] of [[-0.12, 0.7, 0xe0a020], [0.05, 0.55, 0x1d4fa3], [-0.08, 0.4, 0xffffff]]) box(0.07, 0.07, 0.01, mat(c), mx, my, 0.28, fridge);
  cyl(0.12, 0.08, 0.07, phong(0xd8cfc0, 30), 0, 0.885, 0, 14, fridge);
  // A wall rack of spare wheels and tyres on the front wall, beside the door.
  const rack = new THREE.Group();
  rack.position.set(-2.1, 0, D - 0.3);
  scene.add(rack);
  for (const y of [1.45, 2.25]) box(1.6, 0.04, 0.04, phong(0x333333, 40), 0, y, -0.12, rack);
  for (let k = 0; k < 4; k++) {
    const tg = add(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.1, 8, 18), phong(0x151515, 10)), -0.6 + k * 0.4, 1.85, 0, rack);
    tg.rotation.y = Math.PI / 2 - 0.3;
    const rim = add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 14), phong(0xb8bcc2, 80)), -0.6 + k * 0.4, 1.85, 0, rack);
    rim.rotation.z = Math.PI / 2;
    rim.rotation.y = -0.3;
  }
  // A coat rack by the door: a jacket, a cap and a helmet.
  const coat = new THREE.Group();
  coat.position.set(-W + 0.06, 1.75, 2.75);
  coat.rotation.y = Math.PI / 2;
  scene.add(coat);
  box(0.9, 0.08, 0.03, railMat, 0, 0, 0.015, coat);
  for (const x of [-0.3, 0, 0.3]) box(0.03, 0.03, 0.12, handle, x, 0, 0.08, coat);
  box(0.42, 0.7, 0.14, phong(0x3a4a2a, 15), -0.3, -0.38, 0.12, coat); // jacket
  add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), phong(0xf2f2f2, 80)), 0.3, -0.12, 0.17, coat); // helmet
  box(0.22, 0.08, 0.22, phong(0x1d3f7a, 20), 0, -0.05, 0.12, coat); // cap
  // License plates and a road sign over the tool chest.
  const plate = (x, y, z, ry, text, bg, ink) => {
    const tex = canvasTex(128, 64, (g) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, 128, 64);
      g.strokeStyle = ink;
      g.lineWidth = 4;
      g.strokeRect(3, 3, 122, 58);
      g.fillStyle = ink;
      g.font = 'bold 26px Arial, sans-serif';
      g.textAlign = 'center';
      g.fillText(text, 64, 42);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), mat(0xffffff, { map: tex }));
    m.position.set(x, y, z);
    m.rotation.y = ry;
    scene.add(m);
  };
  plate(W - 0.01, 2.25, -D + 0.25, -Math.PI / 2, 'TOUGE', '#f4f1e6', '#1d3f7a');
  plate(W - 0.01, 2.25, -D + 0.65, -Math.PI / 2, '87-62', '#f4f1e6', '#1a1a1a');
  plate(W - 0.01, 2.25, -D + 1.05, -Math.PI / 2, 'SR20', '#f2c51e', '#1a1a1a');
  // A neon sign on the back wall: a little car, glowing.
  const neon = canvasTex(256, 96, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 96);
    g.shadowColor = '#ff5a3c';
    g.shadowBlur = 12;
    g.strokeStyle = '#ff8a6a';
    g.lineWidth = 5;
    g.font = 'italic bold 44px Arial, sans-serif';
    g.textAlign = 'center';
    g.strokeText('GARAGE', 128, 62);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.34), new THREE.MeshBasicMaterial({ map: neon, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  sign.position.set(-0.85, 2.38, -D + 0.02);
  scene.add(sign);
  lamp(-0.85, 2.3, -D + 0.4, 0.25, 2.5).color.set(0xff6a4a);

  // ---------- A dirt bike leaning on the right wall ----------
  const bike = new THREE.Group();
  bike.position.set(W - 0.42, 0, -0.9);
  bike.rotation.set(0, 0, -0.16); // leaning over onto the wall
  scene.add(bike);
  const black = phong(0x161616, 20);
  const orange = phong(0xe8601c, 60);
  const alu = phong(0xb8bcc2, 90);
  const wheel = (z, r) => {
    const t = add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 8, 22), black), 0, r + 0.02, z, bike);
    t.rotation.y = Math.PI / 2;
    const rim = add(new THREE.Mesh(new THREE.TorusGeometry(r - 0.06, 0.012, 6, 22), alu), 0, r + 0.02, z, bike);
    rim.rotation.y = Math.PI / 2;
    const hub = cyl(0.04, 0.04, 0.1, alu, 0, r + 0.02, z, 10, bike);
    hub.rotation.z = Math.PI / 2;
    for (let k = 0; k < 8; k++) {
      const s = box(0.004, (r - 0.07) * 2, 0.004, alu, 0, r + 0.02, z, bike);
      s.rotation.x = (k / 8) * Math.PI;
    }
  };
  wheel(0.72, 0.36);
  wheel(-0.68, 0.34);
  // Frame, engine, tank, seat, side panels, fenders, forks, bars.
  const tube = (y0, z0, y1, z1, r = 0.022, m = black) => {
    const len = Math.hypot(y1 - y0, z1 - z0);
    const c = cyl(r, r, len, m, 0, (y0 + y1) / 2, (z0 + z1) / 2, 8, bike);
    c.rotation.x = Math.atan2(z1 - z0, y1 - y0);
  };
  tube(0.92, 0.45, 0.52, 0.05);
  tube(0.52, 0.05, 0.42, -0.3);
  tube(0.42, -0.3, 0.38, -0.68, 0.025, alu); // swingarm
  tube(0.85, -0.25, 0.4, -0.68, 0.03, phong(0xd8a020, 60)); // shock
  box(0.22, 0.26, 0.32, phong(0x2a2a2a, 50), 0, 0.42, 0.12, bike); // engine
  box(0.24, 0.16, 0.36, orange, 0, 0.92, 0.25, bike); // tank
  const seat = box(0.2, 0.07, 0.72, black, 0, 0.95, -0.22, bike);
  seat.rotation.x = -0.06;
  box(0.26, 0.2, 0.34, orange, 0, 0.8, -0.32, bike); // side panels
  const rf = box(0.16, 0.03, 0.62, orange, 0, 0.88, -0.7, bike);
  rf.rotation.x = -0.25;
  const ff = box(0.14, 0.03, 0.42, orange, 0, 0.76, 0.86, bike);
  ff.rotation.x = 0.3;
  for (const x of [-0.07, 0.07]) {
    const fork = cyl(0.025, 0.025, 0.7, alu, x, 0.72, 0.6, 10, bike);
    fork.rotation.x = 0.42;
  }
  const bars = cyl(0.014, 0.014, 0.72, alu, 0, 1.12, 0.42, 8, bike);
  bars.rotation.z = Math.PI / 2;
  for (const x of [-0.32, 0.32]) {
    const grip = cyl(0.02, 0.02, 0.1, black, x, 1.12, 0.42, 8, bike);
    grip.rotation.z = Math.PI / 2;
  }
  box(0.18, 0.16, 0.04, phong(0xf2f2f2, 40), 0, 0.98, 0.56, bike).rotation.x = 0.4; // number plate
  tube(0.35, -0.42, 0.3, -0.25, 0.025, alu); // exhaust
  tube(0.6, -0.15, 0.72, -0.8, 0.035, alu);

  // ---------- Outside: a gravel drive into a deep forest ----------
  const gravelTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#9a9286';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      const v = 100 + rand() * 90;
      g.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
      g.fillRect(rand() * 256, rand() * 256, 2 + rand() * 2, 2 + rand() * 2);
    }
  });
  gravelTex.wrapS = gravelTex.wrapT = THREE.RepeatWrapping;
  gravelTex.repeat.set(3, 12);
  const drive = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 34), mat(0xffffff, { map: gravelTex }));
  drive.rotation.x = -Math.PI / 2;
  drive.position.set((dl + dr) / 2, 0.004, D + 17);
  drive.receiveShadow = true;
  scene.add(drive);
  const groundTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#3b3a26';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4000; i++) {
      const v = rand();
      g.fillStyle = v < 0.5 ? `rgba(70,${70 + rand() * 40},35,0.8)` : `rgba(${90 + rand() * 40},70,40,0.6)`;
      g.fillRect(rand() * 256, rand() * 256, 3, 3);
    }
  });
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(20, 20);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), mat(0xffffff, { map: groundTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.01, 20);
  ground.receiveShadow = true;
  scene.add(ground);
  // Tall pines and firs, thick on both sides and closing in at the end of the drive.
  const trunkMat = mat(0x4a3424);
  const needles = [mat(0x1f3a26), mat(0x274a2c), mat(0x1a3020), mat(0x2f5432)];
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.22, 1, 7);
  const coneGeo = new THREE.ConeGeometry(1, 1, 8);
  const tree = (x, z, h) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    scene.add(g);
    const t = add(new THREE.Mesh(trunkGeo, trunkMat), 0, h * 0.2, 0, g);
    t.scale.set(h * 0.06, h * 0.4, h * 0.06);
    const n = needles[Math.floor(rand() * needles.length)];
    for (let k = 0; k < 4; k++) {
      const c = add(new THREE.Mesh(coneGeo, n), 0, h * (0.32 + k * 0.17), 0, g);
      const r = h * (0.24 - k * 0.045);
      c.scale.set(r, h * 0.3, r);
    }
  };
  const mid = (dl + dr) / 2;
  for (let k = 0; k < 140; k++) {
    const z = D + 2 + rand() * 50;
    let x = (rand() - 0.5) * 70;
    // Keep the drive clear, widening as it goes; the trees close in at the far end.
    const clear = z < D + 30 ? 3.2 : 1.2;
    if (Math.abs(x - mid) < clear) x = mid + Math.sign(x - mid || 1) * (clear + rand() * 2);
    // Not so close to the garage that the branches come through the roof.
    if (z < D + 8 && Math.abs(x) < W + 6) continue;
    tree(x, z, 9 + rand() * 9);
  }
  // A few beside the garage too (seen past the door frame).
  for (const [x, z] of [[-W - 6, D + 3], [W + 6.5, D + 3], [-W - 9, D + 6], [W + 9, D + 6]]) tree(x, z, 12 + rand() * 5);
  // Ferns and bushes along the drive.
  for (let k = 0; k < 40; k++) {
    const z = D + 1 + rand() * 28;
    const x = mid + (rand() < 0.5 ? -1 : 1) * (2.5 + rand() * 1.5);
    const b = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.4 + rand() * 0.4, 0), needles[k % 4]), x, 0.2, z);
    b.scale.y = 0.6;
  }

  // ---------- Two friends on the couch, playing cards ----------
  // Blocky people with jointed arms and legs, faces (eyes that blink, brows, a mouth that talks
  // and laughs) and their own clothes. They chat and play, slap cards down, hunch over to think
  // with a hand on the chin, shuffle, sip from a can, crack up laughing, and now and then one
  // jumps about with both fists pumping: a win (the other one holds his head or laughs it off).
  const skins = [0xd2a07a, 0x8a5a3c];
  const person = (x, look2) => {
    const sk = phong(skins[look2.skin], 18);
    const g = new THREE.Group(); // the hips, on the seat
    g.position.set(x, 0.45, 0.02);
    couch.add(g);
    const pants = phong(look2.pants, 12);
    const shoe = phong(look2.shoes, 30);
    const legs = [];
    for (const sx of [-0.1, 0.1]) {
      const thigh = new THREE.Group();
      thigh.position.set(sx, 0.02, 0);
      g.add(thigh);
      box(0.14, 0.14, 0.42, pants, 0, 0, 0.2, thigh);
      const knee = new THREE.Group();
      knee.position.set(0, 0, 0.4);
      thigh.add(knee);
      box(0.13, 0.42, 0.13, pants, 0, -0.21, 0, knee);
      box(0.135, 0.04, 0.135, phong(0xf2f2f2, 10), 0, -0.4, 0, knee); // sock
      box(0.14, 0.08, 0.26, shoe, 0, -0.45, 0.05, knee);
      box(0.145, 0.02, 0.27, phong(0xf4f4f4, 20), 0, -0.49, 0.05, knee); // sole
      legs.push({ thigh, knee });
    }
    const torso = new THREE.Group();
    torso.position.set(0, 0.06, 0);
    g.add(torso);
    const shirt = phong(look2.shirt, 14);
    box(0.4, 0.5, 0.23, shirt, 0, 0.27, -0.02, torso);
    box(0.41, 0.06, 0.24, phong(0x2a2420, 30), 0, 0.03, -0.02, torso); // belt line
    if (look2.hoodie) {
      box(0.22, 0.1, 0.01, phong(look2.shirt - 0x101010, 10), 0, 0.13, 0.095, torso); // pocket
      for (const dx of [-0.05, 0.05]) box(0.012, 0.12, 0.012, phong(0xeeeeee, 10), dx, 0.42, 0.1, torso); // strings
      box(0.36, 0.1, 0.12, shirt, 0, 0.5, -0.14, torso); // hood
    } else {
      box(0.1, 0.1, 0.01, phong(look2.logo, 20), -0.08, 0.38, 0.095, torso); // a logo
      box(0.16, 0.04, 0.02, phong(look2.shirt + 0x101010, 10), 0, 0.52, 0.09, torso); // collar
    }
    const head = new THREE.Group();
    head.position.set(0, 0.55, 0);
    torso.add(head);
    box(0.09, 0.07, 0.09, sk, 0, 0.03, 0, head); // neck
    box(0.23, 0.25, 0.23, sk, 0, 0.18, 0, head);
    for (const ex of [-0.12, 0.12]) box(0.03, 0.06, 0.05, sk, ex, 0.17, 0, head); // ears
    box(0.04, 0.05, 0.04, sk, 0, 0.15, 0.125, head); // nose
    const hair = phong(look2.hair, 8);
    if (look2.cap) {
      box(0.25, 0.08, 0.25, phong(look2.cap, 20), 0, 0.32, 0, head);
      box(0.2, 0.02, 0.12, phong(look2.cap, 20), 0, 0.29, 0.16, head); // brim
    } else {
      box(0.25, 0.07, 0.25, hair, 0, 0.32, -0.005, head);
      for (let k = 0; k < 4; k++) box(0.05, 0.06, 0.05, hair, -0.08 + k * 0.055, 0.37, 0.04 - (k % 2) * 0.05, head); // tufts
    }
    box(0.245, 0.17, 0.05, hair, 0, 0.23, -0.115, head);
    const eyes = new THREE.Group();
    eyes.position.set(0, 0.2, 0.116);
    head.add(eyes);
    for (const ex of [-0.055, 0.055]) {
      box(0.045, 0.03, 0.005, mat(0xf6f3ee), ex, 0, 0, eyes);
      box(0.02, 0.025, 0.006, mat(0x1a1410), ex, 0, 0.002, eyes);
    }
    const brows = [];
    for (const ex of [-0.055, 0.055]) brows.push(box(0.06, 0.015, 0.01, hair, ex, 0.245, 0.118, head));
    const mouth = box(0.08, 0.02, 0.01, mat(0x4a1a18), 0, 0.1, 0.118, head);
    // Arms: shoulder, elbow, hand.
    const arms = [];
    for (const sx of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(sx * 0.245, 0.47, 0);
      torso.add(sh);
      box(0.11, 0.28, 0.11, shirt, 0, -0.13, 0, sh);
      const el = new THREE.Group();
      el.position.set(0, -0.27, 0);
      sh.add(el);
      box(0.1, 0.24, 0.1, look2.hoodie ? shirt : sk, 0, -0.12, 0, el);
      if (!look2.hoodie && sx < 0) box(0.105, 0.03, 0.105, phong(0x222222, 60), 0, -0.2, 0, el); // watch
      const hand = new THREE.Group();
      hand.position.set(0, -0.27, 0);
      el.add(hand);
      box(0.09, 0.09, 0.07, sk, 0, 0, 0.01, hand);
      box(0.035, 0.05, 0.035, sk, sx * -0.045, 0.01, 0.05, hand); // thumb
      arms.push({ sh, el, hand });
    }
    // A fan of cards in the left hand.
    const fan = new THREE.Group();
    fan.position.set(0, -0.02, 0.06);
    arms[0].hand.add(fan);
    for (let k = -2; k <= 2; k++) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(0.065, 0.095), new THREE.MeshLambertMaterial({ color: k === 0 ? 0xf4f1ea : 0xeee9de, side: THREE.DoubleSide }));
      c.position.set(k * 0.02, 0.03, k * 0.002);
      c.rotation.set(-0.5, 0, -k * 0.22);
      fan.add(c);
    }
    // A can of drink: on the table until he picks it up.
    const can = cyl(0.033, 0.033, 0.12, phong(look2.can, 70), 0, -0.04, 0.05, 12, arms[1].hand);
    can.visible = false;
    return { g, torso, head, eyes, brows, mouth, arms, legs, fan, can, state: 'play', t: 0, next: 1 + Math.random() * 3, ph: Math.random() * 6, blink: 2 + Math.random() * 3, p: {} };
  };
  const friends = [
    person(-0.47, { skin: 0, shirt: 0x2f5a8a, pants: 0x2a3550, shoes: 0xe8e8e8, hair: 0x3a2412, logo: 0xf2c51e, can: 0xc0281e }),
    person(0.49, { skin: 1, shirt: 0x8a3a2a, pants: 0x3e3a30, shoes: 0x1a1a1a, hair: 0x111111, hoodie: true, cap: 0x1d3f7a, can: 0x2f8a3c }),
  ];
  // Cards on the glass: a draw pile and a few played.
  const cardMat = new THREE.MeshLambertMaterial({ color: 0xf4f1ea });
  const backMat = new THREE.MeshLambertMaterial({ color: 0xa8322a });
  for (let k = 0; k < 7; k++) {
    const c = add(new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.1), k === 0 ? backMat : cardMat), tableAt.x + (k ? (rand() - 0.5) * 0.3 : -0.15), 0.265 + k * 0.001, tableAt.z + (k ? (rand() - 0.5) * 0.3 : 0.15));
    c.rotation.set(-Math.PI / 2, 0, rand() * 3);
    c.castShadow = false;
  }
  // Their cans, on the table.
  const tableCans = friends.map((f, n) => cyl(0.033, 0.033, 0.12, f.can.material, tableAt.x - 0.2, 0.32, tableAt.z + (n ? -0.28 : 0.28), 12));
  let clockT = 0;
  // Poses: lean (body forward), nod (head down), turn (look at the other), the shoulders and
  // elbows (x: forward/up, negative), spread (arms out), mouth (open), brow (up/down).
  const POSES = {
    play: { lean: 0.15, nod: 0.12, turn: 0.35, lSh: -0.75, lEl: -1.2, rSh: -0.55, rEl: -1.1, spread: 0, mouth: 0.15, brow: 0 },
    slam: { lean: 0.55, nod: 0.45, turn: 0, lSh: -0.75, lEl: -1.2, rSh: -1.35, rEl: -0.15, spread: 0, mouth: 0.5, brow: 0.5 },
    focus: { lean: 0.45, nod: 0.45, turn: 0, lSh: -0.95, lEl: -1.35, rSh: -1.25, rEl: -2.35, spread: 0, mouth: 0, brow: -1 },
    shuffle: { lean: 0.25, nod: 0.35, turn: 0, lSh: -0.95, lEl: -1.25, rSh: -0.95, rEl: -1.25, spread: -0.25, mouth: 0, brow: 0 },
    drink: { lean: -0.05, nod: -0.35, turn: 0.2, lSh: -0.6, lEl: -1.1, rSh: -1.25, rEl: -2.55, spread: 0, mouth: 0.2, brow: 0.3 },
    laugh: { lean: -0.25, nod: -0.25, turn: 0.5, lSh: -0.55, lEl: -1.0, rSh: -0.35, rEl: -0.5, spread: 0, mouth: 1, brow: 1 },
    win: { lean: -0.1, nod: -0.35, turn: 0.2, lSh: -2.95, lEl: -0.5, rSh: -2.95, rEl: -0.5, spread: 0.4, mouth: 1, brow: 1 },
    slump: { lean: -0.32, nod: -0.4, turn: -0.2, lSh: -0.35, lEl: -0.25, rSh: -2.5, rEl: -2.2, spread: 0.2, mouth: 0.45, brow: -0.6 },
  };
  for (const f of friends) Object.assign(f.p, POSES.play);
  const LENGTH = { slam: 0.9, win: 2.6, slump: 2.6, laugh: 2.2, drink: 2.2, shuffle: 2.0 };
  const pick = () => {
    const r = Math.random();
    return r < 0.32 ? 'play' : r < 0.5 ? 'focus' : r < 0.64 ? 'slam' : r < 0.74 ? 'shuffle' : r < 0.84 ? 'drink' : r < 0.93 ? 'laugh' : 'win';
  };
  const update = (dt) => {
    clockT += dt;
    friends.forEach((f, n) => {
      const o = friends[1 - n];
      f.t += dt;
      if (f.t > f.next) {
        f.t = 0;
        f.state = pick();
        f.next = LENGTH[f.state] ?? 1.5 + Math.random() * 3;
        // The other one reacts.
        if (f.state === 'win') Object.assign(o, { state: Math.random() < 0.6 ? 'slump' : 'laugh', t: 0, next: 2.6 });
        if (f.state === 'laugh' && Math.random() < 0.5 && o.state !== 'win') Object.assign(o, { state: 'laugh', t: 0, next: 2 });
      }
      const P = POSES[f.state];
      const k = Math.min(1, dt * (f.state === 'slam' || f.state === 'win' ? 12 : 6));
      for (const key of Object.keys(P)) f.p[key] += (P[key] - f.p[key]) * k;
      const q = f.p;
      const t = clockT + f.ph;
      // On top of the pose: chatting hands, fist pumps, laughing shakes, shuffling, knee slaps.
      let rSh = q.rSh;
      let rEl = q.rEl;
      let lEl = q.lEl;
      let lean = q.lean + Math.sin(t * 1.4) * 0.02;
      let bounce = 0;
      let mouth = q.mouth;
      if (f.state === 'play') {
        rSh += Math.sin(t * 3.1) * 0.25 + Math.sin(t * 1.7) * 0.15;
        rEl += Math.sin(t * 4.3) * 0.35;
        mouth = 0.15 + Math.max(0, Math.sin(t * 9) * Math.sin(t * 1.3)) * 0.8; // talking
      }
      if (f.state === 'win') {
        const pump = Math.sin(t * 14);
        rEl += pump * 0.5;
        lEl += -pump * 0.5;
        bounce = Math.abs(Math.sin(t * 7)) * 0.07;
      }
      if (f.state === 'laugh') {
        lean += Math.sin(t * 18) * 0.04;
        rEl += Math.sin(t * 6) * 0.6; // slapping his knee
        mouth = 0.6 + Math.abs(Math.sin(t * 12)) * 0.4;
        bounce = Math.abs(Math.sin(t * 9)) * 0.02;
      }
      if (f.state === 'shuffle') {
        rEl += Math.sin(t * 22) * 0.12;
        lEl += Math.sin(t * 22 + 1) * 0.12;
      }
      if (f.state === 'slam' && f.t < 0.25) rSh -= 0.6 * (1 - f.t / 0.25); // the wind-up
      if (f.state === 'focus') f.head.rotation.z = Math.sin(t * 0.8) * 0.08;
      else f.head.rotation.z *= 0.9;
      f.torso.rotation.x = lean;
      f.torso.rotation.y = Math.sin(t * 0.6) * 0.06 + (f.state === 'play' ? (n ? -0.12 : 0.12) : 0);
      f.head.rotation.x = q.nod;
      f.head.rotation.y = q.turn * (n ? -1 : 1) + (f.state === 'play' ? Math.sin(t * 0.7) * 0.25 : 0);
      f.arms[0].sh.rotation.x = q.lSh;
      f.arms[0].el.rotation.x = lEl;
      f.arms[1].sh.rotation.x = rSh;
      f.arms[1].el.rotation.x = rEl;
      f.arms[0].sh.rotation.z = -q.spread;
      f.arms[1].sh.rotation.z = q.spread;
      f.g.position.y = 0.45 + bounce;
      // Feet: tapping along, kicking when he wins.
      const tap = f.state === 'win' ? Math.sin(t * 14) * 0.25 : Math.max(0, Math.sin(t * 5)) * 0.12;
      f.legs[0].knee.rotation.x = tap;
      f.legs[1].knee.rotation.x = f.state === 'win' ? -tap : 0;
      // Face: mouth, brows, blinking.
      f.mouth.scale.y = 1 + mouth * 3.5;
      f.mouth.scale.x = 1 + mouth * 0.4;
      f.brows[0].position.y = 0.245 + q.brow * 0.012;
      f.brows[1].position.y = 0.245 + q.brow * 0.012;
      f.brows[0].rotation.z = -q.brow * 0.25;
      f.brows[1].rotation.z = q.brow * 0.25;
      f.blink -= dt;
      f.eyes.scale.y = f.blink < 0.12 ? 0.15 : f.state === 'laugh' ? 0.4 : 1;
      if (f.blink < 0) f.blink = 2 + Math.random() * 4;
      // The can: in his hand while he drinks, back on the table after.
      const drinking = f.state === 'drink';
      f.can.visible = drinking;
      tableCans[n].visible = !drinking;
      f.fan.visible = f.state !== 'win' || f.t < 0.15;
    });
    // The candle flickers.
    candle.intensity = 0.35 * look.lamps * (0.85 + Math.sin(clockT * 13) * 0.08 + Math.sin(clockT * 31) * 0.07);
  };

  // The car stands here (the shop puts it on this).
  const table = new THREE.Group();
  table.position.copy(CAR_SPOT);
  table.userData.lift = 0;
  scene.add(table);
  // Where the camera may go: inside the walls.
  table.userData.bounds = { x0: -W + 0.35, x1: W - 0.35, z0: -D + 0.35, z1: D - 0.35, y1: H - 0.25 };
  table.userData.update = update;
  table.userData.friends = friends; // (for tests)
  return table;
}
