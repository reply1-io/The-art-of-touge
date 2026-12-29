import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBody, dressBody } from '../src/builder/carBody.js';

const side = [[2.1, 0.25], [2.15, 0.6], [2.05, 0.78], [0.85, 0.93], [0.2, 1.36], [-0.85, 1.37], [-1.4, 0.98], [-2.1, 0.94], [-2.15, 0.5], [-2.05, 0.27]];
const front = [[-0.8, 0.22], [-0.82, 0.6], [-0.78, 0.92], [-0.56, 1.33], [0.55, 1.34], [0.78, 0.93], [0.82, 0.62], [0.8, 0.22]];
const wheels = [{ z: 1.28, r: 0.305 }, { z: -1.29, r: 0.305 }];
const open = (m) => {
  const n = new Map();
  for (const f of m.faces) for (let k = 0; k < 3; k++) {
    const [a, b] = [f[k], f[(k + 1) % 3]];
    n.set(`${a},${b}`, (n.get(`${a},${b}`) || 0) + 1);
  }
  // (every edge is met by as many faces from the other side)
  return [...n].filter(([e, c]) => n.get(e.split(',').reverse().join()) !== c).length;
};
const volume = (m) => m.faces.reduce((s, f) => {
  const [a, b, c] = f.map((i) => m.verts[i]);
  return s + (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
}, 0);

test('a side and a front make one solid body with no gaps', () => {
  const b = makeBody({ side, front, wheels });
  assert.equal(open(b), 0);
  assert.ok(volume(b) > 4 && volume(b) < 7, `${volume(b)}`);
  const at = (y) => b.span(y).w;
  assert.ok(at(1.3) < 0.62 && at(0.6) > 0.8);
  assert.equal(b.arches, 2);
  assert.ok(b.faces.length < 400, `${b.faces.length}`);
});
test('half a front, a square one, and one with mirrors all work', () => {
  const half = [[0, 0.22], [0.8, 0.22], [0.8, 0.93], [0.55, 1.34], [0, 1.34]];
  assert.equal(open(makeBody({ side, front: half, wheels })), 0);
  assert.equal(open(makeBody({ side, front: [[-0.8, 0.25], [-0.8, 1.37], [0.8, 1.37], [0.8, 0.25]], wheels })), 0);
  const ears = [[-0.8, 0.22], [-0.8, 0.9], [-1, 0.9], [-1, 1], [-0.74, 1], [-0.55, 1.34], [0.55, 1.34], [0.74, 1], [1, 1], [1, 0.9], [0.8, 0.9], [0.8, 0.22]];
  const m = makeBody({ side, front: ears, wheels });
  assert.ok(Math.max(...m.verts.map((v) => v[0])) < 0.81);
});
test('it gets windows all round and lamps', () => {
  const d = dressBody(makeBody({ side, front, wheels }));
  assert.deepEqual(d.sheets.map((s) => s.name), ['Side window', 'Side window', 'Windscreen', 'Rear window']);
  assert.deepEqual(d.boxes.map((s) => s.name), ['Headlight', 'Taillight']);
});
test('wobbly hand-tapped outlines stay closed', () => {
  let bad = 0;
  for (let k = 1; k <= 60; k++) {
    const j = (i) => (((Math.sin(i * 91.7 + k * 13.3) * 43758.5) % 1) * 0.04);
    const w = (p, o) => p.map(([a, b], i) => [a + j(i + o), b + j(i + o + 50)]);
    if (open(makeBody({ side: w(side, 0), front: w(front, 100), wheels }))) bad++;
  }
  assert.equal(bad, 0);
});
