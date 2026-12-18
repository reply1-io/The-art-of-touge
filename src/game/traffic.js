// Traffic: ordinary cars driving the mountain road both ways, in their own lanes (Japan: keep
// left). Downhill cars use the left lane going up the road's samples, uphill cars the other lane
// coming the other way. They keep to sensible speeds for each corner, keep their distance from
// the car in front (you included), and are solid: hit one and it stops for a moment.
//
// Only a handful of cars exist; they live within a few hundred metres of you and are moved back
// out ahead (out of sight, in the fog or round a bend) when they fall too far away.
import * as THREE from 'three';
import { CarModel } from '../render/carModel.js';
import { CARS, TUNABLE_DEFAULTS } from '../config.js';

const PAINTS = [0xefeee6, 0xd9d9d4, 0x1a1c20, 0x8c9096, 0x2a3f66, 0x7a1c1f, 0x3d4a3a, 0xb8a27a, 0x5a5e66, 0xc9c3b4];
const KEEP = 520; // metres either side of you that cars live within
const CORNER_G = 2.8; // how hard traffic corners (m/s², a gentle driver)

export const TRAFFIC_COUNT = { off: 0, light: 6, heavy: 12 };

export class Traffic {
  constructor(scene, world, RAPIER) {
    this.scene = scene;
    this.world = world;
    this.RAPIER = RAPIER;
    this.cars = [];
    this.road = null;
    this.rideY = 0.5; // car body centre above the road
    this.m = new THREE.Matrix4();
    this.vx = new THREE.Vector3();
    this.vy = new THREE.Vector3();
    this.vz = new THREE.Vector3();
  }

  // Set up for a road with this many cars (0 removes them all).
  reset(road, count, step = 2) {
    this.clear();
    this.road = road;
    this.step = step;
    this.count = count;
  }

  clear() {
    for (const c of this.cars) {
      this.scene.remove(c.model.root);
      this.world.removeRigidBody(c.body);
    }
    this.cars = [];
  }

  #make() {
    const specs = Object.values(CARS).filter((c) => !c.bike);
    const spec = specs[Math.floor(Math.random() * specs.length)];
    const model = new CarModel(spec);
    model.applySetup({ ...TUNABLE_DEFAULTS, paint: PAINTS[Math.floor(Math.random() * PAINTS.length)], plateText: '' });
    model.root.visible = false;
    this.scene.add(model.root);
    const R = this.RAPIER;
    const body = this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -500, 0));
    const collider = this.world.createCollider(R.ColliderDesc.cuboid(0.8, 0.45, 2.1).setTranslation(0, 0.1, 0).setFriction(0.3), body);
    const wheels = [
      [spec.trackFront / 2, spec.frontAxleZ, true],
      [-spec.trackFront / 2, spec.frontAxleZ, true],
      [spec.trackRear / 2, spec.rearAxleZ, false],
      [-spec.trackRear / 2, spec.rearAxleZ, false],
    ].map(([x, z, front]) => ({ x, z, front, compression: 0.11, steer: 0, angle: 0 }));
    return { model, body, collider, fake: { wheels, mountY: spec.wheelMountY }, s: 0, dir: 1, v: 0, cruise: 14, hold: 0, braking: false, placed: false };
  }

  // Put a car somewhere out ahead of (or behind) you, clear of the others.
  #place(c, sMe, first) {
    const r = this.road;
    const len = (r.count - 2) * this.step;
    for (let tries = 0; tries < 12; tries++) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      // Oncoming cars start ahead of you, coming toward you; cars going your way start ahead or
      // just out of sight behind. On the first fill, anywhere in range (but not on top of you).
      const ahead = first ? (Math.random() < 0.5 ? 1 : -1) * (90 + Math.random() * (KEEP - 120)) : dir < 0 || Math.random() < 0.7 ? 320 + Math.random() * 160 : -(320 + Math.random() * 120);
      const s = sMe + ahead;
      if (s < 40 || s > len - 40) continue;
      if (this.cars.some((o) => o !== c && o.placed && o.dir === dir && Math.abs(o.s - s) < 45)) continue;
      c.s = s;
      c.dir = dir;
      c.cruise = 11 + Math.random() * 6.5; // 25..39 mph
      c.v = c.cruise * 0.8;
      c.hold = 0;
      c.placed = true;
      return true;
    }
    c.placed = false;
    return false;
  }

  // Point on the road at distance s along it, lane l (negative = left of the centre line).
  #at(s, l, out) {
    const r = this.road;
    const f = s / this.step;
    const i = Math.max(0, Math.min(r.count - 2, Math.floor(f)));
    const t = f - i;
    const a = r.pointAt(i, l);
    const b = r.pointAt(i + 1, l);
    out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
    return i;
  }

  // The safe speed for the bends ahead (the tightest one within braking distance).
  #cornerSpeed(c) {
    const r = this.road;
    const i0 = Math.floor(c.s / this.step);
    let k = 0;
    for (let d = 0; d <= 45; d += 3) {
      const i = i0 + Math.round((c.dir * d) / this.step);
      if (i < 0 || i >= r.count) break;
      // Each bend counts less the further off it is (there is room to slow down).
      k = Math.max(k, Math.abs(r.kappa[i]) * (1 - d / 90));
    }
    return k > 1e-4 ? Math.sqrt(CORNER_G / k) : 99;
  }

  // dt: seconds; me: your car's body; sMe: your distance along the road (m), or null if you're
  // not on it; lightsOn: headlights.
  update(dt, me, sMe, lMe, lightsOn) {
    if (!this.road || !this.count) return;
    while (this.cars.length < this.count) this.cars.push(this.#make());
    const r = this.road;
    const lane = r.w.LANE;
    const mePos = me.translation();
    const meVel = me.linvel();
    const first = this.cars.some((c) => !c.placed);
    for (const c of this.cars) {
      if (!c.placed || sMe == null || Math.abs(c.s - sMe) > KEEP) {
        if (sMe == null || !this.#place(c, sMe, first && !c.placed)) {
          c.model.root.visible = false;
          c.body.setNextKinematicTranslation({ x: 0, y: -500, z: 0 });
          continue;
        }
      }
      // Speed: cruise, slow for bends, and keep a gap to whatever is ahead in the lane.
      let want = Math.min(c.cruise, this.#cornerSpeed(c));
      for (const o of this.cars) {
        if (o === c || !o.placed || o.dir !== c.dir) continue;
        const gap = (o.s - c.s) * c.dir;
        if (gap > 0 && gap < 60) want = Math.min(want, Math.max(0, (gap - 9) * 0.6), o.v + (gap - 14) * 0.4);
      }
      // You, if you're in this car's lane ahead of it (stopped across the road, or driving at it).
      if (sMe != null && lMe != null) {
        const gap = (sMe - c.s) * c.dir;
        const inLane = Math.abs(lMe - lane * c.dir) < 2.1;
        if (gap > 0 && gap < 55 && inLane) {
          const myAlong = c.dir * (meVel.x * Math.sin(r.heading[Math.floor(c.s / this.step)]) + meVel.z * Math.cos(r.heading[Math.floor(c.s / this.step)]));
          want = Math.min(want, Math.max(0, (gap - 8) * 0.5), Math.max(0, myAlong) + (gap - 12) * 0.4);
        }
      }
      if (c.hold > 0) {
        c.hold -= dt;
        want = 0;
      }
      want = Math.max(0, want);
      const dv = want - c.v;
      c.braking = dv < -0.4 || want < 0.5;
      c.v += Math.max(-6 * dt, Math.min(1.6 * dt, dv));
      c.v = Math.max(0, c.v);
      c.s += c.dir * c.v * dt;
      const len = (r.count - 2) * this.step;
      if (c.s < 2 || c.s > len - 2) {
        c.placed = false;
        continue;
      }
      // Pose: on its lane, facing the way it's going, tilted with the road.
      const l = lane * c.dir;
      const root = c.model.root;
      const i = this.#at(c.s, l, root.position);
      const ahead = this.#at(c.s + c.dir * 2.4, l, this.vz);
      this.vz.sub(root.position).normalize();
      const n = r.normalAt ? r.normalAt(i) : [0, 1, 0];
      this.vy.set(n[0], n[1], n[2]);
      this.vx.crossVectors(this.vy, this.vz).normalize();
      this.vy.crossVectors(this.vz, this.vx);
      this.m.makeBasis(this.vx, this.vy, this.vz);
      root.quaternion.setFromRotationMatrix(this.m);
      root.position.addScaledVector(this.vy, this.rideY);
      root.visible = true;
      // Wheels turn into the bend.
      const steer = Math.max(-0.5, Math.min(0.5, r.kappa[ahead] * 2.6 * c.dir));
      for (const w of c.fake.wheels) {
        w.steer = w.front ? steer : 0;
        w.angle += (c.v / 0.3) * dt;
      }
      c.model.syncWheels(c.fake);
      c.model.setLights(lightsOn, c.braking);
      c.body.setNextKinematicTranslation(root.position);
      c.body.setNextKinematicRotation(root.quaternion);
      // Bumped: it stops (hazards on, as it were) for a few seconds.
      const gapMe = Math.hypot(root.position.x - mePos.x, root.position.z - mePos.z);
      if (gapMe < 3.4 && Math.hypot(meVel.x, meVel.z) > 1) {
        c.hold = 4;
        c.v = 0;
      }
    }
  }
}
