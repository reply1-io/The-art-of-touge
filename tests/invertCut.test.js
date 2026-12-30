import test from 'node:test';
import assert from 'node:assert/strict';
import { finalMesh, cutters, bakeCut, partMesh } from '../src/render/shapes/custom.js';

const box = (p, s, more = {}) => ({ type: 'box', d: 1, p, s, r: [0, 0, 0], mat: 'paint', ...more });
const cut = (part, ...holes) => finalMesh(part, false, cutters({ parts: holes }));
const volume = (m) =>
  m.faces.reduce((s, f) => {
    const [a, b, c] = f.map((i) => m.verts[i]);
    return s + (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }, 0);
const close = (a, b, t = 0.02) => assert.ok(Math.abs(a - b) < t, `${a} should be about ${b}`);
const inv = { cut: true, inv: true };
const slab = box([0, 0.5, 0], [1, 1, 2]);

test('a hole and its inverse share the shape out between them', () => {
  const at = [[0.3, 0.6, 0.4], [1, 0.5, 0.8]];
  const hole = volume(cut(slab, box(...at, { cut: true })));
  const rest = volume(cut(slab, box(...at, inv)));
  close(rest, 0.7 * 0.5 * 0.8);
  close(hole + rest, 2);
});
test('all inside the part: only the shape itself is left; round shapes too', () => {
  close(volume(cut(slab, box([0, 0.5, 0], [0.4, 0.4, 0.4], inv))), 0.064, 0.003);
  const cyl = { ...box([0, 0.5, 0], [0.6, 2, 0.6], inv), type: 'cyl' };
  close(volume(cut(slab, cyl)) + volume(cut(slab, { ...cyl, inv: false })), 2);
});
test('shapes it misses, or that fit inside it, are left as they were', () => {
  const whole = partMesh(slab).faces.length;
  assert.equal(cut(slab, box([3, 0.5, 0], [1, 1, 1], inv)).faces.length, whole);
  assert.equal(cut(slab, box([0, 0.5, 0], [3, 3, 3], inv)).faces.length, whole);
});
test('two of them, or one with its mirror copy, each keep their bit', () => {
  const [a, b] = [box([0, 0.5, 0.6], [0.4, 0.4, 0.4], inv), box([0, 0.5, -0.6], [0.4, 0.4, 0.4], inv)];
  close(volume(cut(slab, a, b)), 0.128, 0.004);
  close(volume(cut(slab, box([0.3, 0.5, 0], [0.2, 0.4, 0.4], { ...inv, mirror: true }))), 0.064, 0.004);
  // (overlapping: not counted twice)
  close(volume(cut(slab, box([0, 0.5, 0.1], [0.4, 0.4, 0.4], inv), box([0, 0.5, -0.1], [0.3, 0.3, 0.4], inv))), 0.064 + 0.3 * 0.3 * 0.2, 0.004);
});
test('a normal hole still works inside what an inverted one keeps', () =>
  close(volume(cut(slab, box([0, 0.5, 0], [0.8, 0.8, 0.8], inv), box([0, 0.5, 0], [0.2, 2, 0.2], { cut: true }))), 0.512 - 0.032, 0.005));
test('CUT makes it for good', () => {
  const b = bakeCut(slab, false, [box([0, 0.5, 0], [0.4, 0.4, 0.4], inv)]);
  close(volume(partMesh(b)), 0.064, 0.003);
});
