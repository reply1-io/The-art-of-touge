// The RC30: it steers by leaning, holds a steady corner, accelerates and brakes like a superbike,
// and goes down when it's pushed past its tyres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Vehicle } from '../src/physics/vehicle.js';
import { CARS, TUNABLE_DEFAULTS } from '../src/config.js';

const DT = 1 / 60;
async function ride(tire = 'street') {
  await RAPIER.init();
  const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  w.timestep = DT;
  w.createCollider(RAPIER.ColliderDesc.cuboid(3000, 0.5, 3000).setTranslation(0, -0.5, 0));
  const bike = new Vehicle(w, CARS.rc30, { ...TUNABLE_DEFAULTS, tire }, 'auto');
  bike.reset([0, 0.5, 0], 0);
  const run = (s, fn) => {
    for (let i = 0; i < s / DT; i++) {
      bike.step(DT, { throttle: 0, brake: 0, handbrake: 0, clutch: false, steer: 0, ...fn(i * DT) });
      w.step();
    }
  };
  return { bike, run };
}

test('the RC30 is a motorcycle', async () => {
  const { bike } = await ride();
  assert.ok(bike.isBike);
});

test('pulls to 100 km/h in under six seconds and brakes at about 0.8 g', async () => {
  const { bike, run } = await ride();
  let t100 = null;
  run(8, (t) => {
    if (t100 === null && bike.forwardSpeed > 27.8) t100 = t;
    return { throttle: 1 };
  });
  assert.ok(t100 !== null && t100 < 6, `0-100 in ${t100}`);
  run(4, () => ({ throttle: bike.forwardSpeed < 27.8 ? 0.5 : 0 }));
  const v0 = bike.forwardSpeed;
  run(0.8, () => ({ brake: 1 }));
  const g = (v0 - bike.forwardSpeed) / 0.8 / 9.81;
  assert.ok(g > 0.65 && g < 1.1, `braking ${g.toFixed(2)} g`);
  assert.equal(bike.crash, null);
});

test('leaning turns it: a steady corner balances the lean', async () => {
  const { bike, run } = await ride();
  run(10, () => ({ throttle: bike.forwardSpeed < 20 ? 0.8 : 0 }));
  const yaw0 = bike.yaw;
  run(4, (t) => ({ steer: 0.7 * Math.min(1, t / 0.4), throttle: Math.max(0, Math.min(1, 0.3 + (20 - bike.forwardSpeed) * 0.2)) }));
  assert.equal(bike.crash, null);
  assert.ok(bike.lean > 0.45 && bike.lean < 0.7, `lean ${bike.lean}`); // right
  assert.ok(bike.yaw < yaw0 - 1, 'turned right');
  // tan(lean) = a_lat / g
  const ay = bike.u * bike.r;
  assert.ok(Math.abs(ay / 9.81 - Math.tan(bike.lean)) < 0.08, `lat ${(ay / 9.81).toFixed(2)} g vs tan lean ${Math.tan(bike.lean).toFixed(2)}`);
});

test('full brake at full lean puts it down, and it comes back after the crash', async () => {
  const { bike, run } = await ride();
  let done = false;
  bike.onCrashDone = () => {
    done = true;
  };
  run(10, () => ({ throttle: bike.forwardSpeed < 22 ? 0.8 : 0 }));
  run(2, () => ({ steer: 1, throttle: 0.35 }));
  run(1.5, () => ({ steer: 1, brake: 1 }));
  assert.ok(bike.crash, 'crashed');
  run(5, () => ({}));
  assert.ok(done, 'crash finished');
  bike.reset([0, 0.5, 0], 0);
  assert.equal(bike.crash, null);
});
