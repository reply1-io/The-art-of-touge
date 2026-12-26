import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Smoother, STEPS } from '../src/render/smooth.js';

const run = (start, cost, frames) => {
  const seen = [];
  const s = new Smoother(start, (_, k) => seen.push(k));
  for (let i = 0; i < frames; i++) s.frame(cost(s.step));
  return { s, seen };
};
test('a quick phone keeps the full picture', () => {
  assert.deepEqual(run(0, () => 16.7, 3000).seen, [0]);
});
test('a slow phone steps down until it runs at 60, then stays', () => {
  const { s, seen } = run(0, (k) => [33, 24, 16.7, 16.7][k], 6000);
  assert.equal(s.step, 2);
  assert.deepEqual(seen, [0, 1, 2]);
});
test('it tries the better picture once when things run well, and keeps it if it can', () => {
  assert.equal(run(2, () => 16.7, 9000).s.step, 0);
});
test('a phone held at 30 by low power mode keeps its picture', () => {
  assert.equal(run(1, () => 33.3, 6000).s.step, 1);
});
test('one hitch changes nothing', () => {
  let n = 0;
  assert.equal(run(0, () => (++n % 50 === 0 ? 120 : 16.7), 3000).s.step, 0);
  assert.ok(STEPS.length > 2);
});
