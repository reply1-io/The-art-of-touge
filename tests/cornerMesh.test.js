import test from 'node:test';
import assert from 'node:assert/strict';
import { baseMesh } from '../src/render/shapes/custom.js';
import { lines, addCorner, removeCorner, crosses } from '../src/builder/cornerMesh.js';

const side = (v) => [-v[2], v[1]];
const box = () => {
  const b = baseMesh({ type: 'box', d: 1 });
  return { verts: b.verts.map((v) => [...v]), faces: b.faces.map((f) => [...f]), meta: [] };
};
// Every edge shared by exactly two faces: no gaps.
const closed = (m) => {
  const n = new Map();
  for (const f of m.faces)
    for (let k = 0; k < 3; k++) {
      const key = [f[k], f[(k + 1) % 3]].sort((a, b) => a - b).join();
      n.set(key, (n.get(key) || 0) + 1);
    }
  return [...n.values()].every((c) => c === 2);
};
const topEdge = (m) => lines(m).find(([a, b]) => [a, b].every((i) => m.verts[i][1] > 0.4 && m.verts[i][0] > 0.4));

test('a box shows its 12 edges, not its triangles', () => assert.equal(lines(box()).length, 12));

test('a corner added from the side goes in on both sides of the shape and leaves no gaps', () => {
  const m = box();
  const made = addCorner(m, side, topEdge(m), 0.5);
  assert.ok(made.length >= 2);
  assert.ok(made.some((i) => m.verts[i][0] > 0.4) && made.some((i) => m.verts[i][0] < -0.4));
  for (const i of made) assert.ok(Math.abs(side(m.verts[i])[0]) < 1e-9 && m.verts[i][1] === 0.5);
  assert.ok(closed(m));
  for (const i of made) m.verts[i][1] = 0.8; // pull it up into a peak
  assert.ok(closed(m));
});

test('taking the corner away again gives back a whole box', () => {
  const m = box();
  const made = addCorner(m, side, topEdge(m), 0.3);
  assert.ok(removeCorner(m, side, made));
  assert.ok(closed(m));
  assert.equal(lines(m).length, 12);
});

test('it also comes off cleanly on a shape with more corners', () => {
  const b = baseMesh({ type: 'box', d: 2 });
  for (const u of [0.2, 0.5, 0.8]) {
    const m = { verts: b.verts.map((v) => [...v]), faces: b.faces.map((f) => [...f]), meta: [] };
    const made = addCorner(m, side, topEdge(m), u);
    assert.ok(removeCorner(m, side, made));
    const used = new Set(m.faces.flat());
    assert.ok(made.every((i) => !used.has(i)));
    assert.ok(closed(m));
  }
});

test('one corner only, when asked', () => {
  const m = box();
  assert.equal(addCorner(m, side, topEdge(m), 0.5, false).length, 1);
  assert.ok(closed(m));
});

test('an outline that crosses itself is spotted', () => {
  assert.equal(crosses([[0, 0], [1, 0], [1, 1], [0, 1]]), false);
  assert.equal(crosses([[0, 0], [1, 1], [1, 0], [0, 1]]), true);
});
