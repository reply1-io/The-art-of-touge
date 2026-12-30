import test from 'node:test';
import assert from 'node:assert/strict';
import { axesOf, placings, fromOtherSide } from '../src/render/shapes/stampPaint.js';

const same = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} / ${b}`));
const st = (more = {}) => ({ pic: 'x', p: [0.8, 0.6, 0.5], n: [1, 0, 0], w: 1, h: 0.5, t: 0, ...more });

test('across and up are what you see looking straight at that side of the car', () => {
  for (const [n, a, b] of [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, -1], [-1, 0, 0]]]) {
    same(axesOf(n).a, a);
    same(axesOf(n).b, b);
  }
});
test('a quarter turn is clockwise', () => {
  const [q] = placings(st({ t: 90 }));
  same(q.r, [0, -1, 0]); // the picture's right now points down
});
test('the other side: a mirror image keeps the nose at the nose, words read the right way', () => {
  same(placings(st({ m: 1 }))[1].r, [0, 0, -1]);
  same(placings(st({ m: 2 }))[1].r, [0, 0, 1]);
  assert.equal(placings(st({ m: 0 })).length, 1);
  assert.equal(placings(st({ m: 1, p: [0, 1, 0], n: [0, 1, 0] })).length, 1);
});
test('picking up the copy on the other side leaves both where they were', () => {
  for (const m of [1, 2])
    for (const f of [0, 1]) {
      const s = st({ m, f, t: 25, n: [0.8, 0.6, 0] });
      const [a, b] = placings(s);
      const [c, d] = placings(fromOtherSide(s));
      for (const [u, v] of [[a, d], [b, c]]) for (const k of ['p', 'n', 'r', 'd']) same(u[k], v[k]);
    }
});
