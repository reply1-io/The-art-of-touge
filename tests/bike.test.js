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
  run(4, (t) => ({ steer: 0.7 * Math.min(1, t / 0.4) })); // (coasting: gas stands it up)
  assert.equal(bike.crash, null);
  assert.ok(bike.lean > 0.45 && bike.lean < 0.7, `lean ${bike.lean}`); // right
  assert.ok(bike.yaw < yaw0 - 0.7, 'turned right');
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

test('balance: it stands itself up at speed, and countersteers into a lean', async () => {
  const { bike, run } = await ride();
  run(8, () => ({ throttle: bike.forwardSpeed < 20 }));
  // A nudge with hands off: trail steers it back upright.
  bike.leanRate = 0.5;
  run(2, () => ({}));
  assert.ok(Math.abs(bike.lean) < 0.03, `lean after a nudge ${bike.lean}`);
  // Asking for a right lean: the front first steers left (delta < 0), then into the turn.
  let first = null;
  let late = 0;
  run(2, (t) => {
    if (first === null && Math.abs(bike.delta) > 0.001) first = bike.delta;
    if (t > 1.5) late += bike.delta;
    return { steer: 0.6 };
  });
  assert.ok(first < 0, `countersteer ${first}`);
  assert.ok(late > 0 && bike.lean > 0.3, `into the turn: delta ${late}, lean ${bike.lean}`);
  assert.equal(bike.crash, null);
});

test('weight forward on the brakes lifts the rear (a stoppie); weight back on the gas lifts the front', async () => {
  const a = await ride();
  a.run(8, () => ({ throttle: a.bike.forwardSpeed < 25 }));
  let stoppie = 0;
  a.run(0.8, () => {
    stoppie = Math.max(stoppie, a.bike.stoppie);
    return { brake: 1, rider: { y: 1 } };
  });
  assert.ok(stoppie > 0.05, `stoppie ${stoppie}`);
  const b = await ride();
  let wheelie = 0;
  b.run(2, () => {
    wheelie = Math.max(wheelie, b.bike.wheelie);
    return { throttle: 1, rider: { y: -1 } };
  });
  assert.ok(wheelie > 0.05, `wheelie ${wheelie}`);
});

test('gas mid-corner stands it up; full lock and full gas slides the rear instead', async () => {
  const a = await ride();
  a.run(8, () => ({ throttle: a.bike.forwardSpeed < 15 }));
  a.run(2, () => ({ steer: 0.6 }));
  const lean0 = a.bike.lean;
  a.run(1, () => ({ steer: 0.6, throttle: 1 }));
  assert.ok(a.bike.lean < lean0 * 0.75, `stood up: ${lean0} -> ${a.bike.lean}`);
  const b = await ride();
  b.run(8, () => ({ throttle: b.bike.forwardSpeed < 15 }));
  b.run(2, () => ({ steer: 1 }));
  let slide = 0;
  b.run(1, () => {
    slide = Math.max(slide, Math.abs(b.bike.rear.slipAngle));
    return { steer: 1, throttle: 1 };
  });
  assert.ok(b.bike.lean > 0.6, `held down: ${b.bike.lean}`);
  assert.ok(slide > 0.15, `rear slide ${slide}`);
});
