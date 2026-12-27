import { test } from 'node:test';
import assert from 'node:assert/strict';
import { customShape, designPolys, starterParts, partGeometry } from '../src/render/shapes/custom.js';

const design = { id: 'custom-test', name: 'Test', base: 'e30', paint: '#ff0000', parts: starterParts() };

test('Car Builder: the starter car becomes a body the game can draw', () => {
  const polys = designPolys(design);
  assert.ok(polys.paint.length > 20);
  assert.ok(polys.glass.length > 0 && polys.head.length > 0 && polys.tail.length > 0);
  const shape = customShape(design);
  assert.ok(shape.nose > 2 && shape.nose < 2.3, `nose ${shape.nose}`);
  assert.ok(shape.tail < -2 && shape.tail > -2.3, `tail ${shape.tail}`);
  assert.ok(Math.abs(shape.section(0).hw - 0.81) < 0.02);
  const built = shape.build();
  for (const k of ['paint', 'cabinTop', 'trim']) assert.ok(Array.isArray(built.shell[k]));
});

test('Car Builder: a mirrored part gets a copy on the other side, facing out', () => {
  const part = { type: 'box', p: [0.6, 0.5, 1], s: [0.2, 0.2, 0.2], r: [0, 20, 0], mat: 'trim', mirror: true, d: 1 };
  const polys = designPolys({ parts: [part] }).trim;
  assert.equal(polys.length, 24); // 12 triangles each side
  const left = polys.filter((p) => p.pts[0][0] > 0);
  const right = polys.filter((p) => p.pts[0][0] < 0);
  assert.equal(left.length, 12);
  assert.equal(right.length, 12);
  // Every face points away from the middle of its own box.
  for (const p of polys) {
    const cx = Math.sign(p.pts[0][0]) * 0.6;
    const m = p.pts.reduce((s, v) => [s[0] + v[0] / 3, s[1] + v[1] / 3, s[2] + v[2] / 3], [0, 0, 0]);
    const d = [m[0] - cx, m[1] - 0.5, m[2] - 1];
    assert.ok(p.out[0] * d[0] + p.out[1] * d[1] + p.out[2] * d[2] > 0);
  }
});

test('Car Builder: a wedge slopes down to the front', () => {
  const g = partGeometry({ type: 'wedge', p: [0, 1, 0], s: [1, 1, 1], r: [0, 0, 0] });
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) if (pos.getZ(i) > 0.4) assert.ok(pos.getY(i) < 0.51);
});

test('Car Builder: start from the E30 or the RX-7 body, and build onto it', async () => {
  await import('../src/render/carModel.js').catch(() => null); // registers the stock bodies (needs no DOM to load)
  const { stockPartPolys } = await import('../src/render/shapes/custom.js');
  for (const model of ['e30', 'rx7']) {
    const part = { type: 'stock', model, p: [0, 0, 0], s: [1, 1, 1], r: [0, 0, 0], mat: 'paint' };
    const sp = stockPartPolys(part);
    assert.ok(sp, `${model} registered`);
    assert.ok(sp.paint.length > 50 && sp.glass.length > 0 && sp.tail.length + sp.tailLens.length > 0, model);
    const shape = customShape({ id: 'custom-x', parts: [part, { type: 'wedge', p: [0, 1.2, -2], s: [1.4, 0.1, 0.3], r: [0, 0, 0], mat: 'black' }] });
    assert.ok(shape.nose > 1.85 && shape.tail < -1.95, `${model} ${shape.nose} ${shape.tail}`);
    // Moved up 10 cm, every point moves up 10 cm.
    const up = stockPartPolys({ ...part, p: [0, 0.1, 0] });
    assert.ok(Math.abs(up.paint[0].pts[0][1] - sp.paint[0].pts[0][1] - 0.1) < 1e-9);
  }
  // The E30's round headlamps come along, as real lamps (lens photo) where they sit, and its
  // photo-textured grille, kidneys and tail lamp lenses keep their textures.
  const e30 = stockPartPolys({ type: 'stock', model: 'e30', p: [0, 0, 0], s: [1, 1, 1], r: [0, 0, 0] });
  assert.equal(e30.lamps.size, 4);
  assert.ok(e30.grille.length > 0 && e30.kidney.length > 0 && e30.tailLens.length > 0);
  const lamps = customShape({ id: 'custom-y', parts: [{ type: 'stock', model: 'e30', p: [0, 0, 0], s: [1, 1, 1], r: [0, 0, 0], mat: 'paint' }] }).lamps;
  assert.equal(lamps.length, 4);
  for (const [, , r] of lamps) assert.ok(r > 0.05 && r < 0.12, `lamp radius ${r}`);
});

test('Car Builder: dragging a corner reshapes the part, and moves with it', async () => {
  const { partMesh, baseMesh } = await import('../src/render/shapes/custom.js');
  const part = { type: 'box', p: [0, 1, 0], s: [2, 1, 4], r: [0, 0, 0], mat: 'paint', d: 1 };
  const base = baseMesh(part);
  assert.equal(base.verts.length, 8); // a plain box: 8 corners
  const i = base.verts.findIndex((v) => v[0] > 0 && v[1] > 0 && v[2] > 0);
  const before = partMesh(part).verts[i];
  part.edits = { [i]: [0, 0.2, 0] }; // up a fifth of the height
  const after = partMesh(part).verts[i];
  assert.ok(Math.abs(after[1] - before[1] - 0.2) < 1e-9);
  // Every corner has its mirror image across the middle of the car.
  assert.ok(base.mirror.every((m) => m >= 0));
  // A stock body: hundreds of corners, every one welded so faces meeting there move together.
  await import('../src/render/carModel.js');
  const e30 = baseMesh({ type: 'stock', model: 'e30' });
  assert.ok(e30.verts.length > 200, `${e30.verts.length} corners`);
});

test('Car Builder: a sketched outline becomes a solid shape, facing out, any way it was drawn', async () => {
  const { partMesh, baseMesh, designPolys } = await import('../src/render/shapes/custom.js');
  // An L-shaped outline (not convex), 1 m by 0.6 m.
  const o = [[-0.5, -0.3], [0.5, -0.3], [0.5, 0], [0, 0], [0, 0.3], [-0.5, 0.3]];
  for (const view of ['side', 'top', 'front']) {
    const s = view === 'side' ? [0.2, 1, 1] : view === 'top' ? [1, 0.2, 1] : [1, 1, 0.2];
    const part = { type: 'sketch', view, o, p: [0, 1, 0], s, r: [0, 0, 0], mat: 'paint', d: 1 };
    assert.ok(baseMesh(part).faces.length >= 20, view);
    const { verts } = partMesh(part);
    const span = (k) => Math.max(...verts.map((v) => v[k])) - Math.min(...verts.map((v) => v[k]));
    const thick = view === 'side' ? 0 : view === 'top' ? 1 : 2;
    assert.ok(Math.abs(span(thick) - 0.2) < 1e-6, `${view} thickness ${span(thick)}`);
    // Every face of a plain rectangle points away from the middle of the solid.
    const polys = designPolys({ parts: [{ ...part, o: [[-0.5, -0.3], [0.5, -0.3], [0.5, 0.3], [-0.5, 0.3]] }] }).paint;
    let outward = 0;
    for (const p of polys) {
      const m = p.pts.reduce((a, v) => [a[0] + v[0] / 3, a[1] + v[1] / 3, a[2] + v[2] / 3], [0, 0, 0]);
      const d = [m[0], m[1] - 1, m[2]];
      if (p.out[0] * d[0] + p.out[1] * d[1] + p.out[2] * d[2] > 0) outward++;
    }
    assert.equal(outward, polys.length, `${view}: ${outward}/${polys.length} facing out`);
  }
});

test('Car Builder: the E30 and RX-7 come apart in about 50 pieces, covering the whole body', async () => {
  await import('../src/render/carModel.js');
  const { stockPieces, splitStock, designPolys } = await import('../src/render/shapes/custom.js');
  for (const model of ['e30', 'rx7']) {
    const pieces = stockPieces(model);
    assert.ok(pieces.length >= 40 && pieces.length <= 60, `${model}: ${pieces.length} pieces`);
    assert.equal(new Set(pieces.map((p) => p.name)).size, pieces.length, 'every piece has its own name');
    const whole = { type: 'stock', model, p: [0, 0, 0], s: [1, 1, 1], r: [0, 0, 0], mat: 'paint' };
    const count = (parts) => Object.values(designPolys({ parts })).reduce((n, l) => n + l.length, 0);
    assert.equal(count(splitStock(whole)), count([whole]), `${model}: the pieces make the whole body`);
  }
});

test('the NSX: on the F355 wheelbase, with pop-ups that come out of the body', async () => {
  const { MY_NSX } = await import('../src/builder/myNSX.js');
  const { baseMesh, partMatrix } = await import('../src/render/shapes/custom.js');
  const n = MY_NSX.parts.length;
  assert.equal(n, 76);
  const { NSX_BODY, NSX_POPUPS } = await import('../src/builder/nsxPopups.js');
  assert.equal(NSX_POPUPS.length, 3);
  assert.equal(NSX_BODY.parts.length, 73);
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of MY_NSX.parts.filter((q) => !q.cut)) {
    const m = baseMesh(p);
    const at = partMatrix(p).elements;
    for (const v of m.verts)
      for (let k = 0; k < 3; k++) {
        const c = at[k] * v[0] + at[4 + k] * v[1] + at[8 + k] * v[2] + at[12 + k];
        assert.ok(Number.isFinite(c), p.name);
        lo[k] = Math.min(lo[k], c);
        hi[k] = Math.max(hi[k], c);
      }
  }
  assert.ok(Math.abs(hi[2] - lo[2] - 4.05) < 0.15, `length ${hi[2] - lo[2]}`);
  assert.ok(Math.abs(MY_NSX.wheels.fz - MY_NSX.wheels.rz - 2.28) < 0.001, 'same wheelbase as the F355');
  assert.ok(Math.abs(hi[1] - 1.09) < 0.02, `height ${hi[1]}`);
});

test("the NSX's street kit: each piece takes the place of the stock one it replaces", async () => {
  const { NSX_KIT } = await import('../src/render/kitNSX.js');
  const { NSX_BODY } = await import('../src/builder/nsxPopups.js');
  const { customShape } = await import('../src/render/shapes/custom.js');
  const shape = customShape(NSX_BODY);
  for (const k of ['front', 'side', 'rear', 'hood']) {
    assert.ok(NSX_KIT[k].length > 0, `kit ${k}`);
    assert.ok(shape.swap[k].length > 0, `stock ${k}`);
  }
  assert.equal(NSX_KIT.wing.length, 3);
  assert.ok(shape.build().detail.factoryWing.length > 0, 'the factory spoiler comes off for a wing');
});

test("the E36 M3's BM Sports kit: bumpers and skirts replace the stock ones, arches go over the fenders", async () => {
  const { E36_BM } = await import('../src/render/kitE36Bm.js');
  const { MY_E36M3 } = await import('../src/builder/myE36M3.js');
  const { customShape, designPolys } = await import('../src/render/shapes/custom.js');
  const { kitParts } = await import('../src/render/aero.js');
  assert.ok(kitParts('e36m3').includes('bm'));
  const shape = customShape(MY_E36M3);
  for (const [k, swap] of [['bmFront', 'front'], ['bmSide', 'side'], ['bmRear', 'rear']]) {
    assert.ok(E36_BM[k].length > 0, k);
    assert.ok(shape.swap[swap].length > 0, `stock ${swap}`);
    // kit pieces carry no swap tag, so nothing on the kit is itself taken off
    assert.ok(E36_BM[k].every((p) => !p.tag), `${k} untagged`);
  }
  // The arches stand out past the stock body (the E36 M3 is ~0.85 m to its side).
  const xs = designPolys({ parts: E36_BM.bmFenders }).paint.flatMap((p) => p.pts.map((v) => Math.abs(v[0])));
  assert.ok(Math.max(...xs) > 0.88, `arches out to ${Math.max(...xs)}`);
});

test("the E30 325i is the body built in the Car Builder, with its late bumper, Euro rear bumper and sport spoiler", async () => {
  const { CARS } = await import('../src/config.js');
  const { MY_E30 } = await import('../src/builder/myE30.js');
  const { E30_LATE } = await import('../src/render/kitE30Late.js');
  const { customShape } = await import('../src/render/shapes/custom.js');
  const { kitParts, wingsFor } = await import('../src/render/aero.js');
  assert.equal(CARS.e30.shape, MY_E30.id);
  assert.ok(Math.abs(CARS.e30.rearAxleZ - MY_E30.wheels.rz) < 1e-9);
  const shape = customShape(MY_E30);
  assert.ok(shape.swap.front.length >= 7 && shape.swap.rear.length >= 4, 'stock bumpers come off for the kit ones');
  for (const k of ['lateFront', 'euroFront', 'euroRear', 'sportWing']) assert.ok(E30_LATE[k].length > 0 && E30_LATE[k].every((p) => !p.tag), k);
  for (const p of ['late', 'euro', 'sport']) assert.ok(kitParts('e30').includes(p), p);
  assert.ok(wingsFor('e30').some(([id]) => id === 'sport'));
  // the other cars built on the E30 keep their own bodies and wheels
  assert.notEqual(CARS.e36.shape, MY_E30.id);
  assert.equal(CARS.e36.rearAxleZ, CARS.e36.design.wheels?.rz ?? CARS.e36.rearAxleZ);
});

test('the 325i Touring: factory bumpers, every coupe kit but the wings, its rack and spoilers, and a sunroof', async () => {
  const { MY_E30_TOURING } = await import('../src/builder/myE30Touring.js');
  const { MY_E30 } = await import('../src/builder/myE30.js');
  const { kitParts, wingsFor } = await import('../src/render/aero.js');
  const { CARS } = await import('../src/config.js');
  assert.equal(CARS.e30it.shape, MY_E30_TOURING.id);
  for (const tag of ['front', 'side', 'rear']) assert.deepEqual(MY_E30_TOURING.parts.filter((p) => p.tag === tag), MY_E30.parts.filter((p) => p.tag === tag));
  const kit = kitParts('e30it');
  for (const p of kitParts('e30')) assert.equal(kit.includes(p), p !== 'sport' && p !== 'mtech2', p);
  for (const p of ['roofRack', 'roof', 'lowSpoiler']) assert.ok(kit.includes(p), p);
  assert.equal(wingsFor('e30it').length, 1);
});

test('the E30 M3 takes its DTM bumper and wing, and no other car does', async () => {
  const { CARS } = await import('../src/config.js');
  const { kitParts, wingsFor, aeroOf } = await import('../src/render/aero.js');
  for (const id of Object.keys(CARS)) {
    assert.equal(kitParts(id).includes('dtm'), id === 'e30m3', id);
    assert.equal(wingsFor(id).some(([w]) => w === 'dtm'), id === 'e30m3', id);
  }
  assert.ok(aeroOf({ wing: 'dtm', frontLip: 'dtm' }).lb === 320);
});
