import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/world/tracks.js';
import { CORNERS, TUNE_NOTES, tuneAt } from '../src/world/haruna.js';

const T = TRACKS.haruna;
const road = T.road();
const y = (m) => road.y[Math.round(T.markAt(m) / 2)];

test('Mt. Haruna: 30 numbered corners, counting down, each turning the right way', () => {
  assert.deepEqual(CORNERS.map((c) => c[0]), Array.from({ length: 30 }, (_, k) => 30 - k));
  for (const [n, deg, r] of CORNERS) {
    const i = Math.round((T.markAt(`c${n}`) + T.markAt(`e${n}`)) / 4);
    assert.equal(Math.sign(road.kappa[i]), Math.sign(deg), `corner ${n}`);
    assert.ok(Math.abs(1 / road.kappa[i] - Math.sign(deg) * r) < r * 0.25, `corner ${n}: ${(1 / road.kappa[i]).toFixed(1)} m`);
  }
});

test('Mt. Haruna: about 7.5 km from the pass down, the overlook where it really is', () => {
  const down = road.length - T.markAt('pass');
  assert.ok(Math.abs(down - 7500) < 300, `${down} m`);
  // 1,029 m at corner 23, with Ikaho at 742 m.
  assert.ok(Math.abs(y('c23') - (1029 - 742)) < 4, `${y('c23')}`);
});

test('Mt. Haruna: gutters at 13 and 12 on the inside, bumps on the road', () => {
  for (const n of [13, 12]) {
    const i = Math.round((T.markAt(`c${n}`) + T.markAt(`e${n}`)) / 4);
    const inside = road.kappa[i] > 0 ? road.gutterLeft : road.gutterRight;
    assert.ok(inside[i] > 0.08, `gutter at ${n}`);
  }
  assert.equal(road.bumps.length, 12);
  for (const i of road.bumps) assert.ok(Math.abs(road.kappa[i]) < 1 / 60, `a bump in the middle of a corner at ${i * 2} m`);
});

test('Mt. Haruna: the melody road plays every note once, and nothing outside it', () => {
  assert.equal(tuneAt(-0.01), null);
  assert.equal(tuneAt(1), null);
  for (let k = 0; k < TUNE_NOTES; k++) assert.equal(tuneAt((k + 0.5) / TUNE_NOTES).k, k);
});
