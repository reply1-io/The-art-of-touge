// REVERSE BUILD: holes cut clean, with no phantom block, no missing walls and no pile of slivers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finalMesh, shownMesh, cutters, bakeCut } from '../src/render/shapes/custom.js';
import { MY_F355 } from '../src/builder/myF355.js';

const box = (p, s, x = {}) => ({ type: 'box', p, s, r: [0, 0, 0], mat: 'paint', ...x });
const tris = (m) => m.faces.map((f) => f.map((i) => m.verts[i]));
// Of a closed mesh; a missing or doubled wall throws it off.
const volume = (m) => tris(m).reduce((a, [p, q, r]) => a + (p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6, 0);
const top = (m, x, z, half) => Math.max(...tris(m).filter((t) => t.every((p) => Math.abs(p[0] - x) < half && Math.abs(p[2] - z) < half)).flat().map((p) => p[1]), -Infinity);
const cube = box([0, 0.5, 0], [1, 1, 1]);
const near = (a, b, e, msg) => assert.ok(Math.abs(a - b) < e, `${msg}: ${a} vs ${b}`);

test('a hole takes out the right amount, walls and all', () => {
  const m = finalMesh(cube, false, cutters({ parts: [box([0, 0.5, 0.5], [0.3, 0.3, 0.4], { cut: true })] }));
  near(volume(m), 1 - 0.3 * 0.3 * 0.2, 0.002, 'pocket');
});

test('holes sharing a flat side keep their walls', () => {
  const holes = [box([0, 0.5, 0.5], [0.3, 0.3, 0.4], { cut: true }), box([0.2, 0.5, 0.5], [0.3, 0.3, 0.4], { cut: true })];
  near(volume(finalMesh(cube, false, cutters({ parts: holes }))), 1 - 0.5 * 0.3 * 0.2, 0.002, 'both');
});

test('a block flush with the surface leaves no skin over the hole', () => {
  const m = finalMesh(cube, false, cutters({ parts: [box([0, 0.9, 0], [0.4, 0.2, 0.4], { cut: true })] }));
  assert.ok(top(m, 0, 0, 0.202) < 0.81, 'nothing left at the top');
});

test('cutting again and again stays clean', () => {
  let part = cube;
  let want = 1;
  for (let i = 0; i < 6; i++) {
    const cut = bakeCut(part, false, [box([-0.4 + i * 0.16, 0.5, 0.5], [0.1, 0.4, 0.4], { cut: true })]);
    assert.ok(cut);
    part = cut;
    want -= 0.1 * 0.4 * 0.2;
  }
  near(volume(shownMesh(part, false)), want, 0.004, 'six slots');
  assert.ok(part.m.f.length / 3 < 900, `${part.m.f.length / 3} faces`);
});

test('an open shell gets a hole, not the block', () => {
  // A cube with its bottom missing, opened wide: a bonnet-like panel.
  const m = shownMesh(cube, false);
  const v = [];
  for (const t of tris(m).filter((t) => t.every((p) => p[1] > 0.99))) for (const p of t) v.push(p[0], 0, p[2]);
  const panel = { type: 'mesh', m: { id: 'panel', v, f: [...Array(v.length / 3).keys()], meta: [] }, p: [0, 1, 0], s: [1, 1, 1], r: [0, 0, 0], mat: 'paint' };
  const out = finalMesh(panel, false, cutters({ parts: [box([0, 1, 0], [0.4, 0.4, 0.4], { cut: true })] }));
  assert.ok(out.verts.every((p) => Math.abs(p[1] - 1) < 1e-6), 'no walls standing up out of it');
  assert.ok(!tris(out).some((t) => Math.abs(t[0][0] + t[1][0] + t[2][0]) < 0.3 && Math.abs(t[0][2] + t[1][2] + t[2][2]) < 0.3), 'the middle is gone');
});

test('a hole that misses changes nothing', () => {
  assert.equal(bakeCut(cube, false, [box([0, 1.4, 0], [0.4, 0.4, 0.4], { cut: true })]), null);
});

test('two sculpted parts in the same spot are not mixed up', () => {
  const mk = (id, h) => ({ type: 'mesh', m: { id, v: [-1, h, -1, 1, h, -1, 0, h, 1], f: [0, 2, 1], meta: [] }, p: [0, 0, 0], s: [1, 1, 1], r: [0, 0, 0], mat: 'paint' });
  const cuts = cutters({ parts: [box([0, 0, 0], [0.2, 1, 0.2], { cut: true })] });
  assert.ok(finalMesh(mk('aa', 0.1), false, cuts).verts.every((p) => Math.abs(p[1] - 0.1) < 1e-6));
  assert.ok(finalMesh(mk('bb', 0.2), false, cuts).verts.every((p) => Math.abs(p[1] - 0.2) < 1e-6));
});

test('a hole in a full car body leaves the rest of it alone', () => {
  const body = MY_F355.parts.filter((p) => p.type === 'mesh').sort((a, b) => b.m.f.length - a.m.f.length)[0];
  const m = shownMesh(body, false);
  const h = Math.max(...m.verts.slice(0, 5000).map((p) => p[1]));
  const out = finalMesh(body, false, cutters({ parts: [box([body.p[0], h - 0.05, body.p[2]], [0.3, 0.2, 0.3], { cut: true })] }));
  assert.ok(out.faces.length < m.faces.length * 1.15, `${m.faces.length} -> ${out.faces.length}`);
});
