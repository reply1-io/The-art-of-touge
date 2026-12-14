// What breaks on the car, drawn: bumper corners sagging, kit pieces bending and bits of them
// coming off (falling to the road), cracked and smashed lamps, and cracked glass. The damage
// itself (where, how bad) is kept by game/damage.js; this only shows it.
import * as THREE from 'three';

const crackMat = new THREE.LineBasicMaterial({ color: 0xe8eef2, transparent: true, opacity: 0.75, depthWrite: false });
const holeMat = new THREE.MeshBasicMaterial({ color: 0x0b0b0c, side: THREE.DoubleSide });
const smoothstep = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// A little seeded random, so the same crack draws the same way every time.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// How far a point is into a sagging bumper corner (0..1): out at the end of the car, low down,
// toward that side.
function sagWeight(x, y, z, corner, shape) {
  const front = corner[0] === 'f';
  const left = corner[1] === 'l';
  if (left ? x < 0 : x > 0) return 0;
  const along = front ? smoothstep(shape.nose - 0.55, shape.nose - 0.05, z) : smoothstep(-(shape.tail + 0.55), -(shape.tail + 0.05), -z);
  if (!along) return 0;
  return along * smoothstep(0.1, 0.8, Math.abs(x)) * smoothstep(0.78, 0.35, y);
}

// Push the points of a sagging corner down (and a little out): the bumper hanging off its clips.
export function sagPositions(arr, base, sag, shape) {
  for (const [corner, amount] of Object.entries(sag || {})) {
    if (!(amount > 0)) continue;
    const drop = 0.1 * amount;
    const out = 0.025 * amount;
    const sx = corner[1] === 'l' ? 1 : -1;
    for (let i = 0; i < arr.length; i += 3) {
      const w = sagWeight(base[i], base[i + 1], base[i + 2], corner, shape);
      if (!w) continue;
      arr[i] += sx * out * w;
      arr[i + 1] -= drop * w;
    }
  }
}

// Which kit / aero piece a point belongs to (by where it is), and how far out along it (0..1).
function pieceOf(x, y, z, shape) {
  const side = x >= 0 ? 'l' : 'r';
  if (z > shape.nose - 0.5 && y < 0.45) return [`lip${side}`, smoothstep(0.15, 0.85, Math.abs(x))];
  if (z < shape.tail + 0.9 && y > 0.95) return [`wing${side}`, smoothstep(0.1, 0.95, Math.abs(x))];
  if (Math.abs(x) > 0.78 && y > 0.75 && y < 1.1 && z > 0.35 && z < 1.05) return [`mirror${side}`, 1];
  return [null, 0];
}

// The aero and kit pieces (built by render/aero.js): sag, bend, and knock bits off. Returns the
// triangles that came off this time (world space), for falling debris.
export function breakAero(group, damage, shape, fresh) {
  const fallen = new Map(); // piece -> { tris, mat }
  if (!group || !damage) return [];
  group.traverse((m) => {
    if (!m.isMesh || !m.geometry?.attributes?.position) return;
    if (m.geometry.index) m.geometry = m.geometry.toNonIndexed();
    const pos = m.geometry.attributes.position;
    m.updateMatrix();
    const toBody = m.matrix; // (aero meshes sit straight in the aero group, in body space)
    const inv = toBody.clone().invert();
    m.userData.base ??= pos.array.slice();
    const base = m.userData.base;
    const arr = pos.array;
    arr.set(base);
    // Work in body space.
    const v = new THREE.Vector3();
    const P = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i += 3) {
      v.set(base[i], base[i + 1], base[i + 2]).applyMatrix4(toBody);
      P[i] = v.x;
      P[i + 1] = v.y;
      P[i + 2] = v.z;
    }
    const W = P.slice();
    sagPositions(W, P, damage.sag, shape);
    const lost = [];
    for (let t = 0; t < W.length; t += 9) {
      const cx = (P[t] + P[t + 3] + P[t + 6]) / 3;
      const cy = (P[t + 1] + P[t + 4] + P[t + 7]) / 3;
      const cz = (P[t + 2] + P[t + 5] + P[t + 8]) / 3;
      const [piece, far] = pieceOf(cx, cy, cz, shape);
      const state = piece ? damage.parts[piece] || 0 : 0;
      if (!state) continue;
      // Knocked off: the outer part of it (the whole of a mirror) is gone.
      if (state === 2 && far > 0.45) {
        lost.push(t);
        continue;
      }
      // Bent: the outer end droops (a mirror folds back).
      for (let k = t; k < t + 9; k += 3) {
        const f = pieceOf(P[k], P[k + 1], P[k + 2], shape)[1];
        if (piece.startsWith('mirror')) W[k + 2] -= 0.07 * f;
        else W[k + 1] -= (state === 2 ? 0.07 : 0.045) * f;
      }
    }
    for (const t of lost) {
      const pc = pieceOf((P[t] + P[t + 3] + P[t + 6]) / 3, (P[t + 1] + P[t + 4] + P[t + 7]) / 3, (P[t + 2] + P[t + 5] + P[t + 8]) / 3, shape)[0];
      if (fresh?.has(pc)) {
        const key = `${pc}|${m.uuid}`;
        if (!fallen.has(key)) fallen.set(key, { tris: [], mat: m.material });
        fallen.get(key).tris.push(...P.slice(t, t + 9));
      }
      // Folded away to nothing.
      for (let k = t + 3; k < t + 9; k += 3) {
        W[k] = W[t];
        W[k + 1] = W[t + 1];
        W[k + 2] = W[t + 2];
      }
    }
    for (let i = 0; i < arr.length; i += 3) {
      v.set(W[i], W[i + 1], W[i + 2]).applyMatrix4(inv);
      arr[i] = v.x;
      arr[i + 1] = v.y;
      arr[i + 2] = v.z;
    }
    pos.needsUpdate = true;
    m.geometry.computeVertexNormals();
    m.geometry.computeBoundingSphere();
  });
  return [...fallen.values()];
}

// Cracks in a pane of glass: lines out from where it was hit, and a ring or two round it.
function spiderweb(seed, size, scale = 1) {
  const r = rng(seed);
  const pts = [];
  const spokes = 7 + Math.floor(r() * 4);
  const R = (0.12 + size * 0.22) * scale;
  const ends = [];
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2 + (r() - 0.5) * 0.5;
    const len = R * (0.6 + r() * 0.6);
    let px = 0;
    let py = 0;
    const steps = 3;
    for (let j = 1; j <= steps; j++) {
      const aa = a + (r() - 0.5) * 0.35;
      const nx = Math.cos(aa) * (len * j) / steps;
      const ny = Math.sin(aa) * (len * j) / steps;
      pts.push(px, py, nx, ny);
      px = nx;
      py = ny;
    }
    ends.push(a);
  }
  for (const ring of [0.35, 0.7]) {
    if (ring > 0.4 && size < 0.5) break;
    for (let k = 0; k < spokes; k++) {
      const a0 = ends[k];
      const a1 = ends[(k + 1) % spokes] + (k === spokes - 1 ? Math.PI * 2 : 0);
      const rr = R * ring * (0.85 + r() * 0.3);
      pts.push(Math.cos(a0) * rr, Math.sin(a0) * rr, Math.cos(a1) * rr, Math.sin(a1) * rr);
    }
  }
  return pts;
}

// Lay 2D crack lines (u, v) on a surface at point `at` facing `n` (body space).
function crackLines(flat, at, n, out) {
  const N = n.clone().normalize();
  const U = new THREE.Vector3(0, 1, 0).cross(N);
  if (U.lengthSq() < 1e-4) U.set(1, 0, 0);
  U.normalize();
  const V = N.clone().cross(U).normalize();
  const lift = N.clone().multiplyScalar(0.006);
  for (let i = 0; i < flat.length; i += 2) {
    const p = at.clone().addScaledVector(U, flat[i]).addScaledVector(V, flat[i + 1]).add(lift);
    out.push(p.x, p.y, p.z);
  }
}

// Broken lamps and cracked glass, as a group of overlays on the body (rebuilt when they change).
export function brokenOverlays(model, damage) {
  const g = new THREE.Group();
  g.name = 'damageFx';
  const lines = [];
  // Lamps: find each lamp by its glow (the glows sit on the lamps, one per lamp end).
  model.ensureGlows?.();
  const glows = model.glows ? [...model.glows.head, ...model.glows.tail] : [];
  const p = new THREE.Vector3();
  const local = new THREE.Vector3();
  model.root.updateMatrixWorld(true);
  const toBody = model.body.matrixWorld.clone().invert();
  for (const s of glows) {
    s.getWorldPosition(p);
    local.copy(p).applyMatrix4(toBody);
    if (Math.abs(local.x) < 0.3) continue; // (a lamp's middle: the corners break)
    const corner = (local.z >= 0 ? 'f' : 'r') + (local.x >= 0 ? 'l' : 'r');
    const level = damage?.lamps?.[corner] || 0;
    s.userData.broken = level >= 2;
    if (level >= 2) s.visible = false;
    if (!level) continue;
    const face = new THREE.Vector3(0, 0, local.z >= 0 ? 1 : -1);
    const at = local.clone().addScaledVector(face, -0.045);
    // Smashed: a dark hole where the lens was.
    if (level >= 2) {
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.045, 7), holeMat);
      hole.position.copy(at).addScaledVector(face, 0.004);
      hole.lookAt(hole.position.clone().add(face));
      g.add(hole);
    }
    crackLines(spiderweb(Math.round(Math.abs(local.x * 1000 + local.z * 37)), level >= 2 ? 0.2 : 0, 0.4), at.addScaledVector(face, 0.008), face, lines);
  }
  // Glass: find the pane under each hit (cast in at it from outside).
  if (model.glass && damage?.glass?.length) {
    const ray = new THREE.Raycaster();
    const toWorld = model.body.matrixWorld;
    for (const c of damage.glass) {
      const at = new THREE.Vector3(...c.p);
      // From outside the car toward the middle of the cabin.
      const mid = new THREE.Vector3(0, 0.95, at.z * 0.6);
      const dir = mid.clone().sub(at).normalize();
      const from = at.clone().addScaledVector(dir, -0.8).applyMatrix4(toWorld);
      ray.set(from, dir.clone().transformDirection(toWorld));
      const hit = ray.intersectObject(model.glass, false)[0];
      if (!hit) continue;
      const hp = hit.point.clone().applyMatrix4(toBody);
      const n = hit.face.normal.clone().transformDirection(model.glass.matrixWorld).transformDirection(toBody);
      if (n.dot(dir) > 0) n.negate();
      crackLines(spiderweb(c.seed || 1, c.s), hp, n, lines);
    }
  }
  if (lines.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    const ls = new THREE.LineSegments(geo, crackMat);
    ls.renderOrder = 4;
    g.add(ls);
  }
  return g;
}

// Bits that came off, falling to the road and lying there a while.
export class Debris {
  constructor(scene) {
    this.scene = scene;
    this.pieces = [];
  }

  // tris: triangles in body space (flat array), mat: their material, body: the car's body group,
  // vel: the car's velocity (world).
  drop(list, body, vel) {
    body.updateMatrixWorld(true);
    for (const { tris, mat } of list) {
      // Gather each piece's triangles into one falling mesh.
      const geo = new THREE.BufferGeometry();
      const world = new Float32Array(tris.length);
      const v = new THREE.Vector3();
      const c = new THREE.Vector3();
      for (let i = 0; i < tris.length; i += 3) {
        v.set(tris[i], tris[i + 1], tris[i + 2]).applyMatrix4(body.matrixWorld);
        world[i] = v.x;
        world[i + 1] = v.y;
        world[i + 2] = v.z;
        c.add(v);
      }
      c.divideScalar(tris.length / 3);
      for (let i = 0; i < world.length; i += 3) {
        world[i] -= c.x;
        world[i + 1] -= c.y;
        world[i + 2] -= c.z;
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(world, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, Array.isArray(mat) ? mat[0] : mat);
      m.position.copy(c);
      m.castShadow = true;
      this.scene.add(m);
      const groundY = c.y - 0.6 + Math.random() * 0.1;
      this.pieces.push({
        m,
        v: new THREE.Vector3(vel.x * 0.6 + (Math.random() - 0.5), 1 + Math.random(), vel.z * 0.6 + (Math.random() - 0.5)),
        spin: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3),
        groundY,
        life: 12,
      });
    }
  }

  update(dt) {
    for (const d of this.pieces) {
      d.life -= dt;
      if (d.m.position.y > d.groundY) {
        d.v.y -= 9.8 * dt;
        d.m.position.addScaledVector(d.v, dt);
        d.m.rotation.x += d.spin.x * dt;
        d.m.rotation.y += d.spin.y * dt;
        d.m.rotation.z += d.spin.z * dt;
      } else {
        // On the road: it skids to a stop.
        d.m.position.y = d.groundY;
        d.v.multiplyScalar(Math.max(0, 1 - dt * 4));
        d.v.y = 0;
        d.m.position.addScaledVector(d.v, dt);
      }
      if (d.life <= 0) {
        this.scene.remove(d.m);
        d.m.geometry.dispose();
      }
    }
    this.pieces = this.pieces.filter((d) => d.life > 0);
  }
}
