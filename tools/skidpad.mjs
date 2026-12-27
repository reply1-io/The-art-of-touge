// Measure how a car behaves: roll in a steady corner, dive under braking, squat on launch,
// max lateral g, and slip angles. node skidpad.mjs [carId] [tyre] [handling]
import RAPIER from '@dimforge/rapier3d-compat';
import { Vehicle } from '../src/physics/vehicle.js';
import { handlingSetup } from '../src/physics/handling.js';
import { CARS, TUNABLE_DEFAULTS } from '../src/config.js';
await RAPIER.init();
const id = process.argv[2] || 'f355';
const tire = process.argv[3];
const handling = handlingSetup(process.argv[4]);
const DT = 1 / 60;
function world() {
  const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); w.timestep = DT;
  w.createCollider(RAPIER.ColliderDesc.cuboid(3000, 0.5, 3000).setTranslation(0, -0.5, 0).setFriction(0.9));
  const spec = CARS[id];
  const car = new Vehicle(w, spec, { ...TUNABLE_DEFAULTS, ...(spec.tuneDefaults || {}), ...(tire ? { tire } : {}) }, 'auto');
  car.handling = handling;
  car.reset([0, 0.8, 0], 0);
  return { w, car };
}
const angles = (car) => { const r = car.body.rotation(); const q = [r.x, r.y, r.z, r.w];
  // roll about car z, pitch about car x (small-angle from the car's up vector)
  const up = [2*(q[0]*q[1]-q[3]*q[2]), 1-2*(q[0]*q[0]+q[2]*q[2]), 2*(q[1]*q[2]+q[3]*q[0])];
  const right = [1-2*(q[1]*q[1]+q[2]*q[2]), 2*(q[0]*q[1]+q[3]*q[2]), 2*(q[0]*q[2]-q[3]*q[1])];
  const fwd = [2*(q[0]*q[2]+q[3]*q[1]), 2*(q[1]*q[2]-q[3]*q[0]), 1-2*(q[0]*q[0]+q[1]*q[1])];
  return { roll: Math.asin(right[1]) * 57.3, pitch: -Math.asin(fwd[1]) * 57.3 }; };
const run = (env, s, fn) => { for (let i = 0; i < s / DT; i++) { env.car.step(DT, { throttle: 0, brake: 0, handbrake: 0, clutch: false, steer: 0, ...fn(i * DT) }); env.w.step(); } };
// 1. brake dive from ~30 m/s, launch squat
let e = world(); run(e, 1, () => ({}));
const rest = angles(e.car);
let squat = 0; run(e, 1.2, () => { squat = Math.min(squat, angles(e.car).pitch - rest.pitch); return { throttle: 1 }; });
run(e, 12, (t) => ({ throttle: e.car.forwardSpeed < 30 ? 1 : 0 }));
let dive = 0, decel = 0, v0 = e.car.forwardSpeed; run(e, 1.0, () => { dive = Math.max(dive, angles(e.car).pitch - rest.pitch); return { brake: 1 }; });
decel = (v0 - e.car.forwardSpeed) / 1.0 / 9.81;
// 2. steady corner at ~22 m/s with partial and full steering
const corner = (steer, speed) => { const env = world(); run(env, 1, () => ({}));
  run(env, 14, () => ({ throttle: env.car.forwardSpeed < speed ? 1 : 0, brake: env.car.forwardSpeed > speed + 2 ? 0.3 : 0 }));
  let latG = 0, roll = 0, slipF = 0, slipR = 0, n = 0, yaw = 0;
  let pv = env.car.body.linvel();
  run(env, 4, (t) => { const v = env.car.body.linvel(); const a = { x: (v.x - pv.x) / DT, z: (v.z - pv.z) / DT }; pv = v;
    if (t > 2.5) { const sp = Math.hypot(v.x, v.z); latG += Math.abs(a.x * v.z - a.z * v.x) / sp / 9.81; roll += Math.abs(angles(env.car).roll - rest.roll);
      slipF += Math.abs(Math.atan2(env.car.wheels[0].vy, Math.abs(env.car.wheels[0].vx) + 0.1)) * 57.3; slipR += Math.abs(Math.atan2(env.car.wheels[2].vy, Math.abs(env.car.wheels[2].vx) + 0.1)) * 57.3; n++; }
    return { steer: steer * Math.min(1, t / 1.5), throttle: Math.max(0, Math.min(1, 0.25 + (speed - env.car.forwardSpeed) * 0.15)) }; });
  return { steer, speed: +env.car.forwardSpeed.toFixed(1), latG: +(latG / n).toFixed(2), roll: +(roll / n).toFixed(2), slipF: +(slipF / n).toFixed(1), slipR: +(slipR / n).toFixed(1), slide: +(env.car.slideAngle * 57.3).toFixed(1) }; };
console.log(id, { squatDeg: +squat.toFixed(2), diveDeg: +dive.toFixed(2), brakeG: +decel.toFixed(2) });
for (const [s, v] of [[0.25, 25], [0.5, 20], [1, 15], [1, 25]]) console.log(corner(s, v));
// Hairpin: 14 m/s, full lock, part throttle (0.4 then 0.8): does it hold, push or spin?
for (const thr of [0.4, 0.8]) {
  const env = world(); run(env, 1, () => ({}));
  run(env, 10, () => ({ throttle: env.car.forwardSpeed < 14 ? 1 : 0, brake: env.car.forwardSpeed > 16 ? 0.3 : 0 }));
  let maxSlide = 0, maxYaw = 0;
  run(env, 4, (t) => { maxSlide = Math.max(maxSlide, Math.abs(env.car.slideAngle) * 57.3); maxYaw = Math.max(maxYaw, Math.abs(env.car.body.angvel().y) * 57.3); return { steer: Math.min(1, t / 0.3), throttle: thr }; });
  console.log('hairpin thr', thr, { gear: env.car.trans.gear, speed: +env.car.forwardSpeed.toFixed(1), maxSlide: +maxSlide.toFixed(1), maxYawDegS: Math.round(maxYaw) });
}
// Lift-off mid corner at 22 m/s, 0.5 steer: how much does it rotate?
{ const env = world(); run(env, 1, () => ({}));
  run(env, 12, () => ({ throttle: env.car.forwardSpeed < 22 ? 1 : 0, brake: env.car.forwardSpeed > 24 ? 0.3 : 0 }));
  run(env, 2.5, (t) => ({ steer: 0.5 * Math.min(1, t / 1.5), throttle: Math.max(0, Math.min(1, 0.25 + (22 - env.car.forwardSpeed) * 0.15)) }));
  const before = env.car.slideAngle * 57.3; let maxSlide = 0;
  run(env, 1.5, () => { maxSlide = Math.max(maxSlide, Math.abs(env.car.slideAngle) * 57.3); return { steer: 0.5, throttle: 0 }; });
  console.log('lift-off', { before: +before.toFixed(1), maxSlide: +maxSlide.toFixed(1) });
}
// Catching a slide with a short countersteer tap (a button press): how far does it snap back the
// other way?
for (const tap of [0.15, 0.3, 0.6]) {
  const env = world(); run(env, 1, () => ({}));
  run(env, 12, () => ({ throttle: env.car.forwardSpeed < 20 ? 1 : 0, brake: env.car.forwardSpeed > 22 ? 0.3 : 0 }));
  let phase = 0, tTap = 0, peak = 0, back = 0, sideSign = 0, tEnd = 0, maxSteer = 0, yawBack = 0, yawSign = 0;
  run(env, 7, (t) => {
    const sa = env.car.slideAngle * 57.3;
    if (phase === 0) { if (t > 1.2 && Math.abs(sa) > 18) { phase = 1; tTap = t; sideSign = Math.sign(sa); yawSign = Math.sign(env.car.body.angvel().y); } return { steer: 0.6, throttle: t > 1 ? 1 : 0.4 }; }
    peak = Math.max(peak, sa * sideSign); maxSteer = Math.max(maxSteer, Math.abs(env.car.steer) * 57.3); yawBack = Math.max(yawBack, -env.car.body.angvel().y * yawSign * 57.3);
    if (phase === 1 && t - tTap < tap) return { steer: -1, throttle: 0.3 }; // countersteer (the turn was steer +0.6)
    back = Math.min(back, sa * sideSign);
    return { steer: 0, throttle: 0.3 };
  });
  console.log('catch tap', tap, { slidePeak: +peak.toFixed(1), snapBack: +(-back).toFixed(1), yawBackDegS: Math.round(yawBack), wheelDeg: +maxSteer.toFixed(1), speed: +env.car.forwardSpeed.toFixed(1) });
}
