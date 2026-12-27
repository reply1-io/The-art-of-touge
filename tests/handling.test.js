import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWorld } from './harness.js';
import { handlingSetup, springFromMrt, lowEnd } from '../src/physics/handling.js';

const midnight = handlingSetup('midnight');

async function settled(handling, tune = {}) {
  const env = await makeWorld('autoClutch');
  env.car.handling = handling;
  Object.assign(env.car.tune, tune);
  env.run(2);
  return env;
}
const roll = (car) => {
  const q = car.body.rotation();
  return Math.abs(Math.asin(2 * (q.x * q.y + q.w * q.z)));
};

test('original handling is untouched, and anything unknown falls back to it', () => {
  assert.equal(handlingSetup('original'), null);
  assert.equal(handlingSetup(undefined), null);
});

test('stiffness converts to real spring rates', () => {
  assert.ok(Math.abs(springFromMrt(5500) - 120600) < 200, `${springFromMrt(5500)}`);
});

test('Midnight sits about 14 mm lower and still, with stock springs or coilovers', async () => {
  for (const tune of [{}, { coilovers: true, springFront: 50000, springRear: 45000, rideHeightFront: -30, rideHeightRear: -30 }]) {
    const a = (await settled(null, tune)).car;
    const b = (await settled(midnight, tune)).car;
    const drop = a.body.translation().y - b.body.translation().y;
    assert.ok(drop > 0.007 && drop < 0.021, `drop ${drop}`);
    assert.ok(b.speed < 0.02, `moving at ${b.speed}`);
  }
});

test('Midnight corners flatter than the original', async () => {
  const lean = {};
  for (const [id, h] of [['original', null], ['midnight', midnight]]) {
    const { car, run } = await settled(h);
    car.trans.requestGear(3, 0);
    run(8, () => ({ throttle: car.forwardSpeed < 17.8 ? 1 : 0 }));
    run(3, () => ({ throttle: car.forwardSpeed < 17.5 ? 1 : 0, steer: -0.45 }));
    lean[id] = roll(car);
  }
  assert.ok(lean.midnight < lean.original * 0.6, JSON.stringify(lean));
});

test('the extra low-down torque is gone by the power peak', () => {
  assert.ok(lowEnd(midnight, 0.3) > 1.07);
  assert.equal(lowEnd(midnight, 0.9), 1);
});
