// Smooth shading for shapes rounded off with the Car Builder's SMOOTH brush (part.soft). Everything
// else on a car stays flat-shaded. The rounded triangles carry a softN attribute, the way the surface
// faces at each corner; anything without one has zeros there and is shaded flat as before.
import * as THREE from 'three';

// Which way each corner of each triangle faces: evened out over the triangles meeting there, unless
// they meet at a real angle. Three normals per face.
export function softNormals({ verts, faces, cut }) {
  const n = faces.map(([a, b, c]) => {
    const [p, q, r] = [verts[a], verts[b], verts[c]];
    const [x, y, z, u, v, w] = [q[0] - p[0], q[1] - p[1], q[2] - p[2], r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    return [y * w - z * v, z * u - x * w, x * v - y * u];
  });
  const l = n.map((v) => Math.hypot(...v) || 1e-12);
  // (a shape with a hole cut in it has its corners listed once per triangle)
  const at = cut ? (i) => verts[i].map((v) => Math.round(v * 5000)).join() : (i) => i;
  const by = new Map();
  faces.forEach((f, k) => {
    for (const i of f) {
      const key = at(i);
      if (!by.has(key)) by.set(key, []);
      by.get(key).push(k);
    }
  });
  return faces.map((f, k) =>
    f.map((i) => {
      const s = [0, 0, 0];
      for (const j of by.get(at(i))) {
        if ((n[j][0] * n[k][0] + n[j][1] * n[k][1] + n[j][2] * n[k][2]) / l[j] / l[k] < 0.8) continue;
        for (let a = 0; a < 3; a++) s[a] += n[j][a];
      }
      const m = Math.hypot(...s) || 1;
      return s.map((v) => v / m);
    }),
  );
}

export function addSoft(material) {
  const prev = material.onBeforeCompile;
  const key = material.customProgramCacheKey?.() || '';
  material.customProgramCacheKey = () => 'soft' + key;
  material.onBeforeCompile = (sh, r) => {
    if (typeof prev === 'function' && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(material, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 softN;\nvarying vec3 vSoftN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoftN = normalMatrix * softN;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSoftN;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (dot(vSoftN, vSoftN) > 0.1) { normal = normalize(vSoftN) * (gl_FrontFacing ? 1.0 : -1.0); nonPerturbedNormal = normal; }');
  };
  return material;
}
