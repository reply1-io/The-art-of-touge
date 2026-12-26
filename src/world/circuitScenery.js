// Everything that makes a race day of a circuit: the start gantry, footbridge, grass banks full of
// people, paddock trucks, the little course and the gymkhana square next door, car parks, workshops,
// farmhouses, greenhouses, pylons. All plain blocks, with their colours baked into one mesh for each
// 80 m square, so a lot of it costs little to draw. No real firms' names anywhere.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

const mod = (a, n) => ((a % n) + n) % n;
const hash = (a, b) => {
  const v = Math.sin(a * 91.7 + b * 233.3) * 43758.5453;
  return v - Math.floor(v);
};
const SHIRTS = [0xc8c4b8, 0x2c4f8a, 0xa8322a, 0x2d2f33, 0xd9a13a, 0x4d6b4a, 0x7d8892, 0xe6e2d6];
const PAINTS = [0xe4e2da, 0xb02a22, 0x23262b, 0x2f5b9a, 0xd8b02c, 0x8e979d, 0x3f6f4c, 0xe4e2da, 0x5b3f77, 0xd96a24];
const FLAGS = [0xc23a2c, 0xe9e5d8, 0x2f62a8, 0xe2b32f, 0x2f8a56];
const SQUARE = 80;
const FACES = [
  [[1, 0, 0], [1, -1, 1], [1, -1, -1], [1, 1, 1], [1, 1, -1]],
  [[-1, 0, 0], [-1, -1, -1], [-1, -1, 1], [-1, 1, -1], [-1, 1, 1]],
  [[0, 1, 0], [-1, 1, 1], [1, 1, 1], [-1, 1, -1], [1, 1, -1]],
  [[0, 0, 1], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1]],
  [[0, 0, -1], [1, -1, -1], [-1, -1, -1], [1, 1, -1], [-1, 1, -1]],
  [[0, -1, 0], [-1, -1, -1], [1, -1, -1], [-1, -1, 1], [1, -1, 1]],
];

// Collects blocks, then makes them into a mesh a square.
class Blocks {
  constructor() {
    this.squares = new Map();
    this.c = new THREE.Color();
  }

  // A frame at (x, y, z) turned by yaw: box(w, h, d, colour, x, y, z, { tip, top, lit, under }).
  //   tip: leaned about its long axis; top: how much narrower the top is (1: a point); lit: glows at night
  at(x, y, z, yaw = 0) {
    const key = `${Math.floor(x / SQUARE)},${Math.floor(z / SQUARE)}`;
    if (!this.squares.has(key)) this.squares.set(key, { plain: { p: [], n: [], c: [], i: [] }, lit: { p: [], n: [], c: [], i: [] } });
    const sq = this.squares.get(key);
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    return (w, h, d, colour, bx, by, bz, { tip = 0, topX = 1, topZ = 1, lit = false, under = false } = {}) => {
      const o = lit ? sq.lit : sq.plain;
      this.c.setHex(colour);
      const [st, ct] = [Math.sin(tip), Math.cos(tip)];
      for (let f = 0; f < (under ? 6 : 5); f++) {
        const [nn, ...q] = FACES[f];
        const base = o.p.length / 3;
        for (const [ax, ay, az] of q) {
          const lx = (ax * w * (ay > 0 ? topX : 1)) / 2;
          const ly = (ay * h) / 2;
          const lz = (az * d * (ay > 0 ? topZ : 1)) / 2;
          const X = bx + lx;
          const Y = by + ly * ct - lz * st;
          const Z = bz + ly * st + lz * ct;
          o.p.push(x + X * c + Z * s, y + Y, z - X * s + Z * c);
          const ny = nn[1] + (nn[0] ? (1 - topX) * 0.7 : 0) + (nn[2] ? (1 - topZ) * 0.7 : 0);
          const N = [nn[0], ny * ct - nn[2] * st, ny * st + nn[2] * ct];
          o.n.push(N[0] * c + N[2] * s, N[1], -N[0] * s + N[2] * c);
          o.c.push(this.c.r, this.c.g, this.c.b);
        }
        o.i.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
      }
    };
  }

  build(add, plain, lit) {
    for (const sq of this.squares.values()) {
      const g = new THREE.Group();
      let box = null;
      for (const [o, mat] of [[sq.plain, plain], [sq.lit, lit]]) {
        if (!o.p.length) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
        geo.setIndex(o.i);
        geo.computeBoundingSphere();
        box ??= geo.boundingSphere;
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = mat === plain;
        m.receiveShadow = mat === plain;
        g.add(m);
      }
      if (box) add(g, box.center.x, box.center.z, box.radius);
    }
  }
}

// ---- Things, drawn in a frame `b` (x along, z out) ----
const person = (b, x, y, z, k, sit = false) => {
  b(0.42, sit ? 0.6 : 0.62, 0.28, SHIRTS[Math.floor(hash(k, 1) * 8)], x, y + (sit ? 0.32 : 1.12), z);
  if (!sit) b(0.36, 0.82, 0.24, hash(k, 2) < 0.5 ? 0x2b3038 : 0x5a5348, x, y + 0.41, z);
  b(0.22, 0.24, 0.22, 0xc99a74, x, y + (sit ? 0.75 : 1.56), z);
};
const car = (b, x, z, k, along = false) => {
  const c = PAINTS[Math.floor(hash(k, 5) * PAINTS.length)];
  const s = (w, h, l, col, y, o, e) => (along ? b(l, h, w, col, x + o, y, z, e) : b(w, h, l, col, x, y, z + o, e));
  s(1.68, 0.5, 4.2, c, 0.55, 0);
  s(1.72, 0.3, 3.4, 0x141414, 0.2, 0);
  const van = hash(k, 6) < 0.16;
  if (van) {
    s(1.6, 0.95, 3.5, c, 1.25, -0.2);
    s(1.64, 0.42, 3.1, 0x1c2430, 1.32, -0.2);
  } else {
    s(1.52, 0.5, 2.3, 0x1c2430, 1.04, -0.2, along ? { topX: 0.68, topZ: 0.85 } : { topX: 0.85, topZ: 0.68 });
    s(1.24, 0.06, 1.5, c, 1.31, -0.2);
  }
};
const truck = (b, x, z, k) => {
  const c = [0xe8e6de, 0x2f5b9a, 0xb23428, 0x2d3238, 0xe8e6de][k % 5];
  b(2.4, 2.6, 7.4, c, x, 2.15, z - 0.6);
  b(2.42, 0.5, 7.42, [0xc23a2c, 0xe9e5d8, 0xe2b32f, 0xd96a24, 0x2f62a8][k % 5], x, 1.7, z - 0.6);
  b(2.3, 2, 1.7, 0xe9e7df, x, 1.6, z + 4.1);
  b(2.1, 0.75, 0.1, 0x1c2430, x, 2, z + 4.96);
  b(2.3, 0.5, 9, 0x17181a, x, 0.5, z);
};
const tent = (b, x, z, c, w = 3.4) => {
  for (const px of [-1, 1]) for (const pz of [-1, 1]) b(0.07, 2.4, 0.07, 0xc8c8c4, x + (px * w) / 2, 1.2, z + (pz * w) / 2);
  b(w + 0.3, 0.3, w + 0.3, c, x, 2.5, z, { under: true });
  b(w + 0.3, 0.8, w + 0.3, c, x, 3.05, z, { topX: 0.05, topZ: 0.05 });
};
const banner = (b, x, z, c, h = 3.4) => {
  b(0.06, h + 0.3, 0.06, 0x9a9da0, x, h / 2 + 0.15, z);
  b(0.62, h - 0.9, 0.04, c, x + 0.34, h / 2 + 0.6, z);
};
const vending = (b, x, z) => {
  [0xc23a2c, 0x2f62a8, 0xe9e7df].forEach((c, k) => {
    b(1, 1.85, 0.75, c, x + k * 1.08, 0.93, z);
    b(0.76, 0.8, 0.04, 0xf4f1dc, x + k * 1.08, 1.25, z - 0.39, { lit: true });
  });
};
const pole = (b, h = 9) => {
  b(0.26, h, 0.26, 0x8b8a84, 0, h / 2, 0);
  b(1.8, 0.12, 0.12, 0x6e6d68, 0, h - 0.7, 0);
  b(1.5, 0.12, 0.12, 0x6e6d68, 0, h - 1.4, 0);
  b(0.5, 0.8, 0.5, 0xa3a5a3, 0.35, h - 2.4, 0);
};
// A country house: white walls, dark timber, a deep tiled roof.
const house = (b, k) => {
  const [w, d] = [9 + hash(k, 3) * 5, 7 + hash(k, 4) * 2];
  const tiles = [0x3e444a, 0x4b5560, 0x5e4038, 0x39424e][k % 4];
  b(w, 4, d, k % 3 ? 0xd9d4c4 : 0xb9a688, 0, 1.6, 0);
  b(w + 1.6, 0.25, d + 1.6, tiles, 0, 3.1, 0, { under: true });
  b(w + 1.6, 1.8, d + 1.6, tiles, 0, 4.1, 0, { topX: 0.62, topZ: 0.1 });
  if (k % 2) {
    b(w * 0.6, 2.6, d * 0.75, 0xd9d4c4, 0, 4.9, 0);
    b(w * 0.6 + 1.4, 1.6, d * 0.75 + 1.4, tiles, 0, 6.9, 0, { topX: 0.6, topZ: 0.1, under: true });
    b(w * 0.4, 0.8, 0.06, 0xf0d9a0, 0, 5.1, -d * 0.375 - 0.03, { lit: true });
  }
  b(w * 0.5, 1.5, 0.06, 0xf0d9a0, -w * 0.12, 1.5, -d / 2 - 0.03, { lit: true });
  b(1.1, 2, 0.06, 0x4b3a2c, w * 0.32, 1, -d / 2 - 0.03);
};
// A tuning workshop: a tin shed, shutters half up, cars outside.
const workshop = (b, k) => {
  const w = 13 + hash(k, 8) * 6;
  const c = [0x9fb0b8, 0xc9c4b4, 0x7f8f7c, 0xb6bcc0, 0xb98f6a][k % 5];
  b(w, 5.4, 9, c, 0, 2.4, 5);
  b(w + 0.6, 1.3, 9.6, 0x6b7479, 0, 5.7, 5, { topZ: 0.15 });
  const n = Math.floor(w / 4.6);
  for (let q = 0; q < n; q++) {
    const x = (q - (n - 1) / 2) * 4.5;
    const open = hash(k, q + 20) < 0.6;
    b(3.7, 3, 0.08, open ? 0x23262a : 0x8a969c, x, 1.5, 0.48);
    if (open) b(2.6, 0.12, 0.06, 0xfff3d0, x, 2.7, 0.42, { lit: true });
  }
  b(w * 0.8, 1, 0.16, [0xc23a2c, 0xe2b32f, 0x2f62a8, 0xe9e5d8][k % 4], 0, 4.4, 0.42);
  b(w * 0.5, 0.36, 0.05, 0x23262a, 0, 4.4, 0.32);
  for (let q = 0; q < n + 1; q++) if (hash(k, q + 40) < 0.75) car(b, (q - n / 2) * 3.4, -4.4, k * 9 + q);
  for (let q = 0; q < 5; q++) b(0.62, 0.24, 0.62, 0x1b1b1d, w / 2 - 0.7, 0.12 + q * 0.24, -0.3);
};
const greenhouse = (b, L) => {
  b(L, 1.8, 6, 0xd9dfda, 0, 0.8, 0);
  b(L, 1.3, 6, 0xe6ebe6, 0, 2.35, 0, { topZ: 0.35 });
  for (let x = -L / 2; x <= L / 2 + 0.1; x += 3) b(0.12, 1.9, 6.1, 0x9aa39c, x, 0.8, 0);
};
const pylon = (b, h = 30) => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    b(0.35, h * 0.55, 0.35, 0x9aa1a6, x * 2.1, h * 0.27, z * 2.1);
    b(0.28, h * 0.5, 0.28, 0x9aa1a6, x * 0.9, h * 0.75, z * 0.9);
  }
  for (const y of [0.2, 0.4, 0.55]) b(4.6, 0.25, 4.6, 0x9aa1a6, 0, h * y, 0, { under: true });
  for (const y of [0.68, 0.81, 0.94]) b(11 - y * 3, 0.35, 0.8, 0x9aa1a6, 0, h * y, 0, { under: true, topX: 0.85 });
};

// Boards with writing: our own name, the corner boards. One texture for all.
function boardTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  const cell = (k, bg, fg, text, size, stripe) => {
    const [x, y] = [(k % 2) * 256, Math.floor(k / 2) * 64];
    g.fillStyle = bg;
    g.fillRect(x, y, 256, 64);
    if (stripe) {
      g.fillStyle = stripe;
      g.fillRect(x, y + 50, 256, 7);
    }
    g.fillStyle = fg;
    g.font = `bold ${size}px monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, x + 128, y + 30, 244);
  };
  cell(0, '#12151b', '#ffb300', 'ART OF TOUGE', 34, '#b02a22');
  cell(1, '#e9e5d8', '#1b2a44', 'TSUKUBA 2000', 34, '#2f62a8');
  cell(2, '#b02a22', '#f4f1e6', 'ART OF TOUGE', 34, '#f4f1e6');
  cell(3, '#23487c', '#f4f1e6', 'TIME ATTACK', 34, '#e2b32f');
  ['150', '100', '50', 'P'].forEach((t, k) => {
    g.fillStyle = k === 3 ? '#23487c' : '#f1eee4';
    g.fillRect(k * 128, 128, 128, 128);
    g.fillStyle = k === 3 ? '#fff' : '#b02a22';
    g.font = 'bold 66px monospace';
    g.fillText(t, k * 128 + 64, 196, 118);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.anisotropy = 4;
  return t;
}

// c: the Circuit. add(group, x, z, r, ground). Returns { lit } (a material that glows at night).
export function raceDay({ road, terrain, world, runoff, add, keep, stand }) {
  const lap = road.lapLength;
  const B = new Blocks();
  const solid = (x, y, z, yaw, hx, hy, hz) =>
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y + hy - 0.5, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setFriction(0.3));
  // A frame beside the track, `past` metres off its edge: x along the track, z out from it.
  const spot = (side, m, past) => {
    const i = road.at(mod(m, lap));
    const p = road.pointAt(i, side * (road.half(i, side) + past));
    const h = road.heading[i];
    return { x: p[0], y: terrain.heightAt(p[0], p[2]), z: p[2], yaw: Math.atan2(Math.cos(h) * side, -Math.sin(h) * side), i };
  };
  const frame = (s) => B.at(s.x, s.y, s.z, s.yaw);
  const clear = (x, z, r) => {
    keep.push([x, z, r]);
  };
  const free = (x, z, d, r) => terrain.pastEdge(x, z).d > d && !keep.some((k) => Math.hypot(k[0] - x, k[1] - z) < k[2] + r);
  const boards = { p: [], n: [], uv: [], i: [] };
  // A board w by h, its foot at height y, facing the way -z does in the frame. cell: [u0, v0, u1, v1].
  const board = (s, x, y, z, w, h, cell) => {
    const [sn, cs] = [Math.sin(s.yaw), Math.cos(s.yaw)];
    const at = (lx, ly) => [s.x + lx * cs + z * sn, s.y + ly, s.z - lx * sn + z * cs];
    const base = boards.p.length / 3;
    boards.p.push(...at(x + w / 2, y), ...at(x - w / 2, y), ...at(x + w / 2, y + h), ...at(x - w / 2, y + h));
    for (let k = 0; k < 4; k++) boards.n.push(-sn, 0.25, -cs);
    const [u0, v0, u1, v1] = cell;
    boards.uv.push(u0, v0, u1, v0, u0, v1, u1, v1);
    boards.i.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  };
  // Spots every `step` metres measured where they stand, so nothing overlaps inside a bend.
  const along = (side, from, to, past, step) => {
    const out = [];
    for (let m = from; m < to; m += 2) {
      const s = spot(side, m, past);
      const l = out[out.length - 1];
      if (!l || Math.hypot(s.x - l.x, s.z - l.z) >= step) out.push(s);
    }
    return out;
  };
  const NAME = [0, 1, 2, 3].map((k) => [(k % 2) * 0.5, 1 - (Math.floor(k / 2) + 1) * 0.25, (k % 2) * 0.5 + 0.5, 1 - Math.floor(k / 2) * 0.25]);
  const NUM = [0, 1, 2, 3].map((k) => [k * 0.25, 0, k * 0.25 + 0.25, 0.5]);

  // ---- Over the track ----
  // The start gantry, with its lights.
  {
    const i = road.at(3);
    const h = road.heading[i];
    const p = road.pointAt(i, 0);
    const yaw = h + Math.PI; // -z looks up the track; the drivers see the +z... the back of it
    const b = B.at(p[0], p[1], p[2], yaw);
    const [l, r] = [road.l[i] + 7.8, road.r[i] + 2.4];
    // (in this frame +x is the track's left... flipped by the half turn)
    for (const x of [-l, r]) {
      b(0.5, 6.6, 0.5, 0xd6d8d8, x, 3.3, 0);
      b(0.9, 0.5, 0.9, 0x5f6468, x, 0.2, 0);
    }
    b(l + r + 0.5, 1.3, 0.7, 0x1d2227, (r - l) / 2, 6.3, 0, { under: true });
    b(l + r + 0.5, 0.14, 0.8, 0xc23a2c, (r - l) / 2, 5.6, 0, { under: true });
    for (let k = 0; k < 5; k++) b(0.5, 0.5, 0.12, 0xff3a22, (k - 2) * 0.8, 5.15, 0.32, { lit: true, under: true });
    const s = { x: p[0], y: p[1], z: p[2], yaw: h };
    board(s, 0, 5.75, -0.38, 8, 1.1, NAME[1]);
    for (const k of [-1, 1]) board(s, k * 5.4 + (l - r) / 2, 5.75, -0.38, 2.2, 1.1, NAME[k < 0 ? 0 : 2]);
  }
  // The footbridge: a stepped arch over the short straight before the fast left.
  {
    const i = road.at(802);
    const p = road.pointAt(i, 0);
    const yaw = road.heading[i];
    const b = B.at(p[0], p[1], p[2], yaw);
    const W = 9.2; // from the middle to the feet
    for (const sx of [-1, 1]) {
      b(2.6, 6.2, 3.2, 0xe3e0d6, sx * (W + 1), 2.7, 0);
      b(2.7, 0.7, 3.3, 0xc23a2c, sx * (W + 1), 1.2, 0);
      const f = road.pointAt(i, sx * (W + 1));
      solid(f[0], f[1], f[2], yaw, 1.4, 3, 1.7);
      clear(f[0], f[2], 6);
      // The stairs, going up away from the track.
      for (let k = 0; k < 8; k++) b(0.9, 0.7, 1.8, k % 2 ? 0xb9bab6 : 0xa9aaa6, sx * (W + 2.7 + k * 0.85), 5.1 - k * 0.68, 0, { under: true });
      const e = road.pointAt(i, sx * (W + 5.6));
      solid(e[0], e[1], e[2], yaw, 3.4, 2.4, 1);
      // Tyres round the feet, facing the traffic.
      for (let k = 0; k < 4; k++) for (let q = 0; q < 4; q++) b(0.66, 0.24, 0.66, q % 2 ? 0xd8d6cc : 0x1b1b1d, sx * (W + 1) + (k - 1.5) * 0.7, 0.14 + q * 0.24, -2.1);
    }
    b(W * 2 + 0.6, 0.4, 2.4, 0x5f6468, 0, 5.6, 0, { under: true });
    for (let k = -8; k <= 8; k++) {
      const t = k / 8;
      const y = 6.6 + 2.1 * Math.sqrt(Math.max(0, 1 - t * t * 0.9));
      for (const z of [-1.35, 1.35]) b(1.24, y - 5.6, 0.24, k % 2 ? 0xc23a2c : 0xefece2, k * 1.15, (y + 5.6) / 2, z, { under: true });
    }
    board({ x: p[0], y: p[1], z: p[2], yaw }, 0, 6, -1.5, 9, 1.4, NAME[0]);
    for (let k = 0; k < 5; k++) person(b, k * 1.7 - 3.6, 6.9, 0, k + 700);
  }

  // ---- Round the outside, past the barrier ----
  const OUT = runoff + 2.6;
  // Grass banks, in steps, with people sitting on them.
  const bank = (from, to, rows, full) => {
    for (let m = from; m < to; m += 9.4) {
      const s = spot(1, m + 4.7, OUT);
      if (terrain.pastEdge(s.x, s.z).d < runoff) continue;
      const b = frame(s);
      for (let r = 0; r < rows; r++) {
        const g = 0.92 + hash(m, r) * 0.16;
        const c = new THREE.Color(0.2 * g, 0.31 * g, 0.1 * g).getHex();
        b(10.6 + r * 0.4, 0.62 * (r + 1) + 1, 2.2, c, 0, (0.62 * (r + 1) - 1) / 2, 1 + r * 2.1);
        for (let k = 0; k < 9; k++) {
          const id = m * 7 + r * 31 + k;
          if (hash(id, 11) > full) continue;
          const [x, z, y] = [(k - 4) * 1.05 + hash(id, 12) * 0.5, 0.7 + r * 2.1 + hash(id, 13) * 0.8, 0.62 * (r + 1)];
          person(b, x, y, z, id, hash(id, 14) < 0.72);
          if (hash(id, 15) < 0.07) {
            b(0.05, 1.9, 0.05, 0xdedcd2, x + 0.6, y + 0.95, z);
            b(2, 0.5, 2, FLAGS[id % 5 | 0] ?? 0xc23a2c, x + 0.6, y + 2, z, { topX: 0.05, topZ: 0.05, under: true });
          } else if (hash(id, 15) < 0.13) b(1.6, 0.03, 1.3, 0x3f6db0, x, y + 0.02, z);
        }
      }
      banner(b, -4.6, -0.6, FLAGS[Math.round(m) % 5]);
      if (hash(m, 9) < 0.4) {
        const f = spot(1, m + 4.7, OUT + rows * 2.1 + 3.2);
        if (terrain.pastEdge(f.x, f.z).d > runoff + 5) tent(frame(f), 0, 0, FLAGS[Math.round(m * 3) % 5]);
      }
      stand(s.x, s.z);
      const mid = spot(1, m + 4.7, OUT + rows);
      clear(mid.x, mid.z, rows + 5);
    }
  };
  bank(302, 372, 4, 0.45);
  bank(560, 628, 4, 0.5);
  bank(880, 985, 4, 0.45);
  bank(1000, 1060, 3, 0.25);
  bank(1130, 1230, 3, 0.4);
  bank(1304, 1370, 4, 0.5);
  bank(1700, 1915, 5, 0.55);
  bank(1998, 2060, 4, 0.5);

  // Boards along the barrier, in the corners you look straight at.
  for (const [a, z] of [[176, 330], [590, 720], [835, 930], [1185, 1330], [1745, 1990]])
    for (const [k, s] of along(1, a, z, runoff + 0.55, 7).entries()) {
      if (terrain.pastEdge(s.x, s.z).d < runoff - 0.6) continue;
      const b = frame(s);
      b(6.6, 1.15, 0.1, [0x12151b, 0xe9e5d8, 0xb02a22, 0x23487c][k % 4], 0, 0.95, 0.06);
      board(s, 0, 0.42, -0.02, 6.6, 1.1, NAME[k % 4]);
    }
  // Round the infield barrier too, with a clipped hedge behind, photographers and flags.
  for (const [a, z] of [[350, 596], [734, 778], [852, 983], [1594, 1786]])
    for (const [k, s] of along(-1, a, z, 8.1, 7).entries()) {
      const m = a + k * 7;
      const b = frame(s);
      if (k % 5 < 3) {
        b(6.6, 1.15, 0.1, [0x23487c, 0x12151b, 0xe9e5d8, 0xb02a22][k % 4], 0, 0.95, 0.06);
        board(s, 0, 0.42, -0.02, 6.6, 1.1, NAME[(k + 3) % 4]);
      } else {
        b(6.8, 1.3, 1.1, 0x2c4a22, 0, 0.45, 1);
        for (let q = 0; q < 2; q++) if (hash(m, q + 5) < 0.6) person(b, q * 1.6 - 1, 0, 2.2, m + q);
      }
      if (k % 5 === 4) banner(b, 3, 0.9, FLAGS[k % 5], 4.2);
    }
  // Tall flags down the back straight and behind the main stand.
  for (let m = 1390; m < 1690; m += 12) banner(frame(spot(1, m, runoff + 1.4)), 0, 0, FLAGS[Math.floor(m / 12) % 5], 4.4);
  for (let m = -165; m < 215; m += 9) banner(frame(spot(1, m, m > -122 && m < 92 ? 21 : 10)), 0, 0, FLAGS[Math.abs(Math.floor(m / 9)) % 5], m > -122 && m < 92 ? 7.5 : 4.4);
  // How far to the corner.
  for (const turn of [228, 636, 1238, 1790])
    [150, 100, 50].forEach((d, k) => {
      const s = spot(1, turn - d, 5.5);
      const b = frame(s);
      // (turned to face the traffic)
      const f = { ...s, yaw: road.heading[s.i] };
      b(0.08, 1.2, 0.08, 0x6d7175, 0, 0.5, 0);
      B.at(s.x, s.y, s.z, f.yaw)(1.3, 1, 0.06, 0xf1eee4, 0, 1.55, 0.04);
      board(f, 0, 1.05, -0.02, 1.3, 1, NUM[k]);
    });
  // Marshals' posts, with a flag out.
  [170, 372, 560, 735, 860, 990, 1110, 1200, 1345, 1500, 1640, 1755, 1930].forEach((m, k) => {
    const s = spot(1, m, runoff + 2);
    if (terrain.pastEdge(s.x, s.z).d < runoff) return;
    const b = frame(s);
    for (const x of [-1, 1]) for (const z of [0, 2]) b(0.12, 3.6, 0.12, 0xd9d9d3, x, 1.6, z);
    b(2.3, 0.14, 2.3, 0xb9bab6, 0, 1.1, 1, { under: true });
    b(2.2, 0.8, 0.08, 0xd96a24, 0, 1.6, -0.05);
    b(2.7, 0.16, 2.8, 0xefece2, 0, 3.45, 1, { under: true });
    b(0.42, 0.66, 0.28, 0xe8761c, -0.3, 2.3, 0.6);
    b(0.24, 0.26, 0.24, 0xf2f0e8, -0.3, 2.78, 0.6);
    b(0.04, 1.3, 0.04, 0xcfcfca, 0.4, 2.6, 0.1);
    b(0.8, 0.55, 0.03, [0xe2b32f, 0x2f8a56, 0x2f62a8][k % 3], 0.8, 3, 0.1);
    clear(s.x, s.z, 4);
  });

  // ---- The paddock, behind the pits ----
  for (let m = -175; m < 150; m += 12) {
    const s = spot(-1, m, 24);
    clear(s.x, s.z, 22);
  }
  for (let k = 0; k < 13; k++) {
    const s = spot(-1, -122 + k * 13, 36);
    if (k === 6 || k === 7) continue; // (the canteen)
    truck(frame(s), 0, 0, k);
    solid(s.x, s.y, s.z, s.yaw, 1.3, 2, 4.6);
    const t = spot(-1, -122 + k * 13 + 5, 35);
    tent(frame(t), 0, 0, [0xe9e7de, 0x2f5f8f, 0xb03a2c, 0xe2b32f][k % 4]);
    car(frame(t), 0, 0, k + 300);
    solid(t.x, t.y, t.z, t.yaw, 1.8, 1.4, 2);
  }
  for (let k = 0; k < 34; k++) {
    if (hash(k, 71) < 0.2) continue;
    const s = spot(-1, -124 + k * 5, 27);
    car(frame(s), 0, 0, k + 400);
    solid(s.x, s.y, s.z, s.yaw, 0.85, 0.7, 2.1);
  }
  {
    // The canteen, with its curtain and drinks machines.
    const s = spot(-1, -38, 36.5);
    const b = frame(s);
    b(13, 4.2, 7, 0xe2ddcb, 0, 1.6, 0);
    b(14, 0.4, 8.4, 0x8a3a2e, 0, 3.9, 0, { under: true });
    for (let k = 0; k < 6; k++) b(0.8, 0.8, 0.05, 0x23487c, -3 + k * 0.85, 2.5, -3.6);
    b(5, 1.2, 0.05, 0xf0d9a0, -0.8, 1.6, -3.55, { lit: true });
    vending(b, 3.4, -4);
    solid(s.x, s.y, s.z, s.yaw, 6.6, 2, 4.2);
  }
  // Tyres and crews in front of the garages.
  for (let k = 0; k < 15; k++) {
    const s = spot(-1, -108 + k * 10.4, 12.6);
    const b = frame(s);
    for (let q = 0; q < 4; q++) b(0.64, 0.24, 0.64, 0x1b1b1d, 0, 0.14 + q * 0.24, 0);
    if (hash(k, 81) < 0.5) b(1.1, 0.95, 0.6, 0xb02a22, 1.4, 0.5, 0.3);
    if (hash(k, 82) < 0.6) car(b, 3.6, 3.2, k + 500);
  }

  // ---- Next door ----
  const tarmac = [];
  // A flat strip following the ground: pts are [x, z].
  const strip = (pts, w, closed, colour, up = 0.07) => {
    const p = [];
    const idx = [];
    const C = 5;
    const n = pts.length;
    for (let k = 0; k < n; k++) {
      const a = pts[closed ? mod(k - 1, n) : Math.max(0, k - 1)];
      const b = pts[closed ? (k + 1) % n : Math.min(n - 1, k + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, nz] = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
      for (let c = 0; c < C; c++) {
        const o = (c / (C - 1) - 0.5) * w;
        const [x, z] = [pts[k][0] + nx * o, pts[k][1] + nz * o];
        p.push(x, terrain.heightAt(x, z) + up, z);
      }
      if (k < n - 1 || closed) for (let c = 0; c < C - 1; c++) {
        const i = k * C + c;
        const j = ((k + 1) % n) * C + c;
        idx.push(i, i + 1, j, i + 1, j + 1, j);
      }
    }
    tarmac.push({ p, idx, colour });
  };
  // Gravel on the way out of the corners.
  for (const [a, z] of [[205, 300], [628, 700], [838, 880], [1232, 1305], [1800, 1985]]) {
    const pts = [];
    for (let m = a; m <= z; m += 2) {
      const s = spot(1, m, 6.6);
      pts.push([s.x, s.z]);
    }
    strip(pts, 4.6, false, 0xb5a684, 0.16);
  }
  const line = (a, b, step = 2.5) => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    return Array.from({ length: n + 1 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  };
  // The little course: a kilometre-ish of bends in the big gap outside the infield, cars going round.
  const mini = [[-92, -250], [-40, -262], [20, -256], [62, -238], [66, -206], [36, -196], [4, -212], [-26, -206], [-24, -178], [14, -166], [38, -146], [18, -122], [-22, -112], [-48, -128], [-54, -164], [-72, -190], [-102, -206]];
  const M = [];
  mini.forEach((_, k) => {
    const [a, b, c, d] = [-1, 0, 1, 2].map((q) => mini[mod(k + q, mini.length)]);
    for (let q = 0; q < 14; q++) {
      const t = q / 14;
      M.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3)));
    }
  });
  strip(M, 8.6, true, 0xc9c9c2, 0.05);
  strip(M, 8, true, 0x55565a, 0.08);
  M.forEach(([x, z], k) => {
    const [a, b] = [M[mod(k - 4, M.length)], M[(k + 4) % M.length]];
    const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    clear(x, z, 9);
    const [c, d] = [Math.cos(yaw), -Math.sin(yaw)];
    const m = M[(k + 1) % M.length];
    const p = M[mod(k - 1, M.length)];
    const turn = (m[0] - x) * (z - p[1]) - (m[1] - z) * (x - p[0]);
    const y = terrain.heightAt(x, z);
    if (Math.abs(turn) > 0.55) {
      const side = Math.sign(turn);
      B.at(x + c * 4.4 * side, y, z + d * 4.4 * side, yaw)(0.8, 0.3, 2.6, k % 2 ? 0xb02a22 : 0xe6e3da, 0, 0.05, 0);
      if (k % 2) {
        const f = B.at(x - c * 10 * side, terrain.heightAt(x - c * 10 * side, z - d * 10 * side), z - d * 10 * side, yaw);
        for (let q = 0; q < 3; q++) f(0.7, 0.8, 2.6, q % 2 ? 0xd8d6cc : 0x1b1b1d, 0, 0.4, 0);
      }
    }
    if (k % 34 === 7) car(B.at(x, y + 0.08, z, yaw), 0, 0, k + 900);
  });
  // The gymkhana square, outside the end of the back straight: cones, and cars waiting their turn.
  {
    const s = spot(1, 1668, 56);
    const yaw = s.yaw;
    const [c, n] = [Math.cos(yaw), Math.sin(yaw)];
    const at = (x, z) => [s.x + x * c + z * n, s.z - x * n + z * c];
    strip(line(at(-42, 0), at(42, 0), 3), 46, false, 0x5d5e60, 0.09);
    for (let x = -36; x <= 36; x += 9) for (let z = -16; z <= 16; z += 8) {
      if (hash(x, z) < 0.35) continue;
      const [px, pz] = at(x + hash(z, x) * 2, z);
      const b = B.at(px, terrain.heightAt(px, pz) + 0.09, pz);
      b(0.5, 0.06, 0.5, 0xd9541c, 0, 0.03, 0);
      b(0.36, 0.7, 0.36, 0xe8661f, 0, 0.4, 0, { topX: 0.2, topZ: 0.2 });
    }
    [[-20, -4, 1], [12, 8, 2.4], [34, -14, 0.2]].forEach(([x, z, r], k) => {
      const [px, pz] = at(x, z);
      car(B.at(px, terrain.heightAt(px, pz) + 0.09, pz, yaw + r), 0, 0, k + 1300);
    });
    for (let k = 0; k < 9; k++) {
      const [px, pz] = at(-38 + k * 4, 26);
      const b = B.at(px, terrain.heightAt(px, pz), pz, yaw);
      if (k % 3 === 2) tent(b, 0, 0, FLAGS[k % 5]);
      car(b, 0, 0, k + 1350);
    }
    clear(s.x, s.z, 46);
  }
  // Car parks, packed: behind the main stand, and out beyond the back straight.
  const parking = (m, off, cols, rows) => {
    const s = spot(1, m, off);
    const [c, n] = [Math.cos(s.yaw), Math.sin(s.yaw)];
    const at = (x, z) => [s.x + x * c + z * n, s.z - x * n + z * c];
    const [W, D] = [cols * 2.9 + 4, rows * 8.6 + 2];
    strip(line(at(-W / 2, D / 2 - 5), at(W / 2, D / 2 - 5), 3), D, false, 0x77756f, 0.06);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      if (hash(m + q, r + 60) < 0.14) continue;
      const [x, z] = at((q - (cols - 1) / 2) * 2.9, r * 8.6);
      car(B.at(x, terrain.heightAt(x, z) + 0.06, z, s.yaw + (hash(q, r + m) < 0.25 ? Math.PI : 0)), 0, 0, m * 3 + r * 57 + q);
    }
    for (let q = -1; q <= 1; q++) {
      const [x, z] = at((q * W) / 2.4, D / 2 - 5);
      clear(x, z, Math.max(D / 2, W / 4.5) + 3);
    }
  };
  parking(-74, 36, 28, 3);
  parking(30, 36, 28, 3);
  parking(1450, 34, 26, 3);
  parking(1850, 42, 24, 2);

  // ---- The country round about ----
  // The lane past the gates, behind the car park, with the tuning shops along it.
  const lane = [];
  for (let m = -150; m <= 150; m += 4) {
    const s = spot(1, m, 74);
    lane.push([s.x, s.z]);
  }
  strip(lane, 6.5, false, 0x6a6a6a, 0.07);
  for (let k = 2; k < lane.length; k += 4) clear(lane[k][0], lane[k][1], 7);
  for (let k = 0; k < 11; k++) {
    const s = spot(1, -146 + k * 28, 90);
    if (k % 4 === 2) house(frame(s), k);
    else workshop(frame(s), k);
    clear(s.x, s.z + 2, 14);
    if (k % 3 === 1) vending(frame(spot(1, -146 + k * 28 + 12, 80)), 0, 0);
  }
  // Poles along the lane and behind the back straight, with their wires.
  const wires = [];
  const poles = (list, h, make, arms) => {
    let last = null;
    list.forEach((s, k) => {
      const next = list[Math.min(k + 1, list.length - 1)];
      const prev = list[Math.max(k - 1, 0)];
      const yaw = Math.atan2(next.x - prev.x, next.z - prev.z);
      const y = terrain.heightAt(s.x, s.z);
      make(B.at(s.x, y, s.z, yaw), h);
      clear(s.x, s.z, 4);
      const ends = arms.map(([o, e]) => [s.x + Math.cos(yaw) * o, y + h * e, s.z - Math.sin(yaw) * o]);
      if (last) ends.forEach((p, q) => {
        const a = last[q];
        for (let t = 0; t < 6; t++) for (const u of [t / 6, (t + 1) / 6]) wires.push(a[0] + (p[0] - a[0]) * u, a[1] + (p[1] - a[1]) * u - 4 * h * 0.05 * u * (1 - u), a[2] + (p[2] - a[2]) * u);
      });
      last = ends;
    });
  };
  poles(Array.from({ length: 9 }, (_, k) => spot(1, -148 + k * 36, 69.5)), 9, pole, [[-0.8, 0.93], [0.8, 0.93], [0.6, 0.85]]);
  poles(Array.from({ length: 11 }, (_, k) => spot(1, 1345 + k * 38, 25)), 9, pole, [[-0.8, 0.93], [0.8, 0.93]]);
  poles([[-330, -390], [-190, -352], [-40, -322], [110, -340], [250, -300], [318, -180], [326, -40]].map(([x, z]) => ({ x, z })), 32, pylon, [[-4.4, 0.68], [4.4, 0.68], [0, 0.98]]);
  // Farmhouses in their hedges, and rows of greenhouses, wherever there's room.
  const { x0, z0, nx, nz, cell } = terrain;
  const [W, D] = [(nx - 1) * cell, (nz - 1) * cell];
  for (let k = 0, n = 0; k < 260 && n < 34; k++) {
    const [x, z] = [x0 + 20 + hash(k, 101) * (W - 40), z0 + 20 + hash(k, 102) * (D - 40)];
    if (!free(x, z, 44, 13)) continue;
    n++;
    const y = terrain.heightAt(x, z);
    const yaw = 0.37 + (Math.floor(hash(k, 103) * 4) * Math.PI) / 2;
    const b = B.at(x, y, z, yaw);
    if (n % 3 === 0) for (let q = 0; q < 3; q++) greenhouseAt(q);
    else {
      house(b, k);
      b(17, 1.7, 1.1, 0x2c4a22, 0, 0.7, -8.5);
      b(1.1, 1.7, 15, 0x2c4a22, -9, 0.7, -0.5);
      if (k % 2) car(b, 8.6, -2, k + 2000);
      if (k % 5 === 0) b(5, 3.4, 4, 0xa8a294, 10, 1.4, 5);
    }
    clear(x, z, 15);
    function greenhouseAt(q) {
      const o = (q - 1) * 8;
      greenhouse(B.at(x + Math.sin(yaw) * o, y, z + Math.cos(yaw) * o, yaw), 22);
    }
  }
  // The infield: the recovery yard, by the back straight.
  {
    const i = road.at(1640);
    const p = road.pointAt(i, -46);
    const yaw = road.heading[i];
    const b = B.at(p[0], terrain.heightAt(p[0], p[2]), p[2], yaw);
    b(9, 4, 14, 0xc9cac6, 0, 1.6, 0);
    b(9.8, 0.3, 15, 0x8a3a2e, 0, 3.8, 0, { under: true });
    for (const z of [-4, 0, 4]) b(0.06, 2.8, 3, 0x23262a, 4.53, 1.4, z);
    b(2, 1.9, 4.8, 0xefece2, 8, 1.2, -5);
    b(2.04, 0.3, 4.84, 0xb02a22, 8, 1.2, -5);
    b(1, 0.2, 0.4, 0xff3a22, 8, 2.25, -6.4, { lit: true });
    b(2, 1.2, 5.4, 0xd96a24, 8, 0.9, 3);
    b(1.9, 1.1, 1.6, 0xd96a24, 8, 1.9, 4.8);
    solid(p[0], p[1], p[2], yaw, 9.5, 2, 8);
    clear(p[0], p[2], 15);
  }

  // ---- Make it ----
  const plain = new THREE.MeshLambertMaterial({ vertexColors: true });
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
  B.build(add, plain, lit);
  for (const t of tarmac) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3));
    geo.setIndex(t.idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: t.colour, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }));
    m.receiveShadow = true;
    geo.computeBoundingSphere();
    add(m, geo.boundingSphere.center.x, geo.boundingSphere.center.z, geo.boundingSphere.radius + 200, true);
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(boards.p, 3));
  bg.setAttribute('normal', new THREE.Float32BufferAttribute(boards.n, 3));
  bg.setAttribute('uv', new THREE.Float32BufferAttribute(boards.uv, 2));
  bg.setIndex(boards.i);
  add(new THREE.Mesh(bg, new THREE.MeshLambertMaterial({ map: boardTexture(), side: THREE.DoubleSide })), road.base.x[0], road.base.z[0], 1e4, true);
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x4a5058, transparent: true, opacity: 0.45 })), road.base.x[0], road.base.z[0], 1e4, true);
  return { lit };
}
