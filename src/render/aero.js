// Aero and small bolt-ons for the body: front lip or time-attack splitter, side skirts, a rear
// diffuser, a ducktail or a big GT wing, tow hooks and bonnet pins. Built to each body's own
// shape (its sections, nose and tail), in car space (x left, y up from the ground, z forward).
import * as THREE from 'three';

export const LIPS = [
  ['none', 'None'],
  ['lip', 'Street lip'],
  ['splitter', 'Time attack splitter'],
];
export const WINGS = [
  ['none', 'None'],
  ['ducktail', 'Ducktail'],
  ['gt', 'GT wing'],
  ['huge', 'Huge wing'],
];
export const AERO_FINISH = [
  ['carbon', 'Carbon'],
  ['body', 'Body colour'],
  ['black', 'Gloss black'],
];
export const TOW_HOOKS = [
  ['none', 'None'],
  ['front', 'Front'],
  ['both', 'Front and rear'],
];

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// A rod between two points.
function rod(a, b, r, mat) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

// Carbon weave: a tiny dark checker so it reads as carbon fibre rather than flat black.
let carbonTex = null;
function carbon() {
  if (!carbonTex && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d');
    for (let y = 0; y < 16; y += 4)
      for (let x = 0; x < 16; x += 4) {
        g.fillStyle = (x + y) % 8 ? '#1d1f23' : '#2b2e33';
        g.fillRect(x, y, 4, 4);
      }
    carbonTex = new THREE.CanvasTexture(c);
    carbonTex.wrapS = carbonTex.wrapT = THREE.RepeatWrapping;
    carbonTex.repeat.set(6, 2);
    carbonTex.magFilter = THREE.NearestFilter;
    carbonTex.colorSpace = THREE.SRGBColorSpace;
  }
  return carbonTex;
}

// Build the parts for a setup. paintMat: the body's paint (for body-coloured parts).
// axles: [front z, rear z].
export function buildAero(shape, t, paintMat, axles) {
  const g = new THREE.Group();
  const finish = t.aeroFinish || 'carbon';
  const aeroMat =
    finish === 'body'
      ? paintMat
      : finish === 'black'
        ? new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.25, metalness: 0.1 })
        : new THREE.MeshStandardMaterial({ color: 0xffffff, map: carbon(), roughness: 0.4, metalness: 0.15 });
  const black = new THREE.MeshLambertMaterial({ color: 0x141518 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.3, metalness: 0.8 });
  const nose = shape.nose;
  const tail = shape.tail;
  const [fa, ra] = axles;
  const add = (geo, mat, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    g.add(m);
    return m;
  };

  // ---- Front: a lip under the bumper, or a flat splitter out front on rods ----
  const sf = shape.section(nose - 0.06);
  const yb = sf.bottom;
  if (t.frontLip === 'lip') add(box(sf.hw * 1.9, 0.03, 0.09), aeroMat, 0, yb - 0.012, nose - 0.02);
  if (t.frontLip === 'splitter') {
    const w = sf.hw * 2 + 0.06;
    add(box(w, 0.022, 0.36), aeroMat, 0, yb - 0.035, nose - 0.02);
    // Its turned-down front edge and end fences.
    add(box(w, 0.04, 0.02), aeroMat, 0, yb - 0.045, nose + 0.15);
    for (const s of [1, -1]) add(box(0.015, 0.07, 0.3), aeroMat, s * (w / 2 - 0.01), yb - 0.01, nose - 0.02);
    // Support rods up to the bumper.
    for (const s of [1, -1]) g.add(rod([s * 0.55, yb - 0.025, nose + 0.12], [s * 0.42, yb + 0.25, nose + 0.005], 0.007, steel));
  }

  // ---- Side skirts between the wheel arches ----
  if (t.sideSkirts) {
    const z0 = ra + 0.42;
    const z1 = fa - 0.42;
    const n = 6;
    for (let k = 0; k < n; k++) {
      const za = z0 + ((z1 - z0) * k) / n;
      const zb = z0 + ((z1 - z0) * (k + 1)) / n;
      const s = shape.section((za + zb) / 2);
      for (const side of [1, -1]) add(box(0.06, 0.09, zb - za + 0.005), aeroMat, side * (s.hw + 0.012), s.bottom - 0.01, (za + zb) / 2);
    }
  }

  // ---- Rear diffuser: a ramp up under the bumper with fins hanging off it ----
  if (t.diffuser) {
    const sr = shape.section(tail + 0.1);
    const len = 0.5;
    const rise = 0.13;
    const ang = Math.atan2(rise, len);
    const y0 = sr.bottom - 0.04;
    const w = sr.hw * 1.6;
    add(box(w, 0.018, len), aeroMat, 0, y0 + rise / 2, tail + len / 2 - 0.04, ang);
    const fins = 6;
    for (let k = 0; k < fins; k++) {
      const x = -w / 2 + (w * (k + 0.5)) / fins;
      // Each fin: a blade that's deepest at the back, like the picture's sawtooth.
      const shapeF = new THREE.Shape();
      shapeF.moveTo(0, 0);
      shapeF.lineTo(len, rise);
      shapeF.lineTo(len, rise - 0.16);
      shapeF.lineTo(len * 0.55, rise * 0.55 - 0.1);
      shapeF.closePath();
      const geo = new THREE.ExtrudeGeometry(shapeF, { depth: 0.012, bevelEnabled: false });
      const m = new THREE.Mesh(geo, aeroMat);
      // The shape is drawn in its own (along, up) plane: turn it to run along -z.
      m.rotation.y = Math.PI / 2;
      m.position.set(x - 0.006, y0, tail + len - 0.04);
      g.add(m);
    }
  }

  // ---- Rear: ducktail, GT wing or a huge one on tall uprights ----
  const deckZ = tail + 0.28;
  const sd = shape.section(deckZ);
  const deck = sd.top;
  if (t.wing === 'ducktail') add(box(sd.hw * 1.8, 0.05, 0.12), aeroMat, 0, shape.section(tail + 0.05).top + 0.02, tail + 0.04, -0.45);
  if (t.wing === 'gt' || t.wing === 'huge') {
    const huge = t.wing === 'huge';
    const span = sd.hw * 2 + (huge ? 0.18 : 0.02);
    const chord = huge ? 0.34 : 0.26;
    const h = huge ? 0.42 : 0.26;
    const wz = tail + (huge ? 0.0 : 0.08);
    const wy = deck + h;
    // The plane, angled up at the back.
    add(box(span, 0.035, chord), aeroMat, 0, wy, wz, 0.16);
    // A gurney strip along its trailing edge.
    add(box(span, 0.03, 0.012), aeroMat, 0, wy + 0.035, wz - chord / 2 + 0.01);
    // End plates.
    for (const s of [1, -1]) add(box(0.012, huge ? 0.17 : 0.13, chord + 0.04), aeroMat, s * (span / 2 + 0.006), wy - 0.015, wz - 0.01);
    // Uprights: braced plates from the boot lid up to the plane.
    for (const s of [1, -1]) {
      const x = s * (huge ? 0.42 : 0.46);
      const base = [x, deck + 0.01, wz + 0.16];
      const top = [x, wy - 0.02, wz + 0.02];
      g.add(rod(base, top, 0.016, black));
      g.add(rod([x, deck + 0.01, wz - 0.04], top, 0.012, black));
      g.add(rod([x, deck + 0.01, wz + 0.16], [x, wy - 0.02, wz - 0.1], 0.008, black));
    }
  }

  // ---- Tow hooks: a loop on a stalk, front (off to one side) and rear ----
  if (t.towHook && t.towHook !== 'none') {
    const tow = new THREE.MeshStandardMaterial({ color: t.towColor || '#38d13a', roughness: 0.35, metalness: 0.2 });
    const hook = (x, y, z, dir) => {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 14), tow);
      loop.position.set(x, y - 0.035, z + dir * 0.05);
      loop.rotation.y = Math.PI / 2;
      g.add(loop);
      g.add(rod([x, y, z - dir * 0.02], [x, y - 0.01, z + dir * 0.02], 0.011, tow));
    };
    hook(-0.3, yb + 0.12, nose + 0.005, 1);
    if (t.towHook === 'both') hook(0.38, shape.section(tail + 0.05).bottom + 0.1, tail - 0.005, -1);
  }

  // ---- Bonnet pins: a pair of small pins and clips near the front of the bonnet ----
  if (t.hoodPins) {
    const z = nose - 0.2;
    const s = shape.section(z);
    for (const side of [1, -1]) {
      const x = side * s.hw * 0.62;
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 10), steel);
      pin.position.set(x, s.top + 0.006, z);
      g.add(pin);
      // The clip: a little loop of wire lying on the bonnet.
      const clip = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0035, 4, 10, Math.PI * 1.4), steel);
      clip.rotation.x = -Math.PI / 2;
      clip.position.set(x, s.top + 0.008, z - 0.03);
      g.add(clip);
    }
  }
  return g;
}

// What the aero does on the road: downforce coefficients x area (front, rear) and extra drag.
export function aeroOf(t) {
  let front = 0;
  let rear = 0;
  let drag = 0;
  if (t.frontLip === 'lip') front += 0.06;
  if (t.frontLip === 'splitter') {
    front += 0.18;
    drag += 0.015;
  }
  if (t.diffuser) rear += 0.06;
  if (t.wing === 'ducktail') {
    rear += 0.05;
    drag += 0.005;
  }
  if (t.wing === 'gt') {
    rear += 0.22;
    drag += 0.03;
  }
  if (t.wing === 'huge') {
    rear += 0.38;
    drag += 0.06;
  }
  return { front, rear, drag };
}
