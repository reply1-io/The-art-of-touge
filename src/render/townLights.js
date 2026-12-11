// Far-off towns at night: clusters of tiny warm and white lights down in the valleys beyond the
// mountain, with the odd one along a valley road.
import * as THREE from 'three';

export class TownLights {
  // ranges: the far ranges (heightAt, cx, cz).
  constructor(scene, ranges) {
    let seed = 23;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // Look round the mountain for the lowest ground: that's where the towns are.
    const cands = [];
    for (let k = 0; k < 900; k++) {
      const a = rnd() * Math.PI * 2;
      const r = 1600 + rnd() * 4200;
      const x = ranges.cx + Math.sin(a) * r;
      const z = ranges.cz + Math.cos(a) * r;
      cands.push([x, z, ranges.heightAt(x, z)]);
    }
    cands.sort((p, q) => p[2] - q[2]);
    const seeds = cands.slice(0, 120).filter((_, k) => k % 8 === 0); // 15 towns in the lowest valleys
    const pos = [];
    const col = [];
    const warm = new THREE.Color(1.0, 0.72, 0.38);
    const white = new THREE.Color(0.85, 0.9, 1.0);
    const c = new THREE.Color();
    for (const [sx, sz] of seeds) {
      const n = 25 + Math.floor(rnd() * 60);
      const size = 120 + rnd() * 260;
      for (let k = 0; k < n; k++) {
        // Bunched toward the middle of town.
        const a = rnd() * Math.PI * 2;
        const d = size * rnd() ** 1.6;
        const x = sx + Math.sin(a) * d;
        const z = sz + Math.cos(a) * d;
        pos.push(x, ranges.heightAt(x, z) + 3, z);
        c.copy(rnd() < 0.75 ? warm : white).multiplyScalar(0.5 + rnd() * 1.4);
        col.push(c.r, c.g, c.b);
      }
      // A string of lights leading out along a road.
      const ra = rnd() * Math.PI * 2;
      for (let k = 0; k < 18; k++) {
        const d = size + k * (40 + rnd() * 30);
        const x = sx + Math.sin(ra + Math.sin(k * 0.4) * 0.2) * d;
        const z = sz + Math.cos(ra + Math.sin(k * 0.4) * 0.2) * d;
        pos.push(x, ranges.heightAt(x, z) + 3, z);
        c.copy(warm).multiplyScalar(0.6 + rnd() * 0.6);
        col.push(c.r, c.g, c.b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.mat = new THREE.PointsMaterial({ size: 1.5, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);
  }

  // amount: 0 (daylight, none) .. 1 (night).
  setAmount(amount) {
    this.mat.opacity = amount;
    this.points.visible = amount > 0.01;
  }
}
