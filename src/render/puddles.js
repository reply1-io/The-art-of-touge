// Puddles on the road in the rain: dark mirror-still water, soft at the edges, that catches the
// lamps and headlights and mirrors the grey sky. Laid where the tyres find them (see wet.js).
import * as THREE from 'three';
import { STEP } from '../world/road.js';

export function buildPuddles(scene, road, puddles) {
  const pos = [];
  const col = [];
  const idx = [];
  const NU = 8;
  const NV = 6;
  for (const p of puddles.list) {
    const base = pos.length / 3;
    for (let a = 0; a <= NU; a++) {
      for (let b = 0; b <= NV; b++) {
        const u = (a / NU) * 2 - 1;
        const v = (b / NV) * 2 - 1;
        // A rounded blob, a little irregular.
        const wob = 1 + 0.12 * Math.sin(p.s * 3.1 + a * 1.7) * Math.cos(b * 2.3);
        const s = p.s + u * (p.length / 2) * wob;
        const l = p.l + v * (p.width / 2) * wob;
        const f = s / STEP;
        const i = Math.max(0, Math.min(road.count - 2, Math.floor(f)));
        const t = f - i;
        const A = road.pointAt(i, l, 0.012);
        const B = road.pointAt(i + 1, l, 0.012);
        pos.push(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
        const r = Math.min(1, u * u + v * v);
        col.push(1, 1, 1, Math.max(0, 1 - r) ** 0.6 * Math.min(1, p.depth * 1.6));
      }
    }
    for (let a = 0; a < NU; a++) {
      for (let b = 0; b < NV; b++) {
        const k = base + a * (NV + 1) + b;
        idx.push(k, k + NV + 1, k + 1, k + 1, k + NV + 1, k + NV + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mat = new THREE.MeshPhongMaterial({
    color: 0x08090b,
    specular: 0x9aa0a8,
    shininess: 140,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  // The far side of a puddle mirrors the sky (the fog colour), strongest at a glancing look.
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <fog_fragment>',
      `float fres = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
      gl_FragColor.rgb = gl_FragColor.rgb + fogColor * (1.1 + 0.6 * fres);
      #include <fog_fragment>`,
    );
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 2;
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
}
