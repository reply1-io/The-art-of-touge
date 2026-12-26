// How a car comes back from a slide. The tail is kicked out by a set angle at 20 m/s, then: hands
// off, or a countersteer button held for a while. back: how far it swings past straight the other
// way (degrees); rate: how fast (deg/s). node tools/slides.mjs [car,car] [tyre,tyre]
import RAPIER from '@dimforge/rapier3d-compat';
import { Vehicle } from '../src/physics/vehicle.js';
import { CARS, TUNABLE_DEFAULTS } from '../src/config.js';
await RAPIER.init();
export function slide(id, tire, kick, hold, thr = 0.3, speed = 20) {
  const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  w.timestep = 1 / 60;
  w.createCollider(RAPIER.ColliderDesc.cuboid(3000, 0.5, 3000).setTranslation(0, -0.5, 0).setFriction(0.9));
  const spec = CARS[id];
  const car = new Vehicle(w, spec, { ...TUNABLE_DEFAULTS, ...(spec.tuneDefaults || {}), tire }, 'auto');
  car.reset([0, 0.8, 0], 0);
  const step = (o) => {
    car.step(1 / 60, { throttle: 0, brake: 0, handbrake: 0, clutch: false, steer: 0, ...o });
    w.step();
  };
  for (let i = 0; i < 60; i++) step({});
  for (let i = 0; i < 900 && car.forwardSpeed < speed; i++) step({ throttle: 1 });
  // Turn the car across its own path by the kick, the tail still coming round a little.
  const v = car.body.linvel();
  const h = Math.atan2(v.x, v.z) + kick / 57.3;
  car.body.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true);
  car.body.setAngvel({ x: 0, y: (kick / 57.3) * 1.5, z: 0 }, true);
  step({ throttle: thr });
  const sign = Math.sign(car.slideAngle);
  let back = 0;
  let rate = 0;
  let peak = 0;
  let settle = 0;
  for (let i = 0; i < 240; i++) {
    step({ throttle: thr, steer: i / 60 < hold ? 1 : 0 }); // (steer right against a slide to the left)
    const sa = car.slideAngle * 57.3 * sign;
    peak = Math.max(peak, sa);
    back = Math.min(back, sa);
    rate = Math.max(rate, -car.body.angvel().y * 57.3);
    if (Math.abs(sa) > 2) settle = i / 60;
  }
  return { peak, back: -back, rate, settle };
}
if (process.argv[1]?.endsWith('slides.mjs')) {
  for (const id of (process.argv[2] || 'e30,f355').split(',')) for (const tire of (process.argv[3] || 'street').split(','))
    for (const k of [5, 10, 20]) console.log(id, tire, `${k} deg:`, [0, 0.2, 0.5, 1].map((h) => { const r = slide(id, tire, k, h); return `hold ${h}: back ${r.back.toFixed(1)} rate ${r.rate.toFixed(0)} settle ${r.settle.toFixed(1)}`; }).join(' | '));
}
