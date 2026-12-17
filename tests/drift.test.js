import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWorld, DT } from './harness.js';
import { DriftScore } from '../src/game/drift.js';
import { dynoRun } from '../src/physics/dyno.js';
import { TUNABLE_DEFAULTS } from '../src/config.js';

test('drift scoring: a held slide builds a chain that is banked when the car straightens', async () => {
  const { car, run } = await makeWorld('autoClutch');
  Object.assign(car.tune, { angleKit: 'kit' });
  const score = new DriftScore();
  car.trans.requestGear(2, 0);
  const tick = (input) => (t) => {
    score.update(DT, car, false);
    return typeof input === 'function' ? input(t) : input;
  };
  run(5, tick(() => ({ throttle: car.forwardSpeed < 16 ? 1 : 0 })));
  let peak = 0;
  run(2.5, tick((t) => {
    peak = Math.max(peak, score.display.chain);
    return { handbrake: t < 0.5 ? 1 : 0, steer: t < 1.2 ? -0.8 : 0.3, throttle: t > 0.4 ? 1 : 0 };
  }));
  run(4, tick({}));
  assert.ok(peak > 100, `chain reached ${peak}`);
  assert.ok(score.total > 100, `banked ${score.total}`);
});

test('drift scoring: hitting a rail loses the chain', async () => {
  const { car, run } = await makeWorld('autoClutch');
  const score = new DriftScore();
  car.trans.requestGear(2, 0);
  run(5, () => ({ throttle: car.forwardSpeed < 16 ? 1 : 0 }));
  run(1, (t) => {
    score.update(DT, car, false);
    return { handbrake: t < 0.5 ? 1 : 0, steer: -0.8, throttle: 1 };
  });
  assert.ok(score.display.chain > 0);
  score.update(DT, car, true);
  assert.equal(score.display.chain, 0);
  assert.equal(score.total, 0);
});

test('dyno: stock is about 170 hp; ITBs and turbos add power', () => {
  const stock = dynoRun(TUNABLE_DEFAULTS);
  assert.ok(Math.abs(stock.peakHp.hp - 170) < 6, `stock ${stock.peakHp.hp}`);
  const itb = dynoRun({ ...TUNABLE_DEFAULTS, intake: 'itb' });
  const big = dynoRun({ ...TUNABLE_DEFAULTS, turbo: 'big' });
  assert.ok(itb.peakHp.hp > stock.peakHp.hp + 12 && big.peakHp.hp > stock.peakHp.hp * 1.6, `${itb.peakHp.hp} ${big.peakHp.hp}`);
});

// A stand-in car for the scoring rules alone.
const fake = (o = {}) => ({
  slideAngle: 0, speed: 15, forwardSpeed: 15, spec: { drive: 'rwd' },
  wheels: [0, 1, 2, 3].map(() => ({ grounded: true, surface: 'asphalt', slipRatio: 0 })), ...o,
});

test('drift scoring: wheelspin alone counts as a drift', () => {
  const s = new DriftScore();
  const car = fake();
  car.wheels[2].slipRatio = car.wheels[3].slipRatio = 0.8;
  for (let i = 0; i < 60; i++) s.update(1 / 60, car, false);
  assert.ok(s.display.chain > 0 && s.display.tags.includes('WHEELSPIN'));
});

test('drift scoring: close to the wall scores faster, and a banked drift pays', () => {
  const far = new DriftScore();
  const near = new DriftScore();
  const car = fake({ slideAngle: 0.5 });
  for (let i = 0; i < 60; i++) {
    far.update(1 / 60, car, false, 5);
    near.update(1 / 60, car, false, 0.2);
  }
  assert.ok(near.display.chain > far.display.chain * 1.6, `${near.display.chain} vs ${far.display.chain}`);
  let paid = 0;
  near.onBank = (score, dollars) => (paid = dollars);
  const straight = fake();
  for (let i = 0; i < 120; i++) near.update(1 / 60, straight, false);
  assert.ok(paid > 0 && near.total > 0, `paid ${paid}`);
});

test('drift scoring: hitting something loses the drift', () => {
  const s = new DriftScore();
  const car = fake({ slideAngle: 0.5 });
  for (let i = 0; i < 60; i++) s.update(1 / 60, car, false);
  s.update(1 / 60, car, true);
  assert.equal(s.total, 0);
  assert.equal(s.display.message, 'DRIFT LOST');
});
