// Drift scoring. A drift is the car sliding past an angle OR its driven wheels spinning up
// (a burnout-style slide out of a hairpin counts on a front-wheel-drive car too). Hold it to
// build points: more angle, more speed and running close to the wall all score faster, and
// flicking from one side to the other links slides into a combo (raising the multiplier).
// Straighten up for a moment and the drift is banked: its points go on your total and it pays
// out money. Hitting a rail (or anything) loses that drift's points.

const MIN_ANGLE = 0.2; // rad (about 11°) before a slide counts
const MIN_SPEED = 8; // m/s
const SPIN_SLIP = 0.35; // driven wheels' slip ratio that counts as spinning them up
const SPIN_SPEED = 5; // m/s
const GRACE = 1.4; // s of grip allowed between linked slides
const MAX_MULT = 5;
const CLOSE = 1.6; // m from the wall where the proximity bonus starts
const FAST = 22; // m/s (about 50 mph) where the speed bonus starts
export const PAY_RATE = 40; // points per dollar

export class DriftScore {
  constructor() {
    this.onBank = null; // (score, dollars) => void: a drift was banked
    this.reset();
  }

  reset() {
    this.total = 0;
    this.best = 0;
    this.earned = 0; // money paid out this session
    this.chain = 0; // points in the current drift, before the multiplier
    this.mult = 1;
    this.grace = 0;
    this.side = 0;
    this.active = false;
    this.angle = 0;
    this.spinning = false;
    this.close = 0; // 0..1: how close to the wall (for the CLOSE! tag)
    this.fast = false;
    this.message = ''; // '+1,234  $31' or 'DRIFT LOST'
    this.messageTimer = 0;
  }

  // vehicle: the simulation; hit: true when the car hits something (rail, car, tree);
  // wallDist: metres from the car's side to the nearest rail or the road's edge (Infinity if
  // unknown).
  update(dt, vehicle, hit, wallDist = Infinity) {
    if (this.messageTimer > 0) this.messageTimer -= dt;
    const slide = vehicle.slideAngle;
    const speed = vehicle.speed;
    const angle = Math.abs(slide);
    this.angle = angle;
    const offRoad = vehicle.wheels.filter((w) => w.grounded && w.surface === 'grass').length >= 3;
    // The driven wheels spinning up (on the throttle).
    const fwd = vehicle.spec?.drive === 'fwd';
    const driven = fwd ? [vehicle.wheels[0], vehicle.wheels[1]] : [vehicle.wheels[2], vehicle.wheels[3]];
    const slip = driven.reduce((a, w) => a + Math.max(0, w.slipRatio || 0), 0) / 2;
    const spinning = slip > SPIN_SLIP && speed > SPIN_SPEED && vehicle.forwardSpeed > 2;
    const sliding = angle > MIN_ANGLE && speed > MIN_SPEED && vehicle.forwardSpeed > 2;
    this.spinning = spinning && !sliding;
    const inChain = this.chain > 0 || this.active;

    if (inChain && (hit || angle > 1.75 || offRoad)) {
      this.#end(false);
      return;
    }
    if (sliding || spinning) {
      const side = sliding ? Math.sign(slide) : this.side;
      // Flicking from one side to the other links the slides and raises the multiplier.
      if (sliding && side !== this.side && this.side !== 0 && (this.active || this.chain > 0)) this.mult = Math.min(MAX_MULT, this.mult + 1);
      this.side = side;
      this.active = true;
      this.grace = GRACE;
      // Angle (or, spinning straight-ish, how hard the wheels spin) and speed.
      const deg = Math.max((angle * 180) / Math.PI, spinning ? Math.min(25, slip * 30) : 0);
      // Bonuses: close to the wall (up to double), and fast (up to +50%).
      this.close = Number.isFinite(wallDist) ? Math.max(0, Math.min(1, (CLOSE - wallDist) / CLOSE)) : 0;
      this.fast = speed > FAST;
      const bonus = (1 + this.close) * (1 + Math.min(0.5, Math.max(0, (speed - FAST) / 20)));
      this.chain += dt * deg * speed * 1.5 * bonus;
    } else if (this.active || this.chain > 0) {
      this.active = false;
      this.close = 0;
      this.fast = false;
      this.grace -= dt;
      if (this.grace <= 0) this.#end(true);
    }
  }

  #end(banked) {
    const score = Math.round(this.chain * this.mult);
    if (banked && score > 0) {
      this.total += score;
      this.best = Math.max(this.best, score);
      // Every drift pays.
      const dollars = Math.floor(score / PAY_RATE);
      this.earned += dollars;
      this.message = dollars > 0 ? `+${score.toLocaleString('en-US')}  $${dollars.toLocaleString('en-US')}` : `+${score.toLocaleString('en-US')}`;
      if (dollars > 0) this.onBank?.(score, dollars);
    } else if (score > 50) this.message = 'DRIFT LOST';
    this.messageTimer = this.message ? 1.8 : 0;
    this.chain = 0;
    this.mult = 1;
    this.active = false;
    this.side = 0;
    this.grace = 0;
    this.close = 0;
    this.fast = false;
  }

  // What the HUD shows.
  get display() {
    const tags = [];
    if (this.chain > 0) {
      if (this.close > 0.05) tags.push('CLOSE!');
      if (this.fast) tags.push('SPEED');
      if (this.spinning) tags.push('WHEELSPIN');
    }
    return {
      chain: Math.round(this.chain * this.mult),
      mult: this.mult,
      active: this.chain > 0,
      total: this.total,
      message: this.messageTimer > 0 ? this.message : '',
      angle: this.angle,
      tags,
    };
  }
}
