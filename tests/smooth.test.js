import test from 'node:test';
import assert from 'node:assert/strict';
import { Stroke, solidOf, MOST } from '../src/builder/smooth.js';
import { makeBody } from '../src/builder/carBody.js';

const shape = (m, more) => ({ verts: m.verts.map((v) => [...v]), faces: m.faces.map((f) => [...f]), meta: [], hid: [], refine: true, twin: false, ...more });
function box([x0, y0, z0], [x1, y1, z1]) {
  const verts = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) verts.push([x, y, z]);
  return { verts, faces: [[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]] };
}
const solids = (...list) => list.map((s) => ({ ...solidOf(s.verts, s.faces), of: s }));
const volume = (m) => m.faces.reduce((s, f) => {
  const [a, b, c] = f.map((i) => m.verts[i]);
  return s + (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
}, 0);
const rub = (list, s, from, to, r, power, times = 1, n = 20) => {
  for (let t = 0; t < times; t++) {
    const w = new Stroke(r, power, s);
    for (const q of list) w.add(q);
    const at = (i) => from.map((v, k) => v + ((to[k] - v) * i) / n);
    let did = w.dab(at(0));
    for (let i = 1; i <= n; i++) did = w.dab(at(i - 1), at(i)) || did;
    for (const q of list) q.verts = q.now;
    if (!did) return false;
  }
  return true;
};
const gapFree = (m) => assert.ok(solidOf(m.verts, m.faces), 'no gaps');
// How far the shape reaches toward the corner at (x, y), half way along.
const reach = (m) => Math.max(...m.verts.filter((v) => Math.abs(v[2]) < 0.3).map((v) => (v[0] + v[1]) / Math.SQRT2));

test('rubbing an edge rounds it, more with more intensity, and leaves no gaps', () => {
  const got = [0.1, 0.4, 1].map((power) => {
    const s = shape(box([-0.5, -0.5, -1], [0.5, 0.5, 1]));
    assert.ok(volume(s) > 1.99);
    rub([s], solids(s), [0.5, 0.5, -0.9], [0.5, 0.5, 0.9], 0.12, power);
    gapFree(s);
    assert.ok(s.faces.length < 4000, `${s.faces.length}`);
    return Math.SQRT1_2 - reach(s);
  });
  assert.ok(got[0] > 0.003 && got[1] > got[0] * 1.3 && got[2] > got[1] * 1.2 && got[2] < 0.1, `${got}`);
});
test('a flat panel is left exactly as it is', () => {
  const s = shape(box([-0.5, -0.5, -1], [0.5, 0.5, 1]));
  assert.equal(rub([s], solids(s), [0, 0.5, -0.2], [0, 0.5, 0.2], 0.15, 1), false);
  assert.equal(s.faces.length, 12);
});
test('only what the brush reaches moves', () => {
  const s = shape(box([-0.5, -0.5, -1], [0.5, 0.5, 1]));
  rub([s], solids(s), [0.5, 0.5, -0.9], [0.5, 0.5, 0.9], 0.12, 1, 3);
  for (const v of s.verts) if (v[0] < 0.35) assert.ok(Math.abs(v[1]) > 0.499 || Math.abs(v[2]) > 0.999, `${v}`);
});
test('no groove where two blocks meet', () => {
  const a = shape(box([-0.5, -0.5, -1], [0.5, 0.5, 0]));
  const b = shape(box([-0.5, -0.5, 0], [0.5, 0.5, 1]));
  // On top, away from the edges: the join is not a corner.
  assert.equal(rub([a, b], solids(a, b), [0, 0.5, -0.1], [0, 0.5, 0.1], 0.15, 1), false);
  rub([a, b], solids(a, b), [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], 0.12, 0.6);
  const far = (z) => Math.max(...[...a.verts, ...b.verts].filter((v) => Math.abs(v[2] - z) < 0.05).map((v) => v[0] + v[1]));
  assert.ok(far(0) < 0.98 && Math.abs(far(0) - far(0.25)) < 0.002, `${far(0)} ${far(0.25)}`);
});
test('a whole car body can be gone over, and stays closed', () => {
  const side = [[2.1, 0.25], [2.15, 0.6], [2.05, 0.78], [0.85, 0.93], [0.2, 1.36], [-0.85, 1.37], [-1.4, 0.98], [-2.1, 0.94], [-2.15, 0.5], [-2.05, 0.27]];
  const front = [[-0.8, 0.22], [-0.82, 0.6], [-0.78, 0.92], [-0.56, 1.33], [0.55, 1.34], [0.78, 0.93], [0.82, 0.62], [0.8, 0.22]];
  const s = shape(makeBody({ side, front, wheels: [{ z: 1.28, r: 0.305 }, { z: -1.29, r: 0.305 }] }));
  gapFree(s);
  const was = volume(s);
  const t = Date.now();
  for (const x of [1, -1]) {
    rub([s], solids(s), [x * 0.55, 1.36, 0.2], [x * 0.55, 1.36, -0.85], 0.15, 0.7, 2);
    rub([s], solids(s), [x * 0.78, 0.93, 0.85], [x * 0.78, 0.78, 2.05], 0.15, 0.7, 2);
  }
  rub([s], solids(s), [-0.7, 0.6, 2.15], [0.7, 0.6, 2.15], 0.2, 1, 2);
  const ms = (Date.now() - t) / 210;
  gapFree(s);
  assert.ok(s.faces.length < MOST && volume(s) > was * 0.95, `${s.faces.length} ${volume(s) / was}`);
  assert.ok(ms < 60, `${ms} ms a touch`);
});
test('the curve is even all the way along, however fast you rub', () => {
  const at = [5, 40].map((n) => {
    const s = shape(box([-0.5, -0.5, -1], [0.5, 0.5, 1]));
    rub([s], solids(s), [0.5, 0.5, -0.9], [0.5, 0.5, 0.9], 0.12, 0.7, 1, n);
    const ridge = s.verts.filter((v) => Math.abs(v[2]) < 0.7 && Math.abs(v[0] - v[1]) < 1e-3 && v[0] > 0.4).map((v) => v[0]);
    assert.ok(ridge.length > 20 && Math.max(...ridge) - Math.min(...ridge) < 0.0008, `${ridge.length} ${Math.max(...ridge) - Math.min(...ridge)}`);
    return ridge[0];
  });
  assert.ok(Math.abs(at[0] - at[1]) < 0.0008, `${at}`);
});
test('the low-poly E30 is in pieces, sits on its middle line, and draws in the game', async () => {
  const { MY_E30_LOW } = await import('../src/builder/myE30Low.js');
  const { designPolys, customShape } = await import('../src/render/shapes/custom.js');
  assert.deepEqual(MY_E30_LOW.parts.map((p) => p.name), ['Body', 'Front arch', 'Rear arch', 'Front bumper', 'Side trim', 'Rear bumper', 'Rear corner']);
  for (const p of MY_E30_LOW.parts) for (let i = 0; i < p.m.v.length; i += 3) assert.ok(p.m.v[i] + p.p[0] > -0.0005);
  assert.ok(designPolys(MY_E30_LOW).paint.length > 2500 && MY_E30_LOW.paintLayer.length === 4);
  const s = customShape({ ...MY_E30_LOW, parts: MY_E30_LOW.parts.map((p) => ({ ...p, soft: true })) });
  assert.ok(s.nose > 1.7 && s.tail < -2.1 && s.build().shell.paint[0].soft.length === 3);
});
test('the low-poly E30 sport kit is three plain parts, and the pictures on the car skip them', async () => {
  const { E30_LOW_KIT } = await import('../src/builder/e30LowKit.js');
  const { designPolys } = await import('../src/render/shapes/custom.js');
  const { polyGeometry } = await import('../src/render/shapes/poly.js');
  assert.deepEqual(Object.keys(E30_LOW_KIT), ['lip', 'skirts', 'spoiler']);
  const body = { type: 'box', p: [0, 1, 0], s: [1, 1, 1], r: [0, 0, 0], mat: 'paint', d: 1 };
  const polys = designPolys({ parts: [body, ...Object.values(E30_LOW_KIT).flat()] }).paint;
  assert.ok(polys.length > 40 && polys.filter((p) => !p.bare).length === 12);
  const bare = polyGeometry(polys).getAttribute('bare');
  assert.equal(bare.count, polys.length * 3);
  assert.equal([...bare.array].filter((v) => !v).length, 36);
  assert.equal(polyGeometry(designPolys({ parts: [body] }).paint).getAttribute('bare'), undefined);
});
