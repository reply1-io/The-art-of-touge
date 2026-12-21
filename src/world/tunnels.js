// Short mountain tunnels where the road cuts through a hill: a concrete tube with an arched roof,
// a portal at each end, the hill heaped over the top, and orange sodium lamps down both walls
// that strobe over the car as you pass under them. The car's sound booms inside (see carAudio).
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { STEP } from './road.js';
import { addPhotoDetail } from './photoDetail.js';

const WALL_H = 3.7; // the walls' height before the roof curves over
const ROOF_H = 5.6; // the top of the arch
const LAMP_EVERY = 4; // samples (8 m)

// Where the road should go through a tunnel: fairly straight stretches of 140..260 m where the
// natural ground stands well above the road (a hill in the way), clear of junctions, bridges and
// the start and finish. At most three, spread out.
export function planTunnels(road, terrain, { inZone, bridges = [], keepClear = [], force = [] } = {}) {
  const n = road.count;
  // Tunnels a road asks for by name go in first.
  const forced = force.map(([f0, f1]) => ({ a: Math.round(f0 * (n - 1)), b: Math.round(f1 * (n - 1)), W: road.w.PAVED + 0.75 }));
  if (forced.length) return forced;
  const above = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let h = -1e9;
    for (const l of [-12, 0, 12]) {
      const [x, , z] = road.pointAt(i, l);
      h = Math.max(h, terrain.natural(x, z) - road.y[i]);
    }
    above[i] = h;
  }
  // Straight stretches first; a twisty road gets its tunnels on gentler curves (they follow the road).
  const spans = [];
  for (const maxK of [1 / 110, 1 / 70, 1 / 45]) {
    if (spans.length >= 2) break;
    const ok = (i) =>
      Math.abs(road.kappa[i]) < maxK &&
      !inZone?.(i, 1, 12) &&
      !inZone?.(i, -1, 12) &&
      !bridges.some((b) => i > b.i0 - 20 && i < b.i1 + 20) &&
      !keepClear.some((k) => Math.abs(i - k) < 70) &&
      !terrain.bridgeAt?.(i);
    const cands = [];
    for (const len of [120, 95, 75]) {
      for (let a = 30; a + len < n - 30; a += 6) {
        let good = true;
        let sum = 0;
        for (let i = a; i <= a + len; i++) {
          if (!ok(i)) {
            good = false;
            break;
          }
          sum += Math.max(0, above[i]);
        }
        if (!good) continue;
        const score = sum / len;
        if (score > 3.5) cands.push({ a, b: a + len, score });
      }
    }
    cands.sort((p, q) => q.score - p.score);
    for (const c of cands) {
      if (spans.length >= 3) break;
      if (spans.some((s) => c.a < s.b + 300 && c.b > s.a - 300)) continue;
      spans.push({ a: c.a, b: c.b, W: road.w.PAVED + 0.75 });
    }
  }
  return spans.sort((p, q) => p.a - q.a);
}

// The tube's inside, as [lateral, height] from the left wall's foot over to the right's.
function profile(W) {
  const pts = [[W, 0], [W, WALL_H]];
  for (let k = 1; k < 8; k++) {
    const a = (k / 8) * Math.PI;
    pts.push([Math.cos(a) * W, WALL_H + Math.sin(a) * (ROOF_H - WALL_H)]);
  }
  pts.push([-W, WALL_H], [-W, 0]);
  return pts;
}

export class Tunnels {
  constructor(world, scene, road, terrain, spans) {
    this.road = road;
    this.spans = spans;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.lamps = []; // [x, y, z, s]
    const concrete = addPhotoDetail(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'concrete_photo.jpg', { size: 1.2, contrast: 1.5 });
    const earth = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (const sp of spans) {
      this.#tube(sp, concrete);
      this.#hill(sp, earth, terrain);
      for (const end of [sp.a, sp.b]) this.#portal(sp, end, concrete);
      this.#walls(world, sp);
    }
    // The lamps: bright orange bars high on both walls.
    const lampGeo = new THREE.BoxGeometry(0.18, 0.12, 1.1);
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 1.9, 0.55) });
    const mesh = new THREE.InstancedMesh(lampGeo, lampMat, this.lamps.length);
    const m = new THREE.Matrix4();
    this.lamps.forEach(([x, y, z, , h], k) => mesh.setMatrixAt(k, m.makeRotationY(h).setPosition(x, y, z)));
    this.group.add(mesh);
    // The light they throw on you: two lamps' worth that ride along to the ones you are passing.
    this.lights = [0, 1].map(() => {
      const l = new THREE.PointLight(0xff9a40, 0, 11, 2);
      scene.add(l);
      return l;
    });
    this.inside = 0;
  }

  #tube(sp, mat) {
    const road = this.road;
    const prof = profile(sp.W);
    const pos = [];
    const col = [];
    const idx = [];
    const cols = prof.length;
    for (let i = sp.a; i <= sp.b; i++) {
      for (const [l, h] of prof) {
        const p = road.pointAt(i, l, h);
        pos.push(...p);
        // Grimy lower walls, pale concrete above, sooty roof.
        const c = h < 1.1 ? [0.22, 0.21, 0.2] : h < WALL_H ? [0.5, 0.49, 0.46] : [0.3, 0.29, 0.28];
        col.push(...c);
      }
      if ((i - sp.a) % LAMP_EVERY === 2) {
        for (const side of [1, -1]) {
          const p = road.pointAt(i, side * (sp.W - 0.12), WALL_H + 0.35);
          this.lamps.push([p[0], p[1], p[2], i * STEP, road.heading[i]]);
        }
      }
    }
    for (let r = 0; r < sp.b - sp.a; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const k = r * cols + c;
        idx.push(k, k + cols, k + 1, k + 1, k + cols, k + cols + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  // The hill over the tunnel: heaped over the roof and sloping away into the ground either side.
  #hill(sp, mat, terrain) {
    const road = this.road;
    const W = sp.W;
    const pos = [];
    const col = [];
    const idx = [];
    const across = [-(W + 26), -(W + 12), -(W + 4), -(W + 0.6), 0, W + 0.6, W + 4, W + 12, W + 26];
    const a = sp.a - 2;
    const b = sp.b + 2;
    for (let i = a; i <= b; i++) {
      const end = Math.min(i - a, b - i) / 4; // round the ends down a little
      for (const l of across) {
        const [x, , z] = road.pointAt(i, l);
        const ground = terrain.natural(x, z) - road.y[i];
        const al = Math.abs(l);
        let h = al <= W + 0.6 ? ROOF_H + 1.8 : al <= W + 4 ? ROOF_H + 1.2 : al <= W + 12 ? Math.max(ROOF_H - 1, ground) : Math.max(ground, 0) - 0.5;
        h = Math.max(h, Math.min(ground, ROOF_H + 6)) - (end < 1 ? (1 - end) * 0.8 : 0);
        pos.push(...road.pointAt(i, l, h));
        const n = Math.sin(x * 0.13) * Math.cos(z * 0.11);
        col.push(0.2 + n * 0.03, 0.26 + n * 0.04, 0.15);
      }
    }
    const cols = across.length;
    for (let r = 0; r < b - a; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const k = r * cols + c;
        idx.push(k, k + 1, k + cols, k + 1, k + cols + 1, k + cols);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    this.group.add(mesh);
  }

  // A concrete portal: a slab face round the opening, with a dark band over the arch.
  #portal(sp, i, mat) {
    const road = this.road;
    const W = sp.W;
    const shape = new THREE.Shape();
    const O = W + 3.2;
    shape.moveTo(-O, -0.2);
    shape.lineTo(O, -0.2);
    shape.lineTo(O, ROOF_H + 2.2);
    shape.lineTo(-O, ROOF_H + 2.2);
    shape.closePath();
    const hole = new THREE.Path();
    profile(W).forEach(([l, h], k) => (k ? hole.lineTo(l, h) : hole.moveTo(l, h)));
    hole.closePath();
    shape.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false, curveSegments: 1 });
    const n = g.getAttribute('position').count;
    const c = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const y = g.getAttribute('position').getY(k);
      const v = y > ROOF_H + 1.2 ? 0.42 : 0.6;
      c.set([v, v * 0.98, v * 0.93], k * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const mesh = new THREE.Mesh(g, mat);
    const [x, y, z] = road.pointAt(i, 0);
    mesh.position.set(x, y, z);
    // Shape x is lateral (left +): face along the road.
    mesh.rotation.y = road.heading[i];
    mesh.translateZ(i === sp.a ? -0.6 : 0); // the slab stands just outside each opening
    mesh.castShadow = true;
    this.group.add(mesh);
  }

  #walls(world, sp) {
    const road = this.road;
    for (const side of [1, -1]) {
      for (let i = sp.a; i < sp.b; i += 3) {
        const j = Math.min(sp.b, i + 3);
        const a = road.pointAt(i, side * (sp.W + 0.3));
        const b = road.pointAt(j, side * (sp.W + 0.3));
        const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
        world.createCollider(
          RAPIER.ColliderDesc.cuboid(0.3, 2.5, len / 2 + 0.1)
            .setTranslation((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 2.5, (a[2] + b[2]) / 2)
            .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
            .setFriction(0.4),
        );
      }
    }
  }

  // How far inside a tunnel distance s along the road is: 0 outside, ramping to 1 a few metres in.
  at(s) {
    for (const sp of this.spans) {
      const a = sp.a * STEP;
      const b = sp.b * STEP;
      if (s > a - 4 && s < b + 4) return Math.max(0, Math.min(1, (s - a + 4) / 14, (b + 4 - s) / 14));
    }
    return 0;
  }

  // Does sample i (at distance d from the road) fall inside a tunnel or its hill?
  covers(i, d = 0, pad = 4) {
    return this.spans.some((sp) => i >= sp.a - pad && i <= sp.b + pad && d < sp.W + 28);
  }

  // The lamps' light on the car: the two nearest lamps, lit only inside.
  update(s, carPos) {
    const inside = this.at(s);
    this.inside = inside;
    if (inside <= 0) {
      for (const l of this.lights) l.intensity = 0;
      return;
    }
    let best = [];
    for (const lp of this.lamps) {
      if (Math.abs(lp[3] - s) > 12) continue;
      const d = (lp[0] - carPos.x) ** 2 + (lp[1] - carPos.y) ** 2 + (lp[2] - carPos.z) ** 2;
      best.push([d, lp]);
    }
    best = best.sort((p, q) => p[0] - q[0]).slice(0, 2);
    this.lights.forEach((l, k) => {
      const hit = best[k];
      if (!hit) {
        l.intensity = 0;
        return;
      }
      l.position.set(hit[1][0], hit[1][1] - 0.3, hit[1][2]);
      l.intensity = 22 * inside;
    });
  }
}
