// Motorcycle physics: a single-track (two-wheeler) model on a Rapier body.
//
// The bike steers by leaning. Your left / right buttons ask the rider for a lean angle; he gets
// there as fast as the bike can roll (quick at low speed, slower at speed, where the wheels act
// as gyroscopes). The front wheel is then steered (the countersteer and balance a real rider
// does without thinking) to the angle that holds that lean: a turn whose sideways pull balances
// gravity, tan(lean) = a_lat / g.
//
// Each tyre has its own grip from its own load, shared between braking or drive and cornering
// (a friction circle). Weight moves forward under braking and back under power, so the front
// lifts in a wheelie when the drive is strong enough. Push a tyre past its grip and:
//   front:  it washes out and the bike tucks in under you (a lowside);
//   rear:   it slides out; a big slide that snaps back to grip throws you over the top (a highside);
//   too much: the rear washes out completely, or you loop a wheelie: you go down.
// A crash is played out (the bike slides on its side, the rider tumbles) and then calls onCrashDone.
//
// It keeps the Vehicle's interface (body, engine, trans, wheels, speed, forwardSpeed, slideAngle,
// rpm, step, reset), so the rest of the game drives it like a car.
//
// Body space: +x left, +y up, +z forward. The body's origin sits H above the contact patch line,
// on the lean axis, so leaning swings it about the tyres' contact.

import RAPIER from '@dimforge/rapier3d-compat';
import { Engine, RAD_TO_RPM } from './engine.js';
import { Transmission } from './transmission.js';

const G = 9.81;
const H = 0.62; // body origin above the ground
const SUBSTEPS = 8;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// Peak tyre grip (friction) on dry asphalt for each compound in the tuning shop. Sport-bike tyres
// grip more than car tyres: about 46-55 degrees of lean before they let go.
export const BIKE_TYRES = { drift: 0.95, stock: 1.05, street: 1.15, semi: 1.28, race: 1.42 };
const PEAK_ANGLE = 0.09; // slip angle (rad) where a bike tyre grips hardest
const PEAK_SLIP = 0.1; // slip ratio for peak drive / braking
const SLIDE = 0.86; // grip left once fully sliding (it lets go gently: slides you can hold)

// Normalised tyre curve: rises to 1 at x = 1, then falls toward SLIDE.
function curve(x) {
  const a = Math.abs(x);
  if (a <= 1) return 2 * a - a * a;
  const e = a - 1;
  return SLIDE + (1 - SLIDE) * Math.exp(-e * e * 0.3);
}

// Quaternion helpers ({x,y,z,w} objects).
function qMul(a, b) {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}
const qAxis = (x, y, z, ang) => {
  const s = Math.sin(ang / 2);
  return { x: x * s, y: y * s, z: z * s, w: Math.cos(ang / 2) };
};
function rot(q, v) {
  const { x, y, z, w } = q;
  const ix = w * v[0] + y * v[2] - z * v[1];
  const iy = w * v[1] + z * v[0] - x * v[2];
  const iz = w * v[2] + x * v[1] - y * v[0];
  const iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}

export class Motorcycle {
  constructor(world, spec, tune, mode = 'manual') {
    this.isBike = true;
    this.world = world;
    this.spec = spec;
    this.partsSpec = spec;
    this.tune = tune;
    this.engine = new Engine(spec.engine);
    this.trans = new Transmission(spec, mode);
    this.steer = 0; // front wheel angle, + = left (as the cars)
    this.throttlePedal = 0;
    this.brakePedal = 0;
    this.launching = true;
    this.mountY = spec.wheelMountY;
    // A bike has two wheels; the game's effects expect four corners, so each wheel is listed
    // twice (the copy follows the original).
    const mk = (front) => ({
      x: 0,
      z: front ? spec.frontAxleZ : spec.rearAxleZ,
      front,
      left: true,
      omega: 0,
      angle: 0,
      steer: 0,
      compression: 0.04,
      load: 0,
      grounded: false,
      slipRatio: 0,
      slipAngle: 0,
      vx: 0,
      vy: 0,
      fx: 0,
      fy: 0,
      scrape: 0,
      puddle: 0,
      surface: 'asphalt',
      center: [0, 0, 0],
      contact: null,
      normal: [0, 1, 0],
    });
    const front = mk(true);
    const rear = mk(false);
    this.front = front;
    this.rear = rear;
    this.wheels = [front, { ...front, left: false }, rear, { ...rear, left: false }];
    this.#reset0();
    this.#createBody();
  }

  #reset0() {
    this.yaw = 0; // heading, + turns the nose toward +x (left)
    this.u = 0; // forward speed
    this.v = 0; // sideways speed, + = right
    this.r = 0; // yaw rate, + = turning right
    this.vy = 0;
    this.lean = 0; // + = leaning right
    this.riderX = 0;
    this.riderY = 0; // the rider's weight: + forward, - back
    this.airPitch = 0; // nose-up angle in the air
    this.airPitchRate = 0;
    this.leanRate = 0;
    this.pitch = 0; // the ground's slope under the bike (+ = nose down)
    this.dive = 0; // fork dive / squat (visual pitch)
    this.wheelie = 0; // nose-up angle about the rear contact
    this.stoppie = 0; // nose-down angle about the front contact (the rear in the air)
    this.stoppieRate = 0;
    this.hang = 0; // how far the rider hangs off (as lean it takes off the bike)
    this.axV = 0;
    this.wheelieRate = 0;
    this.ax = 0;
    this.airborne = false;
    this.tuck = 0; // how long the front has been washing out
    this.rearSlideMax = 0;
    this.rearSlideT = 0;
    this.lockT = 0;
    this.crash = null;
    this.lastVel = null;
    this.ground = null;
  }

  #createBody() {
    const s = this.spec;
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, 1, 0)
      .setCcdEnabled(true)
      .setGravityScale(0)
      .setAdditionalMassProperties(s.mass, { x: 0, y: 0, z: 0 }, s.inertia, { x: 0, y: 0, z: 0, w: 1 });
    this.body = this.world.createRigidBody(desc);
    // A slim box for the bike (it can lean to 55 degrees without it touching the road) and one
    // for the rider.
    const bike = RAPIER.ColliderDesc.cuboid(0.15, 0.3, 0.95).setTranslation(0, 0.08, 0).setDensity(0).setFriction(0.3).setRestitution(0.05);
    this.collider = this.world.createCollider(bike, this.body);
    const rider = RAPIER.ColliderDesc.cuboid(0.18, 0.25, 0.3).setTranslation(0, 0.62, -0.2).setDensity(0).setFriction(0.3);
    this.cabinCollider = this.world.createCollider(rider, this.body);
  }

  get mode() {
    return this.trans.mode;
  }

  setMode(mode) {
    this.trans.setMode(mode);
  }

  // The body's rotation: heading, then the ground's slope and the wheelie, then the lean.
  // The bike leans less than the bike-and-rider together: the rider hangs off the inside.
  #rotation(yaw = this.yaw, pitch = this.pitch + this.dive - this.wheelie + this.stoppie, lean = this.lean - this.hang) {
    return qMul(qMul(qAxis(0, 1, 0, yaw), qAxis(1, 0, 0, pitch)), qAxis(0, 0, 1, lean));
  }

  // Where the body's origin goes for a contact point (the middle of the wheelbase on the ground):
  // pivoting about the rear contact for a wheelie.
  // (a stoppie pivots about the front contact instead)
  #pivot() {
    return this.stoppie > 0 ? -this.spec.frontAxleZ : -this.spec.rearAxleZ;
  }

  #bodyPos(c, q) {
    const b = this.#pivot();
    const slope = rot(this.#rotation(this.yaw, this.pitch, 0), [0, 0, 1]);
    const o = rot(q, [0, H, b]);
    return [c[0] - slope[0] * b + o[0], c[1] - slope[1] * b + o[1], c[2] - slope[2] * b + o[2]];
  }

  #contactOf(p, q) {
    const b = this.#pivot();
    const slope = rot(this.#rotation(this.yaw, this.pitch, 0), [0, 0, 1]);
    const o = rot(q, [0, H, b]);
    return [p.x + slope[0] * b - o[0], p.y + slope[1] * b - o[1], p.z + slope[2] * b - o[2]];
  }

  reset(position, yaw) {
    this.#reset0();
    this.yaw = yaw;
    // A spawn pose is a car body's position (a little over the road): the tyres go on the road under it.
    const g = this.#groundAt(position[0], position[1] + 1, position[2]);
    this.contact = [position[0], g ? g.y : position[1] - 0.45, position[2]];
    const q = this.#rotation();
    const b = this.body;
    const bp = this.#bodyPos(this.contact, q);
    b.setTranslation({ x: bp[0], y: bp[1], z: bp[2] }, true);
    b.setRotation(q, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    b.resetForces(true);
    this.collider.setSensor(false);
    this.cabinCollider.setSensor(false);
    for (const w of this.wheels) {
      w.omega = 0;
      w.scrape = 0;
    }
    this.steer = 0;
    this.throttlePedal = this.brakePedal = 0;
    this.launching = true;
    this.engine.omega = this.spec.engine.idleRpm / RAD_TO_RPM;
    this.engine.running = true;
    this.trans.gear = this.trans.mode === 'auto' ? 1 : 0;
    this.trans.coupling = 1;
  }

  get forwardSpeed() {
    const v = this.body.linvel();
    return v.x * Math.sin(this.yaw) + v.z * Math.cos(this.yaw);
  }

  get speed() {
    const v = this.body.linvel();
    return Math.hypot(v.x, v.y, v.z);
  }

  // The rear's slide: angle between the heading and the way the bike is going (+ = sliding right).
  get slideAngle() {
    if (this.crash) return 0;
    // Only a real slide counts: the slip angle a tyre always runs in a corner doesn't.
    if (Math.abs(this.u) < 4) return 0;
    const a = this.rear.slipAngle;
    return Math.sign(a) * Math.max(0, Math.abs(a) - PEAK_ANGLE * 1.5);
  }

  get rpm() {
    return this.engine.rpm;
  }

  // Ground height (road and terrain only) under a point.
  #groundAt(x, yFrom, z) {
    this.groundOnly ??= (c) => {
      const body = c.parent();
      if (body && !body.isFixed()) return false;
      if (c.shapeType() === RAPIER.ShapeType.Cuboid) {
        const e = c.halfExtents();
        if (Math.min(e.x, e.z) <= 0.35) return false;
      }
      return true;
    };
    const ray = new RAPIER.Ray({ x, y: yFrom, z }, { x: 0, y: -1, z: 0 });
    const h = this.world.castRayAndGetNormal(ray, 6, true, undefined, undefined, undefined, this.body, this.groundOnly);
    if (!h) return null;
    return { y: yFrom - h.timeOfImpact, normal: [h.normal.x, h.normal.y, h.normal.z], collider: h.collider };
  }

  #grip(surface) {
    const t = this.tune || {};
    let mu = (BIKE_TYRES[t.tire] ?? BIKE_TYRES.street) * (this.weatherGrip ?? 1);
    if (this.wetness > 0 && surface !== 'grass' && surface !== 'gravel') mu *= 1 - 0.32 * this.wetness;
    if (surface === 'gravel') mu *= 0.55;
    if (surface === 'grass') mu *= 0.45;
    return mu;
  }

  // input: { throttle, brake, clutch, steer -1 (left) .. +1 (right) }
  step(dt, input) {
    const s = this.spec;
    const b = this.body;
    const bodyQ = b.rotation();
    const pos = b.translation();
    const vel = b.linvel();
    // Hit something solid (a rail, a wall, a car): a hard knock throws you off.
    if (this.lastVel && !this.crash) {
      const dv = Math.hypot(vel.x - this.lastVel[0], vel.z - this.lastVel[2]);
      if (dv > 7) this.#startCrash('hit');
    }
    if (this.crash) {
      this.#stepCrash(dt, input);
      return;
    }
    const c = this.#contactOf(pos, bodyQ);
    const fwdH = [Math.sin(this.yaw), 0, Math.cos(this.yaw)];
    const right = [-Math.cos(this.yaw), 0, Math.sin(this.yaw)];
    this.u = vel.x * fwdH[0] + vel.z * fwdH[2];
    this.v = vel.x * right[0] + vel.z * right[2];
    this.vy = vel.y;

    // ---- The ground under each wheel ----
    const a = s.frontAxleZ;
    const bR = -s.rearAxleZ;
    const L = a + bR;
    const gF = this.#groundAt(c[0] + fwdH[0] * a, c[1] + 1.2, c[2] + fwdH[2] * a);
    const gR = this.#groundAt(c[0] - fwdH[0] * bR, c[1] + 1.2, c[2] - fwdH[2] * bR);
    const gC = this.#groundAt(c[0], c[1] + 1.2, c[2]);
    const g = gC || gF || gR;
    let groundY = g ? g.y : -Infinity;
    if (gF && gR) groundY = gR.y + ((gF.y - gR.y) * bR) / L;
    const n = g ? g.normal : [0, 1, 0];
    const surface = g && this.surfaceOf ? this.surfaceOf(g.collider.handle) : 'asphalt';
    // Slope: how fast the ground rises under the bike as it moves.
    const vyGround = -(n[0] * vel.x + n[2] * vel.z) / Math.max(0.3, n[1]);
    // The suspension and tyres: a spring (with its preload: it sits level at rest) and damper
    // between the bike and the road. Over a crest it goes light and grips less; off a big one it
    // leaves the ground.
    const m = s.mass;
    const pen = c[1] === -Infinity ? -1 : groundY - c[1];
    const relV = this.vy - vyGround;
    const rest = (m * G) / s.suspK;
    let N = 0;
    if (pen > -rest) N = Math.max(0, m * G + s.suspK * pen - s.suspC * relV);
    const wasAir = this.airborne;
    this.airborne = N <= 0 && pen < -rest;
    if (wasAir && !this.airborne) {
      // Landing leaned over, too far nose- or tail-first for the ground, or very hard: you go down.
      // Matched to the landing's slope, the suspension soaks it up.
      const gp = gF && gR ? -Math.atan2(gF.y - gR.y, L) : 0;
      const off = this.pitch - gp; // + = nose down against the slope
      this.dive = clamp(-relV * 0.012, -0.08, 0.08);
      if (Math.abs(this.lean) > 0.8 || off > 0.5 || off < -0.7 || relV < -12) {
        this.contact = [c[0], groundY, c[2]];
        this.#startCrash('lowside');
        return;
      }
    }
    this.vy += (N / m - G) * dt;
    if (pen > 0.14) {
      // Bottomed out: it can't sink into the road.
      c[1] = groundY - 0.14;
      this.vy = Math.max(this.vy, vyGround);
    }
    this.load = N / (m * G); // 1 on a flat road; light over a crest, heavy in a dip
    if (gF && gR && !this.airborne) {
      const p0 = this.pitch;
      this.pitch += (-Math.atan2(gF.y - gR.y, L) - this.pitch) * Math.min(1, dt * 25);
      this.pitchRate = -(this.pitch - p0) / dt; // (nose-up rate: a kicker throws the nose up)
    }
    const grounded = !this.airborne;
    const mu = this.#grip(surface);
    const h = s.cogHeight;
    // (the tyres' carcass and the forks soak up the sharpest ripples: grip follows the load smoothed)
    this.loadF = (this.loadF ?? 1) + (this.load - (this.loadF ?? 1)) * Math.min(1, dt * 10);
    const loadK = clamp(this.airborne ? 0 : this.loadF, 0, 2.2);

    // ---- Pedals ----
    this.throttlePedal += clamp((input.throttle ? 1 : 0) - this.throttlePedal, -10 * dt, 5 * dt);
    this.brakePedal += clamp((input.brake ? 1 : 0) - this.brakePedal, -10 * dt, 5 * dt);

    // ---- The rider: the stick's left / right leans the bike, its up / down moves his weight ----
    const sp = Math.abs(this.u);
    const feel = this.steerFeel ?? 1;
    const steerIn = clamp(input.steer, -1, 1);
    const wy = clamp(input.rider?.y ?? 0, -1, 1); // + = weight forward, over the bars
    this.riderX = steerIn;
    this.riderY += (wy - (this.riderY ?? 0)) * Math.min(1, dt * 8);
    // His weight moves the centre of mass along the bike.
    const shift = this.riderY * 0.2;
    // The lean the stick asks for. The rider gets there by countersteering (below): a push on
    // the bars steers the front the other way for a moment, the tyres run out from under the bike
    // and it falls into the lean; then the front turns into the corner.
    let leanTarget = steerIn * s.maxLean;
    // Gas mid-corner stands the bike up and straightens the line (the drive pushes it upright and
    // the rider goes with it). Not at full lock: there he holds it down, and full gas spins the
    // rear and slides it out instead.
    {
      const hold = Math.abs(steerIn) ** 4;
      const gas = this.throttlePedal * clamp((this.u - 3) / 6, 0, 1);
      leanTarget *= 1 - 0.55 * gas * (1 - hold);
    }
    // Asking a light front for more than it has, he stands it up a little and runs wide.
    // (a rider feels the front getting light and keeps a little in hand)
    // (at full lock on the gas he holds it down regardless of the light front: the rear goes)
    const fullLockGas = Math.abs(steerIn) > 0.9 && this.throttlePedal > 0.5;
    const over = fullLockGas ? (this.rearOverPrev ?? 0) : (this.gripOverPrev ?? 0);
    if (over > 0.85) leanTarget = Math.sign(leanTarget) * Math.min(Math.abs(leanTarget), Math.atan((Math.abs(Math.tan(this.lean)) * 0.85) / over));
    const ctlRate = clamp(4.2 - 0.05 * sp, 2.2, 4.2) * Math.sqrt(feel);
    // How hard the tyres can stop a roll at the lean he's heading for: what's left of their grip
    // there after holding the lean. He starts easing off early enough to stop on it.
    const tgtAbs = Math.min(Math.abs(leanTarget), 1.2);
    const stopRoll = Math.max(4, (m * h * G * (mu * 0.85 * Math.cos(tgtAbs) - Math.sin(tgtAbs))) / s.rollInertia);
    // He hangs off the inside as the bike leans: the bike stays more upright for the same turn.
    this.hang += (clamp(this.lean / 0.6, -1, 1) * s.hangOff - this.hang) * Math.min(1, dt * 4);

    // ---- Drivetrain and tyres, sub-stepped ----
    const tr = this.trans;
    const ratio = tr.ratio();
    const rr = s.rearRadius;
    const rf = s.frontRadius;
    const Ir = s.rearWheelInertia;
    const Ie = s.engine.inertia;
    if (sp < 0.6) this.launching = true;
    else if (sp > 4) this.launching = false;
    tr.update(dt, input, { engineRpm: this.engine.rpm, inputRpm: this.rear.omega * ratio * RAD_TO_RPM });
    // Pulling away with the clutch worked for you: it slips with the revs held up near the torque,
    // as a rider would, instead of dropping in at idle and bogging the engine.
    if (tr.mode !== 'manual' && tr.gear === 1 && this.u < 10 && this.throttlePedal > 0.15) {
      const k = clamp((this.engine.rpm - 4500) / 4000, 0, 1);
      tr.coupling = Math.min(tr.coupling, 0.04 + 0.96 * k * k * (3 - 2 * k));
      // (fed in smoothly: never more than the engine's own torque, so the spinning crank isn't
      // dumped into the tyre)
      tr.coupling = Math.min(tr.coupling, (this.engine.fullTorque(this.engine.rpm) * 1.05) / s.clutchTorque);
    }
    const allowStall = tr.mode === 'manual' && this.launching;
    const throttle = tr.throttleCut ? 0 : this.throttlePedal;
    const brake = this.brakePedal;
    const hs = dt / SUBSTEPS;
    const tanL = Math.tan(this.lean);
    const kMax = Math.tan(s.maxSteer) / L;
    let fyF = 0;
    let fyR = 0;
    let fxF = 0;
    let fxR = 0;
    let aF = 0;
    let aR = 0;
    let srR = 0;
    let frontOver = 0;
    let rearOver = 0;
    let ayAvg = 0;
    let axAvg = 0;
    for (let k = 0; k < SUBSTEPS; k++) {
      const u = this.u;
      const uA = Math.max(Math.abs(u), 1);
      // Loads: weight moves back under drive, forward under braking; all of it on the rear in a wheelie.
      let nF = m * ((G * (bR + shift)) / L - (this.ax * h) / L);
      let nR = m * ((G * (a - shift)) / L + (this.ax * h) / L);
      if (this.wheelie > 0.002) {
        nF = 0;
        nR = m * G;
      }
      if (this.stoppie > 0.002) {
        nF = m * G;
        nR = 0;
      }
      nF = grounded ? Math.max(0, nF) * loadK : 0;
      nR = grounded ? Math.max(0, nR) * loadK : 0;
      const capF = mu * nF;
      const capR = mu * nR;
      // The turn this lean balances (tan(lean) = v^2 / (r g)).
      // (the front steers into a fall as it starts, not only once it has happened: it leads the
      // roll a little)
      const tanNow = Math.tan(clamp(this.lean + this.leanRate * 0.14, -1.3, 1.3));
      const kappa = clamp((G * tanNow) / Math.max(u * u, 0.25), -kMax, kMax);
      const ayNeed = kappa * u * u;
      const fNeedF = (m * ayNeed * (bR + shift)) / L;
      const xF = capF > 1 ? Math.min(1, Math.abs(fNeedF) / capF) : 1;
      const alphaFNeed = Math.sign(fNeedF) * PEAK_ANGLE * (1 - Math.sqrt(1 - xF));
      // Asking more of the front than it has: the lean can't be held, the front washes out.
      if (capF > 1 && u > 3) {
        const holdF = (m * G * Math.abs(Math.tan(this.lean)) * (bR + shift)) / L; // (to hold this lean)
        frontOver = Math.max(frontOver, Math.hypot(holdF, brake * s.frontBrakeForce) / capF);
        if (capR > 1) {
          const holdR = (m * G * Math.abs(Math.tan(this.lean)) * (a - shift)) / L;
          // (cornering only: on the gas the rear may slide, and that's his to play with)
          rearOver = Math.max(rearOver, holdR / capR);
        }
      }
      aR = -Math.atan2(this.v - bR * this.r, uA);
      // The front: trail steers it into the lean (a bike falling left steers left, putting the
      // tyres back under it, just a touch more than balance so it stands itself up), and the
      // rider's push on the bars adds the countersteer. At speed that push is tiny.
      // (and when the rear steps out further than the turn needs, the front follows the slide
      // round: the countersteer that catches it)
      const xR = capR > 1 ? Math.min(1, Math.abs((m * ayNeed * (a - shift)) / L) / capR) : 1;
      const aRNeed = Math.sign(kappa) * PEAK_ANGLE * (1 - Math.sqrt(1 - xR));
      const slideOut = clamp(aR - aRNeed, -0.6, 0.6);
      const selfSteer = (Math.atan(L * kappa) + alphaFNeed - aRNeed) * 1.03 - slideOut * 1.6;
      // (he rolls it at a pace the tyres can catch: quick at low speed, gentler at speed)
      const err = leanTarget - this.lean;
      // (rolling further in, near the front's limit, he goes gently: there's no grip left to stop
      // a fast roll with)
      const inward = Math.sign(err) === Math.sign(this.lean);
      const margin = inward ? clamp((1.05 - (this.gripOverPrev ?? 0)) / 0.25, 0.25, 1) : 1;
      const rateWant = Math.sign(err) * Math.min(ctlRate * margin, Math.sqrt(2 * stopRoll * Math.abs(err)), Math.abs(err) * 12);
      const want = (rateWant - this.leanRate) * 20;
      const uC = Math.max(Math.abs(u), 3);
      // (at a crawl there's no countersteering: he just turns the bars where he wants to go)
      const bars = clamp((-1.6 * (s.rollInertia * L * want)) / (m * h * uC * uC), -0.3, 0.3) * clamp((Math.abs(u) - 2) / 3, 0, 1);
      let delta = clamp(selfSteer + bars, -s.maxSteer, s.maxSteer);
      // Steering the front past the angle where it grips hardest only makes it slide: the front
      // goes light in the bars and won't turn further (the rider feels that and stops there).
      const travelF = Math.atan2(this.v + a * this.r, uA);
      if (Math.abs(u) > 3) delta = travelF + clamp(delta - travelF, -PEAK_ANGLE * 1.1, PEAK_ANGLE * 1.1);
      this.delta = delta;
      aF = delta - travelF;
      // Front: braking and cornering share its grip.
      const brakeF = brake * s.frontBrakeForce * (u > 0.3 ? 1 : 0);
      let fyPure = capF * curve(aF / PEAK_ANGLE) * Math.sign(aF);
      const useF = capF > 1 ? Math.hypot(brakeF, fyPure) / capF : 0;
      fxF = -brakeF;
      if (useF > 1) {
        // Over the limit: the front slides (a locked or washing-out front).
        const sc = (SLIDE + 0.08) / useF;
        fxF *= sc;
        fyPure *= sc;
        frontOver = Math.max(frontOver, useF);
      }
      fyF = fyPure;
      // Rear: the drive (or engine braking / rear brake) and cornering share its grip.
      const ground = Math.max(Math.abs(u), 2);
      srR = (this.rear.omega * rr - u) / ground;
      // (leaned over, the rear rides on the edge of its tread: it takes less drive before it
      // spins up and steps out)
      const edge = 1 - 0.6 * Math.abs(Math.sin(this.lean));
      const sx = srR > 0 ? srR / PEAK_SLIP / edge : srR / PEAK_SLIP;
      const sy = Math.tan(aR) / Math.tan(PEAK_ANGLE);
      const sm = Math.hypot(sx, sy);
      if (sm > 1e-6 && capR > 0) {
        const f = capR * curve(sm);
        fxR = (f * sx) / sm;
        fyR = (f * sy) / sm;
        if (fxR > 0) fxR *= edge; // (and gives less drive once it does)
      } else fxR = fyR = 0;
      // A tyre cannot push harder than it takes to stop its own slip in this sub-step.
      const fxMax = (Math.abs(this.rear.omega * rr - u) * Ir) / (rr * rr * hs);
      fxR = clamp(fxR, -fxMax, fxMax);
      this.rear.omega -= ((fxR * rr) / Ir) * hs;
      // Engine and clutch.
      this.engine.integrate(this.engine.torque(throttle), hs);
      if (ratio !== 0 && tr.coupling > 0.001) {
        const inOmega = this.rear.omega * ratio;
        const Id = Ir / (ratio * ratio);
        const want = (this.engine.omega - inOmega) / (1 / Ie + 1 / Id);
        const cap = s.clutchTorque * tr.coupling * hs;
        const j = clamp(want, -cap, cap);
        this.engine.omega -= j / Ie;
        this.rear.omega += (j * ratio * 0.92) / Ir;
      }
      // Rear brake: the rider keeps it short of locking.
      const rb = Math.min(brake * s.rearBrakeTorque, 0.75 * capR * rr);
      if (rb > 0) {
        const d = (rb / Ir) * hs;
        this.rear.omega = Math.abs(this.rear.omega) <= d ? 0 : this.rear.omega - Math.sign(this.rear.omega) * d;
      }
      this.engine.checkStall(allowStall);
      // The bike: single-track dynamics in its own frame.
      const drag = 0.5 * 1.2 * s.dragArea * u * Math.abs(u) + (grounded ? s.rollingResistance * m * G * Math.sign(u) : 0);
      const cd = Math.cos(delta);
      const sd = Math.sin(delta);
      const fxB = fxR + fxF * cd - fyF * sd - drag;
      const fyB = fyR + fyF * cd + fxF * sd;
      const mz = a * (fyF * cd + fxF * sd) - bR * fyR;
      const du = fxB / m + this.v * this.r;
      // Slow: the bike just follows its front wheel (the tyres can't slip much at walking pace).
      const dyn = clamp((Math.abs(u) - 1.5) / 3, 0, 1);
      let dv = fyB / m - u * this.r;
      let dr = mz / s.inertia.y;
      if (!grounded) {
        dv = 0;
        dr = -this.r * 0.5;
      }
      this.u += du * hs;
      if (grounded && Math.abs(this.u) < 0.05 && brake > 0.1) this.u = 0;
      const rKin = (u * Math.tan(delta)) / L;
      if (grounded) {
        this.v = (this.v + dv * hs) * dyn;
        this.r = dyn * (this.r + dr * hs) + (1 - dyn) * rKin;
      } else this.r += dr * hs;
      ayAvg += fyB / m / SUBSTEPS;
      // Roll: gravity tips the leaned bike further over, the tyres' sideways push stands it up.
      // Moving, that balance (and the rider's countersteer) leans it; at a crawl the rider
      // balances it himself (feet down), and in the air he can only twist it a little.
      {
        const dynR = grounded ? clamp((Math.abs(u) - 2) / 3, 0, 1) : 0;
        let phys = (m * h * (G * Math.sin(this.lean) - (fyB / m) * Math.cos(this.lean))) / s.rollInertia - 0.6 * this.leanRate;
        // A front that's pushing off the brakes (light on the gas, or asked for too much lean):
        // the rider holds the bike up with his weight and lets it run wide, rather than it
        // falling in. On the brakes there's no saving it: that's a tuck.
        if (brake < 0.3 && frontOver > 0.97 && Math.abs(u) > 3 && Math.sign(phys) === Math.sign(this.lean)) phys = clamp(want, -6, 6);
        const wl = grounded ? 7 : 3;
        const slow = wl * wl * ((grounded ? 0.25 : 1) * leanTarget - this.lean) - 2 * 0.9 * wl * this.leanRate;
        // The rider throwing his body across from one side to the other (body English) rolls
        // the bike too, without waiting on the tyres: what makes a quick flick possible.
        // (but with the front tucking under hard braking, nothing he does with his body saves it)
        const body = brake > 0.3 && frontOver > 1.02 ? 0 : clamp(want * 0.6, -8, 8) * dynR;
        this.leanRate += (dynR * phys + (1 - dynR) * slow + body) * hs;
        this.lean += this.leanRate * hs;
      }
      axAvg += fxB / m / SUBSTEPS;
      // Weight moves as the bike pitches on its suspension: it takes a moment (a grabbed brake
      // asks the front for grip before the weight has got there; squeeze it on).
      {
        const wp = 16;
        this.axV += (wp * wp * (fxB / m - this.ax) - 2 * 0.65 * wp * this.axV) * hs;
        this.ax += this.axV * hs;
      }
    }
    // Gravity along a slope (the ground's height carries the climb; this is its pull on speed).
    if (grounded) this.u -= G * Math.sin(-this.pitch) * dt;

    // ---- Wheelie: the drive lifting the front about the rear contact ----
    {
      const th = this.wheelie;
      const bW = bR + this.riderY * 0.2; // (weight back: up it comes; forward: it stays down)
      const ycog = bW * Math.sin(th) + h * Math.cos(th);
      const xcog = bW * Math.cos(th) - h * Math.sin(th);
      const Ip = s.pitchInertia + m * (bR * bR + h * h);
      const tq = grounded ? fxR * ycog - m * G * xcog : 0;
      if (th > 0 || tq > 0) {
        this.wheelieRate += (tq / Ip) * dt;
        this.wheelie += this.wheelieRate * dt;
        if (this.wheelie <= 0) {
          this.wheelie = 0;
          this.wheelieRate = 0;
        }
        if (this.wheelie > 1.15) {
          this.#startCrash('loop');
          return;
        }
      }
    }

    // ---- In the air: the rider's weight pitches the bike, and so do the wheels: gas spins the
    // rear up and lifts the nose, the brake stops it and drops the nose ----
    if (this.airborne) {
      if (!this.wasAirborne) {
        this.airPitch = -this.pitch + this.wheelie;
        this.airPitchRate = this.wheelieRate + (this.pitchRate ?? 0);
        this.wheelie = 0;
        this.wheelieRate = 0;
      }
      const spin = clamp((this.rear.omega - (this.lastRearOmega ?? this.rear.omega)) / dt / 60, -1, 1);
      this.airPitchRate += (-this.riderY * 2.6 + spin * 1.6 - brake * (Math.abs(this.rear.omega) > 2 ? 2.2 : 0)) * dt;
      this.airPitchRate *= 1 - Math.min(1, dt * 0.4);
      this.airPitch += this.airPitchRate * dt;
      this.pitch = -this.airPitch;
    }
    this.wasAirborne = this.airborne;
    this.lastRearOmega = this.rear.omega;

    this.frontOverPrev = frontOver;
    this.gripOverPrev = Math.max(frontOver, rearOver);
    this.rearOverPrev = rearOver;

    // ---- Stoppie: hard braking lifting the rear about the front contact (weight forward helps) ----
    {
      const th = this.stoppie;
      const aW = a - this.riderY * 0.2;
      const ycog = aW * Math.sin(th) + h * Math.cos(th);
      const xcog = aW * Math.cos(th) - h * Math.sin(th);
      const Ip = s.pitchInertia + m * (aW * aW + h * h);
      const tq = grounded && this.wheelie === 0 ? -(fxF + fxR) * ycog - m * G * xcog : -m * G * xcog;
      if (th > 0 || tq > 0) {
        this.stoppieRate += (tq / Ip) * dt;
        this.stoppie += this.stoppieRate * dt;
        if (this.stoppie <= 0) {
          this.stoppie = 0;
          this.stoppieRate = 0;
        }
        if (this.stoppie > 0.9) {
          this.#startCrash('endo');
          return;
        }
      }
    }

    // ---- Over the limit: crashes ----
    const ayWant = G * tanL;
    if (grounded && frontOver > 1.02 && sp > 3) {
      if (brake > 0.25 && Math.abs(this.lean) > 0.35) {
        // Hard on the brakes, leaned well over: the front tucks; let off or stand it up in time
        // and you save it.
        this.tuck += dt * 0.9;
        this.lean += Math.sign(this.lean) * this.tuck * 1.5 * dt;
      } else {
        // Asking a light front (on the throttle, or just too much lean) for more than it has: you
        // run wide as the bike stands itself up a little; keep forcing it and the front goes.
        // (a front gone light from the drive just won't turn: no tuck from that)
        if (frontOver > 1.4 && this.throttlePedal < 0.5) this.tuck += dt * Math.min(1, (frontOver - 1.4) * 1.5);
      }
    } else this.tuck = Math.max(0, this.tuck - dt * 1.5);
    if (this.tuck > 0.4) {
      this.#startCrash('lowside');
      return;
    }
    const slideR = Math.abs(aR);
    if (grounded && sp > 6) {
      if (slideR > 0.12) {
        this.rearSlideMax = Math.max(this.rearSlideMax, slideR);
        this.rearSlideT = 0.35;
      } else if (this.rearSlideT > 0) {
        this.rearSlideT -= dt;
        // A big slide snapping back to grip, off the throttle: the rear bites and flicks you off.
        if (this.rearSlideMax > 0.7 && slideR < 0.06 && this.throttlePedal < 0.2 && sp > 16) {
          this.#startCrash('highside');
          return;
        }
      } else this.rearSlideMax = 0;
      if (slideR > 1.0) {
        this.#startCrash('lowside');
        return;
      }
    }
    if (Math.abs(this.lean) > s.maxLean + 0.35) {
      this.#startCrash('lowside');
      return;
    }

    // ---- Move the bike ----
    this.yaw -= this.r * dt;
    // Fork dive and squat (visual).
    const diveTo = clamp(-this.ax * 0.007, -0.03, 0.045);
    this.dive += (diveTo - this.dive) * Math.min(1, dt * 10);
    const fw = [Math.sin(this.yaw), 0, Math.cos(this.yaw)];
    const rt = [-Math.cos(this.yaw), 0, Math.sin(this.yaw)];
    const nv = [fw[0] * this.u + rt[0] * this.v, this.vy, fw[2] * this.u + rt[2] * this.v];
    const q = this.#rotation();
    this.contact = c;
    const bp = this.#bodyPos(c, q);
    b.setTranslation({ x: bp[0], y: bp[1], z: bp[2] }, true);
    b.setRotation(q, true);
    b.setLinvel({ x: nv[0], y: nv[1], z: nv[2] }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.lastVel = nv;

    // ---- The wheels, for the effects and the model ----
    this.steer = -(this.delta ?? 0) * 0.6; // (shown a little less: real bars barely move at speed)
    this.front.omega = this.u / rf;
    if (frontOver > 1.2 && brake > 0.5) this.front.omega = 0;
    for (const w of [this.front, this.rear]) {
      w.angle += w.omega * dt;
      w.grounded = grounded && !(w.front && this.wheelie > 0.01);
      w.surface = surface;
      const lf = this.wheelie > 0.002 ? 0 : clamp(m * ((G * bR) / L - (this.ax * h) / L), 0, m * G);
      w.load = grounded ? (w.front ? lf : m * G - lf) : 0;
      w.vx = this.u;
      w.vy = w.front ? 0 : -this.v + bR * this.r;
      w.fx = w.front ? fxF : fxR;
      w.fy = w.front ? fyF : fyR;
      w.slipAngle = w.front ? aF : aR;
      w.slipRatio = w.front ? (frontOver > 1.2 && brake > 0.5 ? -1 : 0) : srR;
      const z = w.front ? a : -bR;
      const cp = [c[0] + fw[0] * z, c[1], c[2] + fw[2] * z];
      w.contact = w.grounded ? cp : null;
      w.center = [cp[0], cp[1] + (w.front ? rf : rr), cp[2]];
      w.scrape = 0;
    }
    // The rear's slip shows on the "smoke" maths as wheelspin (omega * 0.3 against vx).
    this.rear.vx = this.u * (0.3 / rr);
    Object.assign(this.wheels[1], this.front, { left: false });
    Object.assign(this.wheels[3], this.rear, { left: false });
    this.ay = ayAvg;
    this.ayWant = ayWant;
  }

  // ---- Crashing ----
  #startCrash(kind) {
    const b = this.body;
    const p = b.translation();
    const v = b.linvel();
    const side = Math.sign(this.lean) || 1; // + = right
    const rt = [-Math.cos(this.yaw), 0, Math.sin(this.yaw)];
    const fw = [Math.sin(this.yaw), 0, Math.cos(this.yaw)];
    // A highside throws the rider up and over the outside; a lowside lets him slide off the inside.
    const outward = kind === 'highside' ? -side : side;
    const spd = Math.hypot(v.x, v.z);
    this.crash = {
      kind,
      t: 0,
      side: kind === 'highside' ? -side : side, // which way the bike ends up lying
      bikeVel: [v.x, 0, v.z],
      spin: (Math.random() - 0.5) * 2.5,
      lean: this.lean,
      rider: {
        p: [p.x, p.y + 0.4, p.z],
        v: [
          v.x + rt[0] * outward * (kind === 'highside' ? 3.5 : 1),
          kind === 'highside' ? 4.5 + spd * 0.06 : kind === 'loop' ? 2 : 1,
          v.z + rt[2] * outward * (kind === 'highside' ? 3.5 : 1),
        ],
        ang: [0, Math.atan2(fw[0], fw[2]), 0],
        spinV: [kind === 'loop' ? -6 : 3 + Math.random() * 4, (Math.random() - 0.5) * 4, outward * (4 + Math.random() * 4)],
        grounded: false,
      },
    };
    this.wheelie = Math.min(this.wheelie, 0.6);
    this.stoppie = Math.min(this.stoppie, 0.6);
    this.hang = 0;
    this.throttlePedal = 0;
    this.trans.coupling = 0;
    // Down on its side it no longer collides (it would fight the road); the rails still push it.
    this.collider.setSensor(true);
    this.cabinCollider.setSensor(true);
    this.onCrash?.(kind);
  }

  #stepCrash(dt) {
    const cr = this.crash;
    cr.t += dt;
    const b = this.body;
    const v = b.linvel();
    const p = b.translation();
    // The bike: down on its side, sliding on its fairing and spinning slowly.
    const vh = [v.x, v.z];
    const sp = Math.hypot(vh[0], vh[1]);
    const decel = 4.6 * dt; // plastic and metal on asphalt: about half a g
    const k = sp > decel ? (sp - decel) / sp : 0;
    cr.spin *= 1 - Math.min(1, dt * 0.8);
    this.yaw += cr.spin * dt;
    const lieTo = cr.side * 1.45;
    this.lean += clamp(lieTo - this.lean, -dt * 5, dt * 5);
    this.wheelie += (0 - this.wheelie) * Math.min(1, dt * 4);
    this.dive = 0;
    const g = this.#groundAt(p.x, p.y + 1.5, p.z);
    // The contact from where the body is now (so a rail's push is kept), on the ground.
    const c = this.#contactOf(p, b.rotation());
    if (g) c[1] = g.y;
    const q = this.#rotation();
    this.contact = c;
    const bp = this.#bodyPos(c, q);
    b.setTranslation({ x: bp[0], y: bp[1] + 0.06, z: bp[2] }, true);
    b.setRotation(q, true);
    b.setLinvel({ x: vh[0] * k, y: 0, z: vh[1] * k }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.lastVel = null;
    this.u = 0;
    this.engine.integrate(this.engine.torque(0), dt);
    this.engine.checkStall(false);
    for (const w of [this.front, this.rear]) {
      w.omega *= 1 - Math.min(1, dt * 1.5);
      w.angle += w.omega * dt;
      w.grounded = false;
      w.load = 0;
      w.slipRatio = w.slipAngle = 0;
      w.vx = w.vy = 0;
      w.scrape = sp > 2 && Math.abs(this.lean) > 1 ? 0.02 : 0;
    }
    Object.assign(this.wheels[1], this.front, { left: false });
    Object.assign(this.wheels[3], this.rear, { left: false });
    // The rider: thrown, tumbling, then sliding to a stop.
    const r = cr.rider;
    r.v[1] -= G * dt;
    for (let i = 0; i < 3; i++) r.p[i] += r.v[i] * dt;
    for (let i = 0; i < 3; i++) r.ang[i] += r.spinV[i] * dt;
    const rg = this.#groundAt(r.p[0], r.p[1] + 1.5, r.p[2]);
    const floor = (rg ? rg.y : r.p[1] - 1) + 0.18;
    if (r.p[1] < floor) {
      r.p[1] = floor;
      if (r.v[1] < -1.5) r.v[1] *= -0.3;
      else r.v[1] = 0;
      const rs = Math.hypot(r.v[0], r.v[2]);
      const rd = 6 * dt;
      const rk = rs > rd ? (rs - rd) / rs : 0;
      r.v[0] *= rk;
      r.v[2] *= rk;
      for (let i = 0; i < 3; i++) r.spinV[i] *= 1 - Math.min(1, dt * 3);
      // Lying flat once he's stopped rolling.
      r.ang[0] += (Math.round(r.ang[0] / Math.PI) * Math.PI + Math.PI / 2 - r.ang[0]) * Math.min(1, dt * 2) * (rs < 2 ? 1 : 0);
      r.grounded = true;
    }
    if (cr.t > 3.6 && !cr.done) {
      cr.done = true;
      this.onCrashDone?.();
    }
  }
}
