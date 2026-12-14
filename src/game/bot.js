// The rival driver for battles. It drives a real car through the same physics as you, looking
// ahead along the road to brake for corners and steering after a point in front of it.
//
// Aggressive: it takes the inside of corners, and when you close up behind it moves across to
// cover your line. Beatable: it corners at a bit less grip than your car can reach (most of all in
// hairpins), so you can out-brake it or get a better exit, and once your nose is alongside it
// gives you room instead of pushing you off.

const G = 9.81;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export class BotDriver {
  constructor(road, { grip = 1.08, hairpinGrip = 0.86, brake = 7, topSpeed = 42, drift = false } = {}) {
    // drift: it hangs the tail out a little through the corners where that makes sense (medium
    // and tight bends taken with some speed), the way a touge driver would in a tandem.
    this.drift = drift;
    this.dState = 'grip'; // 'grip' | 'kick' | 'hold'
    this.dTimer = 0;
    this.dSign = 0;
    this.road = road;
    this.grip = grip; // lateral g it is willing to use in normal corners
    this.hairpinGrip = hairpinGrip; // and in tight ones
    this.brake = brake; // m/s^2 it plans to brake at
    this.topSpeed = topSpeed;
    this.line = 0; // current lateral target (m, + = left)
    this.hint = 0;
    this.gripScale = 1; // the tyres it's on, against the street tyres it was tuned on
    this.push = 1; // how hard it's pushing (a leader with you on its bumper digs deeper)
    this.lane = null; // set (m, + = left): it keeps to that lane instead of the racing line
    // Touge technique (a street driver racing you flat out): trail braking into corners, a late
    // apex in hairpins, and a feint (a flick the other way) to swing a rear-drive car in.
    this.touge = false;
    this.trail = 0; // how much brake it's carrying into the corner
    this.flick = null; // { t, sign } while flicking
    this.flickedAt = -1; // the road index of the bend it last flicked into
    this.#racingLine();
  }

  // The racing line: the smoothest path down the whole road (outside, clip the inside, out wide
  // again), found by pulling every point toward the middle of its neighbours (an elastic band)
  // within the road edges. Its curvature, much gentler than the road's, sets the corner speeds.
  #racingLine() {
    const road = this.road;
    const n = road.count;
    const half = road.w.HALF - 1.0;
    const cx = new Float64Array(n);
    const cz = new Float64Array(n);
    const nx = new Float64Array(n);
    const nz = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const [x, , z] = road.pointAt(i, 0);
      cx[i] = x;
      cz[i] = z;
      nx[i] = Math.cos(road.heading[i]);
      nz[i] = -Math.sin(road.heading[i]);
    }
    const l = new Float64Array(n);
    for (const [k, iters] of [
      [14, 60],
      [8, 60],
      [4, 80],
    ]) {
      for (let it = 0; it < iters; it++) {
        for (let i = k; i < n - k; i++) {
          const mx = (cx[i - k] + nx[i - k] * l[i - k] + cx[i + k] + nx[i + k] * l[i + k]) / 2;
          const mz = (cz[i - k] + nz[i - k] * l[i - k] + cz[i + k] + nz[i + k] * l[i + k]) / 2;
          const want = (mx - cx[i]) * nx[i] + (mz - cz[i]) * nz[i];
          l[i] = clamp(l[i] + (want - l[i]) * 0.6, -half, half);
        }
      }
    }
    // Curvature of the line (signed like the road's: + turns left), from three points 10 m apart,
    // then smoothed (a polyline's corners would read as spikes).
    const raw = new Float32Array(n);
    const kL = new Float32Array(n);
    for (let i = 5; i < n - 5; i++) {
      const ax = cx[i - 5] + nx[i - 5] * l[i - 5], az = cz[i - 5] + nz[i - 5] * l[i - 5];
      const bx = cx[i] + nx[i] * l[i], bz = cz[i] + nz[i] * l[i];
      const qx = cx[i + 5] + nx[i + 5] * l[i + 5], qz = cz[i + 5] + nz[i + 5] * l[i + 5];
      const cross = (bx - ax) * (qz - bz) - (bz - az) * (qx - bx);
      const d1 = Math.hypot(bx - ax, bz - az), d2 = Math.hypot(qx - bx, qz - bz), d3 = Math.hypot(qx - ax, qz - az);
      raw[i] = (-2 * cross) / Math.max(1e-6, d1 * d2 * d3);
    }
    for (let i = 0; i < n; i++) {
      let sum = 0;
      let c = 0;
      for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++, c++) sum += raw[j];
      kL[i] = sum / c;
    }
    // (Sign check against the road: where the road bends hard, the line bends the same way.)
    let agree = 0;
    for (let i = 0; i < n; i++) agree += Math.sign(kL[i]) * Math.sign(road.kappa[i]) * Math.abs(road.kappa[i]);
    if (agree < 0) for (let i = 0; i < n; i++) kL[i] = -kL[i];
    this.rl = Float32Array.from(l);
    this.rk = kL;
  }

  // Corner speed the bot allows at sample j. (On the narrow roads there is no room to run wide,
  // so it keeps well inside the car's grip.)
  #cornerSpeed(j) {
    // The racing line's bend (never quite straighter than a third of the road's: the line is an
    // estimate and the car isn't exactly on it).
    const k = Math.max(Math.abs(this.rk[j]), Math.abs(this.road.kappa[j]) * 0.5);
    if (k < 1e-4) return this.topSpeed;
    const g = (k > 1 / 18 ? this.hairpinGrip : this.grip) * this.push * this.gripScale;
    return Math.min(this.topSpeed, Math.sqrt((g * G) / k));
  }

  // vehicle: the bot's Vehicle; q: its road query { index, lateral, s }; rival: the player's road
  // query or null. Returns a driving input.
  drive(vehicle, q, rival) {
    const out = this.#driveRaw(vehicle, q, rival);
    // Never the rails: past the edge of the tarmac and still heading out, ease it back in.
    const edge = this.road.w.HALF - 0.25;
    const over = Math.abs(q.lateral) - edge;
    const outward = Math.sign(q.lateral); // + : toward the left edge
    const vel = vehicle.body.linvel();
    const h = this.road.heading[q.index];
    const latVel = vel.x * Math.cos(h) - vel.z * Math.sin(h); // + : moving left
    if (over > 0 && latVel * outward > 0.3) {
      return { ...out, throttle: over > 0.4 ? Math.min(out.throttle, 0.4) : out.throttle, steer: clamp(out.steer + outward * Math.min(0.5, over * 1.2), -1, 1) };
    }
    return out;
  }

  #driveRaw(vehicle, q, rival) {
    const road = this.road;
    const v = Math.max(0, vehicle.forwardSpeed);
    // Fastest speed that still lets it brake down to every corner ahead in time.
    let target = this.topSpeed;
    for (let j = q.index; j < Math.min(road.count - 1, q.index + 140); j += 2) {
      const d = (j - q.index) * 2;
      const vc = this.#cornerSpeed(j);
      target = Math.min(target, Math.sqrt(vc * vc + 2 * this.brake * this.gripScale * d));
    }
    // Racing line: the precomputed smooth line, a couple of metres ahead.
    const half = road.w.HALF - 0.95;
    // Late apex in hairpins: it holds wide longer and turns in later, so it's straight and on the
    // power sooner on the way out (the racing line, taken a few metres later).
    let li = q.index + 2;
    if (this.touge) {
      const kh = this.#bendAhead(q, 0, 14);
      if (Math.abs(kh) > 1 / 28) li -= 4;
    }
    let line = this.lane != null ? this.lane : clamp(this.rl[clamp(li, 0, road.count - 1)], -half, half);
    // Defend, fairly. With you close behind (not yet overlapping) it covers the inside of the
    // next bend, the way you'd have to come past, so overtaking is hard. Once your car overlaps
    // its car it never moves toward you: it holds its line or makes room (a car's width).
    let overlap = false;
    if (rival) {
      const gap = rival.s - q.s; // < 0: you're behind it
      overlap = Math.abs(gap) < 5;
      if (!overlap && gap < -5 && gap > -20) {
        const kIn = this.#bendAhead(q, 4, 30);
        // Cover the inside of the coming bend (or your side, on a straight).
        const cover = Math.abs(kIn) > 1 / 120 ? Math.sign(kIn) * half * 0.8 : rival.lateral;
        line = clamp(line * 0.3 + cover * 0.7, -half, half);
      }
      // Attack: you're ahead. It sits on your bumper, then goes for the inside of the next bend
      // (or the side you're not on), to get the place back.
      if (!overlap && gap > 5 && gap < 30) {
        const kIn = this.#bendAhead(q, 4, 40);
        const inside = Math.abs(kIn) > 1 / 120 ? Math.sign(kIn) : 0;
        const away = -Math.sign(rival.lateral) || 1;
        const side = inside && Math.sign(rival.lateral) !== inside ? inside : away;
        if (gap < 14) line = clamp(line * 0.3 + side * half * 0.8, -half, half);
      }
      if (overlap) {
        const side = Math.sign(rival.lateral - q.lateral) || 1; // + : you're on its left
        const room = rival.lateral - side * 2.3; // as close to you as it may be
        line = side > 0 ? Math.min(line, q.lateral, room) : Math.max(line, q.lateral, room);
        line = clamp(line, -half, half);
      }
    }
    const rate = (rival ? 2.2 : 9) / 60; // metres per step it will move across the road
    this.line += clamp(line - this.line, -rate, rate);
    // Overlapping: no drifting toward you either (straight to the target away from you).
    if (overlap) this.line = line;
    // Pure pursuit to a point on that line in front of the car.
    // Aiming far ahead cuts the inside of a tight corner (into the inside rail), so the aim point
    // comes in close in hairpins: the cut is about L^2 * curvature / 2.
    let kMax = 1e-4;
    for (let j = q.index; j < Math.min(road.count - 1, q.index + 10); j++) kMax = Math.max(kMax, Math.abs(road.kappa[j]));
    const L = clamp(Math.min(6 + v * 0.7, Math.sqrt(3 / kMax)), 8, 40);
    const la = Math.min(road.count - 1, q.index + Math.max(1, Math.round(L / 2)));
    // Aim at the racing line where it will be at the aim point (shifted by any defending offset).
    const half2 = road.w.HALF - 0.95;
    const aimLat = this.lane != null ? this.lane : clamp(this.line + (this.rl[la] - this.rl[Math.min(road.count - 1, q.index + 2)]), -half2, half2);
    const [tx, , tz] = road.pointAt(la, aimLat);
    const p = vehicle.body.translation();
    const r = vehicle.body.rotation();
    const yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x));
    let err = Math.atan2(tx - p.x, tz - p.z) - yaw;
    while (err > Math.PI) err -= 2 * Math.PI;
    while (err < -Math.PI) err += 2 * Math.PI;
    let steer = clamp(-err * 2.4 + clamp(vehicle.slideAngle, -0.5, 0.5) * 0.8, -1, 1);
    // Well off its line (pushed wide, or a moment): back off until it's tidy again.
    // (Lift only: braking hard while sideways is how a car spins.)
    const offLine = Math.abs(q.lateral - this.line) > 2.2;
    // The feint: a rear-drive car coming into a proper bend at pace, a quick flick away from the
    // corner, then into it, so the weight swings and the tail comes round.
    if (this.touge && this.drift && this.lane == null) {
      const f = this.#feint(q, v);
      if (f != null) {
        this.trail = 0;
        return { throttle: 0.35, brake: 0, handbrake: 0, clutch: false, steer: clamp(f, -1, 1) };
      }
    }
    if (this.drift && this.lane == null) {
      const d = this.#drift(vehicle, q, v, err, target);
      if (d) return d;
    }
    // Trail braking: on the brakes hard in a straight line, then easing off them as the wheel
    // goes in (never all at once), carrying a little brake to the apex to keep the nose biting.
    if (this.touge) {
      const over = v - target;
      let brake = over > 0.4 ? clamp(0.35 + over / 3, 0, 1) : 0;
      const turning = Math.abs(steer);
      if (brake > 0) this.trail = Math.max(this.trail, brake);
      else if (turning > 0.12 && this.trail > 0) brake = this.trail * clamp(1 - turning * 1.3, 0.15, 0.6);
      this.trail = Math.max(0, this.trail - (turning > 0.12 ? 1.4 : 4) / 60);
      if (Math.abs(vehicle.slideAngle) > 0.25) brake = 0; // (not while it's sliding)
      const tc2 = Math.abs(vehicle.slideAngle) > 0.22 ? 0.35 : 1;
      return {
        throttle: brake > 0 || offLine ? 0 : clamp((target - v) / 2.5 + 0.15, 0, 1) * tc2,
        brake,
        handbrake: 0,
        clutch: false,
        steer,
      };
    }
    // Traction control of a sort: ease off if the tail is stepping out on its own.
    const tc = Math.abs(vehicle.slideAngle) > 0.22 ? 0.35 : 1;
    return {
      // Progressive near the target speed (a turbo's late boost would overshoot an on/off foot).
      throttle: offLine ? 0 : clamp((target - v) / 2.5 + 0.15, 0, 1) * tc,
      brake: v > target + 1.2 ? 1 : 0,
      handbrake: 0,
      clutch: false,
      steer,
    };
  }

  // The feint: returns a steering input while flicking, else null.
  #feint(q, v) {
    const dt = 1 / 60;
    if (this.flick) {
      this.flick.t += dt;
      // A short flick away (~0.22 s), then it lets the normal steering throw it in.
      if (this.flick.t < 0.22) return -this.flick.sign * 0.45;
      this.flick = null;
      return null;
    }
    if (v < 13) return null;
    // A bend 12-26 m ahead, tight enough to be worth it, not one already flicked into.
    let at = -1;
    let k = 0;
    for (let j = q.index + 6; j < Math.min(this.road.count - 1, q.index + 13); j++)
      if (Math.abs(this.road.kappa[j]) > Math.abs(k)) {
        k = this.road.kappa[j];
        at = j;
      }
    const R = Math.abs(k) > 1e-4 ? 1 / Math.abs(k) : 1e9;
    if (R > 45 || R < 10 || Math.abs(at - this.flickedAt) < 20) return null;
    // ...and straight-ish here (it's the entry, not the middle of another bend).
    if (Math.abs(this.road.kappa[q.index]) > 1 / 80) return null;
    this.flickedAt = at;
    this.flick = { t: 0, sign: Math.sign(k) };
    return -this.flick.sign * 0.45;
  }

  // The corner coming up: its sharpest curvature (signed) a few metres to ~30 m ahead.
  #bendAhead(q, from, to) {
    const road = this.road;
    let k = 0;
    for (let j = q.index + from; j < Math.min(road.count - 1, q.index + to); j++) if (Math.abs(road.kappa[j]) > Math.abs(k)) k = road.kappa[j];
    return k;
  }

  // Drifting: returns an input while sliding, null to drive normally. The bot keeps driving its
  // line on the steering and pedals; a gentle yaw assist swings the tail out by a set angle and
  // holds it there (an expert's car control, without the spins), and the wheel countersteers.
  #drift(vehicle, q, v, err, target) {
    const dt = 1 / 60;
    const slide = vehicle.slideAngle;
    const k = this.#bendAhead(q, 2, 12);
    const R = Math.abs(k) > 1e-4 ? 1 / Math.abs(k) : 1e9;
    // A bend worth sliding: tighter than ~90 m radius, not a crawl, and the car has some pace.
    const worth = R < 42 && R > 12 && v > 10;
    this.cool = Math.max(0, (this.cool || 0) - dt);
    if (this.dState === 'grip') {
      // Settle between bends before the next slide (no flicking straight into the next one).
      if (!worth || this.cool > 0 || Math.abs(slide) > 0.1) return null;
      this.dState = 'hold';
      this.dTimer = 0;
      this.dSign = Math.sign(k);
      this.dAmt = 0;
    }
    this.dTimer += dt;
    const bendNow = this.#bendAhead(q, -2, 8);
    const latOff = Math.abs(q.lateral - this.line);
    const done = Math.abs(bendNow) < 1 / 130 || Math.sign(bendNow) !== this.dSign || v < 7 || latOff > 1.3;
    // Gone too far (or about to run out of road): let go and drive it out on grip.
    if (Math.abs(slide) > 0.45) {
      this.dState = 'grip';
      this.cool = 0.8;
      return null;
    }
    // Ease the angle in on entry and out on exit.
    this.dAmt = clamp(this.dAmt + (done ? -dt * 2.5 : dt * 2.2), 0, 1);
    if (done && this.dAmt <= 0) {
      this.dState = 'grip';
      this.cool = 0.35;
      return null;
    }
    // Wanted slide (tail toward the outside of the bend): a little more in tighter corners.
    const want = -this.dSign * this.dAmt * clamp(0.13 + (42 - Math.min(42, R)) * 0.005, 0.13, 0.26);
    const body = vehicle.body;
    const w = body.angvel();
    // Yaw rate the road asks for (turning left is +), plus a correction toward the wanted angle.
    const turn = v * (bendNow || k);
    const yawWant = turn - (want - slide) * 5;
    body.setAngvel({ x: w.x, y: w.y + (yawWant - w.y) * 0.18, z: w.z }, true);
    // Steering: countersteer about as much as the slide, and follow the road with the direction
    // of travel (the nose is turned in by the slide).
    const errV = err + slide;
    const maxSteer = vehicle.partsSpec?.maxSteer ?? 0.63;
    const latErr = clamp(q.lateral - this.line, -3, 3);
    const steer = clamp(slide / maxSteer - errV * 2.4 + latErr * 0.1, -1, 1);
    const fast = v > target * 0.95;
    return { throttle: fast ? 0.15 : 1, brake: v > target + 2 ? 0.6 : 0, handbrake: 0, clutch: false, steer };
  }
}
