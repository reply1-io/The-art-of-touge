// Measure the RC30: launch (and wheelie), top speed in gears, braking, steady leaned corners,
// and that pushing too far crashes. node tools/bikepad.mjs [tyre]
import RAPIER from '@dimforge/rapier3d-compat';
import { Vehicle } from '../src/physics/vehicle.js';
import { CARS, TUNABLE_DEFAULTS } from '../src/config.js';
await RAPIER.init();
const tire = process.argv[2] || 'street';
const DT = 1 / 60;
function world(mode = 'auto') {
  const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  w.timestep = DT;
  w.createCollider(RAPIER.ColliderDesc.cuboid(3000, 0.5, 3000).setTranslation(0, -0.5, 0).setFriction(0.9));
  const spec = CARS.rc30;
  const bike = new Vehicle(w, spec, { ...TUNABLE_DEFAULTS, ...spec.tuneDefaults, tire }, mode);
  bike.reset([0, 0.5, 0], 0);
  return { w, bike };
}
const run = (env, s, fn) => {
  for (let i = 0; i < s / DT; i++) {
    env.bike.step(DT, { throttle: 0, brake: 0, handbrake: 0, clutch: false, steer: 0, ...fn(i * DT) });
    env.w.step();
  }
};
const deg = (r) => ((r * 180) / Math.PI).toFixed(1);
// 1. Launch: 0-100 km/h, the biggest wheelie, speed after 20 s.
{
  const e = world();
  let t100 = null;
  let wh = 0;
  let t = 0;
  run(e, 25, (tt) => {
    t = tt;
    wh = Math.max(wh, e.bike.wheelie);
    if (t100 === null && e.bike.forwardSpeed > 27.8) t100 = tt;
    return { throttle: 1 };
  });
  console.log(`launch: 0-100 km/h ${t100?.toFixed(2)} s, max wheelie ${deg(wh)} deg, after 25 s ${(e.bike.forwardSpeed * 3.6).toFixed(0)} km/h, gear ${e.bike.trans.gear}, crashed ${e.bike.crash?.kind ?? 'no'}`);
}
// 1b. Launch with the rider's weight back: a wheelie; then weight forward brings it down.
{
  const e = world();
  let wh = 0;
  run(e, 3, () => {
    wh = Math.max(wh, e.bike.wheelie);
    return { throttle: 1, rider: { y: -1 } };
  });
  const up = e.bike.wheelie;
  run(e, 1.5, () => ({ throttle: 1, rider: { y: 1 } }));
  console.log(`weight back: max wheelie ${deg(wh)} deg (at 3 s ${deg(up)}), weight forward after 1.5 s ${deg(e.bike.wheelie)} deg, crashed ${e.bike.crash?.kind ?? 'no'}`);
}
// 2. Braking from 100 km/h upright.
{
  const e = world();
  run(e, 12, () => ({ throttle: e.bike.forwardSpeed < 27.8 ? 0.6 : 0 }));
  const v0 = e.bike.forwardSpeed;
  let d = 0;
  let p0 = e.bike.body.translation();
  run(e, 0.8, () => ({ brake: 1 }));
  const v1 = e.bike.forwardSpeed;
  console.log(`brake: ${((v0 - v1) / 0.8 / 9.81).toFixed(2)} g from ${(v0 * 3.6).toFixed(0)} km/h, crashed ${e.bike.crash?.kind ?? 'no'}`);
}
// 3. Steady corners at a speed, steering held at a fraction.
for (const [steer, speed] of [
  [0.4, 20],
  [0.7, 20],
  [1, 20],
  [1, 30],
  [0.6, 8],
]) {
  const e = world();
  run(e, 10, () => ({ throttle: e.bike.forwardSpeed < speed ? 0.8 : 0 }));
  let ay = 0;
  let n = 0;
  let pv = e.bike.body.linvel();
  run(e, 4, (t) => {
    const v = e.bike.body.linvel();
    const a = { x: (v.x - pv.x) / DT, z: (v.z - pv.z) / DT };
    pv = v;
    if (t > 2.5 && !e.bike.crash) {
      const sp = Math.hypot(v.x, v.z);
      ay += Math.abs(a.x * v.z - a.z * v.x) / sp / 9.81;
      n++;
    }
    return { steer: steer * Math.min(1, t / 0.4), throttle: Math.max(0, Math.min(1, 0.35 + (speed - e.bike.forwardSpeed) * 0.05)) };
  });
  console.log(`corner steer ${steer} @ ${speed} m/s: lean ${deg(e.bike.lean)} deg, lat ${(ay / Math.max(1, n)).toFixed(2)} g (tan lean ${Math.tan(Math.abs(e.bike.lean)).toFixed(2)}), slip F ${deg(e.bike.front.slipAngle)} R ${deg(e.bike.rear.slipAngle)}, speed ${e.bike.forwardSpeed.toFixed(1)}, crashed ${e.bike.crash?.kind ?? 'no'}`);
}
// 4. Too much: braking hard while leaned, and full throttle leaned in 2nd.
{
  const e = world();
  run(e, 10, () => ({ throttle: e.bike.forwardSpeed < 22 ? 0.8 : 0 }));
  run(e, 2, (t) => ({ steer: 1, throttle: 0.35 }));
  run(e, 1.5, () => ({ steer: 1, brake: 1 }));
  console.log(`full lean + full brake: crashed ${e.bike.crash?.kind ?? 'no'}`);
}
{
  const e = world();
  run(e, 6, () => ({ throttle: e.bike.forwardSpeed < 12 ? 0.8 : 0 }));
  run(e, 1.5, (t) => ({ steer: 1, throttle: 0.3 }));
  run(e, 2, () => ({ steer: 1, throttle: 1 }));
  console.log(`full lean + full throttle at 12 m/s: crashed ${e.bike.crash?.kind ?? 'no'}, rear slip ${deg(e.bike.rear.slipAngle)}`);
}
// 5. Slalom: flick left / right.
{
  const e = world();
  run(e, 10, () => ({ throttle: e.bike.forwardSpeed < 25 ? 0.8 : 0 }));
  let maxRate = 0;
  run(e, 4, (t) => {
    maxRate = Math.max(maxRate, Math.abs(e.bike.leanRate));
    return { steer: Math.sin(t * 3) > 0 ? 1 : -1, throttle: 0.4 };
  });
  console.log(`slalom @ 25 m/s: peak roll rate ${deg(maxRate)} deg/s, crashed ${e.bike.crash?.kind ?? 'no'}`);
}
