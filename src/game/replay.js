// Replays: the last five minutes of your driving, kept as snapshots of the car (where it was, how
// its wheels sat, the revs and pedals) about 30 times a second, and played back three ways:
//
// - VHS: as if the crowd along the road were filming you on camcorders. Most stand right at the
//   edge with a 10 mm wide-angle lens, so the car fills the picture as it rushes past; a few stand
//   further back and zoom in. Each follows you, a little shaky, then the tape cuts to the next.
// - The same clips with no on-screen text (main.js hides the overlay).
// - Edit: fly a free camera anywhere (it goes where it is pointed), drop cameras of your own, then
//   play and watch from where you are, or cut between your cameras, each following the car.
import * as THREE from 'three';
import { TyreSmoke } from '../render/smoke.js';

export const HZ = 30;
const SECONDS = 300;
const N = HZ * SECONDS; // frames kept
// One frame: position (3), rotation (4), speed, rpm, throttle, brake, gear, road sample, tyre slip,
// then compression, steer and spin for each of the four wheels, then how much smoke each makes.
const F = 14 + 12 + 4;

export class Recorder {
  constructor() {
    this.data = new Float32Array(N * F);
    // The other cars on the road in each frame (the rival, other drivers online, traffic, ghosts):
    // [{ model, a: Float32Array(OF) }], or null when there were none.
    this.others = new Array(N).fill(null);
    this.head = 0; // where the next frame goes
    this.count = 0;
    this.acc = 0;
  }

  clear() {
    this.head = 0;
    this.count = 0;
    this.others.fill(null);
  }

  get seconds() {
    return this.count / HZ;
  }

  // Called every rendered frame while you drive.
  // On a slow frame the same snapshot is stored more than once, so the tape keeps real time.
  // others: the other cars' models (CarModel) on the road right now.
  record(dt, vehicle, roadIndex, others = null) {
    this.acc += dt;
    let n = 0;
    while (this.acc >= 1 / HZ && n < 6) {
      this.acc -= 1 / HZ;
      this.#store(vehicle, roadIndex);
      this.others[(this.head - 1 + N) % N] = others?.length ? others.map(snapOther) : null;
      n++;
    }
    this.acc = Math.min(this.acc, 1 / HZ);
  }

  #store(vehicle, roadIndex) {
    const o = this.head * F;
    const d = this.data;
    const p = vehicle.body.translation();
    const q = vehicle.body.rotation();
    let slip = 0;
    for (const w of vehicle.wheels) {
      if (!w.grounded) continue;
      const lat = Math.max(0, Math.abs(Math.tan(w.slipAngle)) - 0.1);
      const lon = Math.max(0, Math.abs(w.slipRatio) - 0.15);
      slip += Math.min(1, (lat * 2.2 + lon * 1.2) * (w.load / 2800));
    }
    d.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w, vehicle.speed, vehicle.engine.rpm, vehicle.throttlePedal, vehicle.brakePedal, vehicle.trans.gear, roadIndex, slip], o);
    vehicle.wheels.forEach((w, k) => {
      d[o + 14 + k * 3] = w.compression;
      d[o + 15 + k * 3] = w.steer;
      d[o + 16 + k * 3] = w.angle;
      d[o + 26 + k] = TyreSmoke.amountFor(w);
    });
    this.head = (this.head + 1) % N;
    this.count = Math.min(N, this.count + 1);
  }

  // Frame k (0 = oldest kept) as an offset into data.
  #at(k) {
    const first = (this.head - this.count + N) % N;
    return ((first + Math.max(0, Math.min(this.count - 1, k))) % N) * F;
  }

  // The car at time t (seconds from the start of the recording), blended between frames. Fills
  // `out` with { pos: Vector3, quat: Quaternion, speed, rpm, throttle, brake, gear, index, slip,
  // wheels: [{ compression, steer, angle }] }. A jump (a reset or teleport) is not blended across.
  sample(t, out) {
    const f = Math.max(0, Math.min(this.count - 1.001, t * HZ));
    const k = Math.floor(f);
    let u = f - k;
    const a = this.#at(k);
    const b = this.#at(k + 1);
    const d = this.data;
    const jump = Math.hypot(d[b] - d[a], d[b + 2] - d[a + 2]) > 6;
    if (jump) u = 0;
    const lerp = (i) => d[a + i] + (d[b + i] - d[a + i]) * u;
    out.pos.set(lerp(0), lerp(1), lerp(2));
    out.quat.set(d[a + 3], d[a + 4], d[a + 5], d[a + 6]);
    if (u > 0) out.quat.slerp(new THREE.Quaternion(d[b + 3], d[b + 4], d[b + 5], d[b + 6]), u);
    out.speed = lerp(7);
    out.rpm = lerp(8);
    out.throttle = lerp(9);
    out.brake = lerp(10);
    out.gear = d[a + 11];
    out.index = d[a + 12];
    out.slip = lerp(13);
    for (let w = 0; w < 4; w++) {
      out.wheels[w].compression = lerp(14 + w * 3);
      out.wheels[w].steer = lerp(15 + w * 3);
      out.wheels[w].angle = lerp(16 + w * 3);
      out.wheels[w].smoke = lerp(26 + w);
    }
    return out;
  }

  // The other cars at time t, blended between frames like your own: [{ model, a }] (a: position,
  // rotation, then each wheel's height, steer and spin; see snapOther).
  othersAt(t) {
    const f = Math.max(0, Math.min(this.count - 1.001, t * HZ));
    const k = Math.floor(f);
    const u = f - k;
    const first = (this.head - this.count + N) % N;
    const A = this.others[(first + k) % N];
    if (!A) return [];
    const B = this.others[(first + Math.min(this.count - 1, k + 1)) % N] || [];
    return A.map(({ model, a }) => {
      const b = B.find((o) => o.model === model)?.a;
      if (!b || u === 0 || Math.hypot(b[0] - a[0], b[2] - a[2]) > 6) return { model, a };
      const out = new Float32Array(OF);
      for (let i = 0; i < OF; i++) out[i] = a[i] + (b[i] - a[i]) * u;
      const q = new THREE.Quaternion(a[3], a[4], a[5], a[6]).slerp(new THREE.Quaternion(b[3], b[4], b[5], b[6]), u);
      out[3] = q.x; out[4] = q.y; out[5] = q.z; out[6] = q.w;
      return { model, a: out };
    });
  }
}

// One other car: where it was and how its wheels sat.
const OF = 7 + 12;
function snapOther(model) {
  const r = model.root;
  const a = new Float32Array(OF);
  a[0] = r.position.x; a[1] = r.position.y; a[2] = r.position.z;
  a[3] = r.quaternion.x; a[4] = r.quaternion.y; a[5] = r.quaternion.z; a[6] = r.quaternion.w;
  model.wheels.forEach((w, k) => {
    if (k > 3) return;
    a[7 + k * 3] = w.steer.position.y;
    a[8 + k * 3] = w.steer.rotation.y;
    a[9 + k * 3] = w.spin ? w.spin.rotation.x : 0;
  });
  return { model, a };
}

// Put another car where the tape says it was.
export function placeOther(model, a) {
  const r = model.root;
  r.position.set(a[0], a[1], a[2]);
  r.quaternion.set(a[3], a[4], a[5], a[6]);
  model.wheels.forEach((w, k) => {
    if (k > 3) return;
    w.steer.position.y = a[7 + k * 3];
    w.steer.rotation.y = a[8 + k * 3];
    if (w.spin) w.spin.rotation.x = a[9 + k * 3];
  });
}

// The edit-mode lens dial (10..150). From about 20 degrees up the lens bends, more and more the
// higher it goes, while the view itself only widens to 120 degrees; past 120 a lens hood creeps
// into the corners, and at 150 it is a full circular fisheye.
export function lensFor(v) {
  const k = Math.max(0, (v - 20) / 130);
  return {
    fov: v <= 40 ? v : 40 + (v - 40) * (80 / 110),
    fish: Math.pow(k, 0.8),
    hood: Math.min(1, Math.max(0, (v - 120) / 30)),
    circle: Math.min(1, Math.max(0, (v - 142) / 8)),
  };
}

// The driving camera's lens for the field of view setting (50..150): the same bend as the replay
// dial (half as strong again, as the replay shows it) up to 120, held there beyond while the view
// keeps widening to 130 degrees. Never a hood or a round picture.
// Driving uses a plain lens: the setting is the field of view, with no fisheye bend.
export function drivingLens(v) {
  return { fov: v, fish: 0 };
}

const mulberry = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// The crowd filming, cut together like a fan video. The road is split into shots of varying
// length, each filmed a different way:
//   pan    - handheld at the edge with a 10 mm wide lens, following the car past
//   low    - crouched at road level, wide lens, following
//   high   - up on the bank, zoomed in, following
//   arrive - a fixed camera on a long lens looking up the road: the car appears in the distance,
//            grows, and roars out of the frame
//   depart - a fixed wide camera looking down the road: the frame is empty, the car bursts in
//            close beside you and drives away into the distance
// Each shot has its own shake (none, light or heavy), and no shot is too like the few before it.
const SHOTS = {
  pan: { len: [14, 24], follow: true, wide: true },
  low: { len: [12, 18], follow: true, wide: true },
  high: { len: [18, 28], follow: true, wide: false },
  arrive: { len: [18, 30], follow: false, wide: false },
  depart: { len: [16, 26], follow: false, wide: true },
};

export class Director {
  // canSee(from, to): true when nothing solid is between the two points (optional).
  constructor(road, terrain, canSee = () => true) {
    this.road = road;
    this.terrain = terrain;
    this.canSee = canSee;
    const rand = mulberry(318);
    this.shots = [];
    const recent = [];
    let i = 10;
    while (i < road.count - 8) {
      // Pick a kind of shot unlike the last few (not the same kind as either of the last two, and
      // not the same kind, side and shake as any of the last four).
      let shot = null;
      for (let tries = 0; tries < 60 && !shot; tries++) {
        const kinds = Object.keys(SHOTS);
        const kind = kinds[Math.floor(rand() * kinds.length)];
        if (recent.slice(-2).some((r) => r.kind === kind)) continue;
        const side = rand() < 0.5 ? 1 : -1;
        const fixed = !SHOTS[kind].follow;
        const shake = fixed ? (rand() < 0.6 ? 0 : 0.35) : [0.35, 1, 1.8][Math.floor(rand() * 3)];
        if (recent.slice(-4).some((r) => r.kind === kind && r.side === side && r.shake === shake)) continue;
        const spec = SHOTS[kind];
        const len = Math.round(spec.len[0] + rand() * (spec.len[1] - spec.len[0]));
        const a = i;
        const b = Math.min(road.count - 4, i + len);
        // Where the camera stands, by the kind of shot.
        const c = kind === 'arrive' ? b + 3 : kind === 'depart' ? a + 4 : Math.round(a + (b - a) * 0.6);
        const place = this.#stand(kind, Math.min(road.count - 2, c), side, rand);
        if (!place) continue;
        // The crew has to be able to see the road the car will be on: check a few points of it.
        const eye = new THREE.Vector3(place.x, place.y, place.z);
        const checks = [a, Math.round((a + b) / 2), b].map((j) => this.#roadPoint(Math.min(road.count - 2, j), 0.8));
        if (checks.filter((p) => this.canSee(eye, p)).length < (SHOTS[kind].follow ? 2 : 3)) continue;
        // Fixed cameras aim along the road: up it at the coming car, or down it after the car.
        let aim = null;
        // (Aimed at where the car will be in the middle of the shot for an arrival, and on down the
        // road for a departure, so the car is in frame for most of it.)
        if (kind === 'arrive') aim = this.#roadPoint(Math.max(2, Math.round(a + (b - a) * 0.45)), 0.8);
        if (kind === 'depart') aim = this.#roadPoint(Math.min(road.count - 2, Math.round(b - 2)), 0.7);
        if (aim && !this.canSee(eye, aim)) continue;
        const fov = kind === 'arrive' ? 18 + rand() * 12 : kind === 'depart' ? 78 + rand() * 20 : kind === 'high' ? null : 104;
        shot = { kind, a, b, side, shake, ...place, aim, fov, wide: kind === 'pan' || kind === 'low' };
      }
      if (!shot) {
        i += 10;
        continue;
      }
      this.shots.push(shot);
      recent.push(shot);
      i = shot.b;
    }
    this.shake = mulberry(7);
    this.look = new THREE.Vector3();
    this.current = -1;
  }

  #roadPoint(i, up) {
    const [x, y, z] = this.road.pointAt(i, 0);
    return new THREE.Vector3(x, y + up, z);
  }

  // Somewhere to stand for this kind of shot, or null if the ground there is no good.
  #stand(kind, i, side, rand) {
    const road = this.road;
    const t = this.terrain;
    const off = { pan: road.w.RAIL + 0.5 + rand(), low: road.w.RAIL + 0.9 + rand() * 0.6, high: road.w.RAIL + 5 + rand() * 4, arrive: road.w.RAIL + 1 + rand() * 2, depart: road.w.RAIL + 0.6 + rand() }[kind];
    const [x, y, z] = road.pointAt(i, side * off);
    const g = t.heightAt(x, z);
    if (kind === 'high') {
      // Up on the bank, a wall or a rock above the road: anywhere the ground is not below it.
      if (g < y - 1) return null;
      return { x, y: Math.max(g, y) + 3.4 + rand() * 1.5, z };
    }
    if (Math.abs(g - y) > 1.6) return null;
    const h = { pan: 1.0 + rand() * 0.5, low: 0.45, arrive: 1.35 + rand() * 0.3, depart: 1.1 + rand() * 0.5 }[kind];
    return { x, y: Math.max(g, y) + h, z };
  }

  // The shot filming the car at road sample i.
  shotFor(i) {
    const s = this.shots;
    let lo = 0;
    let hi = s.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (s[m].a <= i) lo = m;
      else hi = m - 1;
    }
    return lo;
  }

  // Aim `camera` for the car at `car` (from Recorder.sample). Returns the shot number, whether it
  // just cut, and whether it is a wide-angle shot (for the lens bend).
  frame(dt, camera, car, t) {
    const k = this.shotFor(car.index);
    const cut = k !== this.current;
    this.current = k;
    const s = this.shots[k];
    const target = new THREE.Vector3(car.pos.x, car.pos.y + 0.5, car.pos.z);
    camera.position.set(s.x, s.y, s.z);
    if (s.aim) {
      camera.lookAt(s.aim);
    } else {
      // Following: the aim lags behind the car a touch.
      if (cut) this.look.copy(target);
      this.look.lerp(target, Math.min(1, dt * (s.kind === 'high' ? 4 : 7)));
      camera.lookAt(this.look);
    }
    // Shake: a slow handheld sway plus a jitter, more as the car roars past.
    const near = Math.max(0, 1 - camera.position.distanceTo(target) / 25);
    const wob = s.shake * (0.006 + near * 0.012);
    if (wob > 0) {
      camera.rotation.x += Math.sin(t * 7.1) * wob + (this.shake() - 0.5) * wob * 1.4;
      camera.rotation.y += Math.sin(t * 5.3) * wob + (this.shake() - 0.5) * wob;
      camera.rotation.z += Math.sin(t * 3.7) * wob * 0.8;
    }
    if (s.fov) {
      camera.fov = s.fov;
    } else {
      // Zoomed in on the car from the bank, easing out as it comes close.
      const dist = camera.position.distanceTo(target);
      camera.fov = THREE.MathUtils.clamp((Math.atan(5 / Math.max(dist, 1)) * 2 * 180) / Math.PI, 12, 50);
    }
    camera.updateProjectionMatrix();
    return { k, cut, wide: s.wide };
  }
}

// Your own camera for edit mode: fly it about, look about, and leave cameras where you want them.
export class FreeCam {
  constructor() {
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -0.15;
    this.move = { f: 0, s: 0, u: 0 }; // forward, sideways, up: -1..1 from the buttons and keys
    this.fov = 55; // degrees, 10..150
    this.shots = []; // [{ pos, yaw, pitch }]
  }

  placeBehind(pos, quat) {
    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(quat);
    this.pos.copy(pos).addScaledVector(back, 10).add(new THREE.Vector3(0, 3.5, 0));
    this.yaw = Math.atan2(pos.x - this.pos.x, pos.z - this.pos.z) + Math.PI;
    this.pitch = -0.2;
  }

  // Flies where it is pointed (forward and back go up and down with the view, too). lookAt: keep
  // turned toward that point as you fly.
  update(dt, camera, lookAt = null) {
    if (lookAt) {
      const d = lookAt.clone().sub(this.pos);
      this.yaw = Math.atan2(-d.x, -d.z);
      this.pitch = Math.asin(THREE.MathUtils.clamp(d.y / Math.max(d.length(), 1e-3), -1, 1));
    }
    const speed = 14;
    const cp = Math.cos(this.pitch);
    const f = new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.pos.addScaledVector(f, this.move.f * speed * dt).addScaledVector(r, this.move.s * speed * dt);
    this.pos.y += this.move.u * speed * 0.6 * dt;
    camera.position.copy(this.pos);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(this.pitch, this.yaw, 0);
    camera.fov = lensFor(this.fov).fov;
    camera.updateProjectionMatrix();
  }

  addShot() {
    this.shots.push({ pos: this.pos.clone(), yaw: this.yaw, pitch: this.pitch, fov: this.fov });
  }

  // Of your cameras, the nearest to the car, looking at it.
  frameShots(camera, car) {
    let best = null;
    for (const s of this.shots) if (!best || s.pos.distanceTo(car.pos) < best.pos.distanceTo(car.pos)) best = s;
    if (!best) return -1;
    this.lastFov = best.fov ?? 55;
    camera.position.copy(best.pos);
    camera.lookAt(car.pos.x, car.pos.y + 0.6, car.pos.z);
    // Each camera keeps the field of view it was placed with.
    camera.fov = lensFor(best.fov ?? 55).fov;
    camera.updateProjectionMatrix();
    return this.shots.indexOf(best);
  }
}
