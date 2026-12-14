// Getting out of the car, and a friend along for the ride.
//
// Stopped, you can GET OUT and walk about (the steering turns you, the gas walks you, the brake
// backs you up). One of your friends from the garage has come along: walk up to them and ask
// them to RIDE, and they hop in the passenger seat. Then GET IN and drive. They don't love it:
// the faster you go the more scared they get. They grab the handle and brace on the dash, get
// thrown about by the corners, the braking and the bumps, and when you start drifting or pass
// 100 mph they yell (out loud), often your name.
import * as THREE from 'three';
import { makePerson, FRIEND_LOOKS, YOU_LOOK } from '../render/person.js';

export const DRIVER_NAME = 'Beckett';
const SCALE = 0.92; // (blocky people come out a touch big next to the cars)
const STAND = 0.92 * SCALE; // hips above the ground, standing
// The passenger seat, in the car body's space (the driver sits on the left, +x).
const SEAT = new THREE.Vector3(-0.36, 0.36, -0.55);

const LINES = {
  drift: [`${DRIVER_NAME}!`, `${DRIVER_NAME}, we're sideways!`, 'Whoa whoa whoa!', `${DRIVER_NAME}, what are you doing?!`, `Oh my gosh, ${DRIVER_NAME}!`, 'Sideways! SIDEWAYS!'],
  ton: [`${DRIVER_NAME}! We're doing a hundred!`, `${DRIVER_NAME}, slow down!`, `A hundred?! ${DRIVER_NAME}!`, `${DRIVER_NAME}, this is insane!`],
  scared: ['Ahhh!', 'Oh no, oh no, oh no!', 'Brakes! Brakes!', "I'm gonna be sick!", 'Watch the wall!', 'Too fast, too fast!'],
  hit: ['Ow!', 'Dude!', 'My neck!', `${DRIVER_NAME}!`],
  hop: ["Let's go!", 'Okay, take it easy.', "Don't do anything crazy.", "Alright, I'm in."],
  calm: ['Okay. That was actually sick.', "I can't feel my legs.", 'Can we just cruise for a bit?'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// Shouting, out loud (the device's own voice).
class Voice {
  constructor() {
    this.ok = typeof speechSynthesis !== 'undefined';
    this.voice = null;
    this.busy = 0;
  }

  #choose() {
    if (!this.ok || this.voice) return;
    const all = speechSynthesis.getVoices?.() || [];
    this.voice = all.find((v) => /en[-_]US/i.test(v.lang) && /male|daniel|alex|fred|aaron|guy/i.test(v.name)) || all.find((v) => /^en/i.test(v.lang)) || null;
  }

  say(text, fear = 0.5) {
    if (!this.ok) return;
    this.#choose();
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      if (this.voice) u.voice = this.voice;
      u.rate = 1.05 + fear * 0.35;
      u.pitch = 1 + fear * 0.6;
      u.volume = 1;
      speechSynthesis.speak(u);
    } catch {
      // (no voice here: the words still show)
    }
    this.busy = 0.25 + text.length * 0.06;
  }
}

export class Buddy {
  // scene: where people stand; world + RAPIER: to find the ground; say(text): show words on screen.
  constructor(scene, world, RAPIER, say) {
    this.scene = scene;
    this.world = world;
    this.RAPIER = RAPIER;
    this.show = say;
    this.voice = new Voice();
    this.onFoot = false;
    this.riding = false; // the friend is in the passenger seat
    this.look = pick(FRIEND_LOOKS);
    // You, on foot.
    this.me = makePerson(YOU_LOOK);
    this.me.g.scale.setScalar(SCALE);
    this.meRoot = new THREE.Group(); // (on the ground, turned to face where you're going)
    this.meRoot.add(this.me.g);
    this.me.g.position.y = STAND;
    this.meRoot.visible = false;
    scene.add(this.meRoot);
    this.yaw = 0;
    this.vel = new THREE.Vector3();
    this.walk = 0;
    // Your friend, standing about.
    this.friend = makePerson(this.look);
    this.friend.g.scale.setScalar(SCALE);
    this.friendRoot = new THREE.Group();
    this.friendRoot.add(this.friend.g);
    this.friend.g.position.y = STAND;
    this.friendRoot.visible = false;
    scene.add(this.friendRoot);
    this.friendT = 0;
    // Your friend, sitting in the car (made when they get in).
    this.rider = null;
    this.fear = 0;
    this.sway = { roll: 0, rollV: 0, lean: 0, leanV: 0, bob: 0, bobV: 0 };
    this.prevVel = new THREE.Vector3();
    this.acc = new THREE.Vector3();
    this.quiet = 4; // seconds before they'll say anything
    this.talk = 0; // mouth moving
    this.flags = { drift: false, ton: false, scaredFor: 0, wasScared: false };
    this.camPos = new THREE.Vector3();
    this.camReady = false;
  }

  // The ground under a point (the road, the terrain, whatever's solid), or null.
  #ground(x, z, from) {
    const ray = new this.RAPIER.Ray({ x, y: from + 2.5, z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(ray, 8, true, undefined, undefined, undefined, this.excludeBody);
    return hit ? from + 2.5 - hit.timeOfImpact : null;
  }

  // What the action button does right now: 'out', 'ride', 'in' or null.
  action(car, vehicle, raceOn) {
    if (!this.onFoot) return !raceOn && vehicle.speed < 0.8 ? 'out' : null;
    const p = this.meRoot.position;
    if (!this.riding && this.friendRoot.visible && p.distanceTo(this.friendRoot.position) < 2.6) return 'ride';
    if (p.distanceTo(car.root.position) < 3.2) return 'in';
    return null;
  }

  // Out of the car: by the driver's door. Your friend's waiting by the road.
  getOut(car, vehicle) {
    this.excludeBody = vehicle.body;
    const q = car.root.quaternion;
    const side = new THREE.Vector3(1.35, 0, 0.1).applyQuaternion(q);
    const at = car.root.position.clone().add(side);
    const gy = this.#ground(at.x, at.z, car.root.position.y) ?? car.root.position.y - 0.6;
    this.meRoot.position.set(at.x, gy, at.z);
    // (facing the way the car points, so the camera starts behind you)
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    this.yaw = Math.atan2(ahead.x, ahead.z);
    this.meRoot.rotation.set(0, this.yaw, 0);
    this.meRoot.visible = true;
    this.onFoot = true;
    this.camReady = false;
    // The friend: if not already in the car, a few steps up the road on your side, facing you.
    if (!this.riding) {
      const f = car.root.position.clone().add(new THREE.Vector3(1.6, 0, 5.2).applyQuaternion(q));
      const fy = this.#ground(f.x, f.z, car.root.position.y) ?? gy;
      this.friendRoot.position.set(f.x, fy, f.z);
      this.friendRoot.visible = true;
    }
  }

  // Ask them along: they hop in the passenger seat. (Called from a tap: the voice works then.)
  invite(car) {
    this.friendRoot.visible = false;
    this.riding = true;
    this.#seat(car);
    this.voice.say(pick(LINES.hop), 0.1);
    this.show(pick(LINES.hop));
  }

  // Back in the car.
  getIn() {
    this.onFoot = false;
    this.meRoot.visible = false;
    // (a friend left standing waits there a while, then goes home: see update)
  }

  // A new car (bought, switched): the friend moves into it.
  attach(car) {
    if (this.rider) this.rider.g.parent?.remove(this.rider.g);
    this.rider = null;
    if (this.riding) this.#seat(car);
  }

  #seat(car) {
    if (!this.rider) {
      this.rider = makePerson(this.look);
      this.rider.g.scale.setScalar(SCALE);
    }
    this.rider.g.position.copy(SEAT);
    car.body.add(this.rider.g);
  }

  // Each frame, on foot: you walk about. controls: the steering, gas and brake.
  updateFoot(dt, controls, car) {
    if (!this.onFoot) return;
    const turn = -(controls.steer || 0) * 2.6;
    this.yaw += turn * dt;
    const fwd = (controls.throttle || 0) > 0.05 ? 1.2 + controls.throttle * 2.6 : (controls.brake || 0) > 0.05 ? -1.1 : 0;
    const dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const p = this.meRoot.position;
    const next = p.clone().addScaledVector(dir, fwd * dt);
    // Not through the car.
    const local = car.root.worldToLocal(next.clone());
    if (Math.abs(local.x) < 0.95 && Math.abs(local.z) < 2.3) {
      local.x = Math.sign(local.x || 1) * 0.95;
      next.copy(car.root.localToWorld(local));
    }
    const gy = this.#ground(next.x, next.z, p.y + 0.5);
    // (no walking off a cliff: only where there's ground within a step or two)
    if (gy != null && gy < p.y + 0.6) {
      next.y = gy;
      p.copy(next);
    }
    this.vel.copy(dir).multiplyScalar(fwd);
    this.meRoot.rotation.set(0, this.yaw, 0);
    // Walking: legs and arms swing, faster as you jog.
    const pace = Math.abs(fwd);
    this.walk += dt * (2.2 + pace * 2.2) * (pace > 0.05 ? 1 : 0);
    const s = Math.sin(this.walk) * Math.min(0.6, pace * 0.28);
    const bend = Math.max(0, Math.cos(this.walk)) * Math.min(0.9, pace * 0.4);
    const bend2 = Math.max(0, -Math.cos(this.walk)) * Math.min(0.9, pace * 0.4);
    this.me.pose({
      lean: pace * 0.05,
      hips: [Math.PI / 2 + s, Math.PI / 2 - s],
      knees: [-Math.PI / 2 - bend, -Math.PI / 2 - bend2],
      rSh: -s * 1.1,
      lSh: s * 1.1,
      rEl: -0.3 - pace * 0.25,
      lEl: -0.3 - pace * 0.25,
      rOut: 0.08,
      lOut: 0.08,
    });
    this.me.g.position.y = STAND + Math.abs(Math.sin(this.walk)) * 0.03 * Math.min(1, pace);
    this.me.tick(dt);
  }

  // The friend waiting by the road: watching you, waving when you come over.
  #updateFriend(dt, car) {
    if (!this.friendRoot.visible) return;
    this.friendT += dt;
    const me = this.onFoot ? this.meRoot.position : car.root.position;
    const d = me.clone().sub(this.friendRoot.position);
    this.friendRoot.rotation.set(0, Math.atan2(d.x, d.z), 0);
    const near = d.length() < 12;
    const wave = near ? Math.sin(this.friendT * 7) * 0.45 : 0;
    this.friend.pose({
      hips: [Math.PI / 2, Math.PI / 2],
      knees: [-Math.PI / 2, -Math.PI / 2],
      rSh: near ? -2.7 : -0.05,
      rOut: near ? 0.3 + wave : 0.1,
      rEl: near ? -0.4 : -0.15,
      lSh: -0.05,
      lOut: 0.1,
      lEl: -0.2,
      nod: -0.05,
      mouth: near ? 0.3 : 0,
      brow: near ? 0.5 : 0,
    });
    this.friend.tick(dt);
    // Left behind: once you're well away in the car, they head home.
    if (!this.onFoot && d.length() > 90) this.friendRoot.visible = false;
  }

  // Each frame: the friend standing about, and the one in the car (thrown about, scared, yelling).
  // car: the car model; vehicle: the simulation; hit: 0..1 a knock this frame.
  update(dt, car, vehicle, hit = 0) {
    this.#updateFriend(dt, car);
    if (!this.riding || !this.rider || dt <= 0) return;
    const r = this.rider;
    // The car's acceleration, in its own frame (x left, y up, z forward).
    const v = vehicle.body.linvel();
    const vel = new THREE.Vector3(v.x, v.y, v.z);
    const a = vel.clone().sub(this.prevVel).divideScalar(Math.max(dt, 1e-3));
    this.prevVel.copy(vel);
    const inv = car.root.quaternion.clone().invert();
    a.applyQuaternion(inv);
    this.acc.lerp(a, 1 - Math.exp(-dt * 10));
    const G = 9.81;
    const latG = Math.max(-1.8, Math.min(1.8, this.acc.x / G));
    const lonG = Math.max(-1.8, Math.min(1.8, this.acc.z / G));
    const upG = Math.max(-2, Math.min(2, this.acc.y / G));
    // Bodies lag behind the car: thrown to the outside of a corner, forward under braking, back
    // under power, bounced by bumps. (A spring and a damper for each.)
    const sw = this.sway;
    const spring = (x, vx, target, k, c) => {
      const f = (target - x) * k - vx * c;
      vx += f * dt;
      return [x + vx * dt, vx];
    };
    [sw.roll, sw.rollV] = spring(sw.roll, sw.rollV, -latG * 0.32, 90, 9);
    [sw.lean, sw.leanV] = spring(sw.lean, sw.leanV, -lonG * 0.24, 80, 9);
    [sw.bob, sw.bobV] = spring(sw.bob, sw.bobV, -upG * 0.025 + hit * 0.04, 260, 14);
    // Scared: speed, sliding, hard corners, near misses with the rails.
    const mph = vehicle.speed * 2.237;
    const slide = Math.abs(vehicle.slideAngle || 0);
    const drifting = slide > 0.32 && vehicle.speed > 8;
    const want = Math.min(1, Math.max(0, (mph - 30) / 65) + (drifting ? 0.45 : 0) + Math.max(0, Math.abs(latG) - 0.7) * 0.5 + hit);
    this.fear += (want - this.fear) * (1 - Math.exp(-dt * (want > this.fear ? 3 : 0.35)));
    const f = this.fear;
    // Holding on: the hand on the grab handle above the door, the other braced on the dash.
    const hold = Math.min(1, Math.max(0, (f - 0.25) / 0.35));
    const mix = (a0, a1) => a0 + (a1 - a0) * hold;
    this.talk = Math.max(0, this.talk - dt);
    const yap = this.talk > 0 ? 0.5 + Math.abs(Math.sin(performance.now() / 70)) * 0.5 : 0;
    r.pose({
      lean: 0.05 + sw.lean + f * 0.08,
      roll: sw.roll,
      nod: -0.05 - sw.lean * 0.6 + Math.sin(performance.now() / 900) * 0.03 * (1 - f),
      headRoll: sw.roll * 0.9,
      headTurn: drifting ? 0.25 * Math.sign(vehicle.slideAngle || 1) : 0,
      hips: [-0.15, -0.15],
      knees: [-0.85, -0.85],
      // (the door's on their right)
      rSh: mix(-0.45, -2.75),
      rOut: mix(0.05, 0.4),
      rEl: mix(-1.0, -0.5),
      lSh: mix(-0.45, -1.35),
      lOut: mix(0.05, -0.15),
      lEl: mix(-1.0, -0.15),
      mouth: Math.max(f * 0.45, yap),
      brow: f * 1.2,
      wide: f,
    });
    r.g.position.set(SEAT.x, SEAT.y + sw.bob, SEAT.z);
    r.tick(dt);
    // Yelling: when a drift starts, when you pass 100 mph, now and then when they're scared,
    // and at a knock. Not over the top of themselves.
    this.quiet -= dt;
    this.voice.busy -= dt;
    const yell = (kind) => {
      if (this.quiet > 0 || this.voice.busy > 0) return;
      const line = pick(LINES[kind]);
      this.voice.say(line, f);
      this.show(line);
      this.talk = 0.4 + line.length * 0.055;
      this.quiet = 3 + Math.random() * 4;
    };
    if (hit > 0.35) {
      this.quiet = 0;
      yell('hit');
    }
    if (drifting && !this.flags.drift) yell('drift');
    this.flags.drift = drifting;
    if (mph >= 100 && !this.flags.ton) yell('ton');
    if (mph < 92) this.flags.ton = false;
    else if (mph >= 100) this.flags.ton = true;
    if (f > 0.6) {
      this.flags.scaredFor += dt;
      this.flags.wasScared = true;
      if (Math.random() < dt * 0.12) yell('scared');
    } else if (this.flags.wasScared && f < 0.12 && vehicle.speed < 12) {
      this.flags.wasScared = false;
      if (Math.random() < 0.5) yell('calm');
    }
  }

  // The camera, on foot: behind you and a little above, looking past you.
  placeCamera(camera, dt) {
    const p = this.meRoot.position;
    const back = new THREE.Vector3(-Math.sin(this.yaw) * 3.4, 1.9, -Math.cos(this.yaw) * 3.4);
    const want = p.clone().add(back);
    if (!this.camReady) {
      this.camPos.copy(want);
      this.camReady = true;
    }
    this.camPos.lerp(want, 1 - Math.exp(-dt * 6));
    camera.position.copy(this.camPos);
    camera.lookAt(p.x + Math.sin(this.yaw) * 2, p.y + 1.2, p.z + Math.cos(this.yaw) * 2);
  }
}
