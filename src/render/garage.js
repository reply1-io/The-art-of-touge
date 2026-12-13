// The tuning shop's garage: a tidy one-car garage at the end of a gravel drive deep in a forest.
// The door is rolled up, so you see out to the trees at the time of day you last drove, and when
// the sun is up it slants in through the doorway onto the floor (real shadows from the walls).
// Inside: a dark blue work desk with a wooden top and a shelf of books, plants, a candle and lamps;
// a brown leather couch and two club chairs round a tyre-and-glass coffee table; motorsport
// posters; a dirt bike leaning on the wall.
import * as THREE from 'three';

// Room size: half width (x), half depth (z), ceiling height. The door is in the front wall (+z).
export const ROOM = { W: 2.9, D: 3.7, H: 2.8, door: { x0: -1.0, x1: 2.1, h: 2.3 } };
// Where the car stands.
export const CAR_SPOT = new THREE.Vector3(0.55, -0.08, -0.15);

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
  const wallMat = mat(0xe4ddd0);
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
  desk.position.set(0.55, 0, -D + 0.34);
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
  const candle = lamp(0.55 + 0.15, 1.8, -D + 0.34 - 0.1, 0.35, 2.5);
  candle.userData.flicker = true;
  // Lamps: a brass desk lamp and a little mushroom lamp on the shelf.
  const brass = phong(0xb08a48, 70);
  cyl(0.07, 0.08, 0.02, brass, 0.85, 0.92, 0.0, 14, desk);
  const arm = box(0.015, 0.4, 0.015, brass, 0.85, 1.1, 0.0, desk);
  arm.rotation.z = 0.2;
  const shade = add(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.12, 14, 1, true), new THREE.MeshPhongMaterial({ color: 0x2a4a3a, side: THREE.DoubleSide })), 0.79, 1.3, 0.04, desk);
  shade.rotation.z = -0.5;
  add(new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe2a8 })), 0.77, 1.27, 0.04, desk);
  lamp(0.55 + 0.75, 1.2, -D + 0.4, 0.8, 3.5);
  cyl(0.02, 0.03, 0.12, brass, -0.55, 1.7, -0.2, 10, desk);
  add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0xf2e6cc, emissive: 0x8a6a3a })), -0.55, 1.76, -0.2, desk);
  lamp(0.55 - 0.55, 1.75, -D + 0.25, 0.6, 3);
  // A notebook, a mug and a ratchet on the desk.
  box(0.22, 0.015, 0.3, mat(0x1a1a1a), 0.2, 0.918, 0.06, desk).rotation.y = 0.15;
  cyl(0.04, 0.04, 0.09, phong(0xc9472c, 40), -0.45, 0.955, 0.1, 12, desk);
  box(0.25, 0.02, 0.03, phong(0x9aa0a6, 90), 0.5, 0.92, 0.15, desk).rotation.y = -0.4;
  // A stool tucked under the desk.
  const stool = new THREE.Group();
  stool.position.set(0.2, 0, -D + 0.85);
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
  // A rug under the lounge.
  const rugTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#6b2f24';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#d9c7a0';
    g.lineWidth = 6;
    g.strokeRect(14, 14, 228, 228);
    g.strokeStyle = '#2a3a5a';
    g.lineWidth = 10;
    g.strokeRect(34, 34, 188, 188);
    g.fillStyle = '#d9c7a0';
    for (let k = 0; k < 6; k++) g.fillRect(60 + k * 24, 120, 12, 16);
  });
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.6), mat(0xffffff, { map: rugTex }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-W + 1.35, 0.005, -0.55);
  rug.receiveShadow = true;
  scene.add(rug);
  // A floor lamp behind the couch's end.
  const fl = new THREE.Group();
  fl.position.set(-W + 0.3, 0, 0.75);
  scene.add(fl);
  cyl(0.14, 0.15, 0.025, brass, 0, 0.012, 0, 16, fl);
  cyl(0.012, 0.012, 1.5, brass, 0, 0.76, 0, 8, fl);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.26, 16, 1, true), new THREE.MeshPhongMaterial({ color: 0xeadcc0, emissive: 0x6a5232, side: THREE.DoubleSide })), 0, 1.55, 0, fl);
  lamp(-W + 0.3, 1.45, 0.75, 1.0, 5);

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
    [poster('#f1e9d6', '#1a1a1a', 'RALLY', 'FOREST STAGES', '1987 · ROUND 7', (g, w, h, ink) => (stripes(['#c8241d', '#1a1a1a'])(g, w), car(g, w, h, ink))), -W + 0.005, 1.25, -1.85, Math.PI / 2],
    [poster('#14213d', '#f2c51e', 'TOUGE', 'MOUNTAIN PASS', 'DOWNHILL · NIGHT', (g, w, h, ink) => (mountain(g, w, h, '#2b3d66'), car(g, w, h, ink, 240))), -W + 0.005, 1.25, 0.6, Math.PI / 2],
    [poster('#c8241d', '#ffffff', 'GRAND PRIX', 'TOURING CARS', '1988 · 24 LAPS', (g, w, h, ink) => (stripes(['#ffffff', '#1a1a1a', '#ffffff'])(g, w), car(g, w, h, '#111'))), -1.65, 1.55, -D + 0.005, 0],
    [poster('#e8e8e2', '#1f5a32', 'ENDURO', 'DIRT · MUD · GRAVEL', 'CLUB TROPHY', (g, w, h, ink) => mountain(g, w, h, '#7a9a6a')), W - 0.005, 1.5, 0.9, -Math.PI / 2],
    [poster('#1a1a1a', '#e8711c', 'DRIFT', 'SIDEWAYS SERIES', 'ROUND 3', (g, w, h, ink) => car(g, w, h, ink)), W - 0.005, 1.5, -2.6, -Math.PI / 2],
  ];
  for (const [tex, x, y, z, ry] of posters) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.87), mat(0xffffff, { map: tex }));
    p.position.set(x + Math.sin(ry) * 0.01, y, z + Math.cos(ry) * 0.01);
    p.rotation.y = ry;
    p.receiveShadow = true;
    scene.add(p);
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.91), mat(0x111111));
    frame.position.set(x + Math.sin(ry) * 0.006, y, z + Math.cos(ry) * 0.006);
    frame.rotation.y = ry;
    scene.add(frame);
  }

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
    tree(x, z, 9 + rand() * 9);
  }
  // A few beside the garage too (seen past the door frame).
  for (const [x, z] of [[-5, D + 1.5], [6, D + 1.2], [-7.5, D + 4], [8, D + 3.5]]) tree(x, z, 12 + rand() * 5);
  // Ferns and bushes along the drive.
  for (let k = 0; k < 40; k++) {
    const z = D + 1 + rand() * 28;
    const x = mid + (rand() < 0.5 ? -1 : 1) * (2.5 + rand() * 1.5);
    const b = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.4 + rand() * 0.4, 0), needles[k % 4]), x, 0.2, z);
    b.scale.y = 0.6;
  }

  // The car stands here (the shop puts it on this).
  const table = new THREE.Group();
  table.position.copy(CAR_SPOT);
  table.userData.lift = 0;
  scene.add(table);
  // Where the camera may go: inside the walls.
  table.userData.bounds = { x0: -W + 0.35, x1: W - 0.35, z0: -D + 0.35, z1: D + 2.5, y1: H - 0.25 };
  return table;
}
