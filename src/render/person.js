// A blocky person (the same build as the friends in the garage): jointed arms and legs, a face
// with eyes, brows and a mouth, and their own clothes. Built sitting (thighs forward); stand them
// up with the leg joints. Faces +z.
import * as THREE from 'three';

const SKINS = [0xd2a07a, 0x8a5a3c];
const mats = new Map();
function phong(color, shininess = 10) {
  const k = `${color}|${shininess}`;
  if (!mats.has(k)) mats.set(k, new THREE.MeshPhongMaterial({ color, shininess, flatShading: true }));
  return mats.get(k);
}
function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// The two friends from the garage (the card players): who comes along for a drive.
export const FRIEND_LOOKS = [
  { name: 'friend1', skin: 0, shirt: 0x2f5a8a, pants: 0x2a3550, shoes: 0xe8e8e8, hair: 0x3a2412, logo: 0xf2c51e },
  { name: 'friend2', skin: 1, shirt: 0x8a3a2a, pants: 0x3e3a30, shoes: 0x1a1a1a, hair: 0x111111, hoodie: true, cap: 0x1d3f7a },
];
// You, on foot.
export const YOU_LOOK = { skin: 0, shirt: 0x26262c, pants: 0x2b3a55, shoes: 0x1a1a1a, hair: 0x2a1a10, logo: 0xff8c1a };

export function makePerson(look) {
  const sk = phong(SKINS[look.skin || 0], 18);
  const g = new THREE.Group(); // the hips
  const pants = phong(look.pants, 12);
  const shoe = phong(look.shoes, 30);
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
    box(0.14, 0.08, 0.26, shoe, 0, -0.45, 0.05, knee);
    box(0.145, 0.02, 0.27, phong(0xf4f4f4, 20), 0, -0.49, 0.05, knee); // sole
    legs.push({ thigh, knee });
  }
  const torso = new THREE.Group();
  torso.position.set(0, 0.06, 0);
  g.add(torso);
  const shirt = phong(look.shirt, 14);
  box(0.4, 0.5, 0.23, shirt, 0, 0.27, -0.02, torso);
  box(0.41, 0.06, 0.24, phong(0x2a2420, 30), 0, 0.03, -0.02, torso); // belt line
  if (look.hoodie) {
    box(0.22, 0.1, 0.01, phong(look.shirt - 0x101010, 10), 0, 0.13, 0.095, torso); // pocket
    for (const dx of [-0.05, 0.05]) box(0.012, 0.12, 0.012, phong(0xeeeeee, 10), dx, 0.42, 0.1, torso); // strings
    box(0.36, 0.1, 0.12, shirt, 0, 0.5, -0.14, torso); // hood
  } else {
    box(0.1, 0.1, 0.01, phong(look.logo || 0xffffff, 20), -0.08, 0.38, 0.095, torso); // a logo
    box(0.16, 0.04, 0.02, phong(look.shirt + 0x101010, 10), 0, 0.52, 0.09, torso); // collar
  }
  const head = new THREE.Group();
  head.position.set(0, 0.55, 0);
  torso.add(head);
  box(0.09, 0.07, 0.09, sk, 0, 0.03, 0, head); // neck
  box(0.23, 0.25, 0.23, sk, 0, 0.18, 0, head);
  for (const ex of [-0.12, 0.12]) box(0.03, 0.06, 0.05, sk, ex, 0.17, 0, head); // ears
  box(0.04, 0.05, 0.04, sk, 0, 0.15, 0.125, head); // nose
  const hair = phong(look.hair, 8);
  if (look.cap) {
    box(0.25, 0.08, 0.25, phong(look.cap, 20), 0, 0.32, 0, head);
    box(0.2, 0.02, 0.12, phong(look.cap, 20), 0, 0.29, 0.16, head); // brim
  } else {
    box(0.25, 0.07, 0.25, hair, 0, 0.32, -0.005, head);
    for (let k = 0; k < 4; k++) box(0.05, 0.06, 0.05, hair, -0.08 + k * 0.055, 0.37, 0.04 - (k % 2) * 0.05, head); // tufts
  }
  box(0.245, 0.17, 0.05, hair, 0, 0.23, -0.115, head);
  const eyes = new THREE.Group();
  eyes.position.set(0, 0.2, 0.116);
  head.add(eyes);
  const pupils = [];
  for (const ex of [-0.055, 0.055]) {
    box(0.045, 0.03, 0.005, phong(0xf6f3ee, 5), ex, 0, 0, eyes);
    pupils.push(box(0.02, 0.025, 0.006, phong(0x1a1410, 5), ex, 0, 0.002, eyes));
  }
  const brows = [];
  for (const ex of [-0.055, 0.055]) brows.push(box(0.06, 0.015, 0.01, hair, ex, 0.245, 0.118, head));
  const mouth = box(0.08, 0.02, 0.01, phong(0x4a1a18, 5), 0, 0.1, 0.118, head);
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(sx * 0.245, 0.47, 0);
    torso.add(sh);
    box(0.11, 0.28, 0.11, shirt, 0, -0.13, 0, sh);
    const el = new THREE.Group();
    el.position.set(0, -0.27, 0);
    sh.add(el);
    box(0.1, 0.24, 0.1, look.hoodie ? shirt : sk, 0, -0.12, 0, el);
    const hand = new THREE.Group();
    hand.position.set(0, -0.27, 0);
    el.add(hand);
    box(0.09, 0.09, 0.07, sk, 0, 0, 0.01, hand);
    box(0.035, 0.05, 0.035, sk, sx * -0.045, 0.01, 0.05, hand); // thumb
    arms.push({ sh, el, hand, sx });
  }
  const p = { g, torso, head, eyes, brows, mouth, arms, legs, blink: 2 };

  // Strike a pose. P (all optional): lean (forward), roll (sideways, + = to its left), turn
  // (twist), nod, headRoll, headTurn, lSh/rSh (shoulders: negative = forward / up), lEl/rEl
  // (elbows), lOut/rOut (arms out to the side), hips (thighs: 0 sitting, PI/2 standing, plus a
  // stride), knees, mouth (0..1 open), brow (-1 frown .. 1 up), wide (eyes 0..1 wide).
  p.pose = (P) => {
    torso.rotation.set(-(P.lean || 0), P.turn || 0, -(P.roll || 0));
    head.rotation.set(P.nod || 0, P.headTurn || 0, -(P.headRoll || 0));
    // (facing +z, its right arm is arms[0], on the -x side)
    const [r, l] = arms;
    r.sh.rotation.set(P.rSh ?? -0.1, 0, -(P.rOut || 0));
    r.el.rotation.set(P.rEl ?? -0.2, 0, 0);
    l.sh.rotation.set(P.lSh ?? -0.1, 0, P.lOut || 0);
    l.el.rotation.set(P.lEl ?? -0.2, 0, 0);
    // hips / knees: [right, left]
    const [rh, lh] = P.hips ?? [0, 0];
    const [rk, lk] = P.knees ?? [0, 0];
    legs[0].thigh.rotation.x = rh;
    legs[1].thigh.rotation.x = lh;
    legs[0].knee.rotation.x = rk;
    legs[1].knee.rotation.x = lk;
    mouth.scale.set(1 + (P.mouth || 0) * 0.3, 1 + (P.mouth || 0) * 4, 1);
    for (const b of brows) b.position.y = 0.245 + (P.brow || 0) * 0.02;
    eyes.scale.y = 1 + (P.wide || 0) * 0.7;
  };
  // Blinking (call every frame).
  p.tick = (dt) => {
    p.blink -= dt;
    const shut = p.blink < 0.12;
    if (p.blink < 0) p.blink = 2 + Math.random() * 3.5;
    eyes.visible = !shut;
  };
  return p;
}
