// Races. Time Attack: run the road against the clock, optionally chasing a ghost of your best run.
// Battle: run it against a rival driver. Both start with a 3-2-1 countdown on the line below the
// summit, pay out money at the finish, and save your best time (and its ghost) on the device.
import * as THREE from 'three';
import { Vehicle } from '../physics/vehicle.js';
import { SoftBarrier } from '../physics/barrier.js';
import { CarModel } from '../render/carModel.js';
import { CAR, TUNABLE_DEFAULTS } from '../config.js';
import { rivalFor, streetRival } from './rivals.js';
import { BotDriver } from './bot.js';

const RECORDS_KEY = 'touge.records.v1';
// Who you meet on the mountain.
const STREET_NAMES = ['Kenji', 'Mika', 'Hiro', 'Sora', 'Daichi', 'Yuna', 'Ren', 'Aoi', 'Taro', 'Nao'];
const GHOST_DT = 0.1; // seconds between ghost samples

// Prize money per road: time attack base (scaled by pace) and battle win / loss.
const PRIZES = {
  haruna: { par: 480, base: 900, win: 2400, lose: 300 },
  dragon: { par: 540, base: 800, win: 2200, lose: 300 },
};

function loadRecords() {
  try {
    const r = JSON.parse(localStorage.getItem(RECORDS_KEY)) || {};
    // The Dragon's Tail was rebuilt (Dec 2026): its old times and ghosts are for a road that is
    // gone, so they go (once).
    if (!localStorage.getItem('touge.records.dragon2')) {
      for (const k of Object.keys(r)) if (k === 'dragon' || k.startsWith('dragon:')) delete r[k];
      localStorage.setItem(RECORDS_KEY, JSON.stringify(r));
      localStorage.setItem('touge.records.dragon2', '1');
    }
    return r;
  } catch {
    return {};
  }
}

function saveRecords(r) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(r));
  } catch {
    // Storage full or private browsing: the record lasts for this visit.
  }
}

// A see-through copy of the car for the ghost.
export function ghostModel(look) {
  const m = new CarModel(CAR);
  m.applySetup({ ...TUNABLE_DEFAULTS, ...look });
  m.root.traverse((o) => {
    if (!o.isMesh && !o.isSprite) return;
    o.material = o.material.clone();
    o.material.transparent = true;
    o.material.opacity = 0.32;
    o.material.depthWrite = false;
    o.renderOrder = 3;
  });
  m.cockpit.root.visible = false;
  return m;
}

const fmtPts = (n) => Math.round(n).toLocaleString('en-US');

export class Race {
  // ctx: { scene, world, mountain, roadId, wallet, toast(text, seconds) }
  constructor(ctx) {
    Object.assign(this, ctx);
    this.road = this.mountain.road;
    this.records = loadRecords();
    this.active = false;
    this.phase = 'off'; // 'countdown' | 'running' | 'done'
    this.level = 'medium'; // the tandem rival: 'easy' | 'medium' | 'hard'
    this.mode = 'attack'; // 'attack' | 'battle' | 'tandem' (the rival leads, you chase it close)
    this.q = {};
    this.botQ = {};
  }

  get record() {
    return this.records[this.roadId] || null;
  }

  get prize() {
    if (PRIZES[this.roadId]) return PRIZES[this.roadId];
    // A gold-medal time, when the road has one, is the pace that pays full money.
    if (this.par) {
      const km = ((this.road.finishIndex - this.road.startIndex) * 2) / 1000;
      return { par: this.par, base: Math.round((km * 100) / 10) * 10, win: Math.round((km * 300) / 50) * 50, lose: Math.round((km * 40) / 10) * 10 };
    }
    // Other routes and stages: scaled by the distance from start to finish.
    const km = ((this.road.finishIndex - this.road.startIndex) * 2) / 1000;
    return { par: km * 52, base: Math.round((km * 100) / 10) * 10, win: Math.round(km * 300 / 50) * 50, lose: Math.round(km * 40 / 10) * 10 };
  }

  // Who you're up against (a career rival's name, or the level's).
  rivalName() {
    return this.street ? this.cruiseName : this.mode === 'drift' ? this.battleName : this.career?.name || 'Rival';
  }

  // Begin a race. placePlayer(pose) puts the player's car on the grid.
  start(mode, ghostOn, placePlayer) {
    this.abort();
    this.street = false;
    this.mode = mode;
    this.active = true;
    this.phase = 'countdown';
    this.count = 3.6;
    this.lastCount = 4;
    this.time = 0;
    this.penalty = 0;
    this.samples = [];
    this.sampleTimer = 0;
    this.botTime = null;
    this.botStuck = 0;
    // A rival may race one stretch of the road: the start and finish lines move there.
    if (this.career?.run) this.mountain.setRun(this.career.run);
    const road = this.road;
    const i = road.startIndex - 6;
    const pose = (lat, di = 0) => {
      const p = road.pointAt(i + di, lat);
      return { pos: [p[0], p[1] + 0.8, p[2]], yaw: road.heading[i + di], index: i + di };
    };
    this.closeTime = 0;
    this.placePlayer = placePlayer;
    this.gridPose = pose;
    if (mode === 'drift') {
      // Tandem Drift Battle, run 1 of 2: the rival leads, you chase. Then you swap.
      this.battleRun = 1;
      this.battleName = STREET_NAMES[Math.floor(Math.random() * STREET_NAMES.length)];
      this.scores = { you: [0, 0], rival: [0, 0] };
      this.driftStart = this.driftTotal?.() ?? 0;
      this.botPoints = 0;
      placePlayer(pose(0, -4));
      this.#spawnBot(pose(0, 4));
      this.toast('RUN 1: CHASE. DRIFT CLOSE', 2.5);
    } else if (mode === 'tandem') {
      // Single file: the rival leads off a car length and a half ahead, you chase.
      placePlayer(pose(0, -4));
      this.#spawnBot(pose(0, 4));
    } else {
      placePlayer(pose(mode === 'battle' ? -road.w.LANE : -road.w.LANE * 0.4));
      if (mode === 'battle') this.#spawnBot(pose(road.w.LANE));
    }
    const rec = this.record;
    if (mode === 'attack' && ghostOn && rec?.ghost?.length) {
      this.ghost = ghostModel(rec.look || {});
      this.ghostData = rec.ghost;
      this.ghostIdx = 0;
      this.scene.add(this.ghost.root);
    }
  }

  // ---- Rivals on the road ----
  // Free driving down the mountain, now and then a rival is cruising down ahead of you. Catch up
  // and flash your lights (CHALLENGE) for a battle from there to the bottom: no rules, anything
  // goes. Call when no race is on; it runs the cruiser itself.
  stepCruise(dt, vehicle, playerHint) {
    const road = this.road;
    const p = vehicle.body.translation();
    road.query(p.x, p.z, playerHint, this.q);
    const ds = (this.q.s ?? 0) - (this.cruiseLastS ?? this.q.s ?? 0);
    this.cruiseLastS = this.q.s;
    // Heading down the mountain, at speed (the road runs start -> finish downhill).
    this.downhill = (this.downhill ?? 0) * 0.98 + (ds > 0.05 ? 0.02 : ds < -0.05 ? -0.02 : 0);
    this.canChallenge = false;
    if (!this.cruising) {
      this.cruiseWait = (this.cruiseWait ?? 20) - (this.downhill > 0.3 && vehicle.speed > 8 ? dt : 0);
      const room = road.finishIndex - this.q.index;
      if (this.cruiseWait <= 0 && room > 400 && this.q.index > road.startIndex - 10) {
        this.cruiseWait = 20 + Math.random() * 25;
        const k = Math.min(road.finishIndex - 260, this.q.index + 90);
        const pt = road.pointAt(k, road.w.LANE);
        // Someone out for a drive: your upgrades, their own car and wheels.
        this.career = null;
        this.streetRival = streetRival(this.tune?.() || {});
        this.cruiseName = STREET_NAMES[Math.floor(Math.random() * STREET_NAMES.length)];
        this.streetSpawn = true;
        this.#spawnBot({ pos: [pt[0], pt[1] + 0.8, pt[2]], yaw: road.heading[k], index: k });
        this.streetSpawn = false;
        this.cruising = true;
        this.told = false;
      }
      return;
    }
    // Driving hard, but not pushing it: quick, and always in its own lane.
    const b = this.bot.body.translation();
    road.query(b.x, b.z, this.botQ.index ?? 0, this.botQ);
    const gap = (this.botQ.s ?? 0) - (this.q.s ?? 0); // + : it is ahead
    this.driver.lane = road.w.LANE;
    this.driver.gripScale = this.streetRival?.cruiseGrip ?? 0.6;
    this.driver.topSpeed = 27;
    this.driver.push = 1;
    const input = this.driver.drive(this.bot, this.botQ, this.q);
    this.bot.step(dt, input);
    this.botBarrier.apply(this.bot.body);
    // Close behind it (and a good stretch of road left): you can call it out.
    this.canChallenge = gap > 2 && gap < 12 && road.finishIndex - this.botQ.index > 120;
    // Gone: you left it far behind, it got away, or it reached the bottom.
    if (gap < -120 || gap > 600 || this.botQ.index >= road.finishIndex - 10) this.endCruise();
  }

  endCruise() {
    this.cruising = false;
    this.canChallenge = false;
    if (this.bot && !this.active) {
      this.bot.reset([0, -400, 0], 0);
      this.bot.body.setGravityScale(0, true);
      this.botModel.root.visible = false;
    }
  }

  // Get close behind the car ahead: it's on. It pushes the car to the limit from here to the bottom,
  // on the racing line, with everything a touge driver knows.
  challenge() {
    if (!this.cruising || !this.canChallenge) return false;
    this.driver.lane = null;
    this.driver.touge = true;
    // Grip racing: flat out on the racing line (sliding a car at this pace puts it in the bushes).
    this.driver.drift = false;
    this.driver.gripScale = this.streetRival?.gripScale ?? 1;
    this.cruising = false;
    this.canChallenge = false;
    this.mode = 'battle';
    this.street = true;
    this.active = true;
    this.phase = 'running';
    this.time = 0;
    this.penalty = 0;
    this.samples = [];
    this.sampleTimer = 0;
    this.botTime = null;
    this.botStuck = 0;
    this.closeTime = 0;
    this.aheadTime = 0; // how long you've been in front (a minute of it, and they give up)
    // The share of the road left to run, for the prize.
    this.streetShare = Math.max(0.15, (this.road.finishIndex - this.q.index) / Math.max(1, this.road.finishIndex - this.road.startIndex));
    this.toast(`BATTLE! Beat ${this.cruiseName} to the bottom`, 2.4);
    return true;
  }

  #spawnBot(pose) {
    // The rival brings its own car and build for the level (easy / medium / hard).
    const rv = this.cruising || this.streetSpawn ? this.streetRival : rivalFor(this.level, this.career?.car);
    const setup = rv.setup;
    const key = JSON.stringify([rv.car.id, setup, this.career?.id, rv.look]);
    if (this.bot && this.botKey !== key) {
      this.world.removeRigidBody(this.bot.body);
      this.scene.remove(this.botModel.root);
      this.bot = null;
    }
    this.botKey = key;
    if (!this.bot) {
      this.bot = new Vehicle(this.world, rv.car, setup, 'auto');
      this.bot.surfaceOf = this.mountain.layout.surfaceOf;
      this.botModel = new CarModel(rv.car);
      this.botModel.applySetup({ ...setup, ...rv.rival.look, ...(this.career?.look || {}), ...(rv.look ? {} : { numbers: true, plateStyle: 'yellow', plateText: (this.career?.plate || this.career?.name || 'RIVAL').slice(0, 7).toUpperCase() }) });
      this.scene.add(this.botModel.root);
      const layout = this.mountain.layout;
      const road = this.road;
      const rq = {};
      this.botBarrier = new SoftBarrier((x, z, out) => {
        road.query(x, z, this.botQ.index ?? 0, rq);
        const side = rq.lateral > 0 ? 1 : -1;
        if (!layout.rail[side][rq.index]) return false;
        const pen = Math.abs(rq.lateral) - (road.w.RAIL - 0.45);
        if (pen <= 0 || pen > 1.5) return false;
        out.pen = pen;
        out.nx = -side * Math.cos(rq.heading);
        out.nz = side * Math.sin(rq.heading);
        return true;
      });
      this.prevPos = new THREE.Vector3();
      this.curPos = new THREE.Vector3();
      this.prevQuat = new THREE.Quaternion();
      this.curQuat = new THREE.Quaternion();
    }
    // It hangs the tail out through the bends where that makes sense.
    this.driver = new BotDriver(this.road, { drift: rv.drift });
    this.driver.gripScale = rv.gripScale;
    this.rivalPrize = rv.rival.prize;
    this.bot.body.setGravityScale(1, true);
    this.bot.reset(pose.pos, pose.yaw);
    this.bot.trans.setDrive('D', 0);
    this.botQ = { index: pose.index, lateral: this.road.w.LANE, s: pose.index * 2 };
    this.botModel.root.visible = true;
    this.#captureBot();
    this.#captureBot();
  }

  #captureBot() {
    this.prevPos.copy(this.curPos);
    this.prevQuat.copy(this.curQuat);
    const p = this.bot.body.translation();
    const r = this.bot.body.rotation();
    this.curPos.set(p.x, p.y, p.z);
    this.curQuat.set(r.x, r.y, r.z, r.w);
  }

  abort() {
    if (this.mountain.shortRun) this.mountain.setRun(null);
    this.active = false;
    this.phase = 'off';
    this.cruising = false;
    this.canChallenge = false;
    if (this.ghost) {
      this.scene.remove(this.ghost.root);
      this.ghost = null;
    }
    if (this.bot) {
      // Park the rival far below the world so it is out of the way.
      this.bot.reset([0, -400, 0], 0);
      this.bot.body.setGravityScale(0, true);
      this.botModel.root.visible = false;
    }
  }

  // The player's controls, as the race allows them: held on the brakes until GO.
  filter(controls) {
    if (this.phase !== 'countdown') return controls;
    return { ...controls, brake: 1, handbrake: 1 };
  }

  // Recovering the car mid-race costs five seconds.
  recovered() {
    if (this.phase === 'running') {
      this.penalty += 5;
      this.toast('+5 s', 1.2);
    }
  }

  // One physics step (before world.step). vehicle: the player's car.
  step(dt, vehicle, playerHint) {
    if (!this.active) return;
    const road = this.road;
    const p = vehicle.body.translation();
    road.query(p.x, p.z, playerHint, this.q);
    if (this.phase === 'countdown') {
      this.count -= dt;
      const n = Math.ceil(this.count - 0.6);
      if (n !== this.lastCount && n >= 1 && n <= 3) this.toast(String(n), 0.8);
      this.lastCount = n;
      if (this.count <= 0.6) {
        this.phase = 'running';
        this.toast('GO!', 1);
      }
    } else if (this.phase === 'running') {
      this.time += dt;
      this.sampleTimer -= dt;
      if (this.sampleTimer <= 0) {
        this.sampleTimer = GHOST_DT;
        const r = vehicle.body.rotation();
        const f = (v) => Math.round(v * 100) / 100;
        const g = (v) => Math.round(v * 1000) / 1000;
        this.samples.push([f(this.time), f(p.x), f(p.y), f(p.z), g(r.x), g(r.y), g(r.z), g(r.w), Math.round(this.q.s)]);
      }
      if (this.q.index >= road.finishIndex) this.#finish(vehicle);
    }
    // A street battle: stay in front for a minute and they give up.
    if (this.street && this.phase === 'running' && this.bot) {
      const lead = (this.q.s ?? 0) - (this.botQ.s ?? 0);
      this.aheadTime = lead > 4 ? (this.aheadTime || 0) + dt : 0;
      if (this.aheadTime > 60) {
        this.gaveUp = true;
        this.#finish(vehicle);
        this.toast(`${this.cruiseName} gave up, you were too fast and too good at defending, great work.`, 4);
      }
    }
    // The rival.
    if (this.bot && this.mode !== 'attack') {
      const b = this.bot.body.translation();
      road.query(b.x, b.z, this.botQ.index ?? 0, this.botQ);
      const driftBattle = this.mode === 'drift';
      const tandem = this.mode === 'tandem' || (driftBattle && this.battleRun === 1);
      const gap = (this.botQ.s ?? 0) - (this.q.s ?? 0); // + : the rival is ahead
      // Leading a tandem: no blocking, and it waits a little if you drop well back.
      this.driver.topSpeed = tandem && gap > 30 ? 26 : 42;
      // Drift battle, run 2: the rival chases you, sitting a few car lengths back.
      const chasing = driftBattle && this.battleRun === 2;
      if (chasing) {
        const behind = -gap; // metres behind you
        const vs = vehicle.speed;
        this.driver.topSpeed = behind > 14 ? 42 : behind < 6 ? Math.max(4, vs * 0.85) : Math.max(6, vs * 1.02);
      }
      if (driftBattle && this.phase === 'running') this.#scoreDrift(dt, vehicle, gap, chasing);
      // Like a real leader: with you on its bumper it digs a little deeper (and defends the
      // inside); with you dropping back it settles.
      this.driver.push = gap > 0 && gap < 12 ? 1.04 : gap < 0 && gap > -40 ? 1.06 : 1;
      let input = this.driver.drive(this.bot, this.botQ, this.q);
      if (chasing && -gap < 5) input = { ...input, throttle: 0, brake: Math.max(input.brake || 0, 0.6) };
      if (tandem && gap > 45) input = { ...input, throttle: Math.min(input.throttle, 0.2) };
      if (tandem && this.phase === 'running' && gap > -3 && gap < 14) this.closeTime += dt;
      if (this.phase === 'countdown') input = { ...input, throttle: 0, brake: 1, handbrake: 1 };
      if (this.botTime !== null || this.phase === 'done') input = { throttle: 0, brake: 1, handbrake: 0, clutch: false, steer: 0 };
      this.bot.step(dt, input);
      this.botBarrier.apply(this.bot.body);
      if (this.phase === 'running' && this.botTime === null) {
        if (this.botQ.index >= road.finishIndex) this.botTime = this.time;
        // Stuck (pinned on a rail, spun into the bank): put it back on the road.
        this.botStuck = this.bot.speed < 1.2 ? this.botStuck + dt : 0;
        if (this.botStuck > 2.5) {
          const k = Math.max(4, this.botQ.index - 2);
          const pt = road.pointAt(k, road.w.LANE);
          this.bot.reset([pt[0], pt[1] + 0.8, pt[2]], road.heading[k]);
          this.bot.trans.setDrive('D', 0);
          this.botStuck = 0;
        }
      }
    }
  }

  // After world.step.
  afterStep() {
    if (((this.active && this.mode !== 'attack') || this.cruising) && this.bot) this.#captureBot();
  }

  // Draw the ghost and the rival (once per frame). alpha: interpolation between physics steps.
  render(dt, alpha, lightsOn) {
    if (!this.active && !this.cruising) return;
    if (this.bot && (this.mode !== 'attack' || this.cruising)) {
      const root = this.botModel.root;
      root.position.lerpVectors(this.prevPos, this.curPos, alpha);
      root.quaternion.slerpQuaternions(this.prevQuat, this.curQuat, alpha);
      this.botModel.syncWheels(this.bot);
      this.botModel.setLights(lightsOn, this.bot.brakePedal > 0.2);
    }
    if (this.ghost && this.ghostData) {
      const d = this.ghostData;
      const t = this.phase === 'countdown' ? 0 : this.time;
      while (this.ghostIdx < d.length - 2 && d[this.ghostIdx + 1][0] < t) this.ghostIdx++;
      const a = d[this.ghostIdx];
      const b = d[Math.min(d.length - 1, this.ghostIdx + 1)];
      const f = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 0;
      const root = this.ghost.root;
      root.position.set(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f);
      root.quaternion.slerpQuaternions(new THREE.Quaternion(a[4], a[5], a[6], a[7]), new THREE.Quaternion(b[4], b[5], b[6], b[7]), f);
      root.visible = t < d[d.length - 1][0] + 1;
    }
  }

  // What the HUD shows during a race.
  hud() {
    if (!this.active) return null;
    const out = { time: this.time + this.penalty };
    // On a circuit: which lap you're on.
    if (this.road.circuit) out.lap = `LAP ${Math.max(1, Math.min(this.road.laps, 1 + Math.floor(((this.q.index ?? 0) - this.road.startIndex) / this.road.lap)))}/${this.road.laps}`;
    if (this.bot && this.mode === 'drift') {
      out.position = `RUN ${this.battleRun}/2`;
      out.gap = Math.abs((this.botQ.s ?? 0) - this.q.s);
    } else if (this.bot && this.mode === 'tandem') {
      out.position = 'CHASE';
      out.gap = (this.botQ.s ?? 0) - this.q.s;
    } else if (this.bot && this.mode !== 'attack') {
      const ahead = this.q.s >= (this.botQ.s ?? 0);
      out.position = this.botTime !== null && this.phase !== 'done' ? '2ND' : ahead ? '1ST' : '2ND';
      out.gap = Math.abs(this.q.s - (this.botQ.s ?? 0));
    }
    // Ahead (-) or behind (+) the ghost / best run at this point of the road.
    const d = this.ghostData || this.record?.ghost;
    if (this.mode === 'attack' && d && d.length && this.phase === 'running') {
      let lo = 0;
      let hi = d.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (d[mid][8] < this.q.s) lo = mid + 1;
        else hi = mid;
      }
      out.delta = this.time - d[lo][0];
    }
    return out;
  }

  // Drift battle scoring, each step of a run: your drift points (angle, speed, the wall, the
  // combo) plus a bonus for drifting close to the other car; the rival scores its own slides and
  // closeness, judged against a par for its level.
  #scoreDrift(dt, vehicle, gap, chasing) {
    const run = this.battleRun - 1;
    const near = Math.abs(gap) < 12 ? 1 - Math.abs(gap) / 12 : 0;
    const sliding = Math.abs(vehicle.slideAngle) > 0.2 && vehicle.speed > 8;
    if (sliding) this.scores.you[run] += dt * 700 * near; // (the close bonus; drift points go on at the end)
    const b = this.bot;
    const bAngle = Math.abs(b.slideAngle || 0);
    const par = { easy: 380, medium: 620, hard: 880 }[this.level] ?? 620; // points a second, judged
    let rate = par * (b.speed > 8 ? 1 : 0.3);
    if (bAngle > 0.2 && b.speed > 8) rate += ((bAngle * 180) / Math.PI) * b.speed * 0.6;
    if (chasing) rate *= 0.75 + 0.5 * near; // (a chaser scores on staying close)
    this.botPoints += dt * rate;
  }

  #finish(vehicle) {
    if (this.mode === 'drift' && this.battleRun === 1) {
      // End of run 1: bank it, then back to the top and swap: you lead.
      this.scores.you[0] += (this.driftTotal?.() ?? 0) - this.driftStart;
      this.scores.rival[0] = this.botPoints;
      this.battleRun = 2;
      this.botPoints = 0;
      this.driftStart = this.driftTotal?.() ?? 0;
      this.phase = 'countdown';
      this.count = 4.6;
      this.lastCount = 5;
      this.time = 0;
      this.botTime = null;
      this.botStuck = 0;
      this.placePlayer(this.gridPose(0, 4));
      const bp = this.gridPose(0, -4);
      this.bot.reset(bp.pos, bp.yaw);
      this.bot.trans.setDrive?.('D', 0);
      this.toast(`RUN 1: YOU ${fmtPts(this.scores.you[0])}  ${this.rivalName().toUpperCase()} ${fmtPts(this.scores.rival[0])}. NOW YOU LEAD`, 3.5);
      return;
    }
    this.phase = 'done';
    const time = this.time + this.penalty;
    const rec = this.record;
    const pb = !rec || time < rec.best;
    let earned = 0;
    let won = null;
    if (this.mode === 'attack') {
      const pace = Math.min(1.6, Math.max(0.4, (this.prize.par / time) ** 2));
      earned = Math.round((this.prize.base * pace) / 10) * 10 + (pb ? 250 : 0);
    } else if (this.mode === 'drift') {
      this.scores.you[1] += (this.driftTotal?.() ?? 0) - this.driftStart;
      this.scores.rival[1] = this.botPoints;
      const you = this.scores.you[0] + this.scores.you[1];
      const them = this.scores.rival[0] + this.scores.rival[1];
      won = you > them;
      earned = Math.round(((won ? this.prize.win : this.prize.lose) * (this.rivalPrize ?? 1)) / 10) * 10;
    } else if (this.mode === 'tandem') {
      // A good chase: on its bumper (within ~14 m) for most of the way, or past it.
      this.closePct = this.closeTime / Math.max(1, this.time);
      won = this.closePct >= 0.6 || this.botTime === null; // (or beat it to the bottom)
      earned = Math.round(((won ? this.prize.win : this.prize.lose) * (this.rivalPrize ?? 1)) / 10) * 10;
    } else {
      won = this.gaveUp || this.botTime === null || time < this.botTime;
      earned = won ? this.prize.win : this.prize.lose;
      // A battle off the street: for the part of the road you ran, against that rival.
      if (this.street) earned = Math.round((earned * this.streetShare * (this.rivalPrize ?? 1)) / 10) * 10;
    }
    if (pb && !this.street && this.mode !== 'drift') {
      this.records[this.roadId] = { best: time, ghost: this.samples, look: this.look?.() || {} };
      saveRecords(this.records);
    }
    this.wallet.earn(earned);
    this.result = { scores: this.mode === 'drift' ? this.scores : null, rivalName: this.rivalName(), mode: this.mode, time, best: this.record?.best ?? time, pb: pb && !this.street, earned, won, botTime: this.botTime, close: this.closePct ?? null, career: this.career || null, street: this.street ? this.cruiseName : null, gaveUp: !!this.gaveUp };
    this.gaveUp = false;
    this.onFinish?.(this.result);
    void vehicle;
  }
}
