// The 1988 Honda RC30, low-poly: Ross White fairing with the Seychelle Blue lower fairing, a
// Wistaria Blue band and red stripes, twin round headlamps, the aluminium twin-spar frame, the
// single-sided swingarm on the left, the silencer high on the right, and a rider in leathers who
// tucks in at speed and hangs off the inside in the corners. In a crash the rider comes off and
// tumbles (positions from physics/motorcycle.js).
//
// It keeps CarModel's interface (root, body, syncWheels, setLights, applySetup, ...), so the game
// handles it like a car. Body space: +x left, +y up, +z forward; the ground is at y = -0.62.

import * as THREE from 'three';

const GROUND = -0.62;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const COL = {
  white: 0xf2f0ea, // Ross White
  blue: 0x1d3c8f, // Seychelle Blue
  wistaria: 0x8c9be0, // Wistaria Blue
  red: 0xd0202a,
  silver: 0xb9bdc3,
  alu: 0x9da2a8,
  black: 0x141416,
  dark: 0x2c2d31,
  rubber: 0x101012,
  wheel: 0xb4b7bc,
  chrome: 0xd8dadd,
  screen: 0x3a4a58,
  leatherRed: 0xc41e26,
  leatherWhite: 0xe8e6e0,
  leatherBlue: 0x1f3d8c,
  boot: 0x111113,
  visor: 0x1a1c22,
};

const matCache = new Map();
function mat(color, extra) {
  const key = color + JSON.stringify(extra || {});
  if (!extra && matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshLambertMaterial({ color, flatShading: true, ...(extra || {}) });
  if (!extra) matCache.set(key, m);
  return m;
}

function box(parent, w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'number' ? mat(color) : color);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

// A box with a different size at each end: back face at z0 (w0 x h0, centred on y0) and front
// face at z1 (w1 x h1 on y1). For the fairing, tank and tail.
function taper(parent, color, z0, w0, h0, y0, z1, w1, h1, y1, x = 0) {
  const c = [
    [-w0 / 2, y0 - h0 / 2, z0], [w0 / 2, y0 - h0 / 2, z0], [w0 / 2, y0 + h0 / 2, z0], [-w0 / 2, y0 + h0 / 2, z0],
    [-w1 / 2, y1 - h1 / 2, z1], [w1 / 2, y1 - h1 / 2, z1], [w1 / 2, y1 + h1 / 2, z1], [-w1 / 2, y1 + h1 / 2, z1],
  ];
  const faces = [
    [0, 3, 2, 1], [4, 5, 6, 7], // back, front
    [0, 1, 5, 4], [3, 7, 6, 2], // bottom, top
    [1, 2, 6, 5], [0, 4, 7, 3], // sides
  ];
  const pos = [];
  for (const [a, b, cc, d] of faces) for (const i of [a, b, cc, a, cc, d]) pos.push(c[i][0] + x, c[i][1], c[i][2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, typeof color === 'number' ? mat(color) : color);
  parent.add(m);
  return m;
}

function cyl(parent, r, len, color, x, y, z, axis = 'x', seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), typeof color === 'number' ? mat(color) : color);
  m.position.set(x, y, z);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  parent.add(m);
  return m;
}

// A wheel: tyre, rim with three spokes, hub and disc(s). Spins about x.
function wheel(r, width, discs) {
  const spin = new THREE.Group();
  cyl(spin, r, width, COL.rubber, 0, 0, 0, 'x', 20);
  // The tyre's rounded profile: a slimmer band at each shoulder.
  cyl(spin, r - 0.03, width + 0.03, COL.rubber, 0, 0, 0, 'x', 20);
  cyl(spin, r - 0.075, width * 0.72, COL.wheel, 0, 0, 0, 'x', 20);
  cyl(spin, r - 0.095, width * 0.76, COL.dark, 0, 0, 0, 'x', 20);
  for (let i = 0; i < 3; i++) {
    const s = box(spin, width * 0.5, r - 0.1, 0.045, COL.wheel, 0, 0, 0, (i * Math.PI * 2) / 3);
    s.geometry.translate(0, (r - 0.1) / 2, 0);
  }
  cyl(spin, 0.05, width * 0.9, COL.silver, 0, 0, 0, 'x', 10);
  for (const dx of discs) cyl(spin, r * 0.72, 0.008, COL.chrome, dx, 0, 0, 'x', 18);
  return spin;
}

export class BikeModel {
  constructor(spec) {
    this.spec = spec;
    this.isBike = true;
    this.root = new THREE.Group();
    // The in-car view looks out from the rider's helmet, tucked in behind the screen.
    this.root.userData.eye = new THREE.Vector3(0, 1.32, 0.12);
    this.root.userData.chase = 0.68; // the chase camera comes in closer to something this small
    const body = new THREE.Group();
    this.body = body;
    this.root.add(body);
    this.hasPopups = false;
    this.popupsHidden = false;
    this.popUp = false;
    this.popHinge = null;
    this.popLift = 0;
    this.popups = [];
    this.cockpit = { root: new THREE.Group(), shift() {}, update() {} };
    this.lampDecals = [];
    this.aeroLamps = [];

    const fa = spec.frontAxleZ;
    const ra = spec.rearAxleZ;
    const rf = spec.frontRadius;
    const rr = spec.rearRadius;

    // ---- Rear: wheel and the single-sided swingarm (on the left) ----
    this.rearWheel = wheel(rr, 0.17, [-0.075]);
    this.rearWheel.position.set(0, GROUND + rr, ra);
    body.add(this.rearWheel);
    const pivot = [0.11, -0.16, -0.12];
    const arm = new THREE.Vector3(0.11, GROUND + rr, ra).sub(new THREE.Vector3(...pivot));
    const armLen = arm.length();
    const sw = box(body, 0.06, 0.1, armLen, COL.alu, pivot[0], pivot[1] + arm.y / 2, pivot[2] + arm.z / 2, Math.atan2(arm.y, -arm.z));
    sw.geometry.scale(1, 1, 1);
    box(body, 0.05, 0.07, 0.12, COL.alu, 0.085, GROUND + rr, ra); // the hub carrier
    // Chain and sprocket on the left, outside the arm's inner edge.
    cyl(body, 0.12, 0.012, COL.dark, 0.13, GROUND + rr, ra, 'x', 16);

    // ---- Front: forks, wheel, mudguard, bars (they turn on the steering axis) ----
    const head = new THREE.Vector3(0, 0.22, 0.5);
    const axle = new THREE.Vector3(0, GROUND + rf, fa);
    const rake = Math.atan2(axle.z - head.z, head.y - axle.y);
    this.steerAxis = new THREE.Group();
    this.steerAxis.position.copy(head);
    this.steerAxis.rotation.x = -rake;
    body.add(this.steerAxis);
    this.steerGroup = new THREE.Group();
    this.steerAxis.add(this.steerGroup);
    const forkLen = head.distanceTo(axle);
    for (const x of [0.085, -0.085]) {
      cyl(this.steerGroup, 0.028, forkLen * 0.55, COL.silver, x, -forkLen * 0.3, 0, 'y', 10);
      cyl(this.steerGroup, 0.036, forkLen * 0.5, COL.dark, x, -forkLen * 0.75, 0, 'y', 10);
      // Clip-on bars, low and forward.
      box(this.steerGroup, 0.2, 0.025, 0.025, COL.black, x * 2.2, 0.02, 0.06, 0, 0, x > 0 ? 0.12 : -0.12);
    }
    box(this.steerGroup, 0.24, 0.035, 0.08, COL.alu, 0, 0.0, 0.0); // top yoke
    this.frontWheel = wheel(rf, 0.12, [0.075, -0.075]);
    this.frontWheel.position.set(0, -forkLen, 0);
    this.frontWheel.rotation.x = rake; // keep the wheel upright in the bike
    this.steerGroup.add(this.frontWheel);
    const guard = taper(this.steerGroup, COL.white, -0.2, 0.14, 0.03, 0, 0.2, 0.13, 0.03, 0);
    guard.position.set(0, -forkLen + rf + 0.04, 0.02);
    guard.rotation.x = rake;
    for (const x of [0.105, -0.105]) box(this.steerGroup, 0.035, 0.06, 0.08, COL.dark, x, -forkLen + 0.04, 0.02, rake); // calipers

    // ---- Frame, engine, exhaust ----
    for (const x of [0.17, -0.17]) {
      const a = new THREE.Vector3(x * 0.6, 0.2, 0.47);
      const b = new THREE.Vector3(x, -0.1, -0.14);
      const d = b.clone().sub(a);
      const spar = box(body, 0.05, 0.13, d.length(), COL.alu, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, Math.atan2(d.y, -d.z), Math.atan2(d.x, -d.z) * -1);
      spar.userData.frame = true;
    }
    box(body, 0.34, 0.3, 0.42, COL.dark, 0, -0.2, 0.12); // the V4's cases
    taper(body, COL.dark, -0.05, 0.3, 0.22, -0.02, 0.32, 0.26, 0.2, 0.06); // rear and front cylinder banks
    box(body, 0.36, 0.05, 0.12, COL.silver, 0, 0.08, 0.28, -0.5); // gear-driven cam covers
    // Radiator behind the front wheel.
    box(body, 0.42, 0.3, 0.05, COL.black, 0, -0.02, 0.44, -0.25);
    // 4-2-1 exhaust: header under the engine, silencer high on the right.
    box(body, 0.08, 0.06, 0.55, COL.dark, -0.06, -0.42, 0.05);
    const pipe = box(body, 0.06, 0.06, 0.5, COL.dark, -0.13, -0.32, -0.35, -0.45);
    pipe.userData.exhaust = true;
    const can = cyl(body, 0.068, 0.46, COL.silver, -0.18, -0.06, -0.72, 'z', 12);
    can.rotation.x = Math.PI / 2 + 0.28;
    cyl(body, 0.074, 0.06, COL.dark, -0.18, -0.0, -0.94, 'z', 12).rotation.x = Math.PI / 2 + 0.28;
    this.tip = new THREE.Vector3(-0.18, 0.0, -0.97);

    // ---- Bodywork ----
    // Upper fairing and nose.
    taper(body, COL.white, 0.42, 0.62, 0.42, 0.18, 0.98, 0.3, 0.24, 0.09);
    // Lower fairing: Seychelle Blue, with the Wistaria band and a red stripe above it.
    taper(body, COL.blue, -0.18, 0.5, 0.3, -0.24, 0.78, 0.5, 0.24, -0.18);
    taper(body, COL.wistaria, -0.12, 0.52, 0.07, -0.05, 0.86, 0.5, 0.07, -0.02);
    taper(body, COL.red, -0.1, 0.53, 0.035, 0.0, 0.9, 0.51, 0.035, 0.035);
    // Belly pan.
    taper(body, COL.black, -0.12, 0.3, 0.06, -0.43, 0.55, 0.36, 0.06, -0.42);
    // Screen.
    const screen = taper(body, mat(COL.screen, { transparent: true, opacity: 0.55 }), 0.62, 0.36, 0.02, 0.43, 0.88, 0.26, 0.02, 0.3);
    screen.renderOrder = 2;
    // Twin round headlamps behind their covers, and the HRC wing between.
    this.lensMat = new THREE.MeshLambertMaterial({ color: 0x9fb2c4, emissive: 0x000000 });
    for (const x of [0.078, -0.078]) {
      cyl(body, 0.078, 0.03, COL.black, x, 0.11, 0.975, 'z', 16); // the bezel
      const l = cyl(body, 0.064, 0.04, this.lensMat, x, 0.11, 0.985, 'z', 16);
      l.userData.lamp = 'head';
    }
    box(body, 0.06, 0.03, 0.02, COL.red, 0, 0.2, 0.96);
    // Mirrors on stalks.
    for (const x of [0.3, -0.3]) {
      box(body, 0.02, 0.02, 0.1, COL.black, x * 0.85, 0.3, 0.7);
      box(body, 0.1, 0.06, 0.04, COL.white, x, 0.32, 0.72);
    }
    // Tank, with the tricolour stripe.
    taper(body, COL.white, -0.08, 0.36, 0.2, 0.26, 0.42, 0.4, 0.26, 0.28);
    taper(body, COL.red, -0.06, 0.37, 0.03, 0.22, 0.4, 0.41, 0.03, 0.22);
    taper(body, COL.blue, -0.06, 0.37, 0.03, 0.19, 0.4, 0.41, 0.03, 0.19);
    // Seat and the solo tail.
    box(body, 0.26, 0.06, 0.38, COL.black, 0, 0.17, -0.27);
    taper(body, COL.white, -0.98, 0.16, 0.14, 0.29, -0.42, 0.3, 0.24, 0.22);
    taper(body, COL.red, -0.97, 0.165, 0.03, 0.25, -0.44, 0.305, 0.04, 0.18);
    taper(body, COL.blue, -0.97, 0.165, 0.025, 0.22, -0.44, 0.305, 0.03, 0.14);
    box(body, 0.2, 0.12, 0.3, COL.dark, 0, 0.05, -0.62); // under-tail
    this.tailMat = new THREE.MeshLambertMaterial({ color: 0xb0121a, emissive: 0x000000 });
    box(body, 0.13, 0.05, 0.02, this.tailMat, 0, 0.25, -0.985);
    // Number board on the tail hump, Honda red.
    box(body, 0.02, 0.1, 0.16, COL.white, 0.16, 0.25, -0.7).visible = false;

    // ---- The rider ----
    this.rider = this.#buildRider();
    body.add(this.rider.root);

    this.root.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    this.flameLife = 0;
  }

  // The rider: one of the friends from the garage couch (blue tee with the yellow logo, navy
  // jeans, white trainers, brown hair), blocky like them, face and all.
  #buildRider() {
    const LOOK = { skin: 0xd2a07a, shirt: 0x2f5a8a, pants: 0x2a3550, shoes: 0xe8e8e8, hair: 0x3a2412, logo: 0xf2c51e };
    const root = new THREE.Group(); // at the hips, on the seat
    root.scale.setScalar(0.86);
    const inner = new THREE.Group();
    root.add(inner);
    const torso = new THREE.Group();
    torso.position.set(0, 0.06, 0);
    inner.add(torso);
    box(torso, 0.4, 0.5, 0.23, LOOK.shirt, 0, 0.27, -0.02);
    box(torso, 0.41, 0.06, 0.24, 0x2a2420, 0, 0.03, -0.02); // belt line
    box(torso, 0.1, 0.1, 0.01, LOOK.logo, -0.08, 0.38, 0.095); // the logo
    box(torso, 0.16, 0.04, 0.02, LOOK.shirt + 0x101010, 0, 0.52, 0.09); // collar
    // Head: neck, face, ears, nose, hair, eyes, brows and a grin.
    const head = new THREE.Group();
    head.position.set(0, 0.55, 0);
    torso.add(head);
    box(head, 0.09, 0.07, 0.09, LOOK.skin, 0, 0.03, 0);
    box(head, 0.23, 0.25, 0.23, LOOK.skin, 0, 0.18, 0);
    for (const ex of [-0.12, 0.12]) box(head, 0.03, 0.06, 0.05, LOOK.skin, ex, 0.17, 0);
    box(head, 0.04, 0.05, 0.04, LOOK.skin, 0, 0.15, 0.125);
    box(head, 0.25, 0.07, 0.25, LOOK.hair, 0, 0.32, -0.005);
    for (let k = 0; k < 4; k++) box(head, 0.05, 0.06, 0.05, LOOK.hair, -0.08 + k * 0.055, 0.37, 0.04 - (k % 2) * 0.05); // tufts
    box(head, 0.245, 0.17, 0.05, LOOK.hair, 0, 0.23, -0.115);
    for (const ex of [-0.055, 0.055]) {
      box(head, 0.045, 0.03, 0.005, 0xf6f3ee, ex, 0.2, 0.116);
      box(head, 0.02, 0.025, 0.006, 0x1a1410, ex, 0.2, 0.118);
      box(head, 0.06, 0.015, 0.01, LOOK.hair, ex, 0.245, 0.118); // brows
    }
    box(head, 0.09, 0.025, 0.01, 0x4a1a18, 0, 0.1, 0.118); // mouth
    // Arms: short sleeves, then bare forearms to the bars (a watch on the left wrist).
    const arms = [];
    for (const x of [0.245, -0.245]) {
      const upper = new THREE.Group();
      upper.position.set(x, 0.47, 0);
      torso.add(upper);
      box(upper, 0.11, 0.11, 0.28, LOOK.shirt, 0, 0, 0.13);
      const lower = new THREE.Group();
      lower.position.set(0, 0, 0.27);
      upper.add(lower);
      box(lower, 0.1, 0.1, 0.24, LOOK.skin, 0, 0, 0.12);
      if (x > 0) box(lower, 0.105, 0.105, 0.03, 0x222222, 0, 0, 0.2); // watch
      box(lower, 0.09, 0.07, 0.09, LOOK.skin, 0, 0, 0.28); // hand
      arms.push({ upper, lower, x });
    }
    // Legs: jeans along the tank, knee out, shins back to the pegs, white trainers.
    const legs = [];
    for (const x of [0.1, -0.1]) {
      const thigh = new THREE.Group();
      thigh.position.set(x, 0.02, 0);
      inner.add(thigh);
      box(thigh, 0.14, 0.14, 0.42, LOOK.pants, 0, 0, 0.2);
      const shin = new THREE.Group();
      shin.position.set(0, 0, 0.4);
      thigh.add(shin);
      box(shin, 0.13, 0.13, 0.4, LOOK.pants, 0, 0, 0.2);
      box(shin, 0.135, 0.135, 0.04, 0xf2f2f2, 0, 0, 0.4); // sock
      box(shin, 0.14, 0.26, 0.08, LOOK.shoes, 0, -0.05, 0.45);
      box(shin, 0.145, 0.27, 0.02, 0xf4f4f4, 0, -0.05, 0.495); // sole
      legs.push({ thigh, shin, x });
    }
    const r = { root, inner, torso, head, arms, legs, tuck: 0.3, hang: 0, weight: 0 };
    this.#pose(r, 0.3, 0, 0);
    return r;
  }

  // tuck 0 (sitting up) .. 1 (down behind the screen); hang -1 (off the right) .. +1 (off the
  // left); weight -1 (back over the tail) .. +1 (forward over the bars).
  #pose(r, tuck, hang, weight) {
    const lean = clamp(0.5 + tuck * 0.45 + weight * 0.35, 0.05, 1.25); // forward, from upright
    r.torso.rotation.set(lean, 0, 0);
    r.head.rotation.set(-lean + 0.2, -hang * 0.2, 0);
    for (const a of r.arms) {
      // Reaching for the bars: the further back he sits, the straighter the arms.
      a.upper.rotation.set(-(lean - 0.55) - weight * 0.1, -Math.sign(a.x) * 0.12, 0);
      a.lower.rotation.set(0.3 + weight * 0.35, 0, 0);
    }
    for (const l of r.legs) {
      const inside = Math.sign(l.x) === Math.sign(hang) ? Math.abs(hang) : 0;
      l.thigh.rotation.set(0.4 + weight * 0.15, Math.sign(l.x) * (0.1 + inside * 0.6), 0);
      l.shin.rotation.set(2.05 - inside * 0.35 + weight * 0.2, 0, 0);
    }
    r.root.position.set(hang * 0.16, 0.25 + Math.abs(hang) * 0.02 + Math.max(0, weight) * 0.06, -0.32 + tuck * 0.04 + weight * 0.16);
    r.root.rotation.set(0, 0, -hang * 0.28);
  }

  // ---- CarModel's interface ----
  applySetup() {}
  setDamage() {}
  ensureGlows() {}
  // The helmet camera: the rider's own head and body out of the way (his arms stay).
  setInterior(on) {
    if (on === this.interior) return;
    this.interior = on;
    this.rider.head.visible = !on;
    for (const o of this.rider.torso.children) if (o.isMesh) o.visible = !on;
  }
  setPopupsHidden() {}
  setPopupsUp() {}
  flame(strength = 1) {
    this.flameLife = Math.max(this.flameLife, 0.08 * strength);
  }
  updateFx(dt) {
    this.flameLife = Math.max(0, this.flameLife - dt);
  }

  setLights(on, braking) {
    this.lensMat.emissive.setHex(on ? 0xd8dccf : 0x000000);
    this.tailMat.emissive.setHex(braking ? 0xff2a1a : on ? 0x5a0c0c : 0x000000);
  }

  // Wheels, bars, and the rider's pose; in a crash, the rider tumbling on his own.
  syncWheels(v) {
    const w = v.wheels;
    this.#spin(this.frontWheel, w[0]?.angle ?? 0);
    this.#spin(this.rearWheel, w[2]?.angle ?? 0);
    this.steerGroup.rotation.y = (w[0]?.steer ?? v.steer ?? 0) * 1;
    // Rider: tucks in at speed, hangs off the inside as the bike leans.
    const speed = Math.abs(v.u ?? v.forwardSpeed ?? 0);
    const lean = v.lean ?? 0;
    const r = this.rider;
    const crashed = v.crash;
    if (crashed && r.root.parent === this.body && this.root.parent) {
      this.root.parent.add(r.root);
    } else if (!crashed && r.root.parent !== this.body) {
      r.root.parent?.remove(r.root);
      this.body.add(r.root);
    }
    if (crashed) {
      const c = crashed.rider;
      r.root.position.set(c.p[0], c.p[1], c.p[2]);
      r.root.rotation.set(c.ang[0], c.ang[1], c.ang[2], 'YXZ');
      r.root.position.y += 0.0;
      this.#poseCrash(r, Math.min(1, crashed.t * 3));
      return;
    }
    const tuckTo = Math.min(1, Math.max(0, (speed - 12) / 22));
    const hangTo = Math.max(-1, Math.min(1, -lean / 0.6)); // leaning right (+): hang off the right (-x)
    r.tuck += (tuckTo - r.tuck) * 0.08;
    r.hang += (hangTo - r.hang) * 0.15;
    r.weight += ((v.riderY ?? 0) - r.weight) * 0.3;
    this.#pose(r, r.tuck, r.hang, r.weight);
  }

  #poseCrash(r, k) {
    // Arms and legs flung out: a rag doll.
    r.root.scale.setScalar(0.86);
    r.torso.rotation.set(0.2, 0, 0);
    r.head.rotation.set(-0.2, 0, 0);
    for (const a of r.arms) {
      a.upper.rotation.set(-0.4 * k, a.x * 9 * k, a.x * 4 * k);
      a.lower.rotation.set(0.5 * k, 0, 0);
    }
    for (const l of r.legs) {
      l.thigh.rotation.set(-1.3 * k, Math.sign(l.x) * 0.5 * k, 0);
      l.shin.rotation.set(0.9 + 0.6 * (1 - k), 0, 0);
    }
  }

  #spin(group, angle) {
    group.rotation.set(angle, 0, 0);
  }
}
