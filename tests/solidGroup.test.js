import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { partMesh } from '../src/render/shapes/custom.js';
import { place, snapshot, turnAbout, stretchFrom } from '../src/builder/solidGroup.js';

const parts = () => [
  { type: 'box', p: [0.5, 0.6, 0.2], s: [0.4, 0.3, 1], r: [0, 0, 0], mat: 'paint' },
  { type: 'wedge', p: [0.7, 0.9, -0.3], s: [0.2, 0.5, 0.6], r: [25, 40, -15], mat: 'paint' },
  { type: 'cyl', p: [0.4, 1.1, 0.8], s: [0.3, 0.3, 0.3], r: [0, 0, 70], mat: 'paint' },
];
// Every corner of every shape must land exactly where one matrix takes it.
function check(list, A, flip = false) {
  const X = new THREE.Matrix4().makeScale(-1, 1, 1);
  const B = flip ? X.clone().multiply(A).multiply(X) : A;
  for (const q of list) {
    const before = partMesh(q).verts;
    place(q, snapshot(q), A, flip);
    partMesh(q).verts.forEach((v, i) => {
      const want = new THREE.Vector3(...before[i]).applyMatrix4(B);
      assert.ok(want.distanceTo(new THREE.Vector3(...v)) < 1e-4, `${q.type} corner ${i} is off by ${want.distanceTo(new THREE.Vector3(...v))}`);
    });
  }
}
test('a group stretches as one object, tilted shapes in it too', () => {
  check(parts(), stretchFrom(new THREE.Vector3(0.3, 0.4, -0.6), new THREE.Quaternion(), 1, 1.7));
});
test('a group tilts as one object, and can be stretched after', () => {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 0.5, -0.3));
  const list = parts();
  const c = new THREE.Vector3(0.5, 0.8, 0.2);
  check(list, turnAbout(c, q));
  check(list, stretchFrom(c, q, 2, 0.6));
  check(list, stretchFrom(c, new THREE.Quaternion(), 0, 1.4));
  check(list, turnAbout(c, q));
});
test('a shape on the far side does the mirror image', () => {
  check(parts(), turnAbout(new THREE.Vector3(-0.5, 0.8, 0.2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.4)), true);
});
test('tilting there and back leaves a shape as it was, with no slant', () => {
  const [a] = parts();
  const c = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.7);
  place(a, snapshot(a), turnAbout(c, q));
  place(a, snapshot(a), turnAbout(c, q.clone().invert()));
  assert.equal(a.k, undefined);
  a.p.forEach((v, i) => assert.ok(Math.abs(v - [0.5, 0.6, 0.2][i]) < 1e-4));
});
