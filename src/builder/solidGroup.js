// Moving, stretching and tilting several shapes as if they were one solid object.
import * as THREE from 'three';
import { partMatrix } from '../render/shapes/custom.js';

const X = () => new THREE.Matrix4().makeScale(-1, 1, 1);
const rnd = (v, k) => Math.round(v * k) / k;

// A matrix back into a part's numbers: where (p), turn (r), size (s) and slant (k).
// Stretching a tilted shape along the group's direction slants it, which p, r and s alone can't say.
export function fromMatrix(m) {
  const [a, b, c] = [0, 1, 2].map((i) => new THREE.Vector3().setFromMatrixColumn(m, i));
  const s0 = a.length() || 1e-6;
  a.divideScalar(s0);
  const ab = a.dot(b);
  b.addScaledVector(a, -ab);
  const s1 = b.length() || 1e-6;
  b.divideScalar(s1);
  const ac = a.dot(c);
  const bc = b.dot(c);
  c.addScaledVector(a, -ac).addScaledVector(b, -bc);
  const s2 = c.length() || 1e-6;
  c.divideScalar(s2);
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, c), 'YXZ');
  const k = [ab / s1, ac / s2, bc / s2].map((v) => rnd(v, 1e6));
  const p = new THREE.Vector3().setFromMatrixPosition(m);
  return {
    p: p.toArray().map((v) => rnd(v, 1e5)),
    r: [e.x, e.y, e.z].map((v) => rnd((v * 180) / Math.PI, 1e4)),
    s: [s0, s1, s2].map((v) => Math.max(1e-5, rnd(v, 1e6))),
    k: k.some((v) => Math.abs(v) > 2e-5) ? k : undefined,
  };
}

// Put a part where matrix A takes it from m0. flip: the part's own copy is on the other side of
// the car from the rest of the group, so it does the mirror image (and its twin does A).
export function place(part, m0, A, flip = false) {
  const a = flip ? X().multiply(A).multiply(X()) : A;
  const t = fromMatrix(a.clone().multiply(m0));
  part.p = t.p;
  part.r = t.r;
  part.s = t.s;
  if (t.k) part.k = t.k;
  else delete part.k;
}
export const snapshot = (part) => partMatrix(part);

const about = (o, m) => new THREE.Matrix4().makeTranslation(...o.toArray()).multiply(m).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z));
// Turn by quaternion q about the point o.
export const turnAbout = (o, q) => about(o, new THREE.Matrix4().makeRotationFromQuaternion(q));
// Stretch by f along direction 'axis' of the frame, keeping the point o where it is.
export function stretchFrom(o, frame, axis, f) {
  const s = new THREE.Vector3(1, 1, 1).setComponent(axis, f);
  const m = new THREE.Matrix4().makeRotationFromQuaternion(frame);
  return about(o, m.clone().multiply(new THREE.Matrix4().makeScale(s.x, s.y, s.z)).multiply(m.clone().invert()));
}
