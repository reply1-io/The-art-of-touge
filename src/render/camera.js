// Chase camera (smoothed, swings toward the direction of travel in a slide), and the cameras
// fixed to the car: bumper, bonnet (hood) and roof.
import * as THREE from 'three';
import { CAM } from './cockpit.js';
import { drivingLens } from '../game/replay.js';
import { fishZoom } from './vhs.js';

const GROUND = -0.62; // body space: the car model's body group sits this far below the origin

const tmp = new THREE.Vector3();
// Field of view at a standstill for each camera.
const BASE_FOV = { chase: 60, locked: 60, cockpit: 88, bumper: 70, hood: 70, roof: 70 };
const ray = new THREE.Raycaster();

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'chase';
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.ready = false;
    // In-car head movement: 1 = road seats (your head is thrown about), small = bucket seats.
    this.headSway = 1;
    this.head = new THREE.Vector3(); // smoothed head offset in the car's frame
    this.prevVel = new THREE.Vector3();
    this.acc = new THREE.Vector3();
    this.fov = 60;
    // Your chosen field of view (50..150, from the pause menu). The chase camera moves in or out
    // with it so the car stays about the same size on screen: wider shows more of the road around.
    this.userFov = 60;
    this.t = 0;
    this.react = new THREE.Vector2(); // x: pitch, y: height
    this.lag = 0; // chase camera: metres it has dropped back (throttle) or come in (braking)
    // This camera's adjustments from the settings: { fov, tilt (deg), x (-100..100), closer (-100..100), pitch (deg) }.
    this.adjust = { fov: 60, tilt: 0, x: 0, closer: 0, pitch: 0 };
  }

  snap() {
    this.ready = false;
  }

  // How far behind and above the car the chase camera sits for the chosen field of view: at 60
  // degrees, 5.8 m back and 2.3 m up; wider moves it in (never inside the car), narrower back.
  #chaseOffset(fast) {
    // The fisheye swells the middle of the picture, where the car is: back off by as much.
    // Relative to a plain 60-degree lens at 5.8 m back: the car stays the same size on screen.
    const k = this.#sizeFor(this.userFov) * Math.tan((30 * Math.PI) / 180);
    // Closer / further: in to about a metre and a half behind the car, or out to five times as far.
    const c = this.adjust.closer || 0;
    const back = c >= 0 ? Math.max(1.5, 5.8 * k * (1 - c * 0.0075)) : Math.max(2.6, 5.8 * k) * (1 - c * 0.04);
    const up = Math.max(1.45, (2.3 - fast * 0.35) * Math.sqrt(k));
    // Pitch: swing the camera up over the car (looking down on it) or down toward the road,
    // keeping its distance.
    const pitch = ((this.adjust.pitch || 0) * Math.PI) / 180;
    if (!pitch) return { back, up, look: 9 };
    const d = Math.hypot(back, up);
    const a = Math.max(0.04, Math.atan2(up, back) + pitch);
    // (looking down from higher up, it aims nearer the car so the car stays in the picture)
    return { back: d * Math.cos(a), up: d * Math.sin(a), look: 9 * Math.max(0.12, 1 - Math.max(0, this.adjust.pitch) / 32) };
  }

  // The bonnet and roof camera mounts, in the car's own space: rays dropped onto the car's
  // model along its centre line. Found again every few seconds (a new kit, the pop-ups).
  #mounts(carObject) {
    const now = performance.now();
    const c = this.mountCache;
    if (c && c.obj === carObject && now - c.t < 3000) return c;
    carObject.updateMatrixWorld(true);
    const meshes = [];
    carObject.traverseVisible((o) => {
      // (the body itself: not the light beams and glows, the pop-ups or see-through bits)
      const mat = o.material;
      if (o.isMesh && !o.userData.popup && mat && !mat.isMeshBasicMaterial && !(mat.transparent && mat.opacity < 0.5)) meshes.push(o);
    });
    const down = new THREE.Vector3(0, -1, 0).transformDirection(carObject.matrixWorld);
    const top = 3;
    const surface = (z) => {
      ray.set(carObject.localToWorld(new THREE.Vector3(0, top, z)), down);
      ray.far = 6;
      const hit = ray.intersectObjects(meshes, false)[0];
      return hit ? carObject.worldToLocal(hit.point.clone()).y : null;
    };
    // Roof: the highest point between the windscreen and the back window.
    let roof = { y: GROUND + 1.4, z: -0.3 };
    for (let z = -0.9; z <= 0.5; z += 0.1) {
      const y = surface(z);
      if (y !== null && y > roof.y - 1 && (roof.found ? y > roof.y : true)) roof = { y, z, found: true };
    }
    // Bonnet: about 0.9 m behind the nose, or just ahead of the windscreen if that's nearer.
    // The nose: the furthest point forward where the rays still land on the car's body.
    let nose = 1.8;
    for (let z = 3; z > 1; z -= 0.05) {
      const y = surface(z);
      if (y !== null && y > GROUND + 0.3) {
        nose = z;
        break;
      }
    }
    let hz = nose - 0.95;
    let hy = surface(hz);
    // (a steep rise ahead of the camera means we're at the screen already: step forward)
    for (let i = 0; i < 4 && hy !== null && hy > roof.y - 0.25; i++) hy = surface((hz += 0.15));
    const hood = { y: (hy ?? GROUND + 0.95) + 0.22, z: hz };
    this.mountCache = { obj: carObject, t: now, hood, roof: { y: roof.y + 0.28, z: roof.z } };
    return this.mountCache;
  }

  // How far back the camera has to be (relative) for the car to look the same size on screen.
  #sizeFor(v) {
    const lens = drivingLens(v);
    const hv = (lens.fov * Math.PI) / 360;
    const z = lens.fish > 0.001 ? fishZoom(lens.fish, hv, this.camera.aspect || 2, 0.7) : 1;
    const mag = 1 / (z * (1 - lens.fish * (1 - hv / Math.tan(hv))));
    return mag / Math.tan(hv);
  }

  // carObject: the rendered car (interpolated pose). velocity: world linear velocity.
  update(dt, carObject, velocity) {
    this.#place(dt, carObject, velocity);
    // Centre and tilt from the settings: slide the camera sideways, then pitch it.
    const a = this.adjust;
    if (a.x) {
      const span = this.mode === 'chase' || this.mode === 'locked' ? 1.5 : this.mode === 'cockpit' ? 0.4 : 0.8;
      this.camera.position.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion), (a.x / 100) * span);
    }
    if (a.tilt) this.camera.rotateX((a.tilt * Math.PI) / 180);
    this.#speedFeel(dt, carObject, velocity);
  }

  // Sense of speed. The field of view opens up as you go faster (the road rushes past at the
  // edges), and above 50 mph the camera starts to shake, a fine buzz that grows with speed.
  #speedFeel(dt, carObject, velocity) {
    const cam = this.camera;
    const mph = Math.hypot(velocity.x, velocity.z) * 2.237;
    const base = Math.min(150, Math.max(30, this.adjust.fov ?? BASE_FOV[this.mode] ?? 60));
    const room = Math.max(0, 1 - (this.userFov - 60) / 120);
    // Only a touch wider at speed (up to +4 degrees by 110 mph), so you can still see ahead.
    const widen = Math.max(0, Math.min(1, (mph - 20) / 90)) ** 1.2 * 4 * room;
    this.fov += (base + widen - this.fov) * (1 - Math.exp(-dt * 3));
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
    // The camera reacts to the car, barely: it settles back a hair under acceleration, dips
    // forward under braking, and gives over crests and dips. (Not with the locked bucket view.)
    const locked = this.mode === 'locked';
    if (!locked) {
      const clampAbs = (v, m) => Math.max(-m, Math.min(m, v));
      this.react.x += (clampAbs(-this.acc.z * 0.0009, 0.008) - this.react.x) * (1 - Math.exp(-dt * 4));
      this.react.y += (clampAbs(-this.acc.y * 0.0025, 0.03) - this.react.y) * (1 - Math.exp(-dt * 5));
      cam.position.y += this.react.y;
      cam.rotateX(this.react.x);
    }
    // Shake: off below 50 mph, then grows with speed. Several mixed frequencies so it feels like
    // the car buzzing over the road, not a regular wobble.
    this.t += dt;
    const k = Math.max(0, Math.min(1.4, (mph - 50) / 55));
    if (k <= 0) return;
    const amp = k ** 1.5;
    const t = this.t;
    const n = (a, b, c) => (Math.sin(t * a + 1.3) + Math.sin(t * b + 4.1) * 0.6 + Math.sin(t * c + 2.7) * 0.35) / 1.95;
    const inCar = this.mode !== 'chase' && this.mode !== 'locked';
    const m = inCar ? 0.012 : 0.028; // metres at full strength
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    cam.position.addScaledVector(right, n(31, 47, 73) * m * amp).addScaledVector(up, n(37, 59, 89) * m * amp * 1.3);
    cam.rotateZ(n(23, 41, 67) * 0.004 * amp);
    cam.rotateX(n(29, 53, 79) * 0.0025 * amp);
  }

  #place(dt, carObject, velocity) {
    const cam = this.camera;
    const q = carObject.quaternion;
    const fwd = tmp.set(0, 0, 1).applyQuaternion(q).setY(0).normalize().clone();
    // Acceleration in the car's frame (x left, z forward), smoothed.
    const vel = new THREE.Vector3(velocity.x, velocity.y, velocity.z);
    if (dt > 0) {
      const a = vel.clone().sub(this.prevVel).divideScalar(dt).applyQuaternion(q.clone().invert());
      this.acc.lerp(a, 1 - Math.exp(-dt * 6));
    }
    this.prevVel.copy(vel);
    if (this.mode === 'cockpit') {
      // Driver's eyes, looking down the road over the bonnet. In road seats the head leans
      // against the corners and nods under braking; bucket seats hold it almost still.
      const k = this.headSway;
      const target = new THREE.Vector3(
        Math.max(-0.09, Math.min(0.09, -this.acc.x * 0.009 * k)),
        Math.max(-0.03, Math.min(0.03, -Math.abs(this.acc.x) * 0.0015 * k)),
        Math.max(-0.06, Math.min(0.06, -this.acc.z * 0.006 * k)),
      );
      this.head.lerp(target, 1 - Math.exp(-dt * 8));
      // An action camera bolted to the car: it moves with the cabin, only a little with the head.
      // Closer: forward toward the windscreen and on out over the bonnet (up to 2 m), or back
      // (up to 4 m, out through the back of the car).
      const c = this.adjust.closer || 0;
      const dz = c > 0 ? c * 0.02 : c * 0.04;
      const p = new THREE.Vector3(CAM.x + this.head.x * 0.3, CAM.y + GROUND + this.head.y * 0.3, CAM.z + dz + this.head.z * 0.3).applyQuaternion(q).add(carObject.position);
      cam.position.copy(p);
      // The head tilts a little with the lean.
      cam.up.set(0, 1, 0).applyQuaternion(q);
      cam.lookAt(p.clone().add(new THREE.Vector3(0, -2.6, 10).applyQuaternion(q)));
      this.ready = false;
      return;
    }
    if (this.mode === 'hood' || this.mode === 'roof') {
      // On the bonnet, just ahead of the windscreen; or up on the roof. Where those are comes
      // from the car's own model (found by looking down onto it), so it fits every car and kit.
      const m = this.#mounts(carObject);
      const at = this.mode === 'hood' ? m.hood : m.roof;
      const p = new THREE.Vector3(0, at.y, at.z + (this.adjust.closer || 0) * 0.06).applyQuaternion(q).add(carObject.position);
      cam.position.copy(p);
      cam.up.set(0, 1, 0).applyQuaternion(q);
      cam.lookAt(p.clone().add(new THREE.Vector3(0, this.mode === 'hood' ? -0.1 : -0.7, 10).applyQuaternion(q)));
      this.ready = false;
      return;
    }
    if (this.mode === 'bumper') {
      const p = new THREE.Vector3(0, -0.08, 2.15 + (this.adjust.closer || 0) * 0.06).applyQuaternion(q).add(carObject.position);
      cam.position.copy(p);
      cam.up.set(0, 1, 0).applyQuaternion(q);
      cam.lookAt(p.clone().add(new THREE.Vector3(0, -0.02, 10).applyQuaternion(q)));
      this.ready = false;
      return;
    }
    cam.up.set(0, 1, 0);
    // Locked: bolted to the car. It sits dead behind it and turns with it, with no lag and no
    // swing toward the slide, so the car never moves on screen.
    if (this.mode === 'locked') {
      const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(fwd.x, fwd.z));
      const { back, up, look } = this.#chaseOffset(0);
      cam.position.copy(new THREE.Vector3(0, up, -back).applyQuaternion(yawQ).add(carObject.position));
      cam.lookAt(new THREE.Vector3(0, 0.6, look).applyQuaternion(yawQ).add(carObject.position));
      this.pos.copy(cam.position);
      this.look.copy(carObject.position);
      this.ready = false;
      return;
    }
    // Behind the car, leaning toward the direction of travel when sliding.
    const v = new THREE.Vector3(velocity.x, 0, velocity.z);
    const speed = v.length();
    const dir = fwd.clone();
    if (speed > 3 && v.dot(fwd) > 0) dir.lerp(v.normalize(), 0.35).normalize();
    // At speed the camera drops a little lower and trails a little further back.
    const fast = Math.min(1, speed / 45);
    const { back: back0, up, look: lookAhead } = this.#chaseOffset(fast);
    // The camera can't quite keep up: on hard throttle it eases back a little, braking hard it
    // comes in a touch, then settles. Slow and small, so you feel it more than see it.
    const lagTo = Math.max(-0.35, Math.min(0.4, this.acc.z * 0.045));
    this.lag += (lagTo - this.lag) * (1 - Math.exp(-dt * 2.2));
    const back = back0 + this.lag;
    const target = carObject.position.clone().addScaledVector(dir, -back).add(new THREE.Vector3(0, up, 0));
    const look = carObject.position.clone().addScaledVector(fwd, lookAhead).add(new THREE.Vector3(0, 0.6, 0));
    if (!this.ready) {
      this.pos.copy(target);
      this.look.copy(look);
      this.relPos = null;
      this.relLook = null;
      this.ready = true;
    }
    // Smooth the camera's offset from the car, not its position in the world: a lagging position
    // falls further behind the faster you go (metres back at 100 mph); the offset stays put.
    this.relPos ??= this.pos.clone().sub(carObject.position);
    this.relLook ??= this.look.clone().sub(carObject.position);
    this.relPos.lerp(target.sub(carObject.position), 1 - Math.exp(-dt * 7));
    this.relLook.lerp(look.sub(carObject.position), 1 - Math.exp(-dt * 12));
    this.pos.copy(carObject.position).add(this.relPos);
    this.look.copy(carObject.position).add(this.relLook);
    if (this.pos.y < carObject.position.y + 0.6) this.pos.y = carObject.position.y + 0.6;
    cam.position.copy(this.pos);
    cam.lookAt(this.look);
  }
}
