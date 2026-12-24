// Raycast vehicle on a Rapier rigid body.
//
// The chassis is a real rigid body. Each wheel casts a ray down from its suspension mount; the
// hit gives spring compression, and the spring/damper force plus the tyre force are applied to
// the chassis at the contact point. Every wheel has its own spin speed, driven through the
// clutch, gearbox and a limited-slip differential, so wheelspin, lock-ups, weight transfer,
// body roll and drifts all come out of the simulation.
//
// Body space: +x left, +y up, +z forward.

import RAPIER from '@dimforge/rapier3d-compat';
import { Engine, RAD_TO_RPM } from './engine.js';
import { TIRES, wheelSetup, partsSetup, rideHeights } from '../config.js';
import { aeroOf } from '../render/aero.js';
import { Transmission } from './transmission.js';

const G = 9.81;
const SUBSTEPS = 8; // wheel / drivetrain integration steps per physics step
const AIR_DENSITY = 1.2;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// --- tiny vector helpers on [x, y, z] arrays ---
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const v3 = (v) => [v.x, v.y, v.z];
function rotate(q, v) {
  // v' = q * v * q^-1
  const { x, y, z, w } = q;
  const ix = w * v[0] + y * v[2] - z * v[1];
  const iy = w * v[1] + z * v[0] - x * v[2];
  const iz = w * v[2] + x * v[1] - y * v[0];
  const iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}

// Normalised combined-slip tyre curve: rises to 1 at s = 1, then falls toward `slide`.
function tyreCurve(s, slide, falloff) {
  if (s <= 1) return 1 - (1 - s) * (1 - s);
  const e = s - 1;
  return slide + (1 - slide) * Math.exp(-e * e * falloff);
}

export class Vehicle {
  constructor(world, spec, tune, mode = 'manual') {
    this.world = world;
    this.spec = spec;
    this.tune = tune;
    this.engine = new Engine(spec.engine);
    this.trans = new Transmission(spec, mode);
    this.steer = 0; // road-wheel angle, + = left
    this.throttlePedal = 0;
    this.brakePedal = 0;
    this.launching = true;
    this.wheels = [
      { x: spec.trackFront / 2, z: spec.frontAxleZ, front: true, left: true },
      { x: -spec.trackFront / 2, z: spec.frontAxleZ, front: true, left: false },
      { x: spec.trackRear / 2, z: spec.rearAxleZ, front: false, left: true },
      { x: -spec.trackRear / 2, z: spec.rearAxleZ, front: false, left: false },
    ].map((w) => ({
      ...w,
      omega: 0,
      angle: 0, // accumulated spin, for rendering
      steer: 0,
      compression: 0,
      prevCompression: 0,
      load: 0,
      grounded: false,
      slipRatio: 0,
      slipAngle: 0,
      fx: 0,
      fy: 0,
      center: [0, 0, 0], // world position of the wheel centre, for rendering
      contact: null,
    }));
    this.#createBody();
  }

  #createBody() {
    const s = this.spec;
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, 1, 0)
      .setCcdEnabled(true)
      .setAdditionalMassProperties(s.mass, s.centerOfMass, s.inertia, { x: 0, y: 0, z: 0, w: 1 });
    this.body = this.world.createRigidBody(desc);
    const he = s.halfExtents;
    // Main body box sits a little above the mount line; the colliders carry no mass of their own.
    const main = RAPIER.ColliderDesc.cuboid(he.x, he.y, he.z).setTranslation(0, 0.12, 0).setDensity(0).setFriction(0.35).setRestitution(0.05);
    this.collider = this.world.createCollider(main, this.body);
    // Cabin box, so the car does not roll into the ground on its roof edge.
    const cabin = RAPIER.ColliderDesc.cuboid(0.68, 0.22, 0.95).setTranslation(0, 0.62, -0.15).setDensity(0).setFriction(0.35);
    this.cabinCollider = this.world.createCollider(cabin, this.body);
  }

  get mode() {
    return this.trans.mode;
  }

  setMode(mode) {
    this.trans.setMode(mode);
  }

  reset(position, yaw) {
    const b = this.body;
    b.setTranslation({ x: position[0], y: position[1], z: position[2] }, true);
    b.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    b.resetForces(true);
    for (const w of this.wheels) {
      w.omega = 0;
      w.compression = w.prevCompression = 0;
      w.relaxedAngle = 0;
    }
    this.steer = 0;
    this.throttlePedal = this.brakePedal = 0;
    this.launching = true;
    this.engine.omega = this.spec.engine.idleRpm / RAD_TO_RPM;
    this.engine.running = true;
    this.trans.gear = this.trans.mode === 'auto' ? (this.trans.drive === 'R' ? -1 : 1) : 0;
    this.trans.coupling = 1;
  }

  // Signed speed along the car's nose, m/s.
  get forwardSpeed() {
    const v = v3(this.body.linvel());
    return dot(v, rotate(this.body.rotation(), [0, 0, 1]));
  }

  get speed() {
    const v = this.body.linvel();
    return Math.hypot(v.x, v.y, v.z);
  }

  // Angle between where the nose points and where the car is going (radians, + = sliding right).
  get slideAngle() {
    const v = v3(this.body.linvel());
    const q = this.body.rotation();
    const f = dot(v, rotate(q, [0, 0, 1]));
    const l = dot(v, rotate(q, [1, 0, 0]));
    if (Math.hypot(f, l) < 3) return 0;
    return Math.atan2(l, Math.abs(f));
  }

  get rpm() {
    return this.engine.rpm;
  }

  // A used car's condition (story mode): what worn parts do to it. null = a car in good shape.
  // { grip, torque, clutch, brakes, damping: multipliers; pull: steering that drifts off centre }
  setWear(wear) {
    this.wear = wear || null;
    this.partsKey = null; // (work the parts out again)
  }

  // input: { throttle 0/1, brake 0/1, handbrake 0/1, clutch bool, steer -1 (left) .. +1 (right) }
  // The car's spec with the tuning-shop parts applied (rebuilt only when the parts change).
  #applyParts(t) {
    const key = [t.intake, t.bore, t.cams, t.turbo, t.clutch, t.gearbox, t.finalDrive, t.brakes, t.handbrake, t.angleKit, t.weight, t.ecu, t.revLimit, t.limiterSpeed, t.gearbox].join('|');
    if (key === this.partsKey) return this.partsSpec;
    const p = partsSetup(t);
    this.parts = p;
    this.partsKey = key;
    this.partsSpec = { ...this.spec, mass: p.mass, maxSteer: p.maxSteer, handbrakeTorque: p.handbrakeTorque, clutchTorque: p.clutchTorque * (this.wear?.clutch ?? 1), brakeTorqueFront: this.spec.brakeTorqueFront * p.brakeScale * (this.wear?.brakes ?? 1), brakeTorqueRear: this.spec.brakeTorqueRear * p.brakeScale * (this.wear?.brakes ?? 1) };
    this.engine.turbo = p.turbo;
    this.engine.intake = p.intake;
    this.engine.breath = p.breath;
    this.engine.idleExtra = p.idleExtra;
    this.engine.revExtra = p.revExtra;
    this.engine.limiterGap = p.limiterGap;
    this.trans.setParts(p);
    // Weight reduction: lighter body, inertia scaled with it.
    const k = p.mass / this.spec.mass;
    const I = this.spec.inertia;
    this.body.setAdditionalMassProperties(p.mass, this.spec.centerOfMass, { x: I.x * k, y: I.y * k, z: I.z * k }, { x: 0, y: 0, z: 0, w: 1 }, true);
    return this.partsSpec;
  }

  step(dt, input) {
    const t = this.tune;
    const s = this.#applyParts(t);
    const b = this.body;
    const q = b.rotation();
    const pos = v3(b.translation());
    const linvel = v3(b.linvel());
    const angvel = v3(b.angvel());
    const com = v3(b.worldCom());
    const axisX = rotate(q, [1, 0, 0]);
    const axisY = rotate(q, [0, 1, 0]);
    const axisZ = rotate(q, [0, 0, 1]);
    const speed = Math.hypot(linvel[0], linvel[1], linvel[2]);
    const fwdSpeed = dot(linvel, axisZ);

    b.resetForces(true);
    b.resetTorques(true);

    // ---- Pedals: on/off buttons, but a foot still takes a moment to press a pedal down ----
    this.throttlePedal += clamp((input.throttle ? 1 : 0) - this.throttlePedal, -10 * dt, 4 * dt);
    this.brakePedal += clamp((input.brake ? 1 : 0) - this.brakePedal, -10 * dt, 6 * dt);

    // ---- Steering: speed-sensitive lock, rate-limited like a real rack ----
    // Caster: with no hand on the wheel the front wheels swing toward the direction of travel, which
    // is what lets a real car catch a slide (the wheel spins into the countersteer by itself).
    // Less lock at speed, but the full lock comes back while the car is sliding so you can countersteer.
    const sliding = clamp((Math.abs(this.slideAngle) - 0.08) / 0.25, 0, 1);
    const falloff = t.steerSpeedFalloff * (1 - sliding) * clamp(Math.abs(fwdSpeed) / 38, 0, 1);
    const feel = this.steerFeel ?? 1; // the Steering feel setting
    let lock = s.maxSteer * t.steering * feel * (1 - falloff);
    // At speed, full steering asks for the angle where the front tyres grip hardest (the corner the
    // car can actually make, plus the tyre's peak slip angle) instead of scrubbing them sideways.
    if (!sliding || sliding < 1) {
      const tyreNow = TIRES[t.tire] || TIRES.street;
      const v = Math.abs(fwdSpeed);
      const rMin = (v * v) / (tyreNow.mu * (t.grip ?? 1) * G) + 0.01;
      const best = Math.atan(s.wheelbase / rMin) + tyreNow.peakAngle * 0.45; // (right at the front tyres' best angle: full steering turns as hard as the car can)
      lock = Math.min(lock, (best + (s.maxSteer - best) * sliding) * Math.max(1, feel));
    }
    const wheelInput = clamp(input.steer, -1, 1);
    let target = -wheelInput * Math.min(lock, s.maxSteer * 1.2);
    if (Math.abs(fwdSpeed) > 3) {
      const yawRate = dot(angvel, axisY);
      const frontLateral = dot(linvel, axisX) + yawRate * s.frontAxleZ;
      const travel = clamp(Math.atan2(frontLateral, Math.abs(fwdSpeed)), -s.maxSteer, s.maxSteer);
      // Countersteering a slide: the wheels point down the road the front is actually travelling
      // (the slide angle) plus a little, not to full lock. A real driver dials in about as much
      // countersteer as the slide; full lock on a small slide whips the car back the other way.
      // For a moment after the slide is caught that still holds, so a countersteer held a beat
      // too long eases the car straight instead of flicking it the other way.
      if (sliding > 0.3 && Math.abs(travel) > 0.02) {
        this.counterSign = Math.sign(travel);
        this.slideMemory = 1;
      } else this.slideMemory = Math.max(0, (this.slideMemory ?? 0) - dt / 0.7);
      if (this.slideMemory > 0 && Math.sign(target) === this.counterSign) {
        const tyreNow = TIRES[t.tire] || TIRES.street;
        const recovering = Math.max(0, yawRate * this.counterSign); // (the car already swinging back straight: ease off, as a driver would)
        const enough = Math.max(0, travel * this.counterSign - recovering * 0.3) + tyreNow.peakAngle * 0.6;
        const capped = Math.min(Math.abs(target), enough);
        target = this.counterSign * (capped + (Math.abs(target) - capped) * (1 - this.slideMemory));
      }
      target += (1 - Math.abs(wheelInput)) * travel * 0.55;
    }
    // Bent alignment: it wanders off to one side by itself once it's rolling.
    if (this.wear?.pull) target += this.wear.pull * clamp(Math.abs(fwdSpeed) / 10, 0, 1);
    const rate = 5 * feel * dt;
    this.steer += clamp(target - this.steer, -rate, rate);
    // Ackermann: the inside wheel turns more.
    for (const w of this.wheels) {
      if (!w.front || Math.abs(this.steer) < 1e-4) {
        w.steer = w.front ? this.steer : 0;
        continue;
      }
      const R = s.wheelbase / Math.tan(this.steer);
      w.steer = Math.atan(s.wheelbase / (R - w.x));
    }

    // ---- Suspension raycasts ----
    // Ride height moves the suspension mounts relative to the body: raise it and the body sits higher.
    const ws = wheelSetup(t);
    this.wheelSetup = ws;
    // Wheel offset moves each wheel in or out, changing the track width.
    for (const w of this.wheels) {
      w.baseX ??= w.x;
      w.x = w.baseX + Math.sign(w.baseX) * (w.front ? ws.pokeFront : ws.pokeRear);
    }
    // Only coilovers can be adjusted; stock suspension always runs the factory height and springs.
    // Each end has its own ride height: lowering one end rakes the car and eats that end's bump
    // travel, down to a short minimum on a slammed car.
    const heights = rideHeights(t);
    this.mountY = s.wheelMountY - (heights.front + heights.rear) / 2;
    for (const w of this.wheels) {
      w.rh = w.front ? heights.front : heights.rear;
      w.mountY = s.wheelMountY - w.rh;
      // A widebody's cut-back arches leave the tyre more room to move up before it hits.
      w.travel = Math.max(0.1, s.suspensionTravel + w.rh + (this.tune?.widebody ? 0.06 : 0));
    }
    const reach = s.suspensionRest + ws.radius;
    // The tyres only ride on the ground (road and terrain meshes), never on a guardrail, wall or
    // another car: a wheel pressed against a rail would otherwise read its top as the road and
    // kick the car up off it, again and again.
    this.groundOnly ??= (c) => {
      let g = this.groundMemo.get(c.handle);
      if (g === undefined) {
        // Not ground: anything on a moving body (other cars), and thin boxes (rails, walls,
        // posts, people). Meshes, heightfields and broad boxes are.
        const body = c.parent();
        g = !(body && !body.isFixed());
        if (g && c.shapeType() === RAPIER.ShapeType.Cuboid) {
          const e = c.halfExtents();
          g = Math.min(e.x, e.z) > 0.35;
        }
        this.groundMemo.set(c.handle, g);
      }
      return g;
    };
    this.groundMemo ??= new Map();
    const down = scale(axisY, -1);
    for (const w of this.wheels) {
      const mount = add(pos, rotate(q, [w.x, w.mountY, w.z]));
      // The tyre has a footprint: probe just ahead of and behind the axle too and ride on the
      // highest point, so the wheel rolls over a sharp edge instead of dropping into it.
      let hit = null;
      for (const dz of [0, 0.16, -0.16]) {
        const o = dz === 0 ? mount : add(mount, scale(axisZ, dz));
        const ray = new RAPIER.Ray({ x: o[0], y: o[1], z: o[2] }, { x: down[0], y: down[1], z: down[2] });
        const h = this.world.castRayAndGetNormal(ray, reach, true, undefined, undefined, undefined, b, this.groundOnly);
        if (h && (!hit || h.timeOfImpact < hit.timeOfImpact - 0.002)) hit = { timeOfImpact: h.timeOfImpact, normal: h.normal, collider: h.collider, centre: dz === 0 };
        if (h && hit && dz === 0) hit.collider = h.collider;
      }
      w.prevCompression = w.compression;
      if (hit) {
        const toi = hit.timeOfImpact;
        w.grounded = true;
        w.compression = clamp(reach - toi, 0, s.suspensionRest);
        w.contact = add(mount, scale(down, toi));
        w.normal = v3(hit.normal);
        w.surface = this.surfaceOf ? this.surfaceOf(hit.collider.handle) : 'asphalt';
        w.center = add(w.contact, scale(axisY, ws.radius));
      } else {
        w.grounded = false;
        w.compression = 0;
        w.contact = null;
        w.center = add(mount, scale(down, s.suspensionRest));
      }
    }
    // Spring, damper, bump stop and anti-roll bars.
    const springOf = (w) => (t.coilovers ? (w.front ? t.springFront : t.springRear) : (s.springs ?? [32000, 30000])[w.front ? 0 : 1]);
    const cornerMass = s.mass / 4;
    for (const w of this.wheels) {
      if (!w.grounded) {
        w.load = 0;
        continue;
      }
      const k = springOf(w);
      const vel = (w.compression - w.prevCompression) / dt;
      // Coilovers have separate bump (compressing) and rebound (extending) damping.
      const ratio = t.damping * (this.wear?.damping ?? 1);
      const c = 2 * ratio * Math.sqrt(k * cornerMass);
      // The damper rate is capped (real dampers blow off on sharp hits) and the bump stop is
      // progressive, so a big kerb or rut cannot fire the car into the air.
      // Softer factory springs are preloaded so every car still sits at its own ride height
      // (they move more in corners and under braking, not just sit lower).
      const pre = t.coilovers ? 0 : (s.mass * G) / 4 - (k * (s.mass * G)) / 4 / (w.front ? 32000 : 30000);
      let f = k * w.compression + pre + c * clamp(vel, -2.5, 2.5);
      if (w.compression > w.travel) {
        const into = w.compression - w.travel;
        // A rubber bump stop soaks up a hit rather than handing it back: it's heavily damped
        // while crushing and gives back only part of its push as it lets go, so a crash or a
        // hard landing doesn't set the car (the light rear especially) bouncing.
        const stop = 60000 * into + 900000 * into * into;
        f += vel > 0 ? stop + 9000 * Math.min(vel, 3) : stop * 0.35;
      }
      // Never pull the car down harder than the spring could (no sticky suspension), and never push
      // more than about two and a half times the car's weight in one corner.
      f = Math.min(f, s.mass * G * 2.5);
      w.load = Math.max(0, f);
    }
    // Bottoming out: the bump stop is crushed, or (on a lowered car) the sills reach the road.
    for (const w of this.wheels) {
      if (!w.grounded) {
        w.scrape = 0;
        continue;
      }
      const k = springOf(w);
      const settle = (s.mass * G) / 4 / k;
      const sill = 0.21 + w.rh - (w.compression - settle);
      w.scrape = Math.max(0, w.compression - w.travel - 0.025, -sill);
    }
    for (const [l, r, kArb] of [
      [this.wheels[0], this.wheels[1], t.antiRollFront * (s.arbScale?.[0] ?? 1)],
      [this.wheels[2], this.wheels[3], t.antiRollRear * (s.arbScale?.[1] ?? 1)],
    ]) {
      const d = kArb * (l.compression - r.compression);
      if (l.grounded) l.load = Math.max(0, l.load + d);
      if (r.grounded) r.load = Math.max(0, r.load - d);
    }

    // ---- Tyre contact frames and slip velocities ----
    for (const w of this.wheels) {
      if (!w.grounded) continue;
      const cs = Math.cos(w.steer);
      const sn = Math.sin(w.steer);
      const heading = add(scale(axisZ, cs), scale(axisX, sn));
      const n = w.normal;
      w.fwd = norm(sub(heading, scale(n, dot(heading, n))));
      w.side = norm(cross(n, w.fwd)); // points left
      const r = sub(w.contact, com);
      const pv = add(linvel, cross(angvel, r));
      w.vx = dot(pv, w.fwd);
      w.vy = dot(pv, w.side);
      // Grip from the tyre compound and the surface under it. On grass some tyres get nervous:
      // their grip wanders from moment to moment.
      const tyre = TIRES[t.tire] || TIRES.street;
      // weatherGrip: less grip on a wet road.
      let mu = tyre.mu * (t.grip ?? 1) * (w.front ? ws.gripFront : ws.gripRear) * (this.weatherGrip ?? 1) * (this.wear?.grip ?? 1);
      // A wet road (wetness 0..1): about seven tenths of the dry grip; the painted lines are like
      // ice; and in a puddle at speed the tyre rides up on the water (aquaplaning) and the water
      // drags at it.
      w.puddle = 0;
      if (this.wetness > 0 && w.surface !== 'grass' && w.surface !== 'gravel') {
        mu *= 1 - 0.3 * this.wetness;
        const here = this.wetAt?.(w.contact[0], w.contact[2]);
        if (here) {
          if (here.paint) mu *= 1 - 0.3 * this.wetness;
          w.puddle = here.puddle * this.wetness;
          const aqua = w.puddle * clamp((speed - 13) / 12, 0, 1);
          mu *= 1 - 0.82 * aqua;
        }
      }
      if (w.surface === 'gravel') mu *= tyre.gravel;
      if (w.surface === 'grass') {
        w.grassJitter = clamp((w.grassJitter ?? 0) * 0.9 + (Math.random() - 0.5) * 0.5, -1, 1);
        mu *= tyre.grass * (1 + tyre.grassNoise * w.grassJitter);
      }
      // Negative camber: more cornering grip, a little less under braking and traction.
      w.mu = mu;
      w.latGrip = w.front ? ws.latFront : ws.latRear;
      w.lonGrip = w.front ? ws.lonFront : ws.lonRear;
    }

    // ---- Drivetrain: wheels, engine, clutch, gearbox and LSD, sub-stepped ----
    const tr = this.trans;
    const ratio = tr.ratio();
    // The driven pair: the rears, or the fronts on a front-wheel-drive car (which then both steer
    // and pull: power at the front scrubs away its cornering grip, so it pushes wide on the
    // throttle and tucks in when you lift).
    const fwd = s.drive === 'fwd';
    const [WL, WR] = fwd ? [this.wheels[0], this.wheels[1]] : [this.wheels[2], this.wheels[3]];
    const drivenOmega = (WL.omega + WR.omega) / 2;
    const roadOmega = (WL.vx + WR.vx) / 2 / ws.radius; // (the driven wheels' speed over the road)
    tr.update(dt, input, { engineRpm: this.engine.rpm, inputRpm: drivenOmega * ratio * RAD_TO_RPM, roadRpm: roadOmega * ratio * RAD_TO_RPM });
    this.engine.torqueScale = t.torque * (this.wear?.torque ?? 1);
    this.engine.updateBoost(dt, tr.throttleCut ? 0 : this.throttlePedal);
    const h = dt / SUBSTEPS;
    const Iw = ws.inertia;
    const r = ws.radius;
    const Ie = s.engine.inertia;
    // The engine can only stall when pulling away from (or coming to) a stop, never while driving.
    if (speed < 0.6) this.launching = true;
    else if (speed > 4) this.launching = false;
    const allowStall = tr.mode === 'manual' && !tr.sequential && this.launching;
    const throttle = tr.throttleCut ? tr.blipThrottle : this.throttlePedal;
    const brake = this.brakePedal;
    const hand = clamp(input.handbrake, 0, 1);
    for (const w of this.wheels) {
      w.fxSum = 0;
      w.fySum = 0;
    }
    let clutchTorqueSum = 0;
    let diffTorque = 0;
    const tyre = TIRES[t.tire] || TIRES.street;
    for (let k = 0; k < SUBSTEPS; k++) {
      for (const w of this.wheels) {
        if (!w.grounded || w.load <= 0) {
          w.fx = w.fy = 0;
          w.slipRatio = w.slipAngle = 0;
          continue;
        }
        const ground = Math.max(Math.abs(w.vx), 3);
        const slipRatio = (w.omega * r - w.vx) / ground;
        // Tyre relaxation: the carcass takes about half a metre of rolling to build up a new slip
        // angle, so grip arrives progressively instead of snapping on and off.
        const targetAngle = Math.atan2(w.vy, Math.max(Math.abs(w.vx), 3));
        const relax = clamp(((Math.abs(w.vx) + 2) * h) / (ws.relaxation * (w.front ? ws.relaxFront : ws.relaxRear)), 0, 1);
        w.relaxedAngle = (w.relaxedAngle ?? 0) + (targetAngle - (w.relaxedAngle ?? 0)) * relax;
        const slipAngle = w.relaxedAngle;
        const sx = slipRatio / tyre.peakSlip;
        const sy = Math.tan(slipAngle) / Math.tan(tyre.peakAngle * ws.peakScale);
        const sMag = Math.hypot(sx, sy);
        const loadSens = clamp(1 - 0.07 * (w.load / (cornerMass * G) - 1), 0.75, 1.12); // (a loaded tyre grips less per kg: weight transfer costs grip)
        let fx = 0;
        let fy = 0;
        if (sMag > 1e-6) {
          // Wet, a tyre lets go more suddenly once it slides.
          const slide = tyre.slide * (1 - 0.18 * (this.wetness ?? 0));
          const f = w.mu * loadSens * w.load * tyreCurve(sMag, slide, tyre.falloff);
          fx = (f * sx * w.lonGrip) / sMag;
          fy = (-f * sy * w.latGrip) / sMag;
        }
        // A tyre cannot push harder than it takes to remove its own slip in this step.
        const fxMax = (Math.abs(w.omega * r - w.vx) * Iw) / (r * r * h);
        fx = clamp(fx, -fxMax, fxMax);
        const fyMax = (Math.abs(w.vy) * (w.load / G)) / dt;
        fy = clamp(fy, -fyMax, fyMax);
        w.fx = fx;
        w.fy = fy;
        w.slipRatio = slipRatio;
        w.slipAngle = slipAngle;
        w.fxSum += fx;
        w.fySum += fy;
        w.omega -= ((fx * r) / Iw) * h;
        const rollStep = ((s.rollingResistance * w.load * r) / Iw) * h;
        w.omega = Math.abs(w.omega) <= rollStep ? 0 : w.omega - Math.sign(w.omega) * rollStep;
      }
      // Engine and clutch.
      this.engine.integrate(this.engine.torque(throttle), h);
      if (ratio !== 0 && tr.coupling > 0.001) {
        const inOmega = ((WL.omega + WR.omega) / 2) * ratio;
        const Id = (2 * Iw) / (ratio * ratio);
        const want = (this.engine.omega - inOmega) / (1 / Ie + 1 / Id);
        const cap = s.clutchTorque * tr.coupling * h;
        const j = clamp(want, -cap, cap);
        this.engine.omega -= j / Ie;
        const each = (j * ratio * s.drivelineEfficiency) / 2;
        WL.omega += each / Iw;
        WR.omega += each / Iw;
        clutchTorqueSum += j / h;
        diffTorque = Math.abs((j / h) * ratio);
      } else {
        diffTorque = 0;
      }
      // Differential (on the driven axle). Open: the two wheels turn freely against each other. LSD:
      // a speed difference is resisted by preload plus a share of the drive torque. Welded: one axle.
      if (t.diff === 'welded') {
        const avg = (WL.omega + WR.omega) / 2;
        WL.omega = avg;
        WR.omega = avg;
      } else if (t.diff !== 'open') {
        const lockCap = (t.lsdPreload + t.lsdLock * diffTorque) * h;
        const jl = clamp(((WL.omega - WR.omega) * Iw) / 2, -lockCap, lockCap);
        WL.omega -= jl / Iw;
        WR.omega += jl / Iw;
      }
      // Brakes and handbrake: friction torque that cannot reverse the wheel.
      for (const w of this.wheels) {
        // Brake bias splits the same total braking between the axles.
        const bias = clamp(t.brakeBias ?? 0.68, 0.4, 0.85);
        const axleTotal = s.brakeTorqueFront + s.brakeTorqueRear;
        const fade = 1 - 0.4 * clamp(((this.brakeHeat ?? 0) - 0.55) / 0.45, 0, 1);
        let tb = brake * axleTotal * (w.front ? bias : 1 - bias) * fade;
        // ABS: release the foot brake on a wheel the moment it starts to lock (not the handbrake).
        if (tb > 0 && w.grounded && Math.abs(w.vx) > 2) {
          const slip = (w.omega * r - w.vx) / Math.abs(w.vx);
          if (slip * Math.sign(w.vx) < -0.14) tb *= 0.15;
        }
        if (!w.front) {
          let hb = hand * s.handbrakeTorque;
          // Race slicks never let go: the handbrake can slow the rears but not lock them (it
          // backs off the moment a wheel starts to slip, like ABS).
          if (tyre.noLock && hb > 0 && w.grounded && Math.abs(w.vx) > 0.5) {
            const slip = (w.omega * r - w.vx) / Math.abs(w.vx);
            if (slip * Math.sign(w.vx) < -0.06) hb = 0;
            else hb *= 0.35;
          }
          tb += hb;
        }
        if (tb <= 0) continue;
        const d = (tb / Iw) * h;
        w.omega = Math.abs(w.omega) <= d ? 0 : w.omega - Math.sign(w.omega) * d;
      }
      this.engine.checkStall(allowStall);
    }
    this.clutchTorque = clutchTorqueSum / SUBSTEPS;
    // Brake heat: hard braking warms the discs, and hot brakes fade. Moving air cools them.
    let brakePower = 0;
    for (const w of this.wheels) if (w.grounded) brakePower += brake * Math.abs(w.omega) * (w.front ? s.brakeTorqueFront : s.brakeTorqueRear);
    const cap = 1.6e6 * this.parts.brakeCapacity;
    this.brakeHeat = clamp((this.brakeHeat ?? 0) + (brakePower * dt) / cap - dt * (0.006 + 0.0012 * speed) * this.parts.brakeCapacity, 0, 1);

    // ---- Apply forces to the chassis ----
    for (const w of this.wheels) {
      w.angle += w.omega * dt;
      if (!w.grounded) continue;
      w.fx = w.fxSum / SUBSTEPS;
      w.fy = w.fySum / SUBSTEPS;
      // Standing water drags at the tyre ploughing through it: one side in a puddle tugs the car.
      const water = w.puddle ? -w.puddle * 5 * w.vx * Math.abs(w.vx) : 0;
      const f = add(add(scale(axisY, w.load), scale(w.fwd, w.fx + water)), scale(w.side, w.fy));
      b.addForceAtPoint({ x: f[0], y: f[1], z: f[2] }, { x: w.contact[0], y: w.contact[1], z: w.contact[2] }, true);
    }
    // Aero parts: downforce over each axle (grows with speed squared) and a little more drag.
    const tn = this.tune || {};
    const aeroKey = `${tn.frontLip}|${tn.wing}|${tn.diffuser}|${tn.widebody}`;
    if (aeroKey !== this.aeroKey) {
      this.aeroKey = aeroKey;
      this.aero = aeroOf(tn);
    }
    const aero = this.aero;
    const drag = 0.5 * AIR_DENSITY * (s.dragArea + aero.drag) * speed;
    b.addForce({ x: -drag * linvel[0], y: -drag * linvel[1], z: -drag * linvel[2] }, true);
    if (aero.front + aero.rear > 0 && this.wheels.some((w) => w.grounded)) {
      const q2 = 0.5 * AIR_DENSITY * speed * speed;
      const at = b.translation();
      const rq = b.rotation();
      for (const [cla, z] of [
        [aero.front, this.spec.frontAxleZ],
        [aero.rear, this.spec.rearAxleZ],
      ]) {
        if (!cla) continue;
        const pt = add([at.x, at.y, at.z], rotate(rq, [0, 0, z]));
        const f = scale(axisY, -q2 * cla);
        b.addForceAtPoint({ x: f[0], y: f[1], z: f[2] }, { x: pt[0], y: pt[1], z: pt[2] }, true);
      }
    }
    // Body pitch and roll settle (bushes, tyre sidewalls and dampers between them soak it up):
    // after a knock the car rocks once or twice and is still, instead of hopping on. Yaw is
    // left alone so slides are untouched.
    if (this.wheels.some((w) => w.grounded)) {
      const av = b.angvel();
      const ax = axisX;
      const az = axisZ;
      const pitch = av.x * ax[0] + av.y * ax[1] + av.z * ax[2];
      const roll = av.x * az[0] + av.y * az[1] + av.z * az[2];
      const I = this.spec.inertia;
      const tp = -pitch * I.x * 2.5;
      const tr = -roll * I.z * 2.5;
      b.addTorque({ x: ax[0] * tp + az[0] * tr, y: ax[1] * tp + az[1] * tr, z: ax[2] * tp + az[2] * tr }, true);
    }
  }
}
